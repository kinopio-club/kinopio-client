use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use tauri::menu::{IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::utils::config::{FrontendDist, WebviewUrl};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, LogicalPosition, Manager, Url, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::UpdaterExt;

const APP_HOSTS: [&str; 1] = ["kinopio.club"];
// in dev, the app runs at your tailnet url (e.g. your-computer.tailXXXX.ts.net)
const DEV_APP_HOST_SUFFIX: &str = ".ts.net";
// static pages on the website that aren't part of the app, they open in the system browser.
// they're also excluded from universal links in public/.well-known/apple-app-site-association
const PAGE_PATHS: [&str; 4] = ["blog", "about", "help", "api"];
// external pages that the app redirects to and back from, they stay in the app
const IN_APP_HOSTS: [&str; 2] = ["checkout.stripe.com", "billing.stripe.com"];
const MAIN_WINDOW_LABEL: &str = "main";
const HOME_PATH: &str = "/app";
const TABBING_IDENTIFIER: &str = "kinopio";
const NEW_WINDOW_MENU_ID: &str = "new-window";
const NEW_TAB_MENU_ID: &str = "new-tab";
const RELOAD_MENU_ID: &str = "reload";
const BACK_MENU_ID: &str = "back";
const FORWARD_MENU_ID: &str = "forward";
const WEB_INSPECTOR_MENU_ID: &str = "web-inspector";
// new windows are offset from the current one, so that they don't completely cover it
const NEW_WINDOW_OFFSET: f64 = 28.0;
const UPDATE_CHECK_INTERVAL: std::time::Duration = std::time::Duration::from_secs(60 * 60 * 6);

static TAB_COUNT: AtomicUsize = AtomicUsize::new(0);
static WINDOW_COUNT: AtomicUsize = AtomicUsize::new(0);
// a link that launches the app can arrive before the main window is built
static LAUNCH_URL: Mutex<Option<Url>> = Mutex::new(None);
// links that arrive while the main window is loading its first page replace it, instead of opening a tab
static IS_MAIN_WINDOW_LOADED: AtomicBool = AtomicBool::new(false);

fn is_web_url(url: &Url) -> bool {
  url.scheme() == "http" || url.scheme() == "https"
}

fn host_is_in(url: &Url, hosts: &[&str]) -> bool {
  match url.host_str() {
    Some(host) => hosts.contains(&host),
    None => false,
  }
}

fn is_page_url(url: &Url) -> bool {
  let first_path_segment = url.path_segments().and_then(|mut segments| segments.next());
  match first_path_segment {
    Some(segment) => PAGE_PATHS.contains(&segment),
    None => false,
  }
}

fn is_dev_app_host(url: &Url) -> bool {
  tauri::is_dev() && url.host_str().map_or(false, |host| host.ends_with(DEV_APP_HOST_SUFFIX))
}

fn is_app_url(url: &Url) -> bool {
  is_web_url(url) && (host_is_in(url, &APP_HOSTS) || is_dev_app_host(url)) && !is_page_url(url)
}

// web pages that should be opened in the system browser: other sites, and the website's static pages
fn is_browser_url(url: &Url) -> bool {
  is_web_url(url) && !is_app_url(url) && !host_is_in(url, &IN_APP_HOSTS)
}

// the dev or production website, from tauri.conf.json
fn site_url(app: &AppHandle) -> Url {
  let build = &app.config().build;
  if tauri::is_dev() {
    if let Some(url) = &build.dev_url {
      return url.clone();
    }
  }
  if let Some(FrontendDist::Url(url)) = &build.frontend_dist {
    return url.clone();
  }
  Url::parse("https://kinopio.club").unwrap()
}

// windows open at /app, because / is the about page for new users
fn home_url(app: &AppHandle) -> Url {
  let site = site_url(app);
  match site.join(HOME_PATH) {
    Ok(url) => url,
    Err(_) => site,
  }
}

fn open_in_browser(app: &AppHandle, url: &Url) {
  log::info!("opening in browser {}", url);
  if let Err(error) = app.opener().open_url(url.as_str(), None::<&str>) {
    log::error!("could not open {} in browser {}", url, error);
  }
}

// init.js, with the app hosts and page paths added so that the lists are only defined here
fn init_script() -> String {
  let app_hosts = serde_json::to_string(&APP_HOSTS).unwrap();
  let page_paths = serde_json::to_string(&PAGE_PATHS).unwrap();
  let dev_app_host_suffix = if tauri::is_dev() { serde_json::to_string(DEV_APP_HOST_SUFFIX).unwrap() } else { "null".to_string() };
  format!(
    "window.kinopioDesktopAppHosts = {};\nwindow.kinopioDesktopDevAppHostSuffix = {};\nwindow.kinopioDesktopPagePaths = {};\n{}",
    app_hosts,
    dev_app_host_suffix,
    page_paths,
    include_str!("init.js")
  )
}

// window settings come from tauri.conf.json, windows are created here so that handlers can be attached
fn build_window(
  app: &AppHandle,
  label: &str,
  url: Option<Url>,
  visible: bool,
) -> tauri::Result<WebviewWindow> {
  let mut config = app.config().app.windows[0].clone();
  config.label = label.to_string();
  config.visible = visible;
  let mut window_url = home_url(app);
  if let Some(url) = url {
    window_url = url;
  }
  config.url = WebviewUrl::External(window_url);
  let new_window_app = app.clone();
  let new_window_label = label.to_string();
  let page_load_app = app.clone();
  WebviewWindowBuilder::from_config(app, &config)?
    .tabbing_identifier(TABBING_IDENTIFIER)
    .initialization_script(init_script())
    .on_document_title_changed(|window, title| {
      if let Err(error) = window.set_title(&title) {
        log::error!("could not set window title {}", error);
      }
    })
    // window.open and target=_blank links
    .on_new_window(move |url, _features| {
      if is_app_url(&url) {
        open_tab(&new_window_app, url, new_window_label.clone());
      } else {
        open_in_browser(&new_window_app, &url);
      }
      NewWindowResponse::Deny
    })
    .on_page_load(move |window, payload| {
      let url = payload.url();
      if payload.event() == PageLoadEvent::Finished {
        log::info!("page loaded {} {}", window.label(), url);
        if window.label() == MAIN_WINDOW_LABEL {
          IS_MAIN_WINDOW_LOADED.store(true, Ordering::Relaxed);
        }
        return;
      }
      // fallback for navigations that init.js can't see, like redirects.
      // on_navigation isn't used for this because it also fires for iframes
      if is_browser_url(url) {
        open_in_browser(&page_load_app, url);
        let home = serde_json::to_string(home_url(&page_load_app).as_str()).unwrap();
        let script = format!(
          "if (history.length > 1) {{ history.back() }} else {{ location.replace({}) }}",
          home
        );
        if let Err(error) = window.eval(script) {
          log::error!("could not return to app {}", error);
        }
      }
    })
    .build()
}

#[cfg(target_os = "macos")]
fn attach_as_tab(parent: &WebviewWindow, tab: &WebviewWindow) -> tauri::Result<()> {
  use objc2_app_kit::{NSWindow, NSWindowOrderingMode};
  let parent = parent.ns_window()? as *const NSWindow;
  let tab = tab.ns_window()? as *const NSWindow;
  // must be called on the main thread
  unsafe {
    (*parent).addTabbedWindow_ordered(&*tab, NSWindowOrderingMode::Above);
    (*tab).makeKeyAndOrderFront(None);
  }
  Ok(())
}

// opens url in a new tab of the parent window on macOS, and in a new window on other platforms
#[cfg_attr(not(target_os = "macos"), allow(unused_variables))]
fn open_tab(app: &AppHandle, url: Url, parent_label: String) {
  let app = app.clone();
  // windows can't be built from inside the handler that requested them, so build on another thread
  std::thread::spawn(move || {
    let count = TAB_COUNT.fetch_add(1, Ordering::Relaxed) + 1;
    let label = format!("tab-{}", count);
    // macOS tabs stay hidden until they're attached, so they don't flash as separate windows
    let visible = cfg!(not(target_os = "macos"));
    let window = match build_window(&app, &label, Some(url), visible) {
      Ok(window) => window,
      Err(error) => {
        log::error!("could not open tab {}", error);
        return;
      }
    };
    #[cfg(target_os = "macos")]
    {
      let main_thread_app = app.clone();
      let result = app.run_on_main_thread(move || {
        let mut is_attached = false;
        if let Some(parent) = main_thread_app.get_webview_window(&parent_label) {
          is_attached = attach_as_tab(&parent, &window).is_ok();
        }
        if !is_attached {
          let _ = window.show();
        }
        // also brings the app to the front, for links opened from other apps
        let _ = window.set_focus();
      });
      if let Err(error) = result {
        log::error!("could not attach tab {}", error);
      }
    }
  });
}

fn focused_window(app: &AppHandle) -> Option<WebviewWindow> {
  app
    .webview_windows()
    .into_values()
    .find(|window| window.is_focused().unwrap_or(false))
}

// the url a window is showing, or home if it's on another site, like stripe checkout
fn current_app_url(app: &AppHandle, window: &WebviewWindow) -> Url {
  match window.url() {
    Ok(url) if is_app_url(&url) => url,
    _ => home_url(app),
  }
}

// new tab with the url of the current tab
fn open_tab_from_focused_window(app: &AppHandle) {
  let Some(window) = focused_window(app) else {
    return;
  };
  let url = current_app_url(app, &window);
  open_tab(app, url, window.label().to_string());
}

fn new_window_position(parent: &WebviewWindow) -> Option<LogicalPosition<f64>> {
  if parent.is_fullscreen().ok()? || parent.is_maximized().ok()? {
    return None;
  }
  let scale_factor = parent.scale_factor().ok()?;
  let position = parent.outer_position().ok()?.to_logical::<f64>(scale_factor);
  Some(LogicalPosition::new(position.x + NEW_WINDOW_OFFSET, position.y + NEW_WINDOW_OFFSET))
}

// new window with the url of the current window, or home if all windows are closed or minimized
fn open_window_from_focused_window(app: &AppHandle) {
  let mut url = home_url(app);
  let mut position = None;
  if let Some(parent) = focused_window(app) {
    url = current_app_url(app, &parent);
    position = new_window_position(&parent);
  }
  let app = app.clone();
  // windows can't be built from inside an event handler on Windows, so build on another thread
  std::thread::spawn(move || {
    let count = WINDOW_COUNT.fetch_add(1, Ordering::Relaxed) + 1;
    let label = format!("window-{}", count);
    // hidden until it's positioned, so that it doesn't jump
    let window = match build_window(&app, &label, Some(url), false) {
      Ok(window) => window,
      Err(error) => {
        log::error!("could not open window {}", error);
        return;
      }
    };
    if let Some(position) = position {
      if let Err(error) = window.set_position(position) {
        log::error!("could not position window {}", error);
      }
    }
    if let Err(error) = window.show() {
      log::error!("could not show window {}", error);
    }
    let _ = window.set_focus();
  });
}

// kinopio.club links clicked in other apps, which macOS sends here because of universal links.
// the app isn't focused when they arrive, so they open as a tab of the main window, or of another window if it was closed
#[cfg(target_os = "macos")]
fn open_link(app: &AppHandle, url: Url) {
  log::info!("opening link {}", url);
  if !is_app_url(&url) {
    if is_browser_url(&url) {
      open_in_browser(app, &url);
    }
    return;
  }
  let windows = app.webview_windows();
  // the link launched the app, and setup will open it in the main window
  if windows.is_empty() {
    *LAUNCH_URL.lock().unwrap() = Some(url);
    return;
  }
  // the link launched the app, and the main window is still loading the home page
  if let Some(window) = windows.get(MAIN_WINDOW_LABEL) {
    if !IS_MAIN_WINDOW_LOADED.load(Ordering::Relaxed) {
      if let Err(error) = window.navigate(url) {
        log::error!("could not open link {}", error);
      }
      let _ = window.set_focus();
      return;
    }
  }
  let mut parent_label = MAIN_WINDOW_LABEL.to_string();
  if !windows.contains_key(MAIN_WINDOW_LABEL) {
    if let Some(label) = windows.into_keys().next() {
      parent_label = label;
    }
  }
  open_tab(app, url, parent_label);
}

#[cfg_attr(not(target_os = "macos"), allow(unused_variables))]
fn handle_run_event(app: &AppHandle, event: tauri::RunEvent) {
  #[cfg(target_os = "macos")]
  if let tauri::RunEvent::Opened { urls } = event {
    for url in urls {
      open_link(app, url);
    }
  }
}

// About window with the logo, the default one shows a generic icon
#[cfg(target_os = "macos")]
fn about_menu_item(app: &AppHandle) -> tauri::Result<PredefinedMenuItem<tauri::Wry>> {
  let package_info = app.package_info();
  let metadata = tauri::menu::AboutMetadata {
    name: Some(package_info.name.clone()),
    version: Some(package_info.version.to_string()),
    icon: Some(tauri::include_image!("./about-icon.png")),
    ..Default::default()
  };
  PredefinedMenuItem::about(app, None, Some(metadata))
}

// default menu, plus File → New Window, New Tab, and View → Reload, Back, Forward, Web Inspector
fn build_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
  let menu = Menu::default(app)?;
  let new_window = MenuItem::with_id(app, NEW_WINDOW_MENU_ID, "New Window", true, Some("CmdOrCtrl+N"))?;
  let new_tab = MenuItem::with_id(app, NEW_TAB_MENU_ID, "New Tab", true, Some("CmdOrCtrl+T"))?;
  let reload = MenuItem::with_id(app, RELOAD_MENU_ID, "Reload Page", true, Some("CmdOrCtrl+R"))?;
  let back = MenuItem::with_id(app, BACK_MENU_ID, "Back", true, Some("CmdOrCtrl+["))?;
  let forward = MenuItem::with_id(app, FORWARD_MENU_ID, "Forward", true, Some("CmdOrCtrl+]"))?;
  let web_inspector = MenuItem::with_id(
    app,
    WEB_INSPECTOR_MENU_ID,
    "Toggle Web Inspector",
    true,
    Some("CmdOrCtrl+Alt+I"),
  )?;
  let separator = PredefinedMenuItem::separator(app)?;
  let view_items: [&dyn IsMenuItem<tauri::Wry>; 5] =
    [&reload, &back, &forward, &separator, &web_inspector];
  // on macOS the first menu is the app menu, and its first item is About
  #[cfg(target_os = "macos")]
  if let Some(app_menu) = menu.items()?.first().and_then(|item| item.as_submenu()) {
    app_menu.remove_at(0)?;
    app_menu.insert(&about_menu_item(app)?, 0)?;
  }
  let mut has_view_menu = false;
  for item in menu.items()? {
    let Some(submenu) = item.as_submenu() else {
      continue;
    };
    let text = submenu.text()?;
    if text == "File" {
      submenu.insert_items(&[&new_window, &new_tab], 0)?;
    }
    // the default View menu only exists on macOS, where it has Enter Full Screen
    if text == "View" {
      submenu.insert(&PredefinedMenuItem::separator(app)?, 0)?;
      submenu.insert_items(&view_items, 0)?;
      has_view_menu = true;
    }
  }
  if !has_view_menu {
    menu.append(&Submenu::with_items(app, "View", true, &view_items)?)?;
  }
  Ok(menu)
}

fn eval_in_window(window: &WebviewWindow, script: &str) {
  if let Err(error) = window.eval(script) {
    log::error!("could not run {} {}", script, error);
  }
}

fn handle_menu_event(app: &AppHandle, id: &str) {
  if id == NEW_WINDOW_MENU_ID {
    open_window_from_focused_window(app);
    return;
  }
  if id == NEW_TAB_MENU_ID {
    open_tab_from_focused_window(app);
    return;
  }
  let Some(window) = focused_window(app) else {
    return;
  };
  if id == RELOAD_MENU_ID {
    if let Err(error) = window.reload() {
      log::error!("could not reload {}", error);
    }
  } else if id == BACK_MENU_ID {
    eval_in_window(&window, "history.back()");
  } else if id == FORWARD_MENU_ID {
    eval_in_window(&window, "history.forward()");
  } else if id == WEB_INSPECTOR_MENU_ID {
    if window.is_devtools_open() {
      window.close_devtools();
    } else {
      window.open_devtools();
    }
  }
}

// downloads and installs a new version of the app if there is one, returns true if an update was installed
async fn install_update(app: &AppHandle) -> bool {
  let updater = match app.updater() {
    Ok(updater) => updater,
    Err(error) => {
      log::error!("could not start updater {}", error);
      return false;
    }
  };
  let update = match updater.check().await {
    Ok(Some(update)) => update,
    Ok(None) => return false,
    Err(error) => {
      log::error!("could not check for update {}", error);
      return false;
    }
  };
  if let Err(error) = update.download_and_install(|_, _| {}, || {}).await {
    log::error!("could not install update {}", error);
    return false;
  }
  log::info!("installed update {}", update.version);
  true
}

// silent updates: checks on launch and every few hours, an installed update is used the next time the app is launched
fn start_update_checks(app: &AppHandle) {
  if tauri::is_dev() {
    return;
  }
  let app = app.clone();
  std::thread::spawn(move || loop {
    let is_updated = tauri::async_runtime::block_on(install_update(&app));
    if is_updated {
      break;
    }
    std::thread::sleep(UPDATE_CHECK_INTERVAL);
  });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(
      tauri_plugin_opener::Builder::new()
        // link clicks are handled by init.js instead
        .open_js_links_on_click(false)
        .build(),
    )
    .plugin(tauri_plugin_updater::Builder::new().build())
    .menu(build_menu)
    .on_menu_event(|app, event| handle_menu_event(app, event.id().as_ref()))
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      let launch_url = LAUNCH_URL.lock().unwrap().take();
      build_window(app.handle(), MAIN_WINDOW_LABEL, launch_url, true)?;
      start_update_checks(app.handle());
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(handle_run_event);
}
