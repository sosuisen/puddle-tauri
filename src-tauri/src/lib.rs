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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            move_window,
            set_window_rect,
            get_screen_size,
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
