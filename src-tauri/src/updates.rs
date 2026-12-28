// App updates. The app silently checks on launch and every few hours, and Check for Updates in the menu
// does the same check but sends its progress to the website, which shows it as a notification.
// An installed update is used the next time the app is launched

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_updater::UpdaterExt;

const CHECK_INTERVAL: Duration = Duration::from_secs(60 * 60 * 6);
// a window that was opened to show the result of a check still needs it once its page has loaded
const RESULT_RESTORE_DURATION: Duration = Duration::from_secs(5);

// only one check runs at a time
static IS_CHECKING: AtomicBool = AtomicBool::new(false);
// silent checks become visible if Check for Updates is chosen while they're running
static IS_STATUS_VISIBLE: AtomicBool = AtomicBool::new(false);
static INSTALLED_VERSION: Mutex<Option<String>> = Mutex::new(None);
static STATUS: Mutex<Option<(Status, Instant)>> = Mutex::new(None);

// sent to the website, which decides how each state looks and what it says
#[derive(Clone, serde::Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
enum Status {
  Checking,
  Latest { version: String },
  Downloading { version: String, percent: Option<u64> },
  Installing { version: String },
  Ready { version: String },
  // the dev app isn't in an app bundle that can be replaced
  UnavailableInDev { version: String },
  Error,
}

impl Status {
  // states that end a check without an update. Windows opened later don't need to see them
  fn is_result_without_update(&self) -> bool {
    matches!(self, Self::Latest { .. } | Self::UnavailableInDev { .. } | Self::Error)
  }
}

fn show_status_in_window(window: &WebviewWindow, status: &Status) {
  let message = serde_json::json!({ "name": "desktopUpdateStatus", "value": status });
  let script = format!("window.postMessage({}, window.location.origin)", message);
  if let Err(error) = window.eval(script) {
    log::error!("could not show update status {}", error);
  }
}

fn show_status(app: &AppHandle, status: Status) {
  if !IS_STATUS_VISIBLE.load(Ordering::Relaxed) {
    return;
  }
  *STATUS.lock().unwrap() = Some((status.clone(), Instant::now()));
  for window in app.webview_windows().values() {
    show_status_in_window(window, &status);
  }
}

// shows the current status in windows that are opened or reloaded during an update
pub fn restore_status(window: &WebviewWindow) {
  let Some((status, created_at)) = STATUS.lock().unwrap().clone() else {
    return;
  };
  if status.is_result_without_update() && created_at.elapsed() > RESULT_RESTORE_DURATION {
    return;
  }
  show_status_in_window(window, &status);
}

async fn check_and_install(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
  show_status(app, Status::Checking);
  let Some(update) = app.updater()?.check().await? else {
    show_status(app, Status::Latest { version: app.package_info().version.to_string() });
    return Ok(());
  };
  let version = update.version.clone();
  if tauri::is_dev() {
    show_status(app, Status::UnavailableInDev { version });
    return Ok(());
  }
  show_status(app, Status::Downloading { version: version.clone(), percent: None });
  let mut downloaded = 0;
  let mut prev_percent = None;
  let on_chunk = |chunk_length: usize, total: Option<u64>| {
    downloaded += chunk_length as u64;
    let percent = total.filter(|total| *total > 0).map(|total| (downloaded * 100 / total).min(100));
    // there are many chunks per percent
    if percent != prev_percent {
      prev_percent = percent;
      show_status(app, Status::Downloading { version: version.clone(), percent });
    }
  };
  // on Windows, installing closes the app and reopens it
  let on_downloaded = || show_status(app, Status::Installing { version: version.clone() });
  update.download_and_install(on_chunk, on_downloaded).await?;
  log::info!("installed update {}", version);
  *INSTALLED_VERSION.lock().unwrap() = Some(version.clone());
  show_status(app, Status::Ready { version });
  Ok(())
}

fn run_check(app: &AppHandle) {
  // the running app still has the old version, so checking again would install the same update again
  let installed_version = INSTALLED_VERSION.lock().unwrap().clone();
  if let Some(version) = installed_version {
    show_status(app, Status::Ready { version });
    return;
  }
  if IS_CHECKING.swap(true, Ordering::SeqCst) {
    // show where the running check is, its next update will replace this
    show_status(app, Status::Checking);
    return;
  }
  if let Err(error) = tauri::async_runtime::block_on(check_and_install(app)) {
    log::error!("could not update {}", error);
    show_status(app, Status::Error);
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
