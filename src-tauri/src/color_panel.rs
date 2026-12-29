// On macOS, <input type="color"> opens a small popover with a grid of colors, because that's what WebKit does
// in apps and in Safari. There's no setting for it, so this replaces the WebKit method that shows the popover
// with one that opens the full system color panel.
// WebKit already listens to the panel (it's what "Show Colors…" in the popover opens),
// so picked colors are sent to the input like before

use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{class, msg_send, sel};
use objc2_foundation::{NSPoint, NSRect};

const PANEL_MARGIN: f64 = 8.0;

// beside the input with their tops aligned, and kept on screen. macOS screen coordinates start at the bottom left
fn panel_origin(input: NSRect, panel: NSRect, screen: NSRect) -> NSPoint {
  let screen_right = screen.origin.x + screen.size.width;
  let mut x = input.origin.x + input.size.width + PANEL_MARGIN;
  if x + panel.size.width > screen_right {
    x = input.origin.x - PANEL_MARGIN - panel.size.width;
  }
  let y = input.origin.y + input.size.height - panel.size.height;
  NSPoint::new(x.max(screen.origin.x), y.max(screen.origin.y))
}

// the color well is an invisible view that WebKit places over the input
unsafe fn move_panel_to_input(panel: *mut AnyObject, color_well: &AnyObject) {
  unsafe {
    let window: *mut AnyObject = msg_send![color_well, window];
    if window.is_null() {
      return;
    }
    let screen: *mut AnyObject = msg_send![window, screen];
    if screen.is_null() {
      return;
    }
    let bounds: NSRect = msg_send![color_well, bounds];
    let input_in_window: NSRect =
      msg_send![color_well, convertRect: bounds, toView: std::ptr::null::<AnyObject>()];
    let input: NSRect = msg_send![window, convertRectToScreen: input_in_window];
    let panel_frame: NSRect = msg_send![panel, frame];
    let screen_frame: NSRect = msg_send![screen, visibleFrame];
    let origin = panel_origin(input, panel_frame, screen_frame);
    let _: () = msg_send![panel, setFrameOrigin: origin];
  }
}

extern "C-unwind" fn show_color_panel(color_well: &AnyObject, _selector: Sel) {
  unsafe {
    // connects the panel to this input, and disconnects it from the previous one
    let _: () = msg_send![color_well, activate: true];
    let panel: *mut AnyObject = msg_send![class!(NSColorPanel), sharedColorPanel];
    move_panel_to_input(panel, color_well);
    let _: () = msg_send![panel, orderFront: std::ptr::null::<AnyObject>()];
  }
}

// these are private WebKit names, if a macOS update changes them then inputs go back to opening the popover
pub fn use_for_color_inputs() {
  let method = AnyClass::get(c"WKPopoverColorWell")
    .and_then(|color_well| color_well.instance_method(sel!(_showPopover)));
  let Some(method) = method else {
    log::warn!("could not find the webkit color popover to replace");
    return;
  };
  unsafe {
    let implementation = std::mem::transmute::<extern "C-unwind" fn(&AnyObject, Sel), Imp>(show_color_panel);
    method.set_implementation(implementation);
  }
}
