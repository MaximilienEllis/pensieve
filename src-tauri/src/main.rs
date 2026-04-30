// Prevents an extra console window from appearing on Windows release builds.
// Harmless on macOS.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    pensieve_lib::run()
}
