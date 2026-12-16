fn main() {
    // tauri-build embeds icons/icon.ico in the exe (the taskbar and window
    // icon) but only asks cargo to rerun for config changes. `npm run icons`
    // rewrites icons/ from brand/, so rebuild when it does.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
