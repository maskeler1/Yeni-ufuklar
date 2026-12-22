// NOVA'nın Tauri kabuğu. Oyunun kendisi web dosyalarıdır (index.html, src/);
// burası yalnız onları bir pencerede açar. Kayıtlar web görünümünün
// kendi deposunda (localStorage) tutulur.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("NOVA başlatılamadı");
}
