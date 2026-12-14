//! Tauri shell for Itera, a GitHub Projects v2 Kanban client.
//!
//! The only native code is token storage: the GitHub personal access token is
//! kept in the OS credential store (Windows Credential Manager, macOS Keychain,
//! Secret Service on Linux), never in web storage.

use keyring::Entry;

/// The app identifier (tauri.conf.json), also the credential store service name.
const IDENTIFIER: &str = "dev.initiateit.itera";
/// The identifier from when the app was called Kanban. The token and the
/// webview's data are moved from it once.
const OLD_IDENTIFIER: &str = "dev.initiateit.ghkanban";
const KEYRING_USER: &str = "github-pat";

fn entry_for(service: &str) -> Result<Entry, String> {
    Entry::new(service, KEYRING_USER).map_err(|e| e.to_string())
}

fn entry() -> Result<Entry, String> {
    entry_for(IDENTIFIER)
}

#[tauri::command]
fn get_token() -> Result<Option<String>, String> {
    match entry()?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => migrate_old_token(),
        Err(e) => Err(e.to_string()),
    }
}

/// A token saved under the old name moves to the new one.
fn migrate_old_token() -> Result<Option<String>, String> {
    let old = entry_for(OLD_IDENTIFIER)?;
    match old.get_password() {
        Ok(token) => {
            entry()?.set_password(&token).map_err(|e| e.to_string())?;
            let _ = old.delete_credential();
            Ok(Some(token))
        }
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
    // Signing out removes a token still under the old name too.
    for service in [IDENTIFIER, OLD_IDENTIFIER] {
        match entry_for(service)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => {}
            Err(e) => return Err(e.to_string()),
        }
    }
    Ok(())
}

/// The webview keeps its data (localStorage: preferences, theme, last project)
/// in a folder named after the identifier. Rename the old one before the
/// webview opens it. If the old app is still running the folder is locked:
/// leave it, and this runs again next launch.
#[cfg(windows)]
fn migrate_webview_data() {
    let Some(base) = std::env::var_os("LOCALAPPDATA").map(std::path::PathBuf::from) else {
        return;
    };
    let (old, new) = (base.join(OLD_IDENTIFIER), base.join(IDENTIFIER));
    if old.is_dir() && !new.exists() {
        let _ = std::fs::rename(old, new);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    migrate_webview_data();

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![get_token, set_token, delete_token])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
