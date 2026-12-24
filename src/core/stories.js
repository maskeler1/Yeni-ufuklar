"use strict";

// 0.40.0 — uzun hikâyeli karar zincirleri (B6). Bir hikâye 3 adımdır; her
// adımda iki seçenek vardır ve seçimin sonucu aylar sonra geri döner (bir
// sonraki adımın metni ve sonucu önceki seçime göre değişir). 120. günden
// sonra, süren hikâye yoksa yaklaşık 200 günde bir yeni hikâye başlar;
// hepsi oynanmadan aynı hikâye tekrar gelmez.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  const isRecord = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const L = (tr, en) => ({ tr, en });

  const START_DAY = 120;
  const GAP = [160, 240];

  // Seçenek: { id, title, detail, effect, flag?, wait }.
  // Adım: { text(flags) | text, choices(flags) | choices }.
  const STORIES = [
    {
      id: "yolsuzluk",
      icon: "🗞",
      name: L("Yolsuzluk skandalı", "Corruption scandal"),
      steps: [
        {
          text: L(
            "Bir gazete, bir bakanın ihale karşılığı rüşvet aldığını yazdı. Belgeler henüz doğrulanmadı.",
            "A newspaper reports that a minister took bribes for tenders. The documents are not verified yet.",
          ),
          choices: [
            {
              id: "sorustur",
              title: L("Soruşturma başlat", "Open an inquiry"),
              detail: L(
                "Aydınlar +4, bedeli küçük; sonucu 2 ay sonra gelir.",
                "Intellectuals +4, small cost; the result comes in 2 months.",
              ),
              effect: { money: -80, factions: { aydinlar: 4 } },
              wait: 60,
            },
            {
              id: "ortbas",
              title: L("Haberi örtbas et", "Bury the story"),
              detail: L(
                "Bugün istikrar +3; ama belgeler bir gün yeniden çıkabilir.",
                "Stability +3 today; but the papers may come back.",
              ),
              effect: { stability: 3 },
              wait: 60,
            },
          ],
        },
        {
          text: (f) =>
            f.includes("sorustur")
              ? L(
                  "Soruşturma ilerledi: bakan ifade verdi ve suçlamaların bir kısmı doğrulandı.",
                  "The inquiry moved on: the minister testified and some charges were confirmed.",
                )
              : L(
                  "Yeni belgeler sızdı; muhalefet gazetesi örtbas girişimini de yazdı.",
                  "New documents leaked; an opposition paper also reported the cover-up.",
                ),
          choices: (f) =>
            f.includes("sorustur")
              ? [
                  {
                    id: "gorevden",
                    title: L("Bakanı görevden al", "Dismiss the minister"),
                    detail: L(
                      "İstikrar +4, Sanayiciler −4.",
                      "Stability +4, Industrialists −4.",
                    ),
                    effect: { stability: 4, factions: { sanayiciler: -4 } },
                    wait: 90,
                  },
                  {
                    id: "koru",
                    title: L("Bakanı koru", "Protect the minister"),
                    detail: L(
                      "Aydınlar −6; dava sürer.",
                      "Intellectuals −6; the case drags on.",
                    ),
                    effect: { factions: { aydinlar: -6 } },
                    wait: 90,
                  },
                ]
              : [
                  {
                    id: "itiraf",
                    title: L("Hatayı kabul et", "Admit the mistake"),
                    detail: L(
                      "İstikrar −6, Aydınlar +4.",
                      "Stability −6, Intellectuals +4.",
                    ),
                    effect: { stability: -6, factions: { aydinlar: 4 } },
                    wait: 90,
                  },
                  {
                    id: "sansur",
                    title: L("Gazeteyi kapat", "Shut the paper"),
                    detail: L(
                      "Ordu +3, Aydınlar −10, istikrar −4.",
                      "Military +3, Intellectuals −10, stability −4.",
                    ),
                    effect: {
                      stability: -4,
                      factions: { ordu: 3, aydinlar: -10 },
                    },
                    wait: 90,
                  },
                ],
        },
        {
          final: true,
          text: (f) =>
            f.includes("gorevden") || f.includes("itiraf")
              ? L(
                  "Dava kapandı. Halk dürüst davranışı unutmadı: güven arttı.",
                  "The case is closed. People remembered the honesty: trust grew.",
                )
              : f.includes("sansur")
                ? L(
                    "Dünya basını gazetenin kapatılmasını yazdı; ilişkiler soğudu.",
                    "The world press covered the shutdown; relations cooled.",
                  )
                : L(
                    "Dava yıllarca sürdü; hükümete güven yavaşça eridi.",
                    "The case dragged on for years; trust in government slowly eroded.",
                  ),
          effect: (f) =>
            f.includes("gorevden") || f.includes("itiraf")
              ? { stability: 6, factions: { aydinlar: 4 } }
              : f.includes("sansur")
                ? { relations: -10, factions: { aydinlar: -4 } }
                : { stability: -5 },
        },
      ],
    },
    {
      id: "grev",
      icon: "⛏",
      name: L("Maden grevi", "Mine strike"),
      steps: [
        {
          text: L(
            "Maden işçileri düşük ücret ve iş güvenliği için greve çıktı; üretim durdu.",
            "Mine workers went on strike over low pay and safety; output stopped.",
          ),
          choices: [
            {
              id: "zam",
              title: L("Zam ver", "Grant a raise"),
              detail: L(
                "Hazineden ödeme, istikrar +3.",
                "A payment from the treasury, stability +3.",
              ),
              effect: { money: -150, stability: 3 },
              wait: 45,
            },
            {
              id: "kir",
              title: L("Grevi kır", "Break the strike"),
              detail: L(
                "Sanayiciler +5, istikrar −4.",
                "Industrialists +5, stability −4.",
              ),
              effect: { stability: -4, factions: { sanayiciler: 5 } },
              wait: 45,
            },
          ],
        },
        {
          text: (f) =>
            f.includes("zam")
              ? L(
                  "Zamdan cesaret alan öteki sektörler de zam istiyor.",
                  "Encouraged by the raise, other sectors want raises too.",
                )
              : L(
                  "İşçiler gizlice sendika kurdu; grev yayılabilir.",
                  "Workers formed a union in secret; the strike could spread.",
                ),
          choices: (f) =>
            f.includes("zam")
              ? [
                  {
                    id: "kabul",
                    title: L("Herkese zam", "Raise for all"),
                    detail: L(
                      "Büyük ödeme, Çiftçiler +5.",
                      "A big payment, Farmers +5.",
                    ),
                    effect: { money: -300, factions: { ciftciler: 5 } },
                    wait: 90,
                  },
                  {
                    id: "ret",
                    title: L("Reddet", "Refuse"),
                    detail: L("İstikrar −4.", "Stability −4."),
                    effect: { stability: -4 },
                    wait: 90,
                  },
                ]
              : [
                  {
                    id: "masa",
                    title: L(
                      "Sendikayla masaya otur",
                      "Sit down with the union",
                    ),
                    detail: L("İstikrar +3.", "Stability +3."),
                    effect: { stability: 3 },
                    wait: 90,
                  },
                  {
                    id: "yasakla",
                    title: L("Sendikayı yasakla", "Ban the union"),
                    detail: L(
                      "İstikrar −8, Ordu +4.",
                      "Stability −8, Military +4.",
                    ),
                    effect: { stability: -8, factions: { ordu: 4 } },
                    wait: 90,
                  },
                ],
        },
        {
          final: true,
          text: (f) =>
            f.includes("kabul") || f.includes("masa")
              ? L(
                  "Çalışma barışı sağlandı; madenler ve fabrikalar verimli çalışıyor.",
                  "Labour peace holds; mines and factories run efficiently.",
                )
              : f.includes("yasakla")
                ? L(
                    "Yasak yeraltı eylemlerine dönüştü; sabotajlar başladı.",
                    "The ban turned into underground action; sabotage began.",
                  )
                : L(
                    "Kırgınlık sürdü; işçiler düşük verimle çalışıyor.",
                    "Resentment lingers; workers are less productive.",
                  ),
          effect: (f) =>
            f.includes("kabul") || f.includes("masa")
              ? { money: 400, stability: 4 }
              : f.includes("yasakla")
                ? { stability: -6, money: -200 }
                : { factions: { sanayiciler: -4 } },
        },
      ],
    },
    {
      id: "goc",
      icon: "🧳",
      name: L("Göç dalgası", "Wave of migration"),
      steps: [
        {
          text: L(
            "Komşu bölgedeki savaştan kaçan on binlerce kişi sınırda bekliyor.",
            "Tens of thousands fleeing a nearby war are waiting at the border.",
          ),
          choices: [
            {
              id: "ac",
              title: L("Kapıları aç", "Open the gates"),
              detail: L(
                "Aydınlar +5, istikrar −3, gıda −40.",
                "Intellectuals +5, stability −3, food −40.",
              ),
              effect: { stability: -3, food: -40, factions: { aydinlar: 5 } },
              wait: 120,
            },
            {
              id: "kapat",
              title: L("Sınırı kapat", "Close the border"),
              detail: L(
                "Ordu +4, bütün ülkelerle ilişki −4.",
                "Military +4, relations with all −4.",
              ),
              effect: { relations: -4, factions: { ordu: 4 } },
              wait: 120,
            },
          ],
        },
        {
          text: (f) =>
            f.includes("ac")
              ? L(
                  "Gelenlerin bir kısmı iş kurmaya başladı; bir kısmı yardım bekliyor.",
                  "Some newcomers started businesses; others still need help.",
                )
              : L(
                  "Sınırdaki kamplar büyüdü; uluslararası kuruluşlar baskı yapıyor.",
                  "The border camps grew; international bodies are pressing you.",
                ),
          choices: (f) =>
            f.includes("ac")
              ? [
                  {
                    id: "uyum",
                    title: L("Uyum programı kur", "Fund an integration plan"),
                    detail: L(
                      "Hazineden ödeme, Aydınlar +3.",
                      "A payment from the treasury, Intellectuals +3.",
                    ),
                    effect: { money: -200, factions: { aydinlar: 3 } },
                    wait: 180,
                  },
                  {
                    id: "kendi",
                    title: L("Kendi hallerine bırak", "Leave them to it"),
                    detail: L("İstikrar −3.", "Stability −3."),
                    effect: { stability: -3 },
                    wait: 180,
                  },
                ]
              : [
                  {
                    id: "yardim",
                    title: L("Kamplara yardım gönder", "Send aid to the camps"),
                    detail: L(
                      "Hazineden ödeme, ilişkiler +6.",
                      "A payment from the treasury, relations +6.",
                    ),
                    effect: { money: -150, relations: 6 },
                    wait: 180,
                  },
                  {
                    id: "dur",
                    title: L("Tutumunu koru", "Hold your position"),
                    detail: L("İlişkiler −4.", "Relations −4."),
                    effect: { relations: -4 },
                    wait: 180,
                  },
                ],
        },
        {
          final: true,
          text: (f) =>
            f.includes("uyum")
              ? L(
                  "Gelenler iş gücüne katıldı; yeni işletmeler vergi ödüyor.",
                  "The newcomers joined the workforce; new businesses pay taxes.",
                )
              : f.includes("yardim")
                ? L(
                    "Yardımın dünyada takdir topladı.",
                    "Your aid won praise around the world.",
                  )
                : L(
                    "Sorun çözülmeden kaldı; gerilim sürüyor.",
                    "The problem was left unsolved; tension remains.",
                  ),
          effect: (f) =>
            f.includes("uyum")
              ? { money: 500, factions: { sanayiciler: 3 } }
              : f.includes("yardim")
                ? { relations: 8, stability: 2 }
                : { stability: -4 },
        },
      ],
    },
    {
      id: "girisim",
      icon: "🚀",
      name: L("Yerli teknoloji girişimi", "Home-grown tech start-up"),
      steps: [
        {
          text: L(
            "Ülkede kurulan bir yazılım girişimi hızla büyüdü; yabancı bir dev şirket satın almak istiyor.",
            "A local software start-up grew fast; a foreign giant wants to buy it.",
          ),
          choices: [
            {
              id: "destek",
              title: L("Devlet desteği ver", "Back it with state funds"),
              detail: L(
                "Hazineden ödeme, bilim +20.",
                "A payment from the treasury, science +20.",
              ),
              effect: { money: -200, science: 20 },
              wait: 120,
            },
            {
              id: "sat",
              title: L("Satışa izin ver", "Allow the sale"),
              detail: L(
                "Vergi geliri gelir, Sanayiciler +3.",
                "Tax revenue comes in, Industrialists +3.",
              ),
              effect: { money: 250, factions: { sanayiciler: 3 } },
              wait: 120,
            },
          ],
        },
        {
          text: (f) =>
            f.includes("destek")
              ? L(
                  "Girişim dünya pazarına açılmak için ikinci bir destek istiyor.",
                  "The start-up wants a second round to go global.",
                )
              : L(
                  "Yeni sahipler bazı ekipleri yurt dışına taşımak istiyor.",
                  "The new owners want to move some teams abroad.",
                ),
          choices: (f) =>
            f.includes("destek")
              ? [
                  {
                    id: "ikinci",
                    title: L("İkinci desteği ver", "Fund the second round"),
                    detail: L(
                      "Hazineden ödeme, Aydınlar +4.",
                      "A payment from the treasury, Intellectuals +4.",
                    ),
                    effect: { money: -250, factions: { aydinlar: 4 } },
                    wait: 180,
                  },
                  {
                    id: "yeter",
                    title: L("Yeterince destek oldu", "Enough support"),
                    detail: L("Etki yok.", "No effect."),
                    effect: {},
                    wait: 180,
                  },
                ]
              : [
                  {
                    id: "kosul",
                    title: L("Ekipler kalsın diye şart koy", "Make teams stay"),
                    detail: L(
                      "İlişkiler −3, Aydınlar +3.",
                      "Relations −3, Intellectuals +3.",
                    ),
                    effect: { relations: -3, factions: { aydinlar: 3 } },
                    wait: 180,
                  },
                  {
                    id: "birak",
                    title: L("Karışma", "Stay out of it"),
                    detail: L("Aydınlar −4.", "Intellectuals −4."),
                    effect: { factions: { aydinlar: -4 } },
                    wait: 180,
                  },
                ],
        },
        {
          final: true,
          text: (f) =>
            f.includes("ikinci")
              ? L(
                  "Girişim dünya devi oldu ve ülkede binlerce iş yarattı.",
                  "The start-up became a global giant and created thousands of jobs.",
                )
              : f.includes("kosul") || f.includes("yeter")
                ? L(
                    "Şirket ülkede büyümeyi sürdürüyor.",
                    "The company keeps growing at home.",
                  )
                : L(
                    "Mühendislerin çoğu yurt dışına gitti.",
                    "Most of the engineers moved abroad.",
                  ),
          effect: (f) =>
            f.includes("ikinci")
              ? { money: 900, science: 30, stability: 3 }
              : f.includes("kosul") || f.includes("yeter")
                ? { money: 300, science: 10 }
                : { science: -10, factions: { aydinlar: -4 } },
        },
      ],
    },
  ];

  const resolve = (value, flags) =>
    typeof value === "function" ? value(flags) : value;

  function normalizeState(state) {
    if (!isRecord(state)) return state;
    const s = isRecord(state.stories) ? state.stories : {};
    const active =
      isRecord(s.active) &&
      STORIES.some((x) => x.id === s.active.id) &&
      Number.isInteger(s.active.step)
        ? {
            id: s.active.id,
            step: clamp(s.active.step, 0, 2),
            nextDay: Math.round(num(s.active.nextDay, 0)),
            flags: Array.isArray(s.active.flags)
              ? s.active.flags.filter((x) => typeof x === "string").slice(0, 6)
              : [],
          }
        : null;
    state.stories = {
      active,
      done: Array.isArray(s.done)
        ? s.done.filter((x) => typeof x === "string").slice(-20)
        : [],
      nextStart: Math.round(num(s.nextStart, START_DAY)),
    };
    return state;
  }

  function ensure(state) {
    if (!isRecord(state)) return null;
    if (!isRecord(state.stories)) normalizeState(state);
    return state.stories;
  }

  function storyById(id) {
    return STORIES.find((x) => x.id === id) ?? null;
  }

  // Bugün oyuncuya gösterilecek adım (yoksa null).
  function due(state) {
    const s = ensure(state);
    if (!s || state.ended) return null;
    const day = num(state.day, 1);
    if (!s.active) {
      if (day < Math.max(START_DAY, s.nextStart)) return null;
      return { start: true };
    }
    if (day < s.active.nextDay) return null;
    return { start: false };
  }

  // Yeni hikâye seç (oynanmamışlardan; hepsi oynandıysa baştan).
  function begin(state, rng = Math.random) {
    const s = ensure(state);
    if (!s) return null;
    let pool = STORIES.filter((x) => !s.done.includes(x.id));
    if (!pool.length) {
      s.done = [];
      pool = STORIES.slice();
    }
    const story = pool[Math.floor(rng() * pool.length)];
    s.active = { id: story.id, step: 0, nextDay: num(state.day, 1), flags: [] };
    return current(state);
  }

  // Süren adımın metni ve seçenekleri.
  function current(state) {
    const s = ensure(state);
    if (!s?.active) return null;
    const story = storyById(s.active.id);
    const step = story.steps[s.active.step];
    const flags = s.active.flags;
    return {
      story,
      index: s.active.step,
      final: Boolean(step.final),
      text: resolve(step.text, flags),
      choices: step.final ? [] : resolve(step.choices, flags),
      effect: step.final ? resolve(step.effect, flags) : null,
    };
  }

  function applyEffect(state, effect) {
    if (!isRecord(effect)) return;
    const price = (base) =>
      data.config?.price ? data.config.price(state, base) : base;
    if (Number.isFinite(effect.money))
      state.money = Math.max(0, num(state.money) + price(effect.money));
    if (Number.isFinite(effect.food))
      state.food = Math.max(0, num(state.food) + effect.food);
    if (Number.isFinite(effect.science))
      state.science = Math.max(0, num(state.science) + effect.science);
    if (Number.isFinite(effect.stability))
      state.stability = clamp(num(state.stability) + effect.stability, 0, 100);
    if (isRecord(effect.factions) && isRecord(state.factions))
      for (const [id, v] of Object.entries(effect.factions))
        if (Number.isFinite(state.factions[id]))
          state.factions[id] = clamp(state.factions[id] + v, 0, 100);
    if (Number.isFinite(effect.relations) && Array.isArray(state.diplomacy))
      for (const rel of state.diplomacy)
        rel.relation = clamp(num(rel.relation) + effect.relations, 0, 100);
  }

  // Oyuncunun seçimi; son adımda choiceId boş geçilir (sonuç uygulanır).
  function choose(state, choiceId) {
    const s = ensure(state);
    const cur = current(state);
    if (!s?.active || !cur) return { ok: false, error: "none" };
    const day = num(state.day, 1);
    if (cur.final) {
      applyEffect(state, cur.effect);
      s.done.push(cur.story.id);
      s.active = null;
      s.nextStart =
        day + GAP[0] + Math.floor(Math.random() * (GAP[1] - GAP[0]));
      return { ok: true, final: true, story: cur.story, text: cur.text };
    }
    const choice = cur.choices.find((c) => c.id === choiceId);
    if (!choice) return { ok: false, error: "choice" };
    applyEffect(state, choice.effect);
    s.active.flags.push(choice.id);
    s.active.step += 1;
    s.active.nextDay = day + (choice.wait ?? 60);
    return {
      ok: true,
      final: false,
      story: cur.story,
      choice,
      wait: choice.wait,
    };
  }

  data.stories = {
    STORIES,
    START_DAY,
    normalizeState,
    due,
    begin,
    current,
    choose,
    applyEffect,
  };
})(globalThis);
