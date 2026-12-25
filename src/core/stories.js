"use strict";

// 0.40.0 — uzun hikâyeli karar zincirleri (B6). Bir hikâye 3 adımdır; her
// adımda iki seçenek vardır ve seçimin sonucu aylar sonra geri döner (bir
// sonraki adımın metni ve sonucu önceki seçime göre değişir). 120. günden
// sonra, süren hikâye yoksa yaklaşık 200 günde bir yeni hikâye başlar;
// 0.49.0: 4 hikâye 10'a çıktı;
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

  // 0.49.0 — kısa yazım: c() bir seçenek, chain() üç adımlı hikâye.
  // after[ilkSeçim] ikinci adımı, ends[ikinciSeçim] sonucu verir.
  const c = (id, trT, enT, trD, enD, effect, wait) => ({
    id,
    title: L(trT, enT),
    detail: L(trD, enD),
    effect,
    wait,
  });
  function chain(spec) {
    const first = (f) => spec.choices.find((x) => f.includes(x.id))?.id;
    const second = (f) => Object.keys(spec.ends).find((id) => f.includes(id));
    const branch = (f) =>
      spec.after[first(f)] ?? spec.after[spec.choices[0].id];
    const ending = (f) => spec.ends[second(f)] ?? Object.values(spec.ends)[0];
    return {
      id: spec.id,
      icon: spec.icon,
      name: spec.name,
      steps: [
        { text: spec.text, choices: spec.choices },
        { text: (f) => branch(f).text, choices: (f) => branch(f).choices },
        {
          final: true,
          text: (f) => ending(f).text,
          effect: (f) => ending(f).effect,
        },
      ],
    };
  }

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
    // 0.49.0 — altı yeni hikâye (B4). Aynı biçim, kısa yazımla: chain().
    chain({
      id: "salgin",
      icon: "🦠",
      name: L("Salgın uyarısı", "Outbreak warning"),
      text: L(
        "Sağlık bakanlığı komşu ülkede yeni bir virüs görüldüğünü bildirdi. Henüz ülkede vaka yok.",
        "The health ministry reports a new virus in a neighbouring country. There are no cases at home yet.",
      ),
      choices: [
        c(
          "onlem",
          "Sınırda önlem al",
          "Take border measures",
          "Hazine harcanır, istikrar −2; sonucu 2 ay sonra.",
          "Costs treasury, stability −2; result in 2 months.",
          { money: -120, stability: -2 },
          60,
        ),
        c(
          "bekle",
          "Paniği önle, bekle",
          "Avoid panic, wait",
          "Bugün istikrar +2; virüs gelirse hazırlıksız yakalanırsın.",
          "Stability +2 today; if the virus comes you are unprepared.",
          { stability: 2 },
          60,
        ),
      ],
      after: {
        onlem: {
          text: L(
            "Önlemler işe yaradı ama birkaç vaka yine de görüldü. Bilim insanları aşı için bütçe istiyor.",
            "The measures worked, but a few cases still appeared. Scientists ask for a vaccine budget.",
          ),
          choices: [
            c(
              "asi",
              "Aşı araştırmasını finanse et",
              "Fund vaccine research",
              "Hazine ve bilim harcanır; Aydınlar +4.",
              "Costs treasury and science; Intellectuals +4.",
              { money: -200, science: -30, factions: { aydinlar: 4 } },
              120,
            ),
            c(
              "gevset",
              "Önlemleri gevşet",
              "Ease the measures",
              "Sanayiciler +4; vakalar artabilir.",
              "Industrialists +4; cases may rise.",
              { factions: { sanayiciler: 4 } },
              120,
            ),
          ],
        },
        bekle: {
          text: L(
            "Virüs ülkeye girdi ve hastaneler dolmaya başladı.",
            "The virus has arrived and hospitals are filling up.",
          ),
          choices: [
            c(
              "kapanma",
              "Tam kapanma ilan et",
              "Declare a full lockdown",
              "Hazine çok harcanır, istikrar −3, Sanayiciler −5.",
              "Big treasury cost, stability −3, Industrialists −5.",
              { money: -300, stability: -3, factions: { sanayiciler: -5 } },
              120,
            ),
            c(
              "acik",
              "Ekonomiyi açık tut",
              "Keep the economy open",
              "Gıda −30, istikrar −3.",
              "Food −30, stability −3.",
              { food: -30, stability: -3 },
              120,
            ),
          ],
        },
      },
      ends: {
        asi: {
          text: L(
            "Aşı geliştirildi ve başka ülkelere de satıldı.",
            "The vaccine was developed and sold abroad too.",
          ),
          effect: { money: 500, science: 25, relations: 4 },
        },
        gevset: {
          text: L(
            "İkinci dalga geldi; kısa bir kapanma gerekti.",
            "A second wave came; a short lockdown was needed.",
          ),
          effect: { money: -150, stability: -3 },
        },
        kapanma: {
          text: L(
            "Salgın kontrol altına alındı; ekonomi yavaş toparlanıyor.",
            "The outbreak is under control; the economy is slowly recovering.",
          ),
          effect: { stability: 4 },
        },
        acik: {
          text: L(
            "Salgın uzun sürdü; halk hükümete kırgın.",
            "The outbreak dragged on; people resent the government.",
          ),
          effect: { stability: -3, factions: { aydinlar: -4 } },
        },
      },
    }),
    chain({
      id: "baraj",
      icon: "🏞",
      name: L("Büyük baraj", "The great dam"),
      text: L(
        "Mühendisler ülkenin en büyük nehrine elektrik ve sulama için dev bir baraj öneriyor. Vadide köyler var.",
        "Engineers propose a huge dam on the country's biggest river for power and irrigation. There are villages in the valley.",
      ),
      choices: [
        c(
          "yap",
          "Barajı yap",
          "Build the dam",
          "Büyük harcama; Sanayiciler +4, Çiftçiler −4.",
          "Big cost; Industrialists +4, Farmers −4.",
          { money: -350, factions: { sanayiciler: 4, ciftciler: -4 } },
          90,
        ),
        c(
          "iptal",
          "Projeyi rafa kaldır",
          "Shelve the project",
          "Çiftçiler +4, Sanayiciler −4.",
          "Farmers +4, Industrialists −4.",
          { factions: { ciftciler: 4, sanayiciler: -4 } },
          90,
        ),
      ],
      after: {
        yap: {
          text: L(
            "Köylüler taşınmak istemiyor; inşaat önünde eylem yapıyorlar.",
            "The villagers refuse to move and are protesting at the site.",
          ),
          choices: [
            c(
              "tazminat",
              "Cömert tazminat öde",
              "Pay generous compensation",
              "Hazine harcanır, Çiftçiler +6.",
              "Costs treasury, Farmers +6.",
              { money: -200, factions: { ciftciler: 6 } },
              180,
            ),
            c(
              "zorla",
              "Tahliyeyi zorla yap",
              "Force the evictions",
              "Ordu +3, Çiftçiler −5, istikrar −3.",
              "Military +3, Farmers −5, stability −3.",
              { stability: -3, factions: { ordu: 3, ciftciler: -5 } },
              180,
            ),
          ],
        },
        iptal: {
          text: L(
            "Bir kuraklık yılı geldi; elektrik ve sulama yetmiyor.",
            "A dry year has come; power and irrigation are not enough.",
          ),
          choices: [
            c(
              "ithal",
              "Elektrik ve gıda ithal et",
              "Import power and food",
              "Hazine harcanır, gıda +30.",
              "Costs treasury, food +30.",
              { money: -220, food: 30 },
              180,
            ),
            c(
              "kisinti",
              "Kısıntıya git",
              "Ration supplies",
              "Gıda −20, istikrar −3.",
              "Food −20, stability −3.",
              { food: -20, stability: -3 },
              180,
            ),
          ],
        },
      },
      ends: {
        tazminat: {
          text: L(
            "Baraj açıldı; tarlalar sulanıyor, kentler ışıl ışıl.",
            "The dam is open; fields are irrigated and cities are bright.",
          ),
          effect: { food: 40, money: 300, stability: 3 },
        },
        zorla: {
          text: L(
            "Baraj açıldı ama vadi halkı hükümeti affetmedi.",
            "The dam is open, but the valley never forgave the government.",
          ),
          effect: { food: 30, money: 200, factions: { ciftciler: -4 } },
        },
        ithal: {
          text: L(
            "Kuraklık atlatıldı; vadi olduğu gibi kaldı.",
            "The drought passed; the valley stayed as it was.",
          ),
          effect: { stability: 2 },
        },
        kisinti: {
          text: L(
            "Kıtlık yılı unutulmadı; baraj yeniden konuşuluyor.",
            "The lean year is remembered; the dam is being discussed again.",
          ),
          effect: { stability: -3, factions: { ciftciler: -3 } },
        },
      },
    }),
    chain({
      id: "beyin",
      icon: "🎓",
      name: L("Beyin göçü", "Brain drain"),
      text: L(
        "Genç mühendisler ve doktorlar daha iyi maaş için yurt dışına gidiyor. Üniversiteler alarm veriyor.",
        "Young engineers and doctors are leaving for better pay abroad. Universities are sounding the alarm.",
      ),
      choices: [
        c(
          "maas",
          "Araştırmacı maaşlarını artır",
          "Raise researchers' pay",
          "Hazine harcanır, Aydınlar +5.",
          "Costs treasury, Intellectuals +5.",
          { money: -180, factions: { aydinlar: 5 } },
          120,
        ),
        c(
          "yasak",
          "Yurt dışı izinlerini kısıtla",
          "Restrict exit permits",
          "Ordu +3, Aydınlar −5.",
          "Military +3, Intellectuals −5.",
          { factions: { ordu: 3, aydinlar: -5 } },
          120,
        ),
      ],
      after: {
        maas: {
          text: L(
            "Gidenlerin bir kısmı döndü. Yurt dışındaki bilim insanları ortak merkez kurmayı öneriyor.",
            "Some of those who left came back. Scientists abroad propose a joint centre.",
          ),
          choices: [
            c(
              "merkez",
              "Ortak merkezi kur",
              "Open the joint centre",
              "Hazine ve bilim harcanır.",
              "Costs treasury and science.",
              { money: -150, science: -20 },
              180,
            ),
            c(
              "yeterli",
              "Bu kadarı yeter",
              "That's enough",
              "Bilim +10.",
              "Science +10.",
              { science: 10 },
              180,
            ),
          ],
        },
        yasak: {
          text: L(
            "Kısıtlama dünya basınında yer aldı; öğrenciler kampüslerde eylemde.",
            "The restriction made world news; students are protesting on campuses.",
          ),
          choices: [
            c(
              "geri",
              "Kısıtlamayı kaldır",
              "Lift the restriction",
              "İstikrar −3, Aydınlar +4.",
              "Stability −3, Intellectuals +4.",
              { stability: -3, factions: { aydinlar: 4 } },
              180,
            ),
            c(
              "sur",
              "Kısıtlamayı sürdür",
              "Keep the restriction",
              "İstikrar −5, ilişkiler −4.",
              "Stability −5, relations −4.",
              { stability: -3, relations: -4 },
              180,
            ),
          ],
        },
      },
      ends: {
        merkez: {
          text: L(
            "Ortak merkez dünyaca tanınan bir enstitü oldu.",
            "The joint centre became a world-famous institute.",
          ),
          effect: { science: 60, relations: 4, factions: { aydinlar: 4 } },
        },
        yeterli: {
          text: L(
            "Göç yavaşladı ama durmadı.",
            "The drain slowed but did not stop.",
          ),
          effect: { science: 15 },
        },
        geri: {
          text: L(
            "Gençler kaldı; ama güveni yeniden kazanmak zaman aldı.",
            "The young stayed, but trust took time to rebuild.",
          ),
          effect: { science: 15, stability: 2 },
        },
        sur: {
          text: L(
            "En iyi beyinler yine de yolunu buldu ve gitti.",
            "The brightest still found a way and left.",
          ),
          effect: { science: -30, factions: { aydinlar: -5 } },
        },
      },
    }),
    chain({
      id: "siber",
      icon: "💻",
      name: L("Siber saldırı", "Cyber attack"),
      text: L(
        "Bankalar ve elektrik şebekesi aynı gece saldırıya uğradı. İzler yabancı bir ülkeyi gösteriyor ama kesin değil.",
        "Banks and the power grid were hit on the same night. The traces point to a foreign country, but nothing is certain.",
      ),
      choices: [
        c(
          "savun",
          "Savunma birimi kur",
          "Set up a cyber defence unit",
          "Hazine ve bilim harcanır.",
          "Costs treasury and science.",
          { money: -200, science: -20 },
          90,
        ),
        c(
          "suclama",
          "Ülkeyi açıkça suçla",
          "Publicly blame the country",
          "İstikrar +3, ilişkiler −6.",
          "Stability +3, relations −6.",
          { stability: 3, relations: -6 },
          90,
        ),
      ],
      after: {
        savun: {
          text: L(
            "Yeni birim saldırının kaynağını buldu: bir suç örgütü fidye istiyor.",
            "The new unit found the source: a criminal group demanding ransom.",
          ),
          choices: [
            c(
              "fidye",
              "Fidyeyi öde",
              "Pay the ransom",
              "Hazine harcanır, sistemler hemen açılır.",
              "Costs treasury, systems come back at once.",
              { money: -250, stability: 2 },
              120,
            ),
            c(
              "direnme",
              "Ödeme, sistemleri yeniden kur",
              "Refuse and rebuild",
              "Hazine −150, istikrar −3.",
              "Treasury −150, stability −3.",
              { money: -150, stability: -3 },
              120,
            ),
          ],
        },
        suclama: {
          text: L(
            "Suçlanan ülke her şeyi reddetti ve elçisini geri çağırdı.",
            "The accused country denied everything and recalled its ambassador.",
          ),
          choices: [
            c(
              "ozur",
              "Soruşturmayı bekle, yumuşa",
              "Soften and await the inquiry",
              "İstikrar −3, ilişkiler +3.",
              "Stability −3, relations +3.",
              { stability: -3, relations: 3 },
              120,
            ),
            c(
              "yaptirim",
              "Yaptırım uygula",
              "Impose sanctions",
              "Ordu +4, hazine −100, ilişkiler −5.",
              "Military +4, treasury −100, relations −5.",
              { money: -100, relations: -5, factions: { ordu: 4 } },
              120,
            ),
          ],
        },
      },
      ends: {
        fidye: {
          text: L(
            "Örgüt bir yıl sonra yine saldırdı; bu kez daha büyük bir fidye istedi.",
            "The group struck again a year later, asking for even more.",
          ),
          effect: { money: -200, stability: -3 },
        },
        direnme: {
          text: L(
            "Yeni sistemler sağlam çıktı; saldırganlar geri çekildi.",
            "The new systems held; the attackers backed off.",
          ),
          effect: { science: 30, stability: 4 },
        },
        ozur: {
          text: L(
            "Soruşturma bir suç örgütünü gösterdi; ilişkiler düzeldi.",
            "The inquiry pointed to a criminal group; relations recovered.",
          ),
          effect: { relations: 5 },
        },
        yaptirim: {
          text: L(
            "Yaptırımlar ticareti de vurdu; saldırının kaynağı hiç kesinleşmedi.",
            "The sanctions hurt trade too; the source was never proven.",
          ),
          effect: { money: -150, relations: -4 },
        },
      },
    }),
    chain({
      id: "olimpiyat",
      icon: "🏅",
      name: L("Olimpiyat adaylığı", "Olympic bid"),
      text: L(
        "Başkent, olimpiyatlara ev sahipliği için aday olmak istiyor. Adaylık dosyası pahalı.",
        "The capital wants to bid to host the Olympics. The bid file is expensive.",
      ),
      choices: [
        c(
          "aday",
          "Aday ol",
          "Bid",
          "Hazine harcanır; sonuç 4 ay sonra.",
          "Costs treasury; result in 4 months.",
          { money: -150 },
          120,
        ),
        c(
          "pas",
          "Bu kez geç",
          "Pass this time",
          "Sanayiciler −3.",
          "Industrialists −3.",
          { factions: { sanayiciler: -3 } },
          120,
        ),
      ],
      after: {
        aday: {
          text: L(
            "Olimpiyatlar sana verildi! Şimdi stadyumlar ve köy gerekiyor.",
            "You won the Olympics! Now stadiums and a village are needed.",
          ),
          choices: [
            c(
              "buyuk",
              "Gösterişli oyunlar",
              "Grand games",
              "Büyük harcama; Sanayiciler +6.",
              "Huge cost; Industrialists +6.",
              { money: -400, factions: { sanayiciler: 6 } },
              240,
            ),
            c(
              "sade",
              "Sade ve ucuz oyunlar",
              "Modest, cheap games",
              "Hazine −150; Aydınlar +3.",
              "Treasury −150; Intellectuals +3.",
              { money: -150, factions: { aydinlar: 3 } },
              240,
            ),
          ],
        },
        pas: {
          text: L(
            "Komşu ülke oyunları aldı ve seni ortak organizasyona çağırdı.",
            "A neighbour won the games and invited you to co-host events.",
          ),
          choices: [
            c(
              "ortak",
              "Ortaklığı kabul et",
              "Accept the partnership",
              "Hazine −100, ilişkiler +4.",
              "Treasury −100, relations +4.",
              { money: -100, relations: 4 },
              240,
            ),
            c(
              "hayir",
              "Teşekkür et, katılma",
              "Decline politely",
              "İlişkiler −2.",
              "Relations −2.",
              { relations: -2 },
              240,
            ),
          ],
        },
      },
      ends: {
        buyuk: {
          text: L(
            "Oyunlar görkemliydi ama stadyumlar boş kaldı ve borç yıllarca sürdü.",
            "The games were grand, but the stadiums sit empty and the debt lingers.",
          ),
          effect: { stability: 4, relations: 6, money: -200 },
        },
        sade: {
          text: L(
            "Sade oyunlar örnek gösterildi; turizm canlandı.",
            "The modest games were praised; tourism picked up.",
          ),
          effect: { money: 350, stability: 4, relations: 4 },
        },
        ortak: {
          text: L(
            "Ortak organizasyon iki ülkeyi yakınlaştırdı.",
            "Co-hosting brought the two countries closer.",
          ),
          effect: { money: 150, relations: 5 },
        },
        hayir: {
          text: L(
            "Oyunlar komşuda yapıldı; halk televizyondan izledi.",
            "The games went ahead next door; people watched on TV.",
          ),
          effect: { stability: -2 },
        },
      },
    }),
    chain({
      id: "kooperatif",
      icon: "🌾",
      name: L("Çiftçi kooperatifleri", "Farmers' co-ops"),
      text: L(
        "Küçük çiftçiler büyük şirketlere karşı kooperatif kurmak için devletten kredi istiyor.",
        "Small farmers ask the state for loans to form co-ops against the big agri firms.",
      ),
      choices: [
        c(
          "kredi",
          "Ucuz kredi ver",
          "Give cheap loans",
          "Hazine harcanır, Çiftçiler +5, Sanayiciler −3.",
          "Costs treasury, Farmers +5, Industrialists −3.",
          { money: -200, factions: { ciftciler: 5, sanayiciler: -3 } },
          150,
        ),
        c(
          "serbest",
          "Piyasaya bırak",
          "Leave it to the market",
          "Sanayiciler +4, Çiftçiler −5.",
          "Industrialists +4, Farmers −5.",
          { factions: { sanayiciler: 4, ciftciler: -5 } },
          150,
        ),
      ],
      after: {
        kredi: {
          text: L(
            "Kooperatifler büyüdü; bazıları krediyi geri ödeyemiyor.",
            "The co-ops grew; some cannot repay their loans.",
          ),
          choices: [
            c(
              "sil",
              "Borçları sil",
              "Write off the debts",
              "Hazine −150, Çiftçiler +4.",
              "Treasury −150, Farmers +4.",
              { money: -150, factions: { ciftciler: 4 } },
              200,
            ),
            c(
              "tahsil",
              "Borcu tahsil et",
              "Collect the debts",
              "Hazine +100, Çiftçiler −5.",
              "Treasury +100, Farmers −5.",
              { money: 100, factions: { ciftciler: -5 } },
              200,
            ),
          ],
        },
        serbest: {
          text: L(
            "Şirketler toprak topladı; köylerden kente göç arttı.",
            "The firms bought up land; migration from villages to cities rose.",
          ),
          choices: [
            c(
              "konut",
              "Kentte konut yap",
              "Build city housing",
              "Hazine −180, istikrar +2.",
              "Treasury −180, stability +2.",
              { money: -180, stability: 2 },
              200,
            ),
            c(
              "karisma",
              "Karışma",
              "Stay out",
              "Çiftçiler −4, istikrar −3.",
              "Farmers −4, stability −3.",
              { stability: -3, factions: { ciftciler: -4 } },
              200,
            ),
          ],
        },
      },
      ends: {
        sil: {
          text: L(
            "Kooperatifler ayakta kaldı; köyler yeniden canlandı.",
            "The co-ops survived; the villages came back to life.",
          ),
          effect: { food: 50, stability: 3 },
        },
        tahsil: {
          text: L(
            "Birkaç kooperatif kapandı ama kalanlar güçlü.",
            "A few co-ops closed, but the rest are strong.",
          ),
          effect: { food: 25, money: 100 },
        },
        konut: {
          text: L(
            "Kentler büyüdü, fabrikalar işçi buldu.",
            "Cities grew and factories found workers.",
          ),
          effect: { money: 250, food: -20 },
        },
        karisma: {
          text: L(
            "Gecekondular büyüdü; tarım üretimi düştü.",
            "Shanty towns grew; farm output fell.",
          ),
          effect: { food: -40, stability: -3 },
        },
      },
    }),
    // 0.50.0 — casusluk hikâyesi (B8): yakalanan yabancı casusla başlar.
    chain({
      id: "casus",
      icon: "🕵",
      name: L("Yakalanan casus", "The captured spy"),
      text: L(
        "Karşı istihbarat, savunma bakanlığında belge fotoğraflayan yabancı bir casus yakaladı. Hangi ülke için çalıştığını söylemiyor.",
        "Counter-intelligence caught a foreign spy photographing papers at the defence ministry. The spy will not say who they work for.",
      ),
      choices: [
        c(
          "sorgu",
          "Sessizce sorgula",
          "Question them quietly",
          "Hazine harcanır; sonuç 2 ay sonra.",
          "Costs treasury; result in 2 months.",
          { money: -80 },
          60,
        ),
        c(
          "ilan",
          "Dünyaya duyur",
          "Announce it to the world",
          "İstikrar +3, ilişkiler −3.",
          "Stability +3, relations −3.",
          { stability: 3, relations: -3 },
          60,
        ),
      ],
      after: {
        sorgu: {
          text: L(
            "Casus konuştu: ülkede bir ajan ağı var. Ağı izleyip yanlış bilgi besleyebilir ya da hemen çökertebilirsin.",
            "The spy talked: there is a whole network in the country. You can watch it and feed it false information, or roll it up now.",
          ),
          choices: [
            c(
              "ikili",
              "Ağı izle, yanlış bilgi ver",
              "Watch it and feed it lies",
              "Bilim −20, Ordu +3; risklidir.",
              "Science −20, Military +3; risky.",
              { science: -20, factions: { ordu: 3 } },
              150,
            ),
            c(
              "cokert",
              "Ağı hemen çökert",
              "Roll it up now",
              "Hazine harcanır, istikrar +2.",
              "Costs treasury, stability +2.",
              { money: -120, stability: 2 },
              150,
            ),
          ],
        },
        ilan: {
          text: L(
            "Casusun ülkesi sessiz kaldı, ama elçisi bir takas öneriyor: onların elindeki bir vatandaşın karşılığında casus.",
            "The spy's country stayed quiet, but its envoy offers a swap: the spy for one of your citizens they hold.",
          ),
          choices: [
            c(
              "takas",
              "Takası kabul et",
              "Accept the swap",
              "İstikrar +2, Ordu −3.",
              "Stability +2, Military −3.",
              { stability: 2, factions: { ordu: -3 } },
              120,
            ),
            c(
              "dava",
              "Casusu yargıla",
              "Put the spy on trial",
              "Ordu +4, ilişkiler −3.",
              "Military +4, relations −3.",
              { relations: -3, factions: { ordu: 4 } },
              120,
            ),
          ],
        },
      },
      ends: {
        ikili: {
          text: L(
            "Yanlış bilgi işe yaradı: rakip istihbarat yıllarca yanlış raporlarla çalıştı.",
            "The false information worked: the rival service ran on bad reports for years.",
          ),
          effect: { science: 40, stability: 3, factions: { ordu: 3 } },
        },
        cokert: {
          text: L(
            "Ağ çökertildi; ama kimin kurduğu hiç kesinleşmedi.",
            "The network was rolled up, though no one ever proved who built it.",
          ),
          effect: { stability: 2 },
        },
        takas: {
          text: L(
            "Vatandaşın eve döndü; halk sevindi.",
            "Your citizen came home to a warm welcome.",
          ),
          effect: { stability: 3, relations: 2 },
        },
        dava: {
          text: L(
            "Dava uzun sürdü; casusun ülkesi ilişkileri dondurdu.",
            "The trial dragged on and the spy's country froze ties.",
          ),
          effect: { relations: -4, factions: { ordu: 2 } },
        },
      },
    }),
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
