// App updates. The app silently checks on launch and every few hours, and Check for Updates in the menu
// does the same check but shows its progress in the window (see updateStatus in init.js).
// An installed update is used the next time the app is launched

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_updater::UpdaterExt;

const CHECK_INTERVAL: Duration = Duration::from_secs(60 * 60 * 6);
// how long messages that don't need an action are shown
const TEMPORARY_STATUS_DURATION: Duration = Duration::from_secs(6);

// only one check runs at a time
static IS_CHECKING: AtomicBool = AtomicBool::new(false);
// silent checks become visible if Check for Updates is chosen while they're running
static IS_STATUS_VISIBLE: AtomicBool = AtomicBool::new(false);
static INSTALLED_VERSION: Mutex<Option<String>> = Mutex::new(None);
static STATUS: Mutex<Option<Status>> = Mutex::new(None);

#[derive(Clone)]
struct Status {
  message: String,
  percent: Option<u64>,
  is_temporary: bool,
  created_at: Instant,
}

impl Status {
  fn new(message: String) -> Self {
    Self { message, percent: None, is_temporary: false, created_at: Instant::now() }
  }

  fn temporary(message: String) -> Self {
    Self { is_temporary: true, ..Self::new(message) }
  }

  fn progress(message: String, percent: Option<u64>) -> Self {
    Self { percent, ..Self::new(message) }
  }

  fn ready(version: &str) -> Self {
    Self::new(format!("Kinopio {} is ready. Quit and reopen the app to use it", version))
  }
}

fn show_status_in_window(window: &WebviewWindow, status: &Status) {
  let duration = if status.is_temporary { Some(TEMPORARY_STATUS_DURATION.as_millis() as u64) } else { None };
  let json = serde_json::json!({
    "message": status.message,
    "percent": status.percent,
    "duration": duration,
  });
  let script = format!("window.kinopioDesktopUpdateStatus?.({})", json);
  if let Err(error) = window.eval(script) {
    log::error!("could not show update status {}", error);
  }
}

fn show_status(app: &AppHandle, status: Status) {
  if !IS_STATUS_VISIBLE.load(Ordering::Relaxed) {
    return;
  }
  *STATUS.lock().unwrap() = Some(status.clone());
  for window in app.webview_windows().values() {
    show_status_in_window(window, &status);
  }
}

// shows the current status in windows that are opened or reloaded during an update
pub fn restore_status(window: &WebviewWindow) {
  let Some(status) = STATUS.lock().unwrap().clone() else {
    return;
  };
  if status.is_temporary && status.created_at.elapsed() > TEMPORARY_STATUS_DURATION {
    return;
  }
  show_status_in_window(window, &status);
}

async fn check_and_install(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
  show_status(app, Status::new("Checking for updates…".to_string()));
  let Some(update) = app.updater()?.check().await? else {
    let version = &app.package_info().version;
    show_status(app, Status::temporary(format!("Kinopio {} is the latest version", version)));
    return Ok(());
  };
  let version = update.version.clone();
  // the dev app isn't in an app bundle that can be replaced
  if tauri::is_dev() {
    let message = format!("Kinopio {} is available, but the dev app can't be updated", version);
    show_status(app, Status::temporary(message));
    return Ok(());
  }
  let downloading = format!("Downloading Kinopio {}…", version);
  show_status(app, Status::progress(downloading.clone(), None));
  let mut downloaded = 0;
  let mut prev_percent = None;
  let on_chunk = |chunk_length: usize, total: Option<u64>| {
    downloaded += chunk_length as u64;
    let percent = total.filter(|total| *total > 0).map(|total| (downloaded * 100 / total).min(100));
    // there are many chunks per percent
    if percent != prev_percent {
      prev_percent = percent;
      show_status(app, Status::progress(downloading.clone(), percent));
    }
  };
  // on Windows, installing closes the app and reopens it
  let on_downloaded = || show_status(app, Status::new(format!("Installing Kinopio {}…", version)));
  update.download_and_install(on_chunk, on_downloaded).await?;
  log::info!("installed update {}", version);
  *INSTALLED_VERSION.lock().unwrap() = Some(version.clone());
  show_status(app, Status::ready(&version));
  Ok(())
}

fn run_check(app: &AppHandle) {
  // the running app still has the old version, so checking again would install the same update again
  let installed_version = INSTALLED_VERSION.lock().unwrap().clone();
  if let Some(version) = installed_version {
    show_status(app, Status::ready(&version));
    return;
  }
  if IS_CHECKING.swap(true, Ordering::SeqCst) {
    // show where the running check is, its next update will replace this
    show_status(app, Status::new("Checking for updates…".to_string()));
    return;
  }
  if let Err(error) = tauri::async_runtime::block_on(check_and_install(app)) {
    log::error!("could not update {}", error);
    show_status(app, Status::temporary("Could not update Kinopio, try again later".to_string()));
  }
  IS_STATUS_VISIBLE.store(false, Ordering::Relaxed);
  IS_CHECKING.store(false, Ordering::SeqCst);
}

// Check for Updates menu item
pub fn check_from_menu(app: &AppHandle) {
  let app = app.clone();
  IS_STATUS_VISIBLE.store(true, Ordering::Relaxed);
  std::thread::spawn(move || run_check(&app));
}

pub fn start_silent_checks(app: &AppHandle) {
  if tauri::is_dev() {
    return;
  }
  let app = app.clone();
  std::thread::spawn(move || loop {
    run_check(&app);
    if INSTALLED_VERSION.lock().unwrap().is_some() {
      break;
    }
    std::thread::sleep(CHECK_INTERVAL);
  });
}
