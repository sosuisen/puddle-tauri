use tauri::Manager;
use tauri::Emitter;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;

#[tauri::command]
fn move_window(window: tauri::Window, x: f64, y: f64) -> Result<(), String> {
    window
        .set_position(tauri::Position::Logical(tauri::LogicalPosition::new(x, y)))
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_window_rect(window: tauri::Window, x: f64, y: f64, width: f64, height: f64) -> Result<(), String> {
    window
        .set_position(tauri::Position::Logical(tauri::LogicalPosition::new(x, y)))
        .map_err(|e| e.to_string())?;
    window
        .set_size(tauri::Size::Logical(tauri::LogicalSize::new(width, height)))
        .map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct ScreenSize {
    width: f64,
    height: f64,
}

#[tauri::command]
fn get_screen_size(window: tauri::Window) -> Result<ScreenSize, String> {
    let monitor = window.current_monitor()
        .map_err(|e| e.to_string())?
        .ok_or("No monitor found")?;
    let size = monitor.size();
    let scale = monitor.scale_factor();
    Ok(ScreenSize {
        width: size.width as f64 / scale,
        height: size.height as f64 / scale,
    })
}

#[derive(serde::Serialize)]
struct ScreenColor {
    brightness: f64,
    top: f64,
    right: f64,
    bottom: f64,
    left: f64,
}

#[cfg(windows)]
fn get_pixel_brightness(hdc: windows::Win32::Graphics::Gdi::HDC, x: i32, y: i32) -> f64 {
    use windows::Win32::Graphics::Gdi::GetPixel;
    use windows::Win32::Foundation::COLORREF;
    let color = unsafe { GetPixel(hdc, x, y) };
    if color == COLORREF(0xFFFFFFFF) {
        return 128.0; // CLR_INVALID fallback
    }
    let val = color.0;
    let r = (val & 0xFF) as f64;
    let g = ((val >> 8) & 0xFF) as f64;
    let b = ((val >> 16) & 0xFF) as f64;
    0.299 * r + 0.587 * g + 0.114 * b
}

#[tauri::command]
fn get_screen_color(window: tauri::Window, x: f64, y: f64) -> Result<ScreenColor, String> {
    #[cfg(windows)]
    {
        use windows::Win32::Graphics::Gdi::{GetDC, ReleaseDC};
        use windows::Win32::Foundation::HWND;

        let scale = window.scale_factor().map_err(|e| e.to_string())?;
        let px = (x * scale) as i32 + 60;
        let py = (y * scale) as i32 + 60;
        let offset = (30.0 * scale) as i32;

        let hdc = unsafe { GetDC(HWND::default()) };
        let top = get_pixel_brightness(hdc, px, py - offset);
        let right = get_pixel_brightness(hdc, px + offset, py);
        let bottom = get_pixel_brightness(hdc, px, py + offset);
        let left = get_pixel_brightness(hdc, px - offset, py);
        unsafe { ReleaseDC(HWND::default(), hdc); }

        let brightness = (top + right + bottom + left) / 4.0;
        Ok(ScreenColor { brightness, top, right, bottom, left })
    }
    #[cfg(not(windows))]
    {
        Ok(ScreenColor { brightness: 200.0, top: 200.0, right: 200.0, bottom: 200.0, left: 200.0 })
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            move_window,
            set_window_rect,
            get_screen_size,
            get_screen_color,
        ])
        .setup(|app| {
            let quit = MenuItem::with_id(app, "quit", "終了", true, None::<&str>)?;
            let reset = MenuItem::with_id(app, "reset", "感情リセット", true, None::<&str>)?;
            let speed_up = MenuItem::with_id(app, "speed-up", "速度 ↑", true, None::<&str>)?;
            let speed_down = MenuItem::with_id(app, "speed-down", "速度 ↓", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&reset, &speed_up, &speed_down, &quit])?;

            // Remove window shadow on Windows
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.set_shadow(false);
            }

            TrayIconBuilder::new()
                .menu(&menu)
                .on_menu_event(move |app, event| {
                    match event.id.as_ref() {
                        "quit" => {
                            app.exit(0);
                        }
                        "reset" | "speed-up" | "speed-down" => {
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.emit("tray-action", event.id.as_ref());
                            }
                        }
                        _ => {}
                    }
                })
                .build(app)?;

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
