"use strict";

// Madde10 — Araçlar menüsünden kayıt kodu kopyala/yapıştır ve dosya
// indir/yükle. Sunucuya hiçbir şey gönderilmez; biçim aynı imzalı yük.

const fs = require("node:fs");
const path = require("node:path");
const { openGame, report } = require("./harness");

const LEGACY_SAVE = fs.readFileSync(
  path.join(__dirname, "../fixtures/save-v1.json"),
  "utf8",
);

(async () => {
  const { browser, page, errors } = await openGame();
  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail });

  const external = [];
  page.on("request", (req) => {
    const url = req.url();
    if (
      !url.startsWith("http://localhost:8080") &&
      !url.startsWith("data:") &&
      !url.startsWith("blob:")
    ) {
      external.push(url);
    }
  });

  await page.click('.country-option[data-country="turkiye"]');
  await page.click("#start-button");
  await page.waitForTimeout(150);

  // 1) Araçlar menüsünde tüm kaydetme yolları görünür
  await page.click("#tools-button");
  await page.waitForTimeout(80);
  const tools = await page.evaluate(() => {
    const ids = [
      "export-button",
      "import-button",
      "save-code-get",
      "save-code-load",
    ];
    return ids.map((id) => {
      const el = document.getElementById(id);
      return {
        id,
        found: Boolean(el),
        visible: Boolean(el && el.offsetParent !== null),
      };
    });
  });
  add(
    "Araçlar menüsünde dosya indir/yükle + kod al/yükle var",
    tools.every((t) => t.found && t.visible),
    JSON.stringify(tools),
  );

  // 2) Kayıt kodu üretiliyor ve imzalı yük biçiminde
  const original = await page.evaluate(async () => {
    document.getElementById("save-code-get").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    const area = document.getElementById("save-code-area");
    let parsed = null;
    let parseError = null;
    try {
      // Madde-D — kod kısa biçimde ("NOVA1:…"); açınca aynı imzalı yük
      parsed = JSON.parse(
        await globalThis.YeniUfuklarData.saveCode.toJson(area.value),
      );
    } catch (error) {
      parseError = String(error);
    }
    return {
      hidden: area.hidden,
      length: area.value.length,
      short: area.value.startsWith("NOVA1:"),
      jsonLength: JSON.stringify(parsed || {}).length,
      version: parsed && parsed.version,
      hasChecksum: Boolean(parsed && parsed.checksum),
      hasState: Boolean(parsed && parsed.state),
      day: state.day,
      money: state.money,
      parseError,
    };
  });
  add(
    "Kısa kayıt kodu kutuya yazılıyor, açınca imzalı yük (version+checksum+state)",
    original.hidden === false &&
      original.short &&
      original.length > 500 &&
      original.length < original.jsonLength * 0.4 &&
      original.version === 3 &&
      original.hasChecksum &&
      original.hasState,
    JSON.stringify(original),
  );

  // 3) Durumu boz, koddan geri yükle
  const restored = await page.evaluate(async () => {
    state.day = 42;
    state.money = 12345;
    render();
    document.getElementById("save-code-load").click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    return {
      day: state.day,
      money: state.money,
      areaCleared: document.getElementById("save-code-area").value === "",
      paused: state.paused,
    };
  });
  add(
    "Koddan yükleme eski durumu geri getiriyor",
    restored.day === original.day && restored.money === original.money,
    JSON.stringify(restored),
  );

  // 4) Bozuk kod reddediliyor, durum bozulmuyor
  const rejected = await page.evaluate(async () => {
    const area = document.getElementById("save-code-area");
    area.value = "{ bozuk kod }";
    const before = { day: state.day, money: state.money };
    document.getElementById("save-code-load").click();
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { before, after: { day: state.day, money: state.money } };
  });
  add(
    "Bozuk kod reddediliyor, oyun durumu değişmiyor",
    rejected.before.day === rejected.after.day &&
      rejected.before.money === rejected.after.money,
    JSON.stringify(rejected),
  );

  // 5) Eski v1 kayıt dosyası aynı yoldan hâlâ yükleniyor (biçim değişmedi)
  const legacy = await page.evaluate(async (raw) => {
    const ok = await applySaveText(raw, "code");
    return {
      ok,
      day: state.day,
      countryId: state.countryId,
      hasIndustry: Number.isFinite(state.industry),
    };
  }, LEGACY_SAVE);
  add(
    "Eski v1 kaydı koddan yükleniyor (biçim korunuyor)",
    legacy.ok === true &&
      Number.isFinite(legacy.day) &&
      typeof legacy.countryId === "string" &&
      legacy.hasIndustry,
    JSON.stringify(legacy),
  );

  add("Sunucu dışı istek yok", external.length === 0, external.join(" | "));
  add("Konsol hatası yok", errors.length === 0, errors.join(" | "));

  const ok = report(results);
  await browser.close();
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error("Madde10 doğrulaması çöktü:", error);
  process.exit(1);
});
