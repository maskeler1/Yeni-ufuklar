"use strict";

// Kabuk i18n — yalnızca statik arayüz (data-i18n). Oyun içeriği (olaylar,
// ülkeler, danışman metinleri) Türkçe kalır.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const STORAGE_KEY = "yeni-ufuklar-lang";

  const DICT = {
    tr: {
      "a11y.skip": "Ana içeriğe geç",
      "a11y.home": "YENİ UFUKLAR ÜLKE YÖNETİM SİMÜLATÖRÜ ana sayfa",
      "brand.name": "YENİ UFUKLAR",
      "brand.tagline": "ÜLKE YÖNETİM SİMÜLATÖRÜ",
      "top.season": "KÜRESEL GÖRÜNÜM",
      "top.day": "OYUN GÜNÜ",
      "action.pauseAria": "Oyunu duraklat",
      "action.pauseTitle": "Duraklat",
      "action.save": "Kaydet",
      "action.load": "Yükle",
      "action.export": "Dışa aktar",
      "action.import": "İçe aktar",
      "action.newGame": "Yeni oyun",
      "action.start": "Ülkeni seç",
      "action.startWith": "%s ile başla",
      "save.statusTitle": "Son kayıt durumu",
      "save.label": "KAYIT",
      "save.slotAria": "Kayıt yuvası",
      "slot.1": "1. yuva",
      "slot.2": "2. yuva",
      "slot.3": "3. yuva",
      "slot.auto": "Otomatik",
      "speed.label": "HIZ",
      "speed.aria": "Oyun hızı",
      "a11y.mainArea": "Ülke yönetim alanı",
      "desk.kicker": "STRATEJİ MASASI",
      "hero.title": "Dünyada söz sahibi ol.",
      "hero.sub": "Kaynaklarını yönet, geleceğini inşa et.",
      "pill.country": "Ülke seç",
      "pill.capital": "Başkent",
      "res.areaAria": "Ülke kaynakları",
      "res.treasury": "HAZİNE",
      "res.energy": "ENERJİ",
      "res.food": "GIDA",
      "res.science": "BİLİM",
      "res.perDay": "günlük",
      "map.label": "ETKİ ALANI",
      "map.title": "Dünya haritası",
      "map.artAria":
        "Ülkelerin yaklaşık konumlarını gösteren stilize dünya haritası",
      "hist.label": "KAYNAK TARİHÇESİ",
      "hist.sub": "SON GÜNLER",
      "hist.title": "Ekonominin nabzı",
      "goal.label": "ULUSAL HEDEF",
      "goal.sub": "60 GÜN",
      "goal.subEndless": "SONSUZ",
      "goal.title": "Ekonomik ve teknolojik liderlik",
      "events.label": "GELİŞMELER",
      "events.title": "Ulusal gündem",
      "a11y.sideArea": "Yönetim paneli",
      "tabs.aria": "Panel grupları",
      "tab.yonetim": "Yönetim",
      "tab.gelism": "Gelişim",
      "tab.dunya": "Dünya",
      "tab.kronik": "Kronik",
      "kronik.label": "OYUN KRONİĞİ",
      "kronik.title": "Kronik",
      "kronik.intro": "Olaylar, kararlar ve sonuçları kronolojik olarak.",
      "kronik.filterType": "Tür",
      "kronik.filterDay": "Gün",
      "kronik.dayPlaceholder": "—",
      "kronik.all": "Tümü",
      "kronik.clear": "Temizle",
      "kronik.empty": "Henüz kayıt yok — oyun oynadıkça buraya düşer.",
      "kronik.count": "{n} kayıt",
      "kronik.dayLabel": "GÜN {n}",
      "kronik.type.olay": "Olay",
      "kronik.type.savas": "Savaş",
      "kronik.type.diplomasi": "Diplomasi",
      "kronik.type.arastirma": "Araştırma",
      "kronik.type.ekonomi": "Ekonomi",
      "kronik.type.casusluk": "Casusluk",
      "kronik.type.sistem": "Sistem",
      "spy.send": "Casus",
      "spy.costTitle": "Casus gönder (¤150 · 5 gün)",
      "spy.counter": "Karşı istihbarat",
      "spy.counterLevel": "Seviye {n}/3",
      "spy.counterBuy": "Yatırım (¤200)",
      "spy.pendingNone": "Bekleyen operasyon yok.",
      "spy.pendingItem": "{n} · GÜN {d} döner",
      "spy.errMoney": "Hazine yetersiz: casus için ¤150 gerekli.",
      "spy.errPending": "Bu ülkeye zaten bir casus yolda.",
      "spy.errTarget": "Bu hedefe casus gönderilemez.",
      "spy.errEnded": "Dönem bitti.",
      "spy.errCounterMax": "Karşı istihbarat zaten en yüksek seviyede.",
      "spy.counterBought": "Karşı istihbarat yatırımı: seviye {n}.",
      "spy.sent": "Casus yolda: {n} · GÜN {d} dönecek.",
      "spy.sentTitle": "Casus gönderildi",
      "spy.caughtTitle": "Casus yakalandı",
      "spy.caughtDetail": "{n} ajanımızı ele geçirdi; ilişkiler bozuldu.",
      "spy.caughtToast": "Casus yakalandı — diplomasi cezası uygulandı.",
      "spy.successTitle": "Casusluk başarılı",
      "spy.successDetail":
        "{n} istihbaratı güncellendi: kaynaklar, yatırımlar ve araştırma görünür.",
      "spy.successToast": "Casusluk başarılı — istihbarat güncellendi.",
      "spy.failTitle": "Casusluk başarısız",
      "spy.failDetail": "{n} ajanı fark edilmeden geri döndü; bilgi yok.",
      "spy.failToast": "Casusluk başarısız — istihbarat alınamadı.",
      "spy.intelDay": "🔍 İSTİHBARAT · GÜN {n}",
      "alerts.label": "BİLDİRİMLER",
      "alerts.title": "Uyarılar",
      "alerts.empty": "Henüz uyarı yok.",
      "alerts.clear": "Geçmişi temizle",
      "alerts.muteLabel": "Sustur",
      "alerts.type.hazine": "Hazine",
      "alerts.type.istikrar": "İstikrar",
      "alerts.type.enerji": "Enerji",
      "alerts.type.savas": "Savaş riski",
      "alerts.hazine": "Hazine kritik: {n} hazine kaldı.",
      "alerts.istikrar": "İstikrar düşüyor: {n}%.",
      "alerts.enerji": "Enerji rezervi kritik: {n}.",
      "alerts.savas": "Rakip saldırı hazırlığı görülüyor.",
      "profile.label": "ULUS PROFİLİ",
      "profile.title": "Yönetim merkezi",
      "profile.ready": "HAZIR",
      "profile.country": "Bir ülke seç",
      "profile.capital": "Yönetimin burada başlıyor",
      "stat.population": "Nüfus",
      "stat.stability": "İstikrar",
      "stat.tech": "Teknoloji seviyesi",
      "tax.label": "Ekonomi politikası",
      "tax.balanced": "Dengeli bütçe",
      "tax.growth": "Büyüme odaklı",
      "tax.austerity": "Tasarruf",
      "tax.welfare": "Sosyal refah",
      "adv.label": "STRATEJİ DANIŞMANI",
      "adv.title": "Günün önerisi",
      "dec.label": "KARARLAR",
      "dec.sub": "YATIRIM",
      "dec.title": "Ulusunu geliştir",
      "reg.label": "YEREL YÖNETİM",
      "reg.title": "Bölgeler ve şehirler",
      "sci.label": "BİLİM VE TEKNOLOJİ",
      "sci.title": "Araştırma ağacı",
      "dip.label": "DIŞ İLİŞKİLER",
      "dip.title": "Diplomasi masası",
      "ach.label": "BAŞARIMLAR",
      "ach.title": "Ulusal karnesi",
      "lb.label": "KÜRESEL GÜÇ DENGESİ",
      "lb.title": "Liderlik tablosu",
      "lb.empty": "Oyuna başla, ülkeler sıralamaya girsin.",
      "lb.powerIndex": "GÜÇ ENDEKSİ",
      "lb.liveRanking": "CANLI SIRALAMA",
      "kb.aria": "Klavye kısayolları",
      "kb.label": "KISAYOLLAR",
      "kb.pause": "duraklat",
      "kb.speed": "hız",
      "kb.save": "kaydet",
      "kb.load": "yükle",
      "foot.tagline": "Stratejini kur. Geleceği şekillendir.",
      "setup.newGame": "YENİ OYUN",
      "a11y.closeWindow": "Pencereyi kapat",
      "setup.kicker": "BAŞLANGIÇ NOKTANI BELİRLE",
      "setup.title": "Hangi ülkeyi<br><em>yöneteceksin?</em>",
      "setup.desc":
        "Dünyanın her ülkesi farklı kaynaklarla başlar. Haritada stratejini seç.",
      "a11y.countryPicker": "Başlangıç ülkesi",
      "setup.difficulty": "Zorluk",
      "setup.mode": "Mod",
      "mode.aria": "Oyun modu",
      "mode.endless": "Sonsuz",
      "mode.challenge": "Meydan okuma",
      "mode.sandbox": "Sandbox",
      "diff.easy": "Kolay",
      "diff.normal": "Normal",
      "diff.hard": "Zor",
      "setup.hint":
        "Gerçek zamanlı · Tek oyunculu · 60 gün · Hedef: 220 güç puanı",
      "setup.hintEndless":
        "Gerçek zamanlı · Tek oyunculu · Sınırsız gün · Hedef: liderlik tablosunda 1. sıra",
      "event.eyebrow": "ULUSAL GELİŞME",
      "event.sub": "GÜNDEM",
      "event.title": "Yeni bir gelişme",
      "result.eyebrow": "DÖNEM SONU",
      "result.sub": "SONUÇ",
      "result.title": "Dönem tamamlandı",
      "action.close": "Kapat",
      "mute.on": "Sesi kapat",
      "mute.off": "Sesi aç",
      "music.on": "Müziği kapat",
      "music.off": "Müziği aç",
      "lang.title": "Dil",
      "lang.contentNotice": "Oyun içeriği Türkçe kalır",
    },
    en: {
      "a11y.skip": "Skip to content",
      "a11y.home": "NEW HORIZONS NATION MANAGEMENT SIMULATOR home",
      "brand.name": "NEW HORIZONS",
      "brand.tagline": "NATION MANAGEMENT SIMULATOR",
      "top.season": "GLOBAL VIEW",
      "top.day": "GAME DAY",
      "action.pauseAria": "Pause the game",
      "action.pauseTitle": "Pause",
      "action.save": "Save",
      "action.load": "Load",
      "action.export": "Export",
      "action.import": "Import",
      "action.newGame": "New game",
      "action.start": "Pick your country",
      "action.startWith": "Start with %s",
      "save.statusTitle": "Last save status",
      "save.label": "SAVE",
      "save.slotAria": "Save slot",
      "slot.1": "Slot 1",
      "slot.2": "Slot 2",
      "slot.3": "Slot 3",
      "slot.auto": "Auto",
      "speed.label": "SPEED",
      "speed.aria": "Game speed",
      "a11y.mainArea": "Country management",
      "desk.kicker": "STRATEGY DESK",
      "hero.title": "Own your place in the world.",
      "hero.sub": "Manage your resources, build your future.",
      "pill.country": "Pick a country",
      "pill.capital": "Capital",
      "res.areaAria": "Country resources",
      "res.treasury": "TREASURY",
      "res.energy": "ENERGY",
      "res.food": "FOOD",
      "res.science": "SCIENCE",
      "res.perDay": "daily",
      "map.label": "OPERATION AREA",
      "map.title": "World map",
      "map.artAria": "Stylized world map showing approximate country positions",
      "hist.label": "RESOURCE HISTORY",
      "hist.sub": "RECENT DAYS",
      "hist.title": "The economy's pulse",
      "goal.label": "NATIONAL GOAL",
      "goal.sub": "60 DAYS",
      "goal.subEndless": "ENDLESS",
      "goal.title": "Economic and technological leadership",
      "events.label": "DEVELOPMENTS",
      "events.title": "National agenda",
      "a11y.sideArea": "Management panel",
      "tabs.aria": "Panel groups",
      "tab.yonetim": "Governance",
      "tab.gelism": "Development",
      "tab.dunya": "World",
      "tab.kronik": "Chronicle",
      "kronik.label": "GAME CHRONICLE",
      "kronik.title": "Chronicle",
      "kronik.intro": "Events, decisions and outcomes in order.",
      "kronik.filterType": "Type",
      "kronik.filterDay": "Day",
      "kronik.dayPlaceholder": "—",
      "kronik.all": "All",
      "kronik.clear": "Clear",
      "kronik.empty": "No entries yet — they appear as you play.",
      "kronik.count": "{n} entries",
      "kronik.dayLabel": "DAY {n}",
      "kronik.type.olay": "Event",
      "kronik.type.savas": "War",
      "kronik.type.diplomasi": "Diplomacy",
      "kronik.type.arastirma": "Research",
      "kronik.type.ekonomi": "Economy",
      "kronik.type.casusluk": "Espionage",
      "kronik.type.sistem": "System",
      "spy.send": "Spy",
      "spy.costTitle": "Send spy (¤150 · 5 days)",
      "spy.counter": "Counter-intel",
      "spy.counterLevel": "Level {n}/3",
      "spy.counterBuy": "Invest (¤200)",
      "spy.pendingNone": "No pending operations.",
      "spy.pendingItem": "{n} · returns DAY {d}",
      "spy.errMoney": "Not enough treasury: a spy costs ¤150.",
      "spy.errPending": "A spy is already en route to this country.",
      "spy.errTarget": "Cannot send a spy to this target.",
      "spy.errEnded": "The term has ended.",
      "spy.errCounterMax": "Counter-intel is already at max level.",
      "spy.counterBought": "Counter-intel invested: level {n}.",
      "spy.sent": "Spy en route: {n} · returns DAY {d}.",
      "spy.sentTitle": "Spy deployed",
      "spy.caughtTitle": "Spy captured",
      "spy.caughtDetail": "{n} captured our agent; relations worsened.",
      "spy.caughtToast": "Spy captured — diplomacy penalty applied.",
      "spy.successTitle": "Espionage succeeded",
      "spy.successDetail":
        "{n} intel updated: resources, investments and research visible.",
      "spy.successToast": "Espionage succeeded — intel updated.",
      "spy.failTitle": "Espionage failed",
      "spy.failDetail": "Our agent returned from {n} undetected; no data.",
      "spy.failToast": "Espionage failed — no intel gained.",
      "spy.intelDay": "🔍 INTEL · DAY {n}",
      "alerts.label": "NOTIFICATIONS",
      "alerts.title": "Alerts",
      "alerts.empty": "No alerts yet.",
      "alerts.clear": "Clear history",
      "alerts.muteLabel": "Mute",
      "alerts.type.hazine": "Treasury",
      "alerts.type.istikrar": "Stability",
      "alerts.type.enerji": "Energy",
      "alerts.type.savas": "War risk",
      "alerts.hazine": "Treasury critical: {n} left.",
      "alerts.istikrar": "Stability falling: {n}%.",
      "alerts.enerji": "Energy reserves critical: {n}.",
      "alerts.savas": "Rival attack preparations detected.",
      "profile.label": "NATION PROFILE",
      "profile.title": "Command center",
      "profile.ready": "READY",
      "profile.country": "Pick a country",
      "profile.capital": "Your rule starts here",
      "stat.population": "Population",
      "stat.stability": "Stability",
      "stat.tech": "Technology level",
      "tax.label": "Economic policy",
      "tax.balanced": "Balanced budget",
      "tax.growth": "Growth-focused",
      "tax.austerity": "Austerity",
      "tax.welfare": "Social welfare",
      "adv.label": "STRATEGY ADVISOR",
      "adv.title": "Tip of the day",
      "dec.label": "DECISIONS",
      "dec.sub": "INVESTMENT",
      "dec.title": "Develop your nation",
      "reg.label": "LOCAL GOVERNMENT",
      "reg.title": "Regions and cities",
      "sci.label": "SCIENCE & TECHNOLOGY",
      "sci.title": "Research tree",
      "dip.label": "FOREIGN RELATIONS",
      "dip.title": "Diplomacy desk",
      "ach.label": "ACHIEVEMENTS",
      "ach.title": "National report card",
      "lb.label": "GLOBAL POWER BALANCE",
      "lb.title": "Leaderboard",
      "lb.empty": "Start the game to enter the ranking.",
      "lb.powerIndex": "POWER INDEX",
      "lb.liveRanking": "LIVE RANKING",
      "kb.aria": "Keyboard shortcuts",
      "kb.label": "SHORTCUTS",
      "kb.pause": "pause",
      "kb.speed": "speed",
      "kb.save": "save",
      "kb.load": "load",
      "foot.tagline": "Build your strategy. Shape the future.",
      "setup.newGame": "NEW GAME",
      "a11y.closeWindow": "Close window",
      "setup.kicker": "CHOOSE YOUR STARTING POINT",
      "setup.title": "Which country will<br><em>you govern?</em>",
      "setup.desc":
        "Every country starts with different resources. Choose your strategy on the map.",
      "a11y.countryPicker": "Starting country",
      "setup.difficulty": "Difficulty",
      "setup.mode": "Mode",
      "mode.aria": "Game mode",
      "mode.endless": "Endless",
      "mode.challenge": "Challenge",
      "mode.sandbox": "Sandbox",
      "diff.easy": "Easy",
      "diff.normal": "Normal",
      "diff.hard": "Hard",
      "setup.hint":
        "Real-time · Single player · 60 days · Goal: 220 power score",
      "setup.hintEndless":
        "Real-time · Single player · Unlimited days · Goal: rank #1 in the leaderboard",
      "event.eyebrow": "NATIONAL DEVELOPMENT",
      "event.sub": "AGENDA",
      "event.title": "New development",
      "result.eyebrow": "END OF TERM",
      "result.sub": "RESULT",
      "result.title": "Term completed",
      "action.close": "Close",
      "mute.on": "Mute sound",
      "mute.off": "Unmute sound",
      "music.on": "Turn off music",
      "music.off": "Turn on music",
      "lang.title": "Language",
      "lang.contentNotice": "Game content stays Turkish",
    },
  };

  let lang = "tr";

  function t(key) {
    return DICT[lang][key] ?? DICT.tr[key] ?? key;
  }

  function apply() {
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      if (element.hasAttribute("data-i18n-dynamic")) return; // render yönetir
      const value = DICT[lang][element.dataset.i18n];
      if (value != null) element.textContent = value;
    });
    document.querySelectorAll("[data-i18n-html]").forEach((element) => {
      const value = DICT[lang][element.dataset.i18nHtml];
      if (value != null) element.innerHTML = value;
    });
    document.querySelectorAll("[data-i18n-attr]").forEach((element) => {
      for (const pair of element.dataset.i18nAttr.split(";")) {
        const [attribute, key] = pair.split(":");
        const value = DICT[lang][key];
        if (attribute && value != null) element.setAttribute(attribute, value);
      }
    });
    document.documentElement.lang = lang;
    const langButton = document.getElementById("lang-button");
    if (langButton) langButton.textContent = lang === "tr" ? "EN" : "TR";
    // EN modda oyun içeriğinin Türkçe kaldığını net göster (FAZ 7).
    const notice = document.getElementById("lang-notice");
    if (notice) notice.hidden = lang !== "en";
  }

  function setLang(next) {
    if (!DICT[next] || next === lang) return;
    lang = next;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (_) {
      /* depolama kapalıysa yoksay */
    }
    apply();
    // Dinamik kabuk parçaları da yeni dile geçsin
    if (typeof updateMuteUI === "function") updateMuteUI();
    if (typeof updateMusicUI === "function") updateMusicUI();
    if (typeof renderCountryPicker === "function") {
      const setup = document.getElementById("setup-dialog");
      if (setup && setup.open) renderCountryPicker();
    }
    if (typeof render === "function" && typeof state !== "undefined" && state)
      render();
  }

  function init() {
    let stored = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch (_) {
      /* yoksay */
    }
    lang = stored === "en" ? "en" : "tr";
    apply();
    const langButton = document.getElementById("lang-button");
    if (langButton) {
      langButton.addEventListener("click", () =>
        setLang(lang === "tr" ? "en" : "tr"),
      );
    }
  }

  data.i18n = {
    t,
    apply,
    setLang,
    init,
    DICT,
    STORAGE_KEY,
    get lang() {
      return lang;
    },
  };

  // Betik vm/test ortamında yüklenirse document olmayabilir
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("DOMContentLoaded", init);
  }
})(globalThis);
