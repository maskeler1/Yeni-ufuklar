// NOVA'nın Tauri kabuğu. Oyunun kendisi web dosyalarıdır (index.html, src/);
// burası yalnız onları bir pencerede açar. Kayıtlar web görünümünün
// kendi deposunda (localStorage) tutulur.
//
// Açılış duman testi (Ö56): NOVA_SMOKE ortam değişkeniyle başlatılınca sayfa
// yüklendikten sonra kurulum ekranı beklenir; görünürse "NOVA_SMOKE_OK"
// yazılır ve çıkış kodu 0, görünmezse ya da sayfada hata olursa
// "NOVA_SMOKE_FAIL" ve 1; 90 saniyede sonuç gelmezse 2. Değişken yoksa
// hiçbir şey eklenmez; oyun kodu Tauri için değişmez (kural 6).
// Ayrıntı: docs/TAURI.md.

use tauri::plugin::{Builder as PluginBuilder, TauriPlugin};
use tauri::webview::PageLoadEvent;
use tauri::{Manager, Runtime};

// Sonuç web görünümünden bu adrese gidilerek bildirilir; gezinme durdurulur,
// adres hiçbir zaman açılmaz (.invalid alan adı çözülmez).
const SMOKE_HOST: &str = "nova-smoke.invalid";
const SMOKE_SCRIPT: &str = r#"(function () {
  if (window.__novaSmoke) return;
  window.__novaSmoke = true;
  var errors = [];
  window.addEventListener("error", function (e) { errors.push(String(e.message || e)); });
  var started = Date.now();
  function report(ok, why) {
    location.href = "https://nova-smoke.invalid/" + (ok ? "ok" : "fail") + "?why=" + encodeURIComponent(why || "");
  }
  (function check() {
    var setup = document.getElementById("setup-dialog");
    var ready = setup && setup.open && document.querySelector(".country-option") &&
      document.getElementById("start-button") && window.YeniUfuklarData && window.YeniUfuklarData.i18n;
    if (ready) return report(errors.length === 0, errors.join(" | "));
    if (Date.now() - started > 30000) return report(false, "kurulum ekrani gorunmedi; " + document.readyState + "; " + errors.join(" | "));
    setTimeout(check, 250);
  })();
})();"#;

fn smoke_plugin<R: Runtime>() -> TauriPlugin<R> {
    std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_secs(90));
        println!("NOVA_SMOKE_FAIL zaman asimi");
        std::process::exit(2);
    });
    PluginBuilder::new("nova-smoke")
        .on_page_load(|webview, payload| {
            if matches!(payload.event(), PageLoadEvent::Finished) {
                let _ = webview.eval(SMOKE_SCRIPT);
            }
        })
        .on_navigation(|webview, url| {
            if url.host_str() != Some(SMOKE_HOST) {
                return true;
            }
            let ok = url.path() == "/ok";
            let why: String = url
                .query_pairs()
                .find(|(key, _)| key == "why")
                .map(|(_, value)| value.into_owned())
                .unwrap_or_default();
            if ok {
                println!("NOVA_SMOKE_OK");
            } else {
                println!("NOVA_SMOKE_FAIL {why}");
            }
            webview.app_handle().exit(if ok { 0 } else { 1 });
            false
        })
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    if std::env::var_os("NOVA_SMOKE").is_some() {
        builder = builder.plugin(smoke_plugin());
    }
    builder
        .run(tauri::generate_context!())
        .expect("NOVA başlatılamadı");
}
