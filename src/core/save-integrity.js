"use strict";

// Kayıt sağlama kodu (checksum): her kayıt payload'una, istemci tarafında
// üretilen gizli bir anahtarla bağlanan 64-bit FNV-1a türevi bir imza eklenir.
// DÜRÜST SINIR: anahtar tarayıcının kendi deposundadır — konsol/erişim
// yetkisi olan bir saldırgan kaydı düzenleyip yeniden imzalayabilir. Bu koruma
// bozuk veriyi ve basit (yeniden imzalanmamış) düzenlemeleri yakalar;
// kriptografik hile önleme değildir.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const SECRET_STORAGE_KEY = "yeni-ufuklar-save-secret";
  const FALLBACK_SECRET = "yeni-ufuklar-save-checksum-v1";

  function generateSecret() {
    const bytes = new Uint8Array(16);
    const cryptoApi = global.crypto;
    if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
      cryptoApi.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1)
        bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
  }

  function getSecret() {
    try {
      const storage = global.localStorage;
      if (!storage) return FALLBACK_SECRET;
      let secret = storage.getItem(SECRET_STORAGE_KEY);
      if (!secret) {
        secret = generateSecret();
        storage.setItem(SECRET_STORAGE_KEY, secret);
      }
      return secret;
    } catch (error) {
      return FALLBACK_SECRET;
    }
  }

  // İki turlu FNV-1a (32+32 bit) — senkron, anahtara bağlı sağlama kodu.
  function checksum(text) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ code, 0x01000193);
      h2 = Math.imul(h2 + code, 0x85ebca6b);
      h2 = (h2 << 13) | (h2 >>> 19);
    }
    return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0)
      .toString(16)
      .padStart(8, "0")}`;
  }

  function bodyOf(payload) {
    const rest = { ...payload };
    delete rest.checksum;
    return rest;
  }

  function signatureOf(payload) {
    return `${JSON.stringify(bodyOf(payload))}\u0000${getSecret()}`;
  }

  function signPayload(payload) {
    return { ...bodyOf(payload), checksum: checksum(signatureOf(payload)) };
  }

  // - checksum yoksa + version 1 → eski (imzasız) kayıt: kabul edilir ve
  //   sonraki kayıtta kendiliğinden imzalanır.
  // - checksum varsa eşleşmek zorunda.
  // - version 2+ ve checksum yoksa → reddet (imzasız modern kayıt).
  function verifyPayload(payload) {
    if (!payload || typeof payload !== "object") return false;
    if (payload.checksum === undefined) return payload.version === 1;
    const expected = checksum(signatureOf(payload));
    return (
      typeof payload.checksum === "string" && payload.checksum === expected
    );
  }

  data.saveIntegrity = {
    SECRET_STORAGE_KEY,
    checksum,
    signPayload,
    verifyPayload,
  };
})(globalThis);
