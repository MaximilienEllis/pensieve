// Pensieve runs entirely in the webview — no Rust-side logic yet.
// If you ever want native features (system tray, global hotkey for capture,
// file system access for backups), this is where you'd add tauri::command
// handlers and register them in run().

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
