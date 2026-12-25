"use strict";

// 0.39.0 — meclis (B11). 0.46.0 — seçimler kaldırıldı.
//
// Mehmet'in kararı (25 Aralık): "Seçimleri kaldır". Seçim, kampanya vaadi,
// muhalefet, erken seçim ve miting yok. Eski kayıtlardaki seçim kaydı
// yüklenirken atılır; muhalefetteki bir kayıt iktidarda devam eder.
//
// Meclis kalır: yasa ve vergi değişikliği meclisten geçmeli. Destek hizip
// memnuniyetinden ve istikrardan hesaplanır; yasa talebi karşılanmayan
// hizip meclisi tıkar. %50'nin altında değişiklik reddedilir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const r1 = (v) => Math.round(v * 10) / 10;

  const PARLIAMENT_PASS = 50;

  function avgFaction(state) {
    const f = isRecord(state?.factions) ? Object.values(state.factions) : [];
    const vals = f.map(Number).filter(Number.isFinite);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 55;
  }

  // Eski seçim kaydı atılır; yalnız boş bir kayıt kalır (alan kayıtta
  // dursun ki eski sürümler de açabilsin).
  function normalizeState(state) {
    if (!isRecord(state)) return state;
    state.politics = {};
    return state;
  }

  // Muhalefet artık yok.
  function inOpposition() {
    return false;
  }

  // Meclis desteğinin parçaları (arayüz gösterir).
  function supportParts(state) {
    const parts = [];
    const add = (key, value) => {
      if (Math.abs(value) >= 0.1) parts.push({ key, value: r1(value) });
    };
    add("factions", (avgFaction(state) - 55) * 0.8);
    add("stability", (num(state?.stability, 50) - 60) * 0.25);
    // 0.39.0 — yasa talebi karşılanmayan hizip meclisi tıkar (B4).
    if (data.factions?.obstructOf?.(state))
      add("obstruct", -(data.factions.OBSTRUCT_SUPPORT ?? 10));
    return parts;
  }

  // Meclis desteği (yüzde): hizipler ve istikrar.
  function parliamentSupport(state) {
    if (!isRecord(state)) return 100;
    const value =
      52 + supportParts(state).reduce((t, x) => t + num(x.value), 0);
    return Math.round(clamp(value, 5, 95));
  }

  // Yasa ve vergi kapıları bunu sorar.
  function gate(state) {
    if (!isRecord(state)) return { ok: true };
    const support = parliamentSupport(state);
    if (support < PARLIAMENT_PASS)
      return { ok: false, error: "parliament", support };
    return { ok: true, support };
  }

  function incomeFactor() {
    return 1;
  }

  function tickDaily() {
    return null;
  }

  function view(state) {
    if (!isRecord(state)) return null;
    return {
      support: parliamentSupport(state),
      parts: supportParts(state),
      pass: PARLIAMENT_PASS,
    };
  }

  data.politics = {
    PARLIAMENT_PASS,
    normalizeState,
    inOpposition,
    supportParts,
    parliamentSupport,
    gate,
    incomeFactor,
    tickDaily,
    view,
  };
})(globalThis);
