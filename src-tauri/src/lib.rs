//! Tauri shell for the GitHub Projects v2 Kanban client.
//!
//! The only native code is token storage: the GitHub personal access token is
//! kept in the OS credential store (Windows Credential Manager, macOS Keychain,
//! Secret Service on Linux), never in web storage.

use keyring::Entry;

const KEYRING_SERVICE: &str = "dev.initiateit.ghkanban";
const KEYRING_USER: &str = "github-pat";

fn entry() -> Result<Entry, String> {
    Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|e| e.to_string())
}

#[tauri::command]
fn get_token() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn set_token(token: String) -> Result<(), String> {
    let token = token.trim();
    if token.is_empty() {
        return Err("Token is empty".into());
    }
    entry()?.set_password(token).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_token() -> Result<(), String> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![get_token, set_token, delete_token])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
