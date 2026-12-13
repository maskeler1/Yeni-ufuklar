"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const randomEvents = [
    {
      title: "Kuraklık tehdidi",
      description:
        "Yağışlar azaldı; tarım bölgeleri sezon sonunda zorlanabilir.",
      choices: [
        {
          title: "Acil gıda ithalatı",
          detail: "120 hazine harca, 55 gıda kazan.",
          effect: { money: -120, food: 55 },
        },
        {
          title: "Su tasarrufu programı",
          detail: "30 enerji harca, istikrarı 4 artır.",
          effect: { energy: -30, stability: 4 },
        },
      ],
    },
    {
      title: "Küresel talep artışı",
      description:
        "Yeni pazarlar ürünlerine ilgi gösteriyor. Bu fırsatı nasıl değerlendireceksin?",
      choices: [
        {
          title: "Üretimi hızlandır",
          detail: "80 hazine ve 20 enerji harca, 150 hazine kazan.",
          effect: { money: 70, energy: -20, stability: 1 },
        },
        {
          title: "Bilimsel iş birliğine yönel",
          detail: "40 hazine harca, 35 bilim kazan.",
          effect: { money: -40, science: 35 },
        },
      ],
    },
    {
      title: "Bilim insanlarından teklif",
      description:
        "Araştırmacılar ulusal laboratuvarlar için yeni bir ortak program öneriyor.",
      choices: [
        {
          title: "Programı finanse et",
          detail: "100 hazine harca, 50 bilim kazan.",
          effect: { money: -100, science: 50, stability: 2 },
        },
        {
          title: "Bütçeyi koru",
          detail: "35 hazine kazan; halkın desteği hafifçe azalır.",
          effect: { money: 35, stability: -2 },
        },
      ],
    },
    {
      title: "Ulaşım ağı aksaması",
      description:
        "Ana ticaret güzergâhındaki aksama kaynak akışını yavaşlatabilir.",
      choices: [
        {
          title: "Onarım ekipleri gönder",
          detail: "25 enerji harca, istikrarı 5 artır.",
          effect: { energy: -25, stability: 5 },
        },
        {
          title: "Ticaret akışını yeniden düzenle",
          detail: "60 hazine harca, 25 gıda ve 20 enerji kazan.",
          effect: { money: -60, food: 25, energy: 20 },
        },
      ],
    },
    {
      title: "Teknoloji fuarı",
      description:
        "Ulusal firmalar uluslararası fuarda yeni iş birlikleri arıyor.",
      choices: [
        {
          title: "Standı sen finanse et",
          detail: "80 hazine harca, 45 bilim kazan.",
          effect: { money: -80, science: 45 },
        },
        {
          title: "Fuar gelirlerine ortak ol",
          detail: "30 hazine kazan.",
          effect: { money: 30 },
        },
      ],
    },
    {
      title: "Göç dalgası",
      description: "Bölgeden gelen nitelikli iş gücü ülkene yöneliyor.",
      choices: [
        {
          title: "İş gücüni hızla yerleştir",
          detail: "60 hazine kazan; istikrar 4 azalır.",
          effect: { money: 60, stability: -4 },
        },
        {
          title: "Entegrasyon programı aç",
          detail: "70 hazine harca, istikrarı 6 artır.",
          effect: { money: -70, stability: 6 },
        },
      ],
    },
    {
      title: "Doğal afet",
      description: "Kuzey bölgelerinde şiddetli fırtına hasara yol açtı.",
      choices: [
        {
          title: "Hızlı yardım seferber et",
          detail: "140 hazine harca, istikrarı 6 artır.",
          effect: { money: -140, stability: 6 },
        },
        {
          title: "Kısıtlı müdahalede kal",
          detail: "40 hazine harca; istikrar 4 azalır.",
          effect: { money: -40, stability: -4 },
        },
      ],
    },
    {
      title: "Enerji piyasasında dalgalanma",
      description: "Spot enerji fiyatları gün içinde sert oynuyor.",
      choices: [
        {
          title: "Fazla enerjiyi sat",
          detail: "35 enerji harca, 60 hazine kazan.",
          effect: { energy: -35, money: 60 },
        },
        {
          title: "Fiyat düşmeden satın al",
          detail: "50 hazine harca, 45 enerji kazan.",
          effect: { money: -50, energy: 45 },
        },
      ],
    },
    {
      title: "Genç nüfustan talep",
      description:
        "Gençler teknoloji ve girişimcilik için kamu desteği istiyor.",
      choices: [
        {
          title: "Gençlik teknoloji fonu",
          detail: "90 hazine harca, 40 bilim kazan.",
          effect: { money: -90, science: 40 },
        },
        {
          title: "Talebi şimdilik ertele",
          detail: "İstikrar 3 artar.",
          effect: { stability: 3 },
        },
      ],
    },
    {
      title: "Kültür elçiliği",
      description: "Yurt dışı kültür haftası ülke imajını güçlendirme fırsatı.",
      choices: [
        {
          title: "Büyük tanıtım kampanyası",
          detail: "60 hazine harca, istikrarı 5 artır.",
          effect: { money: -60, stability: 5 },
        },
        {
          title: "Sembolik katılım",
          detail: "40 hazine kazan; istikrar 2 azalır.",
          effect: { money: 40, stability: -2 },
        },
      ],
    },
    {
      title: "Liman grevi",
      description: "Ana limanda işçiler greve gitti; ihracat aksamaya başladı.",
      choices: [
        {
          title: "Maaşları yükselterek sonlandır",
          detail: "90 hazine harca, istikrarı 4 artır.",
          effect: { money: -90, stability: 4 },
        },
        {
          title: "İşvereni destekle",
          detail: "50 hazine kazan; istikrar 5 azalır.",
          effect: { money: 50, stability: -5 },
        },
      ],
    },
    {
      title: "Küresel finansman teklifi",
      description:
        "Uluslararası fonlar kalkınma programını finanse etmeye hazır.",
      choices: [
        {
          title: "Uzun vadeli fonu kabul et",
          detail: "110 hazine harca, 50 bilim kazan.",
          effect: { money: -110, science: 50 },
        },
        {
          title: "Kısa vadeli borçlan",
          detail: "40 hazine kazan; istikrar 3 azalır.",
          effect: { money: 40, stability: -3 },
        },
      ],
    },
    {
      title: "Teknoloji sızıntısı",
      description:
        "Yerli bir firma kritik teknolojiyi yurt dışına satmak üzere.",
      choices: [
        {
          title: "İhracatı sınırla",
          detail: "30 bilim harca, istikrarı 3 artır.",
          effect: { science: -30, stability: 3 },
        },
        {
          title: "Patenti sat ve geliri al",
          detail: "10 bilim harca, 60 hazine kazan.",
          effect: { science: -10, money: 60 },
        },
      ],
    },
    {
      title: "Spor dünyasından zafer",
      description: "Milli takım uluslararası turnuvayı kazandı; ülke coşkulu.",
      choices: [
        {
          title: "Zaferi kutla",
          detail: "İstikrarı 6 artır.",
          effect: { stability: 6 },
        },
        {
          title: "Altyapıya yatırım çağrısı yap",
          detail: "50 hazine harca, istikrarı 8 artır.",
          effect: { money: -50, stability: 8 },
        },
      ],
    },
    {
      title: "Madencilik keşfi",
      description: "Kuzey bölgelerinde değerli mineral yatakları bulundu.",
      choices: [
        {
          title: "Hızlı ruhsat ver",
          detail: "120 hazine kazan; istikrar 4 azalır.",
          effect: { money: 120, stability: -4 },
        },
        {
          title: "Sürdürülebilir işlet",
          detail: "30 enerji harca, 70 hazine kazan.",
          effect: { energy: -30, money: 70 },
        },
      ],
    },
    {
      title: "Siber saldırı",
      description:
        "Kamu sistemlerine yönelik koordineli siber saldırı tespit edildi.",
      choices: [
        {
          title: "Savunmayı hızla güçlendir",
          detail: "90 hazine harca, istikrarı 3 artır.",
          effect: { money: -90, stability: 3 },
        },
        {
          title: "İzleme aracını sat",
          detail: "25 bilim harca, 30 hazine kazan.",
          effect: { science: -25, money: 30 },
        },
      ],
    },
  ];

  data.randomEvents = randomEvents;
})(globalThis);
