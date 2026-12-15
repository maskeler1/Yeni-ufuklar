"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const randomEvents = [
    {
      title: { tr: "Kuraklık tehdidi", en: "Drought threat" },
      description: {
        tr: "Yağışlar azaldı; tarım bölgeleri sezon sonunda zorlanabilir.",
        en: "Rainfall has dropped; farming regions may struggle by season's end.",
      },
      choices: [
        {
          title: { tr: "Acil gıda ithalatı", en: "Emergency food imports" },
          detail: {
            tr: "120 hazine harca, 55 gıda kazan.",
            en: "Spend 120 treasury, gain 55 food.",
          },
          effect: { money: -120, food: 55 },
        },
        {
          title: {
            tr: "Su tasarrufu programı",
            en: "Water conservation program",
          },
          detail: {
            tr: "30 enerji harca, istikrarı 4 artır.",
            en: "Spend 30 energy, raise stability by 4.",
          },
          effect: { energy: -30, stability: 4 },
        },
      ],
    },
    {
      title: { tr: "Küresel talep artışı", en: "Global demand surge" },
      description: {
        tr: "Yeni pazarlar ürünlerine ilgi gösteriyor. Bu fırsatı nasıl değerlendireceksin?",
        en: "New markets are showing interest in your products. How will you seize the chance?",
      },
      choices: [
        {
          title: { tr: "Üretimi hızlandır", en: "Ramp up production" },
          detail: {
            tr: "80 hazine ve 20 enerji harca, 150 hazine kazan.",
            en: "Spend 80 treasury and 20 energy, gain 150 treasury.",
          },
          effect: { money: 70, energy: -20, stability: 1 },
        },
        {
          title: {
            tr: "Bilimsel iş birliğine yönel",
            en: "Pursue scientific collaboration",
          },
          detail: {
            tr: "40 hazine harca, 35 bilim kazan.",
            en: "Spend 40 treasury, gain 35 science.",
          },
          effect: { money: -40, science: 35 },
        },
      ],
    },
    {
      title: { tr: "Bilim insanlarından teklif", en: "Offer from scientists" },
      description: {
        tr: "Araştırmacılar ulusal laboratuvarlar için yeni bir ortak program öneriyor.",
        en: "Researchers propose a new joint program for national laboratories.",
      },
      choices: [
        {
          title: { tr: "Programı finanse et", en: "Fund the program" },
          detail: {
            tr: "100 hazine harca, 50 bilim kazan.",
            en: "Spend 100 treasury, gain 50 science.",
          },
          effect: { money: -100, science: 50, stability: 2 },
        },
        {
          title: { tr: "Bütçeyi koru", en: "Keep the budget" },
          detail: {
            tr: "35 hazine kazan; halkın desteği hafifçe azalır.",
            en: "Gain 35 treasury; public support dips slightly.",
          },
          effect: { money: 35, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Ulaşım ağı aksaması", en: "Transport network disruption" },
      description: {
        tr: "Ana ticaret güzergâhındaki aksama kaynak akışını yavaşlatabilir.",
        en: "A disruption on the main trade route may slow resource flows.",
      },
      choices: [
        {
          title: { tr: "Onarım ekipleri gönder", en: "Send repair crews" },
          detail: {
            tr: "25 enerji harca, istikrarı 5 artır.",
            en: "Spend 25 energy, raise stability by 5.",
          },
          effect: { energy: -25, stability: 5 },
        },
        {
          title: {
            tr: "Ticaret akışını yeniden düzenle",
            en: "Reroute trade flows",
          },
          detail: {
            tr: "60 hazine harca, 25 gıda ve 20 enerji kazan.",
            en: "Spend 60 treasury, gain 25 food and 20 energy.",
          },
          effect: { money: -60, food: 25, energy: 20 },
        },
      ],
    },
    {
      title: { tr: "Teknoloji fuarı", en: "Technology fair" },
      description: {
        tr: "Ulusal firmalar uluslararası fuarda yeni iş birlikleri arıyor.",
        en: "National firms are seeking new partnerships at the international fair.",
      },
      choices: [
        {
          title: { tr: "Standı sen finanse et", en: "Sponsor the booth" },
          detail: {
            tr: "80 hazine harca, 45 bilim kazan.",
            en: "Spend 80 treasury, gain 45 science.",
          },
          effect: { money: -80, science: 45 },
        },
        {
          title: {
            tr: "Fuar gelirlerine ortak ol",
            en: "Share the fair revenue",
          },
          detail: { tr: "30 hazine kazan.", en: "Gain 30 treasury." },
          effect: { money: 30 },
        },
      ],
    },
    {
      title: { tr: "Göç dalgası", en: "Migration wave" },
      description: {
        tr: "Bölgeden gelen nitelikli iş gücü ülkene yöneliyor.",
        en: "Skilled workers from the region are heading to your country.",
      },
      choices: [
        {
          title: {
            tr: "İş gücüni hızla yerleştir",
            en: "Place the workforce quickly",
          },
          detail: {
            tr: "60 hazine kazan; istikrar 4 azalır.",
            en: "Gain 60 treasury; stability drops by 4.",
          },
          effect: { money: 60, stability: -4 },
        },
        {
          title: {
            tr: "Entegrasyon programı aç",
            en: "Open an integration program",
          },
          detail: {
            tr: "70 hazine harca, istikrarı 6 artır.",
            en: "Spend 70 treasury, raise stability by 6.",
          },
          effect: { money: -70, stability: 6 },
        },
      ],
    },
    {
      title: { tr: "Doğal afet", en: "Natural disaster" },
      description: {
        tr: "Kuzey bölgelerinde şiddetli fırtına hasara yol açtı.",
        en: "A violent storm has caused damage in the northern regions.",
      },
      choices: [
        {
          title: { tr: "Hızlı yardım seferber et", en: "Mobilize rapid aid" },
          detail: {
            tr: "140 hazine harca, istikrarı 6 artır.",
            en: "Spend 140 treasury, raise stability by 6.",
          },
          effect: { money: -140, stability: 6 },
        },
        {
          title: {
            tr: "Kısıtlı müdahalede kal",
            en: "Keep a limited response",
          },
          detail: {
            tr: "40 hazine harca; istikrar 4 azalır.",
            en: "Spend 40 treasury; stability drops by 4.",
          },
          effect: { money: -40, stability: -4 },
        },
      ],
    },
    {
      title: {
        tr: "Enerji piyasasında dalgalanma",
        en: "Energy market volatility",
      },
      description: {
        tr: "Spot enerji fiyatları gün içinde sert oynuyor.",
        en: "Spot energy prices are swinging sharply intraday.",
      },
      choices: [
        {
          title: { tr: "Fazla enerjiyi sat", en: "Sell surplus energy" },
          detail: {
            tr: "35 enerji harca, 60 hazine kazan.",
            en: "Spend 35 energy, gain 60 treasury.",
          },
          effect: { energy: -35, money: 60 },
        },
        {
          title: {
            tr: "Fiyat düşmeden satın al",
            en: "Buy before prices fall",
          },
          detail: {
            tr: "50 hazine harca, 45 enerji kazan.",
            en: "Spend 50 treasury, gain 45 energy.",
          },
          effect: { money: -50, energy: 45 },
        },
      ],
    },
    {
      title: { tr: "Genç nüfustan talep", en: "Youth demand" },
      description: {
        tr: "Gençler teknoloji ve girişimcilik için kamu desteği istiyor.",
        en: "Young people want public support for technology and entrepreneurship.",
      },
      choices: [
        {
          title: { tr: "Gençlik teknoloji fonu", en: "Youth technology fund" },
          detail: {
            tr: "90 hazine harca, 40 bilim kazan.",
            en: "Spend 90 treasury, gain 40 science.",
          },
          effect: { money: -90, science: 40 },
        },
        {
          title: {
            tr: "Talebi şimdilik ertele",
            en: "Postpone the demand for now",
          },
          detail: { tr: "İstikrar 3 artar.", en: "Stability rises by 3." },
          effect: { stability: 3 },
        },
      ],
    },
    {
      title: { tr: "Kültür elçiliği", en: "Cultural diplomacy" },
      description: {
        tr: "Yurt dışı kültür haftası ülke imajını güçlendirme fırsatı.",
        en: "An overseas culture week is a chance to strengthen the country's image.",
      },
      choices: [
        {
          title: { tr: "Büyük tanıtım kampanyası", en: "Big promo campaign" },
          detail: {
            tr: "60 hazine harca, istikrarı 5 artır.",
            en: "Spend 60 treasury, raise stability by 5.",
          },
          effect: { money: -60, stability: 5 },
        },
        {
          title: { tr: "Sembolik katılım", en: "Symbolic participation" },
          detail: {
            tr: "40 hazine kazan; istikrar 2 azalır.",
            en: "Gain 40 treasury; stability drops by 2.",
          },
          effect: { money: 40, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Liman grevi", en: "Port strike" },
      description: {
        tr: "Ana limanda işçiler greve gitti; ihracat aksamaya başladı.",
        en: "Workers at the main port have gone on strike; exports are stalling.",
      },
      choices: [
        {
          title: {
            tr: "Maaşları yükselterek sonlandır",
            en: "End it with a raise",
          },
          detail: {
            tr: "90 hazine harca, istikrarı 4 artır.",
            en: "Spend 90 treasury, raise stability by 4.",
          },
          effect: { money: -90, stability: 4 },
        },
        {
          title: { tr: "İşvereni destekle", en: "Support the employer" },
          detail: {
            tr: "50 hazine kazan; istikrar 5 azalır.",
            en: "Gain 50 treasury; stability drops by 5.",
          },
          effect: { money: 50, stability: -5 },
        },
      ],
    },
    {
      title: { tr: "Küresel finansman teklifi", en: "Global funding offer" },
      description: {
        tr: "Uluslararası fonlar kalkınma programını finanse etmeye hazır.",
        en: "International funds are ready to finance your development program.",
      },
      choices: [
        {
          title: {
            tr: "Uzun vadeli fonu kabul et",
            en: "Accept the long-term fund",
          },
          detail: {
            tr: "110 hazine harca, 50 bilim kazan.",
            en: "Spend 110 treasury, gain 50 science.",
          },
          effect: { money: -110, science: 50 },
        },
        {
          title: { tr: "Kısa vadeli borçlan", en: "Borrow short-term" },
          detail: {
            tr: "40 hazine kazan; istikrar 3 azalır.",
            en: "Gain 40 treasury; stability drops by 3.",
          },
          effect: { money: 40, stability: -3 },
        },
      ],
    },
    {
      title: { tr: "Teknoloji sızıntısı", en: "Technology leak" },
      description: {
        tr: "Yerli bir firma kritik teknolojiyi yurt dışına satmak üzere.",
        en: "A domestic firm is about to sell critical technology abroad.",
      },
      choices: [
        {
          title: { tr: "İhracatı sınırla", en: "Restrict exports" },
          detail: {
            tr: "30 bilim harca, istikrarı 3 artır.",
            en: "Spend 30 science, raise stability by 3.",
          },
          effect: { science: -30, stability: 3 },
        },
        {
          title: { tr: "Patenti sat ve geliri al", en: "Sell the patent" },
          detail: {
            tr: "10 bilim harca, 60 hazine kazan.",
            en: "Spend 10 science, gain 60 treasury.",
          },
          effect: { science: -10, money: 60 },
        },
      ],
    },
    {
      title: { tr: "Spor dünyasından zafer", en: "Sporting victory" },
      description: {
        tr: "Milli takım uluslararası turnuvayı kazandı; ülke coşkulu.",
        en: "The national team won the international tournament; the country is celebrating.",
      },
      choices: [
        {
          title: { tr: "Zaferi kutla", en: "Celebrate the victory" },
          detail: { tr: "İstikrarı 6 artır.", en: "Raise stability by 6." },
          effect: { stability: 6 },
        },
        {
          title: {
            tr: "Altyapıya yatırım çağrısı yap",
            en: "Call for infrastructure investment",
          },
          detail: {
            tr: "50 hazine harca, istikrarı 8 artır.",
            en: "Spend 50 treasury, raise stability by 8.",
          },
          effect: { money: -50, stability: 8 },
        },
      ],
    },
    {
      title: { tr: "Madencilik keşfi", en: "Mining discovery" },
      description: {
        tr: "Kuzey bölgelerinde değerli mineral yatakları bulundu.",
        en: "Valuable mineral deposits have been found in the northern regions.",
      },
      choices: [
        {
          title: { tr: "Hızlı ruhsat ver", en: "Grant quick licenses" },
          detail: {
            tr: "120 hazine kazan; istikrar 4 azalır.",
            en: "Gain 120 treasury; stability drops by 4.",
          },
          effect: { money: 120, stability: -4 },
        },
        {
          title: { tr: "Sürdürülebilir işlet", en: "Operate sustainably" },
          detail: {
            tr: "30 enerji harca, 70 hazine kazan.",
            en: "Spend 30 energy, gain 70 treasury.",
          },
          effect: { energy: -30, money: 70 },
        },
      ],
    },
    {
      title: { tr: "Siber saldırı", en: "Cyberattack" },
      description: {
        tr: "Kamu sistemlerine yönelik koordineli siber saldırı tespit edildi.",
        en: "A coordinated cyberattack on public systems has been detected.",
      },
      choices: [
        {
          title: {
            tr: "Savunmayı hızla güçlendir",
            en: "Quickly strengthen defenses",
          },
          detail: {
            tr: "90 hazine harca, istikrarı 3 artır.",
            en: "Spend 90 treasury, raise stability by 3.",
          },
          effect: { money: -90, stability: 3 },
        },
        {
          title: { tr: "İzleme aracını sat", en: "Sell the monitoring tool" },
          detail: {
            tr: "25 bilim harca, 30 hazine kazan.",
            en: "Spend 25 science, gain 30 treasury.",
          },
          effect: { science: -25, money: 30 },
        },
      ],
    },
  ];

  data.randomEvents = randomEvents;
})(globalThis);
