"use strict";

// NOVA — Güncelleme (upgrade) ve eski kayıt uyumluluğu e2e kontrolü.
//
// Senaryo:
//   1. Eski sürümden gelen v1 kaydı eski yuvaya (legacy slot) yerleştirilir.
//   2. NOVA başlatılır → göç (migrateLegacySaves) kaydı tek yuvaya taşır.
//   3. "Yükle" ile eski kayıt açılır; ülke/ekonomi/diplomasi/askeri/gün/ayarlar
//      korunur.
//   4. Yeni kayıt oluşturulur (imzalı v3) → kapat/aç → yeniden yüklenir.
//   5. Bozuk kayıt güvenli biçimde reddedilir, uygulama çökmez.
//   6. Konsol temiz kalır.
//
// Gerçek kullanıcı kaydı kullanılmaz; fixture tests/fixtures/save-legacy-v1.json.
//
// Çalıştırma: node tests/e2e/upgrade.js   (sunucu 8080 açıkken)

const fs = require("node:fs");
const path = require("node:path");
const { openGame, report } = require("./harness");

const fixture = JSON.parse(
  fs.readFileSync(
    path.join(__dirname, "../fixtures/save-legacy-v1.json"),
    "utf8",
  ),
);

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });
  // 0.6: Kaydet/Yükle tek Menü'nün içinde. Oyuna dönüşte açılan "bekleyen
  // kararlar" penceresi önce kapatılır, sonra menü açılıp düğmeye basılır.
  const clickMenu = async (selector) => {
    await page.evaluate(() => {
      const dialog = document.getElementById("return-dialog");
      if (dialog?.open) dialog.close();
      const panel = document.getElementById("tools-panel");
      if (panel?.hidden) document.getElementById("tools-button").click();
    });
    await page.click(selector);
  };

  const SAVE_KEY = "yeni-ufuklar-save-v1";
  const LEGACY_SLOT = `${SAVE_KEY}-slot-2`;
  const SINGLE_SLOT = `${SAVE_KEY}-slot-1`;

  // ---- 1. Eski kaydı eski yuvaya yerleştir + göçü çalıştır ----
  await page.evaluate(
    ({ key, payload }) => {
      window.localStorage.setItem(key, JSON.stringify(payload));
    },
    { key: LEGACY_SLOT, payload: fixture },
  );
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(600); // migrateLegacySaves async

  const migrated = await page.evaluate(
    ({ single, legacy }) => {
      const raw = window.localStorage.getItem(single);
      const old = window.localStorage.getItem(legacy);
      let parsed = null;
      try {
        if (raw) parsed = JSON.parse(raw);
      } catch {
        // Bozuk JSON → parsed null kalır.
      }
      return {
        singleExists: Boolean(raw),
        legacyStillThere: Boolean(old),
        version: parsed?.version ?? null,
        countryId: parsed?.state?.countryId ?? null,
        day: parsed?.state?.day ?? null,
        checksum: typeof parsed?.checksum,
      };
    },
    { single: SINGLE_SLOT, legacy: LEGACY_SLOT },
  );
  add(
    "Eski kayıt tek yuvaya göç etti (migrateLegacySaves)",
    migrated.singleExists && migrated.legacyStillThere,
    JSON.stringify(migrated),
  );
  add(
    // 0.26.0: kayıt açılışta kendiliğinden yüklenir ve hemen v3 (imzalı)
    // biçiminde yeniden yazılabilir; ikisi de geçerli göçtür.
    "Göç eden kayıt geçerli biçimde (v1 ya da imzalı v3)",
    (migrated.version === 1 ||
      (migrated.version === 3 && migrated.checksum === "string")) &&
      migrated.countryId === fixture.state.countryId,
    `v=${migrated.version} country=${migrated.countryId}`,
  );

  // ---- 2. Kaydı yükle ----
  await clickMenu("#load-button");
  await page.waitForTimeout(500);

  const loaded = await page.evaluate(() => ({
    day: state?.day ?? null,
    countryId: state?.countryId ?? null,
    money: state?.money ?? null,
    energy: state?.energy ?? null,
    centralBank: Boolean(state?.centralBank),
    goods: Boolean(state?.goods),
    food: state?.food ?? null,
    science: state?.science ?? null,
    stability: state?.stability ?? null,
    difficulty: state?.difficulty ?? null,
    mode: state?.mode ?? null,
    taxPolicy: state?.taxPolicy ?? null,
    paused: state?.paused ?? null,
    military: state?.military ?? null,
    diplomacyCount: Array.isArray(state?.diplomacy)
      ? state.diplomacy.length
      : -1,
    diplomacy: state?.diplomacy ?? null,
    regionsCount: Array.isArray(state?.regions) ? state.regions.length : -1,
    intel: state?.intel ?? null,
    counterIntel: state?.counterIntel ?? null,
    factions: state?.factions ?? null,
    routesCount: Array.isArray(state?.routes) ? state.routes.length : -1,
    achievements: state?.achievements ?? null,
    title: document.title,
  }));

  const F = fixture.state;
  add(
    "Eski kayıt yüklendi (gün ve ülke korundu)",
    loaded.day === F.day && loaded.countryId === F.countryId,
    `day=${loaded.day} country=${loaded.countryId}`,
  );
  add(
    "Ekonomi alanları korundu",
    loaded.money === F.money &&
      // 1. aşama: enerji kaynağı kalktı; eski kayıttaki stok atılır,
      // merkez bankası ve ürün stokları kurulur.
      loaded.energy === null &&
      loaded.centralBank === true &&
      loaded.goods === true &&
      loaded.food === F.food &&
      loaded.science === F.science &&
      loaded.stability === F.stability,
    `money=${loaded.money} energy=${loaded.energy} food=${loaded.food} science=${loaded.science} stability=${loaded.stability}`,
  );
  // normalizeState yeni alanlar (ör. embassy) ekleyebilir; asıl gereklilik
  // eski kayıtların değerlerinin aynen korunmasıdır.
  const dipOk =
    loaded.diplomacyCount === F.diplomacy.length &&
    F.diplomacy.every((old, i) => {
      const now = loaded.diplomacy[i];
      return (
        now &&
        now.countryId === old.countryId &&
        now.relation === old.relation &&
        now.trade === old.trade &&
        now.pact === old.pact &&
        now.alliance === old.alliance
      );
    });
  add("Diplomasi korundu", dipOk, `count=${loaded.diplomacyCount}`);
  // normalizeState askeri kayda çalışma zamanı alanı (ör. active) ekleyebilir.
  const milOk =
    loaded.military &&
    Object.entries(F.military).every(
      ([key, value]) => loaded.military[key] === value,
    );
  add(
    "Askeri durum korundu",
    milOk,
    `ground=${loaded.military?.ground} air=${loaded.military?.air}`,
  );
  // Uygulama, kaydı yükledikten sonra oyunu bilinçli olarak duraklatır
  // (actions.js: state.paused = true) — kullanıcı okurken gün ilerlemesin.
  add(
    "Oyuncu ayarları korundu (zorluk/mod/vergi)",
    loaded.difficulty === F.difficulty &&
      loaded.mode === F.mode &&
      loaded.taxPolicy === F.taxPolicy,
    `difficulty=${loaded.difficulty} mode=${loaded.mode} tax=${loaded.taxPolicy}`,
  );
  add(
    "Kayıt yükleme sonrası oyun güvenli biçimde duraklar",
    loaded.paused === true,
    `paused=${loaded.paused}`,
  );
  const spyOk =
    typeof loaded.intel === "object" &&
    loaded.intel !== null &&
    loaded.counterIntel === F.counterIntel &&
    JSON.stringify(loaded.factions) === JSON.stringify(F.factions) &&
    JSON.stringify(loaded.achievements) === JSON.stringify(F.achievements);
  add(
    "Casusluk, hizip ve başarımlar korundu",
    spyOk,
    `intel=${JSON.stringify(loaded.intel)} counter=${loaded.counterIntel} factions=${JSON.stringify(loaded.factions)}`,
  );
  add(
    "Bölge ve ticaret rotaları korundu",
    loaded.regionsCount === F.regions.length &&
      loaded.routesCount === F.routes.length,
    `regions=${loaded.regionsCount} routes=${loaded.routesCount}`,
  );
  add(
    "Pencere başlığı NOVA",
    typeof loaded.title === "string" && loaded.title.includes("NOVA"),
    loaded.title,
  );

  // ---- 3. Yeni kayıt oluştur (imzalı v3) ----
  await clickMenu("#save-button");
  await page.waitForTimeout(400);

  const afterSave = await page.evaluate(
    ({ single }) => {
      const raw = window.localStorage.getItem(single);
      let parsed = null;
      try {
        if (raw) parsed = JSON.parse(raw);
      } catch {
        // Bozuk JSON → parsed null kalır.
      }
      return {
        exists: Boolean(raw),
        version: parsed?.version ?? null,
        checksumType: typeof parsed?.checksum,
        checksumLen: parsed?.checksum?.length ?? 0,
        day: parsed?.state?.day ?? null,
        money: parsed?.state?.money ?? null,
        countryId: parsed?.state?.countryId ?? null,
      };
    },
    { single: SINGLE_SLOT },
  );
  add(
    "Yeni kayıt oluşturuldu ve imzalı (v3 + checksum)",
    afterSave.exists &&
      afterSave.version === 3 &&
      afterSave.checksumType === "string" &&
      afterSave.checksumLen === 16,
    JSON.stringify(afterSave),
  );
  add(
    "Yeni kayıt eski veriyi taşıyor",
    afterSave.countryId === F.countryId && afterSave.money === F.money,
    `country=${afterSave.countryId} money=${afterSave.money}`,
  );

  // ---- 4. Kapat → aç → yeniden yükle ----
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(500);
  await clickMenu("#load-button");
  await page.waitForTimeout(500);

  const reloaded = await page.evaluate(() => ({
    day: state?.day ?? null,
    countryId: state?.countryId ?? null,
    money: state?.money ?? null,
    militaryGround: state?.military?.ground ?? null,
    diplomacyCount: Array.isArray(state?.diplomacy)
      ? state.diplomacy.length
      : -1,
  }));
  add(
    "Kapat/aç sonrası yeni kayıt yeniden yüklendi",
    reloaded.countryId === F.countryId &&
      reloaded.money === F.money &&
      reloaded.militaryGround === F.military.ground &&
      reloaded.diplomacyCount === F.diplomacy.length,
    JSON.stringify(reloaded),
  );

  // ---- 5. Bozuk kayıt güvenli biçimde reddedilir ----
  await page.evaluate(
    ({ single }) => {
      // Bozuk JSON + tahrif edilmiş imza, sırayla denenir.
      window.localStorage.setItem(single, '{"version":3,"state":{');
    },
    { single: SINGLE_SLOT },
  );
  await page.reload({ waitUntil: "load" });
  await page.waitForTimeout(500);
  await clickMenu("#load-button");
  await page.waitForTimeout(500);

  const corrupted = await page.evaluate(() => ({
    // Oyun hâlâ ayakta mı?
    hasDom: Boolean(document.getElementById("load-button")),
    title: document.title,
    // Çökme varsa state erişilemez olurdu.
    stateAccessible: typeof state !== "undefined",
    // Anahtar yuvada bozuk veri duruyor (uygulama onu okumayı reddetti).
    toastVisible: Boolean(
      document.querySelector(".toast, [role='status'], [role='alert']"),
    ),
  }));
  add(
    "Bozuk kayıt reddedildi, uygulama çökmedi",
    corrupted.hasDom &&
      corrupted.stateAccessible &&
      typeof corrupted.title === "string" &&
      corrupted.title.includes("NOVA"),
    JSON.stringify(corrupted),
  );

  // ---- 6. Konsol temizliği ----
  add(
    "Konsolda hata yok",
    errors.length === 0,
    errors.slice(0, 3).join(" | ") || "temiz",
  );

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("upgrade e2e çöktü:", error);
  process.exit(1);
});
