"use strict";

// Madde-D — KISA KAYIT KODU
//
// Sorun: "Kayıt kodunu al" imzalı kaydın tek satır JSON'unu veriyordu.
// 1. günde ~145 bin, 60. günde ~320 bin karakter: kopyala-yapıştırla taşımak
// zordu ve 256 bin sınırını geçen kod geri yüklenemiyordu.
//
// Çözüm: kod = "NOVA1:" + base64url(deflate-raw(JSON)). Sıkıştırmadan önce
// ondalıklı sayılar 7 anlamlı basamağa kısaltılır (dünya ekonomisi tam
// hassasiyetli kayan noktalarla doluydu; oyuna etkisi yoktur). Kayıt bu
// kısaltılmış hâliyle imzalanır, böylece imza doğrulaması aynen çalışır.
// Eski JSON kodları ve kayıt dosyaları da okunmaya devam eder.
//
// Tarayıcı yerleşik CompressionStream kullanılır (harici kütüphane yok).
// Desteklemeyen ortamda kod eski JSON biçiminde verilir.
//
// Erişim: globalThis.YeniUfuklarData.saveCode

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const PREFIX = "NOVA1:";
  const FORMAT = "deflate-raw";
  const NUMBER_PRECISION = 7;
  // Açılmış JSON için üst sınır (sıkıştırma bombasına karşı).
  const MAX_JSON_LENGTH = 4_000_000;
  // Yapıştırılan kod / seçilen dosya için üst sınır.
  const MAX_INPUT_LENGTH = 4_000_000;

  function supported() {
    return (
      typeof global.CompressionStream === "function" &&
      typeof global.DecompressionStream === "function" &&
      typeof global.Response === "function" &&
      typeof global.Blob === "function" &&
      typeof global.TextDecoder === "function"
    );
  }

  function isCode(raw) {
    return typeof raw === "string" && raw.trim().startsWith(PREFIX);
  }

  // Ondalıklı sayıları kısaltan derin kopya (tam sayılar ve metinler aynen).
  // 0.28.0: dünya ekonomisi ve dünya orduları (167 ülke) kodun %80'ini
  // tutuyordu; bu iki blokta sayılar 4 anlamlı basamağa yuvarlanır (büyük
  // tam sayılar dahil: GSYİH 292.020.394.236 → 292.000.000.000). Oyuna
  // etkisi yoktur; kod ~%20 kısalır.
  const WORLD_KEYS = ["worldEcon", "worldMil"];
  const WORLD_PRECISION = 4;
  function roundWorld(entry) {
    if (typeof entry !== "number" || !Number.isFinite(entry)) return entry;
    if (Number.isInteger(entry) && Math.abs(entry) < 1e4) return entry;
    return Number(entry.toPrecision(WORLD_PRECISION));
  }

  function trimNumbers(value) {
    const trimmed = JSON.parse(
      JSON.stringify(value, (key, entry) =>
        typeof entry === "number" &&
        Number.isFinite(entry) &&
        !Number.isInteger(entry)
          ? Number(entry.toPrecision(NUMBER_PRECISION))
          : entry,
      ),
    );
    const target =
      trimmed && typeof trimmed === "object" && trimmed.state
        ? trimmed.state
        : trimmed;
    if (target && typeof target === "object")
      for (const key of WORLD_KEYS)
        if (target[key] && typeof target[key] === "object")
          target[key] = JSON.parse(
            JSON.stringify(target[key], (k, entry) => roundWorld(entry)),
          );
    return trimmed;
  }

  function bytesToBase64Url(bytes) {
    let binary = "";
    const CHUNK = 0x8000;
    for (let index = 0; index < bytes.length; index += CHUNK) {
      binary += String.fromCharCode.apply(
        null,
        bytes.subarray(index, index + CHUNK),
      );
    }
    return global
      .btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  }

  function base64UrlToBytes(text) {
    const clean = text.replace(/\s+/g, "");
    if (!/^[A-Za-z0-9_-]*$/.test(clean)) throw new Error("geçersiz karakter");
    const base64 = clean.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = global.atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  }

  // 0.31.0 — dünya blokları kodda yalnız başlangıçtan farkıyla yazılır.
  // 167 ülkenin ekonomi ve ordu kaydı kodun ~%75'iydi; çoğu alan oyun
  // boyunca başlangıç verisiyle aynı kalır ya da ona oranla değişir. Kodda
  // her alan başlangıç değerine oranı (4 anlamlı basamak) olarak yazılır,
  // değişmeyen alan hiç yazılmaz. Yüklerken başlangıç verisi yeniden
  // kurulup oranlar uygulanır. Kod 1. yılda ~%30 kısalır.
  const PACK_PRECISION = 4;
  const sig = (v) => Number(v.toPrecision(PACK_PRECISION));

  function baselineFor(state) {
    const base = { countryId: state?.countryId };
    data.worldEcon?.ensure?.(base);
    data.worldMil?.ensureWorld?.(base);
    return base;
  }

  function packBlock(block, baseBlock) {
    if (!block || typeof block !== "object" || !block.countries) return block;
    const delta = {};
    for (const [iso, entry] of Object.entries(block.countries)) {
      const b = baseBlock?.countries?.[iso];
      if (!b || !entry || typeof entry !== "object") {
        delta[iso] = { "=": entry };
        continue;
      }
      const d = {};
      for (const [k, v] of Object.entries(entry)) {
        const bv = b[k];
        if (JSON.stringify(v) === JSON.stringify(bv)) continue;
        if (
          typeof v === "number" &&
          typeof bv === "number" &&
          Number.isFinite(v) &&
          bv !== 0 &&
          !(Number.isInteger(v) && Math.abs(v) < 1e6)
        ) {
          const r = sig(v / bv);
          if (r === 1) continue;
          d[k] = { r };
        } else {
          d[k] = v;
        }
      }
      // Başlangıçta olup kayıtta olmayan alan.
      for (const k of Object.keys(b)) if (!(k in entry)) d[k] = { x: 1 };
      if (Object.keys(d).length) delta[iso] = d;
    }
    const rest = { ...block };
    delete rest.countries;
    return { ...rest, packed: 1, delta };
  }

  function unpackBlock(block, baseBlock) {
    if (!block || typeof block !== "object" || block.packed !== 1) return block;
    const countries = JSON.parse(JSON.stringify(baseBlock?.countries ?? {}));
    for (const [iso, d] of Object.entries(block.delta ?? {})) {
      if (d && Object.prototype.hasOwnProperty.call(d, "=")) {
        countries[iso] = d["="];
        continue;
      }
      const entry = countries[iso] ?? (countries[iso] = {});
      for (const [k, v] of Object.entries(d ?? {})) {
        if (v && typeof v === "object" && !Array.isArray(v) && "r" in v)
          entry[k] = Number(entry[k]) * Number(v.r);
        else if (v && typeof v === "object" && !Array.isArray(v) && v.x === 1)
          delete entry[k];
        else entry[k] = v;
      }
    }
    const rest = { ...block };
    delete rest.packed;
    delete rest.delta;
    return { ...rest, countries };
  }

  // Kayıt gövdesindeki dünya bloklarını sıkıştırır (kopya döndürür).
  function packWorld(body) {
    const state = body?.state;
    if (!state || !data.worldEcon?.ensure || !data.worldMil?.ensureWorld)
      return body;
    const base = baselineFor(state);
    return {
      ...body,
      state: {
        ...state,
        worldEcon: packBlock(state.worldEcon, base.worldEcon),
        worldMil: packBlock(state.worldMil, base.worldMil),
      },
    };
  }

  function isPacked(body) {
    return (
      body?.state?.worldEcon?.packed === 1 ||
      body?.state?.worldMil?.packed === 1
    );
  }

  function unpackWorld(body) {
    if (!isPacked(body)) return body;
    const base = baselineFor(body.state);
    return {
      ...body,
      state: {
        ...body.state,
        worldEcon: unpackBlock(body.state.worldEcon, base.worldEcon),
        worldMil: unpackBlock(body.state.worldMil, base.worldMil),
      },
    };
  }

  // JSON metni → kısa kod. Destek yoksa null döner (çağıran JSON'a düşer).
  async function encode(jsonText) {
    if (typeof jsonText !== "string" || !supported()) return null;
    const stream = new global.Blob([jsonText])
      .stream()
      .pipeThrough(new global.CompressionStream(FORMAT));
    const buffer = await new global.Response(stream).arrayBuffer();
    return PREFIX + bytesToBase64Url(new Uint8Array(buffer));
  }

  // Kısa kod → JSON metni. Bozuk/aşırı büyük kodda hata fırlatır.
  async function decode(code) {
    if (!isCode(code)) throw new Error("kayıt kodu değil");
    if (!supported()) throw new Error("sıkıştırma desteklenmiyor");
    const bytes = base64UrlToBytes(code.trim().slice(PREFIX.length));
    if (bytes.length === 0) throw new Error("boş kod");
    const reader = new global.Blob([bytes])
      .stream()
      .pipeThrough(new global.DecompressionStream(FORMAT))
      .getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX_JSON_LENGTH) {
        await reader.cancel();
        throw new Error("kod çok büyük");
      }
      chunks.push(value);
    }
    const joined = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      joined.set(chunk, offset);
      offset += chunk.length;
    }
    return new global.TextDecoder().decode(joined);
  }

  // Yapıştırılan metin: kısa kodsa aç, değilse (eski JSON kodu) aynen döndür.
  async function toJson(raw) {
    return isCode(raw) ? decode(raw) : raw;
  }

  data.saveCode = {
    PREFIX,
    NUMBER_PRECISION,
    MAX_JSON_LENGTH,
    MAX_INPUT_LENGTH,
    supported,
    isCode,
    trimNumbers,
    packWorld,
    unpackWorld,
    isPacked,
    encode,
    decode,
    toJson,
  };
})(globalThis);
