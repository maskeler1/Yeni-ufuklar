"use strict";

// Electron GUI duman (smoke) testi: açılış, mod seçimi, kaydet, yükle,
// auto yuvası ve mod alanının korunması.
//
// Electron bu ortamda başlatılamıyorsa (eksik sistem kitaplıkları, başsız
// ekran) SESSİZCE atlar ve çıkış 0 döner; elle adımlar README'de
// "Electron elle duman testi" bölümündedir.
//
// Çalıştırma: npm run test:electron
// Başsız Linux: xvfb-run -a npm run test:electron

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const root = path.join(__dirname, "../..");

function skip(message) {
  console.log("ATLANDI — Electron GUI duman testi çalıştırılamadı:");
  console.log("  " + message);
  console.log("  Elle adımlar: README.md → 'Electron elle duman testi'.");
  process.exit(0);
}

function canLaunchElectron() {
  let electronBin;
  try {
    electronBin = require("electron");
  } catch (error) {
    return { ok: false, reason: "electron paketi yok: " + error.message };
  }
  if (typeof electronBin !== "string" || !fs.existsSync(electronBin))
    return { ok: false, reason: "electron ikili dosyası bulunamadı" };
  const probe = spawnSync(electronBin, ["--version"], {
    encoding: "utf8",
    timeout: 30000,
  });
  if (probe.error)
    return { ok: false, reason: String(probe.error.message || probe.error) };
  if (probe.status !== 0)
    return {
      ok: false,
      reason: (probe.stderr || probe.stdout || "çıkış " + probe.status).trim(),
    };
  return { ok: true, version: (probe.stdout || "").trim() };
}

async function runFlow() {
  const { _electron } = require("playwright");
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "yeni-ufuklar-e2e-"));
  const app = await _electron.launch({
    args: ["."],
    cwd: root,
    env: { ...process.env, YENI_UFKUKLAR_USER_DATA: userData },
  });
  const page = await app.firstWindow();
  await page.waitForSelector(".country-option", { timeout: 30000 });

  const results = [];
  const add = (name, ok, detail) =>
    results.push({ name, ok: Boolean(ok), detail: detail || "" });

  // Açılış + mod seçimi + başlat
  await page.click('.country-option[data-country="turkiye"]');
  await page.selectOption("#mode-select", "challenge");
  await page.click("#start-button");
  await page.waitForTimeout(150);
  const opened = await page.evaluate(() => ({
    mode: state.mode,
    day: state.day,
  }));
  add(
    "Açılış + challenge modu",
    opened.mode === "challenge",
    JSON.stringify(opened),
  );

  // Kaydet (v2 + imza)
  const saved = await page.evaluate(async () => {
    await persistGame(false);
    return { day: state.day };
  });
  add("Kaydet", typeof saved.day === "number", JSON.stringify(saved));
  await page.waitForTimeout(200);

  // Yükle → gün geri gelir, mod korunur
  const loaded = await page.evaluate(async () => {
    state.day += 5;
    await loadGame();
    return { day: state.day, mode: state.mode, paused: state.paused };
  });
  add(
    "Yükle gün geri geliyor",
    loaded.day === saved.day,
    JSON.stringify(loaded),
  );
  add(
    "Yüklenen mod korunuyor",
    loaded.mode === "challenge",
    JSON.stringify(loaded),
  );

  // FAZ C14 — tek yuva: kaydet/yükle döngüsü (yedek yuva da yazılır)
  const roundtrip = await page.evaluate(async () => {
    await persistGame(false);
    const before = { mode: state.mode, day: state.day };
    await loadGame();
    return { before, mode: state.mode, day: state.day };
  });
  add(
    "Tek yuva kaydet/yükle döngüsü",
    roundtrip.mode === roundtrip.before.mode &&
      roundtrip.day === roundtrip.before.day &&
      roundtrip.mode === "challenge",
    JSON.stringify(roundtrip),
  );

  await app.close();
  return results;
}

(async () => {
  const probe = canLaunchElectron();
  if (!probe.ok) skip(probe.reason);
  console.log("Electron:", probe.version);

  let results;
  try {
    results = await runFlow();
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    if (
      /DISPLAY|X server|xvfb|libgtk|cannot open shared library/i.test(message)
    )
      skip(message);
    console.error("Electron smoke çöktü:", message);
    process.exit(1);
  }

  let failed = 0;
  for (const r of results) {
    console.log(
      `${r.ok ? "PASS" : "FAIL"} — ${r.name}${r.detail ? " :: " + r.detail : ""}`,
    );
    if (!r.ok) failed += 1;
  }
  console.log(
    `Sonuç: ${results.length - failed}/${results.length} kontrol geçti`,
  );
  process.exit(failed === 0 ? 0 : 1);
})();
