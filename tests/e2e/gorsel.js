"use strict";

// FAZ15 — Görsel regresyon: kritik ekranlar Playwright ile görüntülenir.
//1) PNG geçerli ve anlamlı boyutta,2) aynı ekran art arda iki yakalama
// bayt bayt eşit (kararlı render),3) ekranlar birbirinden farklı
// (boş/yanlış ekran yakalanmadı),4) konsol hatası yok.
// Taban görüntü OS/font bağımlılığı yüzünden repo'ya sabitlenmez —
// karşılaştırma oturum içi yapılır.

const crypto = require("node:crypto");
const { openGame, report } = require("./harness");

const MIN_BYTES = 4000;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

function sha(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

(async () => {
  const { browser, page, errors } = await openGame();
  // Hareket azaltma + duraklatılmış oyun: kareler arası fark yalnız
  // içerik değişikliğinden gelmeli (animasyon/transisyon değil).
  await page.emulateMedia({ reducedMotion: "reduce" });
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  const captures = [];

  async function capture(label) {
    await page.evaluate(() => {
      if (window.state) state.paused = true;
      document.querySelector("#toast")?.classList.remove("show");
    });
    // Panel açılış animasyonu (sidePanelIn,260ms) bitmeden çekilen kare
    // kararsız olur — kararlı render ölçümü animasyonu bekler.
    await page.waitForTimeout(360);
    const first = await page.screenshot();
    await page.waitForTimeout(60);
    const second = await page.screenshot();
    captures.push({ label, first, second });
    return { first, second };
  }

  // 1) Kurulum ekranı
  await capture("kurulum");
  // 2) Oyun — Yönetim
  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);
  await capture("yonetim");
  // 3) Kayıtlar grubu: gösterge paneli + kronik + uyarılar + başarımlar
  //    artık birlikte görünür (Madde3).
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="kayitlar"]').click(),
  );
  await capture("panel");
  // 4) Ekonomi grubu — ekranlar birbirinden farklı olmalı
  await page.evaluate(() =>
    document.querySelector('.side-tab[data-tab="ekonomi"]').click(),
  );
  await capture("ekonomi");
  // 5) Profil diyaloğu
  await page.click("#profile-button");
  await page.waitForTimeout(80);
  await capture("profil");
  await page.click("#profile-done");

  for (const { label, first, second } of captures) {
    const valid =
      first.length >= MIN_BYTES &&
      first.subarray(0, 4).equals(PNG_MAGIC) &&
      second.length >= MIN_BYTES;
    add(`Görsel ${label}: geçerli PNG`, valid, `${first.length} bayt`);
    add(
      `Görsel ${label}: art arda yakalama eşit (kararlı render)`,
      sha(first) === sha(second),
      `${sha(first).slice(0, 12)} vs ${sha(second).slice(0, 12)}`,
    );
  }

  // Ekranlar birbirinden farklı olmalı (yanlış/boş ekran yok)
  // Masaüstünde tüm grup panelleri açık olduğundan sekme değişimleri
  // görsel farklılık YARATMAZ — yalnız gerçekten farklı ekranlar karşılaştırılır.
  const distinctPairs = [
    ["kurulum", "yonetim"],
    ["yonetim", "profil"],
  ];
  for (const [a, b] of distinctPairs) {
    const shotA = captures.find((c) => c.label === a);
    const shotB = captures.find((c) => c.label === b);
    add(
      `Görsel ${a} ≠ ${b}`,
      sha(shotA.first) !== sha(shotB.first),
      "aynı kare",
    );
  }

  add(
    "Görsel turda konsol hatası yok",
    errors.length === 0,
    errors.join(" | "),
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("Görsel doğrulama çöktü:", error);
  process.exit(1);
});
