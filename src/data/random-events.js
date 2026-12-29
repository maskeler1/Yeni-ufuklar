"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const randomEvents = [
    {
      title: { tr: "Kuraklık tehdidi", en: "Drought threat" },
      // 2. aşama: yalnız yaz ve sonbaharda çıkar.
      seasons: ["yaz", "sonbahar"],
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
            tr: "18 hazine harca, istikrarı 4 artır.",
            en: "Spend 18 treasury, raise stability by 4.",
          },
          effect: { money: -18, stability: 4 },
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
            tr: "58 hazine kazan, istikrarı 1 artır.",
            en: "Gain 58 treasury, raise stability by 1.",
          },
          effect: { money: 58, stability: 1 },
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
            tr: "15 hazine harca, istikrarı 5 artır.",
            en: "Spend 15 treasury, raise stability by 5.",
          },
          effect: { money: -15, stability: 5 },
        },
        {
          title: {
            tr: "Ticaret akışını yeniden düzenle",
            en: "Reroute trade flows",
          },
          detail: {
            tr: "60 hazine harca, 25 gıda kazan.",
            en: "Spend 60 treasury, gain 25 food.",
          },
          effect: { money: -60, food: 25 },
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
            tr: "İş gücünü hızla yerleştir",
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
      // Fırtına: kış, ilkbahar ve sonbahar.
      seasons: ["kis", "ilkbahar", "sonbahar"],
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
        tr: "Petrol piyasasında dalgalanma",
        en: "Oil market volatility",
      },
      description: {
        tr: "Ham petrol fiyatları gün içinde sert oynuyor; akaryakıt zammı kapıda.",
        en: "Crude oil prices are swinging sharply; fuel price hikes loom.",
      },
      choices: [
        {
          title: {
            tr: "Stratejik stoktan sat",
            en: "Sell from strategic stock",
          },
          detail: {
            tr: "45 hazine kazan, istikrar 2 azalır.",
            en: "Gain 45 treasury, lose 2 stability.",
          },
          effect: { money: 45, stability: -2 },
        },
        {
          title: { tr: "Akaryakıt fiyatını sabitle", en: "Freeze fuel prices" },
          detail: {
            tr: "50 hazine harca, istikrarı 3 artır.",
            en: "Spend 50 treasury, raise stability by 3.",
          },
          effect: { money: -50, stability: 3 },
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
          detail: { tr: "52 hazine kazan.", en: "Gain 52 treasury." },
          effect: { money: 52 },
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
    {
      title: {
        tr: "Enerji tasarrufu kampanyası",
        en: "Energy saving campaign",
      },
      description: {
        tr: "Hane ve fabrikalarda elektrik tüketimi düşürülmeye çalışılıyor; faturalar dertte.",
        en: "Households and factories are asked to cut power use as bills climb.",
      },
      choices: [
        {
          title: { tr: "Kampanyayı başlat", en: "Launch the campaign" },
          detail: {
            tr: "60 hazine harca, istikrarı 4 artır.",
            en: "Spend 60 treasury, raise stability by 4.",
          },
          effect: { money: -60, stability: 4 },
        },
        {
          title: { tr: "Gönüllülere teşekkür et", en: "Thank the volunteers" },
          detail: { tr: "İstikrarı 3 artır.", en: "Raise stability by 3." },
          effect: { stability: 3 },
        },
      ],
    },
    {
      title: { tr: "Deniz suyu arıtma tesisi", en: "Desalination plant" },
      description: {
        tr: "Kıyı şehirleri için içme suyu üretimi planlanıyor.",
        en: "Coastal cities plan to produce drinking water.",
      },
      choices: [
        {
          title: { tr: "Tesisi kur", en: "Build the plant" },
          detail: {
            tr: "192 hazine harca, 50 gıda kazan.",
            en: "Spend 192 treasury, gain 50 food.",
          },
          effect: { money: -192, food: 50 },
        },
        {
          title: { tr: "Projeyi ertele", en: "Postpone the project" },
          detail: { tr: "5 istikrar kaybet.", en: "Lose 5 stability." },
          effect: { stability: -5 },
        },
      ],
    },
    {
      title: {
        tr: "Uluslararası film festivali",
        en: "International film festival",
      },
      description: {
        tr: "Şehrin sinema turizmi için güçlü bir tanıtım fırsatı.",
        en: "A strong branding chance for the city's film tourism.",
      },
      choices: [
        {
          title: { tr: "Festivali düzenle", en: "Host the festival" },
          detail: {
            tr: "150 hazine harca, 6 istikrar kazan.",
            en: "Spend 150 treasury, gain 6 stability.",
          },
          effect: { money: -150, stability: 6 },
        },
        {
          title: { tr: "Sponsor bul", en: "Find a sponsor" },
          detail: {
            tr: "40 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 40 treasury, lose 2 stability.",
          },
          effect: { money: 40, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Tohum bankası projesi", en: "Seed bank project" },
      description: {
        tr: "Kuraklığa dayanıklı tohumlar tarıma kazandırılıyor.",
        en: "Drought-resistant seeds are being introduced to farming.",
      },
      choices: [
        {
          title: { tr: "Bankayı kur", en: "Set up the bank" },
          detail: {
            tr: "106 hazine harca, 45 gıda kazan.",
            en: "Spend 106 treasury, gain 45 food.",
          },
          effect: { money: -106, food: 45 },
        },
        {
          title: { tr: "Dışarıdan al", en: "Import instead" },
          detail: {
            tr: "60 hazine harca, 25 gıda kazan.",
            en: "Spend 60 treasury, gain 25 food.",
          },
          effect: { money: -60, food: 25 },
        },
      ],
    },
    {
      title: { tr: "Yerli yazılım ihalesi", en: "Domestic software tender" },
      description: {
        tr: "Kamu kurumları için yerli yazılım alımı başlatılıyor.",
        en: "Government agencies start procuring domestic software.",
      },
      choices: [
        {
          title: { tr: "İhaleyi aç", en: "Open the tender" },
          detail: {
            tr: "160 hazine harca, 12 bilim kazan.",
            en: "Spend 160 treasury, gain 12 science.",
          },
          effect: { money: -160, science: 12 },
        },
        {
          title: { tr: "Açık rekabet", en: "Open competition" },
          detail: {
            tr: "8 bilim kazan, 20 hazine kazan.",
            en: "Gain 8 science and 20 treasury.",
          },
          effect: { science: 8, money: 20 },
        },
      ],
    },
    {
      title: { tr: "Uzaktan çalışma teşviki", en: "Remote work incentive" },
      description: {
        tr: "Büyük şehirlerde trafik yükü ve maliyetler azalıyor.",
        en: "Traffic load and costs drop in major cities.",
      },
      choices: [
        {
          title: { tr: "Teşviki ver", en: "Offer the incentive" },
          detail: {
            tr: "90 hazine harca, 4 istikrar kazan.",
            en: "Spend 90 treasury, gain 4 stability.",
          },
          effect: { money: -90, stability: 4 },
        },
        {
          title: { tr: "Vergi indirimi", en: "Tax break" },
          detail: {
            tr: "120 hazine harca, 6 istikrar kazan.",
            en: "Spend 120 treasury, gain 6 stability.",
          },
          effect: { money: -120, stability: 6 },
        },
      ],
    },
    {
      title: { tr: "Jeotermal sondaj", en: "Geothermal drilling" },
      description: {
        tr: "İç bölgelerde jeotermal kaynak aranıyor; bölge halkı ucuz ısınma bekliyor.",
        en: "A geothermal source is sought inland; locals hope for cheap heating.",
      },
      choices: [
        {
          title: { tr: "Sondaja başla", en: "Start drilling" },
          detail: {
            tr: "120 hazine harca, istikrarı 3 artır.",
            en: "Spend 120 treasury, raise stability by 3.",
          },
          effect: { money: -120, stability: 3 },
        },
        {
          title: { tr: "Danışman çağır", en: "Call a consultant" },
          detail: {
            tr: "60 hazine harca, 8 bilim kazan.",
            en: "Spend 60 treasury, gain 8 science.",
          },
          effect: { money: -60, science: 8 },
        },
      ],
    },
    {
      title: {
        tr: "Öğretmen yetiştirme programı",
        en: "Teacher training program",
      },
      description: {
        tr: "Eğitim kalitesini yükseltmek için kapsamlı bir kurs.",
        en: "A broad course to raise education quality.",
      },
      choices: [
        {
          title: { tr: "Programı başlat", en: "Start the program" },
          detail: {
            tr: "110 hazine harca, 10 bilim kazan.",
            en: "Spend 110 treasury, gain 10 science.",
          },
          effect: { money: -110, science: 10 },
        },
        {
          title: { tr: "Stajyerleri görevlendir", en: "Assign interns" },
          detail: {
            tr: "35 hazine harca, 5 bilim ve 2 istikrar kazan.",
            en: "Spend 35 treasury, gain 5 science and 2 stability.",
          },
          effect: { money: -35, science: 5, stability: 2 },
        },
      ],
    },
    {
      title: { tr: "Orman yangını önlemi", en: "Forest fire prevention" },
      description: {
        tr: "Kurak mevsim öncesi ormanlar için erken uyarı ağı kuruluyor.",
        en: "An early-warning network goes up before the dry season.",
      },
      choices: [
        {
          title: { tr: "Ağı kur", en: "Build the network" },
          detail: {
            tr: "139 hazine harca, istikrarı 5 artır.",
            en: "Spend 139 treasury, raise stability by 5.",
          },
          effect: { money: -139, stability: 5 },
        },
        {
          title: { tr: "Helikopter kirala", en: "Rent a helicopter" },
          detail: {
            tr: "90 hazine harca, 3 istikrar kazan.",
            en: "Spend 90 treasury, gain 3 stability.",
          },
          effect: { money: -90, stability: 3 },
        },
      ],
    },
    {
      title: { tr: "Kadın girişimcilik fonu", en: "Women entrepreneurs fund" },
      description: {
        tr: "Küçük işletmeler için düşük faizli kredi havuzu.",
        en: "A low-interest credit pool for small businesses.",
      },
      choices: [
        {
          title: { tr: "Fonu kur", en: "Set up the fund" },
          detail: {
            tr: "140 hazine harca, 7 istikrar kazan.",
            en: "Spend 140 treasury, gain 7 stability.",
          },
          effect: { money: -140, stability: 7 },
        },
        {
          title: { tr: "Faiz desteği ver", en: "Subsidise the rate" },
          detail: {
            tr: "70 hazine harca, 4 istikrar kazan.",
            en: "Spend 70 treasury, gain 4 stability.",
          },
          effect: { money: -70, stability: 4 },
        },
      ],
    },
    {
      title: { tr: "Yüksek hızlı tren hattı", en: "High-speed rail line" },
      description: {
        tr: "İki büyük şehir arasındaki süreyi kısaltma projesi.",
        en: "A project to cut travel time between two big cities.",
      },
      choices: [
        {
          title: { tr: "Hattı planla", en: "Plan the line" },
          detail: {
            tr: "200 hazine harca, istikrarı 10 artır.",
            en: "Spend 200 treasury, raise stability by 10.",
          },
          effect: { money: -200, stability: 10 },
        },
        {
          title: { tr: "Fizibilite yap", en: "Run a feasibility study" },
          detail: {
            tr: "50 hazine harca, 6 bilim kazan.",
            en: "Spend 50 treasury, gain 6 science.",
          },
          effect: { money: -50, science: 6 },
        },
      ],
    },
    {
      title: { tr: "Siber güvenlik tatbikatı", en: "Cybersecurity drill" },
      description: {
        tr: "Kritik altyapılara yönelik saldırılar sınanıyor.",
        en: "Attacks on critical infrastructure are being rehearsed.",
      },
      choices: [
        {
          title: { tr: "Tatbikatı yap", en: "Run the drill" },
          detail: {
            tr: "80 hazine harca, 9 bilim kazan.",
            en: "Spend 80 treasury, gain 9 science.",
          },
          effect: { money: -80, science: 9 },
        },
        {
          title: { tr: "Ekipleri eğit", en: "Train the teams" },
          detail: {
            tr: "55 hazine harca, 6 bilim kazan.",
            en: "Spend 55 treasury, gain 6 science.",
          },
          effect: { money: -55, science: 6 },
        },
      ],
    },
    {
      title: { tr: "Zeytin hasadı", en: "Olive harvest" },
      description: {
        tr: "Bu sezon rekolte beklentisinin üzerinde gerçekleşti.",
        en: "This season's yield comes in above expectation.",
      },
      choices: [
        {
          title: { tr: "Depoyu doldur", en: "Fill the storehouse" },
          detail: {
            tr: "70 hazine kazan, 30 gıda kazan.",
            en: "Gain 70 treasury and 30 food.",
          },
          effect: { money: 70, food: 30 },
        },
        {
          title: { tr: "İhracata gönder", en: "Ship it for export" },
          detail: {
            tr: "45 hazine kazan, 20 gıda kazan.",
            en: "Gain 45 treasury and 20 food.",
          },
          effect: { money: 45, food: 20 },
        },
      ],
    },
    {
      title: { tr: "Gençlik merkezleri", en: "Youth centers" },
      description: {
        tr: "Mahallelerde spor ve kültür için yeni alanlar açılıyor.",
        en: "New spaces for sport and culture open in neighbourhoods.",
      },
      choices: [
        {
          title: { tr: "Merkezleri aç", en: "Open the centres" },
          detail: {
            tr: "120 hazine harca, 8 istikrar kazan.",
            en: "Spend 120 treasury, gain 8 stability.",
          },
          effect: { money: -120, stability: 8 },
        },
        {
          title: { tr: "Gönüllü destek", en: "Volunteer support" },
          detail: {
            tr: "40 hazine harca, 4 istikrar kazan.",
            en: "Spend 40 treasury, gain 4 stability.",
          },
          effect: { money: -40, stability: 4 },
        },
      ],
    },
    {
      title: { tr: "Tedarik zinciri krizi", en: "Supply chain disruption" },
      description: {
        tr: "Limanlarda gecikmeler üretim planlarını aksatıyor.",
        en: "Port delays disrupt production plans.",
      },
      choices: [
        {
          title: { tr: "Ek sefer koy", en: "Add extra runs" },
          detail: {
            tr: "112 hazine harca, istikrar 3 azalır.",
            en: "Spend 112 treasury, lose 3 stability.",
          },
          effect: { money: -112, stability: -3 },
        },
        {
          title: { tr: "Stok devri", en: "Draw down stock" },
          detail: {
            tr: "25 gıda ve 2 istikrar kaybet.",
            en: "Lose 25 food and 2 stability.",
          },
          effect: { food: -25, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Astronomi gözlemevi", en: "Astronomy observatory" },
      description: {
        tr: "Dağlık bölgede uluslararası bir gözlemevi kuruluyor.",
        en: "An international observatory is built in the mountains.",
      },
      choices: [
        {
          title: { tr: "Gözlemevini kur", en: "Build the observatory" },
          detail: {
            tr: "200 hazine harca, 16 bilim kazan.",
            en: "Spend 200 treasury, gain 16 science.",
          },
          effect: { money: -200, science: 16 },
        },
        {
          title: { tr: "Ortaklık öner", en: "Propose a partnership" },
          detail: {
            tr: "9 bilim kazan, 30 hazine kazan.",
            en: "Gain 9 science and 30 treasury.",
          },
          effect: { science: 9, money: 30 },
        },
      ],
    },
    // 0.17.0 — 32 olay 3 yılda her birini 5 kez tekrarlatıyordu; 16 yeni olay.
    {
      title: {
        tr: "Üniversite sıralamasında yükseliş",
        en: "University ranking rise",
      },
      description: {
        tr: "Bir devlet üniversitesi dünya sıralamasında ilk 200'e girdi; araştırmacılar destek bekliyor.",
        en: "A state university entered the world top 200; researchers are hoping for support.",
      },
      choices: [
        {
          title: { tr: "Burs programı aç", en: "Open a scholarship program" },
          detail: {
            tr: "80 hazine harca, 40 bilim kazan.",
            en: "Spend 80 treasury, gain 40 science.",
          },
          effect: { money: -80, science: 40 },
        },
        {
          title: { tr: "Başarıyı duyur", en: "Announce the success" },
          detail: { tr: "Istikrarı 3 artır.", en: "Raise stability by 3." },
          effect: { stability: 3 },
        },
      ],
    },
    {
      title: {
        tr: "Balıkçılık sezonu bereketli",
        en: "Bountiful fishing season",
      },
      description: {
        tr: "Kıyı bölgelerinde av beklenenden iyi geçti; soğuk zincir yetersiz kalıyor.",
        en: "Coastal catches beat expectations, but cold storage is running short.",
      },
      choices: [
        {
          title: {
            tr: "Soğuk zincire yatırım yap",
            en: "Invest in cold storage",
          },
          detail: {
            tr: "60 hazine harca, 45 gıda kazan.",
            en: "Spend 60 treasury, gain 45 food.",
          },
          effect: { money: -60, food: 45 },
        },
        {
          title: { tr: "Taze sat", en: "Sell it fresh" },
          detail: { tr: "40 hazine kazan.", en: "Gain 40 treasury." },
          effect: { money: 40 },
        },
      ],
    },
    {
      title: { tr: "Konut fiyatları tırmanıyor", en: "Housing prices climb" },
      description: {
        tr: "Büyük şehirlerde kiralar bir yılda ikiye katlandı; gençler tepkili.",
        en: "Rents in big cities doubled in a year and young people are angry.",
      },
      choices: [
        {
          title: { tr: "Sosyal konut yap", en: "Build social housing" },
          detail: {
            tr: "150 hazine harca, istikrarı 6 artır.",
            en: "Spend 150 treasury, raise stability by 6.",
          },
          effect: { money: -150, stability: 6 },
        },
        {
          title: { tr: "Piyasaya bırak", en: "Leave it to the market" },
          detail: {
            tr: "20 hazine kazan, 5 istikrar kaybet.",
            en: "Gain 20 treasury, lose 5 stability.",
          },
          effect: { money: 20, stability: -5 },
        },
      ],
    },
    {
      title: { tr: "Turizmde rekor sezon", en: "Record tourism season" },
      description: {
        tr: "Yabancı ziyaretçi sayısı rekor kırdı; oteller dolu.",
        en: "Foreign visitor numbers hit a record and hotels are full.",
      },
      choices: [
        {
          title: { tr: "Turizm gelirini topla", en: "Collect tourism revenue" },
          detail: { tr: "70 hazine kazan.", en: "Gain 70 treasury." },
          effect: { money: 70 },
        },
        {
          title: {
            tr: "Kültür mirasına yatırım yap",
            en: "Invest in heritage sites",
          },
          detail: {
            tr: "40 hazine harca, istikrarı 5 artır.",
            en: "Spend 40 treasury, raise stability by 5.",
          },
          effect: { money: -40, stability: 5 },
        },
      ],
    },
    {
      title: { tr: "Çekirge sürüsü", en: "Locust swarm" },
      seasons: ["yaz"],
      description: {
        tr: "Güney ovalarında çekirge sürüsü görüldü; ekinler tehlikede.",
        en: "A locust swarm has been spotted over the southern plains and crops are at risk.",
      },
      choices: [
        {
          title: { tr: "İlaçlama yap", en: "Spray the fields" },
          detail: {
            tr: "90 hazine harca, 10 gıda kaybet.",
            en: "Spend 90 treasury, lose 10 food.",
          },
          effect: { money: -90, food: -10 },
        },
        {
          title: { tr: "Bekle ve gör", en: "Wait and see" },
          detail: { tr: "60 gıda kaybet.", en: "Lose 60 food." },
          effect: { food: -60 },
        },
      ],
    },
    {
      title: {
        tr: "Yapay zekâ girişimine teklif",
        en: "Offer for an AI start-up",
      },
      description: {
        tr: "Yerli bir yapay zekâ şirketine yabancı bir dev satın alma teklifi verdi.",
        en: "A foreign giant has made a takeover offer for a domestic AI company.",
      },
      choices: [
        {
          title: {
            tr: "Devlet fonuyla destekle",
            en: "Back it with a state fund",
          },
          detail: {
            tr: "110 hazine harca, 55 bilim kazan.",
            en: "Spend 110 treasury, gain 55 science.",
          },
          effect: { money: -110, science: 55 },
        },
        {
          title: { tr: "Satışa izin ver", en: "Allow the sale" },
          detail: {
            tr: "80 hazine kazan, 10 bilim harca.",
            en: "Gain 80 treasury, spend 10 science.",
          },
          effect: { money: 80, science: -10 },
        },
      ],
    },
    {
      title: {
        tr: "Ulusal aşı kampanyası",
        en: "National vaccination campaign",
      },
      seasons: ["sonbahar", "kis"],
      description: {
        tr: "Sağlık uzmanları mevsimsel salgına karşı geniş bir aşı kampanyası öneriyor.",
        en: "Health experts recommend a broad vaccination drive before the flu season.",
      },
      choices: [
        {
          title: { tr: "Kampanyayı başlat", en: "Start the campaign" },
          detail: {
            tr: "70 hazine harca, istikrarı 5 artır.",
            en: "Spend 70 treasury, raise stability by 5.",
          },
          effect: { money: -70, stability: 5 },
        },
        {
          title: { tr: "Gönüllülüğe bırak", en: "Keep it voluntary" },
          detail: { tr: "2 istikrar kaybet.", en: "Lose 2 stability." },
          effect: { stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Kar fırtınası", en: "Blizzard" },
      seasons: ["kis"],
      description: {
        tr: "Doğu illerinde yollar kapandı, köyler ulaşımsız kaldı.",
        en: "Roads in the eastern provinces are closed and villages are cut off.",
      },
      choices: [
        {
          title: { tr: "Yolları aç", en: "Clear the roads" },
          detail: {
            tr: "60 hazine harca, istikrarı 2 artır.",
            en: "Spend 60 treasury, raise stability by 2.",
          },
          effect: { money: -60, stability: 2 },
        },
        {
          title: {
            tr: "Fırtınanın geçmesini bekle",
            en: "Wait for the storm to pass",
          },
          detail: {
            tr: "20 gıda kaybet, 3 istikrar kaybet.",
            en: "Lose 20 food, lose 3 stability.",
          },
          effect: { food: -20, stability: -3 },
        },
      ],
    },
    {
      title: { tr: "Sel baskını", en: "Flash floods" },
      seasons: ["ilkbahar"],
      description: {
        tr: "Bahar yağmurları dereleri taşırdı; tarım arazileri su altında.",
        en: "Spring rains overflowed the rivers and farmland is under water.",
      },
      choices: [
        {
          title: { tr: "Set ve kanal yap", en: "Build levees and channels" },
          detail: {
            tr: "130 hazine harca, istikrarı 3 artır.",
            en: "Spend 130 treasury, raise stability by 3.",
          },
          effect: { money: -130, stability: 3 },
        },
        {
          title: { tr: "Zarar tespitiyle yetin", en: "Only assess the damage" },
          detail: {
            tr: "35 gıda kaybet, 2 istikrar kaybet.",
            en: "Lose 35 food, lose 2 stability.",
          },
          effect: { food: -35, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Hasat bayramı", en: "Harvest festival" },
      seasons: ["sonbahar"],
      description: {
        tr: "Ambarlar doldu; köylerde hasat bayramı için hazırlık var.",
        en: "Granaries are full and villages are preparing a harvest festival.",
      },
      choices: [
        {
          title: { tr: "Bayramı kutla", en: "Celebrate the festival" },
          detail: {
            tr: "30 hazine harca, istikrarı 4 artır.",
            en: "Spend 30 treasury, raise stability by 4.",
          },
          effect: { money: -30, stability: 4 },
        },
        {
          title: { tr: "Fazlayı ihraç et", en: "Export the surplus" },
          detail: {
            tr: "50 hazine kazan, 20 gıda kaybet.",
            en: "Gain 50 treasury, lose 20 food.",
          },
          effect: { money: 50, food: -20 },
        },
      ],
    },
    {
      title: {
        tr: "Yurt dışındaki vatandaşlardan yatırım",
        en: "Diaspora investment",
      },
      description: {
        tr: "Yurt dışında yaşayan vatandaşlar büyük bir yatırım fonu kurmak istiyor.",
        en: "Citizens living abroad want to set up a large investment fund.",
      },
      choices: [
        {
          title: { tr: "Fonu kabul et", en: "Accept the fund" },
          detail: {
            tr: "100 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 100 treasury, lose 2 stability.",
          },
          effect: { money: 100, stability: -2 },
        },
        {
          title: { tr: "Yerli sermayeyi koru", en: "Protect domestic capital" },
          detail: { tr: "Istikrarı 2 artır.", en: "Raise stability by 2." },
          effect: { stability: 2 },
        },
      ],
    },
    {
      title: { tr: "Patent başvurusu patlaması", en: "Patent filing boom" },
      description: {
        tr: "Patent ofisine başvurular bir yılda üç katına çıktı; dosyalar birikiyor.",
        en: "Patent filings tripled in a year and applications are piling up.",
      },
      choices: [
        {
          title: { tr: "Patent ofisini büyüt", en: "Expand the patent office" },
          detail: {
            tr: "60 hazine harca, 35 bilim kazan.",
            en: "Spend 60 treasury, gain 35 science.",
          },
          effect: { money: -60, science: 35 },
        },
        {
          title: { tr: "Başvuru harcını artır", en: "Raise the filing fee" },
          detail: { tr: "35 hazine kazan.", en: "Gain 35 treasury." },
          effect: { money: 35 },
        },
      ],
    },
    {
      title: { tr: "Ekmek fiyatı protestosu", en: "Bread price protest" },
      description: {
        tr: "Un fiyatları yükselince fırınlar zam yaptı; meydanlarda protesto var.",
        en: "Bakeries raised prices after flour costs jumped and people are protesting in the squares.",
      },
      choices: [
        {
          title: { tr: "Ekmeğe destek ver", en: "Subsidise bread" },
          detail: {
            tr: "100 hazine harca, istikrarı 5 artır.",
            en: "Spend 100 treasury, raise stability by 5.",
          },
          effect: { money: -100, stability: 5 },
        },
        {
          title: { tr: "Sert tutum al", en: "Take a hard line" },
          detail: { tr: "6 istikrar kaybet.", en: "Lose 6 stability." },
          effect: { stability: -6 },
        },
      ],
    },
    {
      title: { tr: "Ulusal kütüphane ağı", en: "National library network" },
      description: {
        tr: "Eğitim bakanlığı her ilçeye modern bir kütüphane kurmayı öneriyor.",
        en: "The education ministry proposes a modern library in every district.",
      },
      choices: [
        {
          title: { tr: "Ağı kur", en: "Build the network" },
          detail: {
            tr: "90 hazine harca, 30 bilim kazan, istikrarı 2 artır.",
            en: "Spend 90 treasury, gain 30 science, raise stability by 2.",
          },
          effect: { money: -90, science: 30, stability: 2 },
        },
        {
          title: {
            tr: "Dijital arşivle başla",
            en: "Start with a digital archive",
          },
          detail: {
            tr: "30 hazine harca, 12 bilim kazan.",
            en: "Spend 30 treasury, gain 12 science.",
          },
          effect: { money: -30, science: 12 },
        },
      ],
    },
    {
      title: { tr: "Kıyıda petrol sızıntısı", en: "Coastal oil spill" },
      description: {
        tr: "Bir tanker kazası kıyıyı kirletti; balıkçılar ve turizmciler endişeli.",
        en: "A tanker accident has polluted the coast; fishers and tourism businesses are worried.",
      },
      choices: [
        {
          title: {
            tr: "Temizliği devlet üstlensin",
            en: "Let the state clean it up",
          },
          detail: {
            tr: "110 hazine harca, istikrarı 2 artır.",
            en: "Spend 110 treasury, raise stability by 2.",
          },
          effect: { money: -110, stability: 2 },
        },
        {
          title: { tr: "Şirkete fatura et", en: "Bill the shipping company" },
          detail: {
            tr: "40 hazine kazan, 15 gıda kaybet, 3 istikrar kaybet.",
            en: "Gain 40 treasury, lose 15 food, lose 3 stability.",
          },
          effect: { money: 40, food: -15, stability: -3 },
        },
      ],
    },
    {
      title: { tr: "Bilim olimpiyatı zaferi", en: "Science olympiad win" },
      description: {
        tr: "Lise öğrencileri uluslararası bilim olimpiyatında altın madalya kazandı.",
        en: "High-school students won gold at the international science olympiad.",
      },
      choices: [
        {
          title: {
            tr: "Burs ve tören düzenle",
            en: "Hold a ceremony with scholarships",
          },
          detail: {
            tr: "40 hazine harca, 20 bilim kazan, istikrarı 2 artır.",
            en: "Spend 40 treasury, gain 20 science, raise stability by 2.",
          },
          effect: { money: -40, science: 20, stability: 2 },
        },
        {
          title: { tr: "Sessizce tebrik et", en: "Congratulate quietly" },
          detail: { tr: "8 bilim kazan.", en: "Gain 8 science." },
          effect: { science: 8 },
        },
      ],
    },
    // 0.49.0 — ülkeye ve çağa özel 32 olay (madde 10, B4). countries: yalnız
    // o ülkede, era: o çağdan sonra çıkar. Seçeneklerin ikisinin de bedeli var.
    {
      title: { tr: "Fındık fiyatı krizi", en: "Hazelnut price crisis" },
      countries: ["turkiye"],
      description: {
        tr: "Karadeniz'de fındık fiyatı düştü; üreticiler devletten alım garantisi istiyor.",
        en: "Hazelnut prices fell on the Black Sea coast; growers ask the state for a purchase guarantee.",
      },
      choices: [
        {
          title: { tr: "Devlet alım yapsın", en: "Let the state buy the crop" },
          detail: {
            tr: "120 hazine harca, 25 gıda kazan, 2 istikrar kazan.",
            en: "Spend 120 treasury, gain 25 food, gain 2 stability.",
          },
          effect: { money: -120, food: 25, stability: 2 },
        },
        {
          title: {
            tr: "Fiyatı piyasa belirlesin",
            en: "Let the market set the price",
          },
          detail: {
            tr: "30 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 30 treasury, lose 2 stability.",
          },
          effect: { money: 30, stability: -2 },
        },
      ],
    },
    {
      title: {
        tr: "Boğaz'da tanker trafiği",
        en: "Tanker traffic in the Straits",
      },
      countries: ["turkiye"],
      description: {
        tr: "Boğaz'dan geçen tanker sayısı rekor kırdı; kaza riski ve geçiş ücreti tartışılıyor.",
        en: "A record number of tankers pass the Straits; accident risk and transit fees are debated.",
      },
      choices: [
        {
          title: {
            tr: "Kılavuz kaptanlığı zorunlu yap",
            en: "Make pilotage mandatory",
          },
          // 0.67.0 — eskiden "10 bilim kazan" diyordu; kılavuz kaptanlık bilim
          // getirmez, kazayı önler (madde 46).
          detail: {
            tr: "60 hazine harca, 4 istikrar kazan.",
            en: "Spend 60 treasury, gain 4 stability.",
          },
          effect: { money: -60, stability: 4 },
        },
        {
          title: { tr: "Geçiş ücretini artır", en: "Raise the transit fee" },
          detail: {
            tr: "90 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 90 treasury, lose 2 stability.",
          },
          effect: { money: 90, stability: -2 },
        },
      ],
    },
    {
      title: {
        tr: "Kapadokya'da turizm patlaması",
        en: "Tourism boom in Cappadocia",
      },
      countries: ["turkiye"],
      description: {
        tr: "Balon turları için dünyadan rezervasyon yağıyor; yerel halk kalabalıktan şikâyetçi.",
        en: "Balloon-tour bookings are pouring in from around the world; locals complain about the crowds.",
      },
      choices: [
        {
          title: {
            tr: "Kota koy, doğayı koru",
            en: "Set a quota, protect nature",
          },
          detail: {
            tr: "40 hazine harca, 3 istikrar kazan.",
            en: "Spend 40 treasury, gain 3 stability.",
          },
          effect: { money: -40, stability: 3 },
        },
        {
          title: { tr: "Kapıları aç", en: "Open the gates" },
          detail: {
            tr: "110 hazine kazan, 2 istikrar kaybet, 10 gıda kaybet.",
            en: "Gain 110 treasury, lose 2 stability, lose 10 food.",
          },
          effect: { money: 110, stability: -2, food: -10 },
        },
      ],
    },
    {
      title: { tr: "Deprem yönetmeliği", en: "Earthquake building code" },
      countries: ["turkiye"],
      description: {
        tr: "Mühendisler eski binaların güçlendirilmesi için ülke çapında bir program öneriyor.",
        en: "Engineers propose a nationwide program to retrofit old buildings.",
      },
      choices: [
        {
          title: { tr: "Programı başlat", en: "Start the program" },
          detail: {
            tr: "180 hazine harca, 5 istikrar kazan.",
            en: "Spend 180 treasury, gain 5 stability.",
          },
          effect: { money: -180, stability: 5 },
        },
        {
          title: { tr: "Önce yeni binalar", en: "New buildings first" },
          detail: {
            tr: "50 hazine harca, 2 istikrar kaybet, 5 bilim kazan.",
            en: "Spend 50 treasury, lose 2 stability, gain 5 science.",
          },
          effect: { money: -50, stability: -2, science: 5 },
        },
      ],
    },
    {
      title: {
        tr: "Teknoloji devlerine dava",
        en: "Antitrust case against tech giants",
      },
      countries: ["abd"],
      description: {
        tr: "Rekabet kurumu en büyük teknoloji şirketlerini bölmek istiyor.",
        en: "The competition authority wants to break up the biggest tech firms.",
      },
      choices: [
        {
          title: { tr: "Şirketleri böl", en: "Break them up" },
          detail: {
            tr: "80 hazine harca, 10 bilim harca, 3 istikrar kazan.",
            en: "Spend 80 treasury, spend 10 science, gain 3 stability.",
          },
          effect: { money: -80, science: -10, stability: 3 },
        },
        {
          title: { tr: "Uzlaşma yap", en: "Settle" },
          detail: {
            tr: "70 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 70 treasury, lose 2 stability.",
          },
          effect: { money: 70, stability: -2 },
        },
      ],
    },
    {
      title: {
        tr: "Kasırga sezonu hazırlığı",
        en: "Hurricane season preparations",
      },
      countries: ["abd"],
      description: {
        tr: "Meteoroloji bu yıl güçlü bir kasırga sezonu bekliyor.",
        en: "Forecasters expect a strong hurricane season this year.",
      },
      choices: [
        {
          title: {
            tr: "Kıyı savunmasını güçlendir",
            en: "Reinforce coastal defences",
          },
          detail: {
            tr: "150 hazine harca, 3 istikrar kazan.",
            en: "Spend 150 treasury, gain 3 stability.",
          },
          effect: { money: -150, stability: 3 },
        },
        {
          title: { tr: "Yalnız tahliye planı", en: "Evacuation plan only" },
          detail: {
            tr: "30 hazine harca, 20 gıda kaybet, 2 istikrar kaybet.",
            en: "Spend 30 treasury, lose 20 food, lose 2 stability.",
          },
          effect: { money: -30, food: -20, stability: -2 },
        },
      ],
    },
    {
      title: {
        tr: "Uzay şirketinden teklif",
        en: "Offer from a space company",
      },
      countries: ["abd"],
      description: {
        tr: "Özel bir uzay şirketi devlet uydularını yarı fiyatına fırlatmayı öneriyor.",
        en: "A private space firm offers to launch government satellites at half price.",
      },
      choices: [
        {
          title: { tr: "Sözleşmeyi imzala", en: "Sign the contract" },
          detail: {
            tr: "90 hazine harca, 30 bilim kazan.",
            en: "Spend 90 treasury, gain 30 science.",
          },
          effect: { money: -90, science: 30 },
        },
        {
          title: {
            tr: "Devlet ajansına kalsın",
            en: "Keep it with the state agency",
          },
          detail: {
            tr: "150 hazine harca, 20 bilim kazan, 2 istikrar kazan.",
            en: "Spend 150 treasury, gain 20 science, gain 2 stability.",
          },
          effect: { money: -150, science: 20, stability: 2 },
        },
      ],
    },
    {
      title: {
        tr: "Sağlık sigortası tartışması",
        en: "Health insurance debate",
      },
      countries: ["abd"],
      description: {
        tr: "Milyonlarca kişinin sigortası yok; reform tasarısı meclise geldi.",
        en: "Millions are uninsured; a reform bill has reached Congress.",
      },
      choices: [
        {
          title: {
            tr: "Kamu sigortasını genişlet",
            en: "Expand public insurance",
          },
          detail: {
            tr: "190 hazine harca, 5 istikrar kazan.",
            en: "Spend 190 treasury, gain 5 stability.",
          },
          effect: { money: -190, stability: 5 },
        },
        {
          title: {
            tr: "Vergi indirimiyle teşvik et",
            en: "Encourage it with tax breaks",
          },
          detail: {
            tr: "60 hazine harca, 2 istikrar kaybet.",
            en: "Spend 60 treasury, lose 2 stability.",
          },
          effect: { money: -60, stability: -2 },
        },
      ],
    },
    {
      title: {
        tr: "Otomotivde elektrik dönüşümü",
        en: "Electric shift in car making",
      },
      countries: ["almanya"],
      description: {
        tr: "Otomobil üreticileri elektrikli araçlara geçiş için devlet desteği istiyor.",
        en: "Carmakers ask for state support to switch to electric vehicles.",
      },
      choices: [
        {
          title: { tr: "Dönüşümü destekle", en: "Back the transition" },
          detail: {
            tr: "170 hazine harca, 25 bilim kazan.",
            en: "Spend 170 treasury, gain 25 science.",
          },
          effect: { money: -170, science: 25 },
        },
        {
          title: { tr: "Dizelde kal", en: "Stay with diesel" },
          detail: {
            tr: "60 hazine kazan, 2 istikrar kaybet, 5 bilim harca.",
            en: "Gain 60 treasury, lose 2 stability, spend 5 science.",
          },
          effect: { money: 60, stability: -2, science: -5 },
        },
      ],
    },
    {
      title: { tr: "Kömürden çıkış takvimi", en: "Coal exit timetable" },
      countries: ["almanya"],
      description: {
        tr: "Son kömür ocaklarının kapanma tarihi tartışılıyor; madenci kentleri kaygılı.",
        en: "The closing date of the last coal mines is debated; mining towns are anxious.",
      },
      choices: [
        {
          title: {
            tr: "Erken kapat, bölgeye yatırım yap",
            en: "Close early, invest in the region",
          },
          detail: {
            tr: "160 hazine harca, 2 istikrar kazan.",
            en: "Spend 160 treasury, gain 2 stability.",
          },
          effect: { money: -160, stability: 2 },
        },
        {
          title: { tr: "Takvimi ertele", en: "Delay the timetable" },
          detail: {
            tr: "40 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 40 treasury, lose 2 stability.",
          },
          effect: { money: 40, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Usta açığı", en: "Shortage of skilled workers" },
      countries: ["almanya"],
      description: {
        tr: "Fabrikalar usta bulamıyor; meslek okulları kontenjan artırmak istiyor.",
        en: "Factories cannot find skilled workers; vocational schools want more places.",
      },
      choices: [
        {
          title: {
            tr: "Meslek okullarını büyüt",
            en: "Expand vocational schools",
          },
          detail: {
            tr: "120 hazine harca, 15 bilim kazan, 2 istikrar kazan.",
            en: "Spend 120 treasury, gain 15 science, gain 2 stability.",
          },
          effect: { money: -120, science: 15, stability: 2 },
        },
        {
          title: {
            tr: "Yurt dışından usta getir",
            en: "Recruit workers from abroad",
          },
          detail: {
            tr: "40 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 40 treasury, lose 2 stability.",
          },
          effect: { money: 40, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Ekim bayramı güvenliği", en: "Oktoberfest security" },
      countries: ["almanya"],
      description: {
        tr: "Festivale rekor ziyaretçi bekleniyor; polis ek bütçe istiyor.",
        en: "A record crowd is expected at the festival; police ask for an extra budget.",
      },
      choices: [
        {
          title: { tr: "Ek bütçe ver", en: "Grant the budget" },
          detail: {
            tr: "70 hazine harca, 3 istikrar kazan.",
            en: "Spend 70 treasury, gain 3 stability.",
          },
          effect: { money: -70, stability: 3 },
        },
        {
          title: { tr: "Festivali küçült", en: "Scale the festival down" },
          detail: {
            tr: "20 hazine harca, 2 istikrar kaybet.",
            en: "Spend 20 treasury, lose 2 stability.",
          },
          effect: { money: -20, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Yaşlanan nüfus", en: "Ageing population" },
      countries: ["japonya"],
      description: {
        tr: "Çalışan sayısı azalıyor; bakım evleri dolu.",
        en: "The workforce is shrinking; care homes are full.",
      },
      choices: [
        {
          title: {
            tr: "Bakım robotlarına yatırım",
            en: "Invest in care robots",
          },
          detail: {
            tr: "140 hazine harca, 25 bilim kazan.",
            en: "Spend 140 treasury, gain 25 science.",
          },
          effect: { money: -140, science: 25 },
        },
        {
          title: {
            tr: "Göçmen işçi kotası aç",
            en: "Open a migrant worker quota",
          },
          detail: {
            tr: "50 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 50 treasury, lose 2 stability.",
          },
          effect: { money: 50, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Tayfun uyarısı", en: "Typhoon warning" },
      countries: ["japonya"],
      description: {
        tr: "Güçlü bir tayfun kıyıya yaklaşıyor; trenler ve limanlar risk altında.",
        en: "A strong typhoon is approaching; trains and ports are at risk.",
      },
      choices: [
        {
          title: {
            tr: "Ülkeyi bir gün durdur",
            en: "Shut the country for a day",
          },
          detail: {
            tr: "110 hazine harca, 3 istikrar kazan.",
            en: "Spend 110 treasury, gain 3 stability.",
          },
          effect: { money: -110, stability: 3 },
        },
        {
          title: { tr: "Yalnız kıyıyı boşalt", en: "Evacuate only the coast" },
          detail: {
            tr: "30 hazine harca, 20 gıda kaybet, 2 istikrar kaybet.",
            en: "Spend 30 treasury, lose 20 food, lose 2 stability.",
          },
          effect: { money: -30, food: -20, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Yarı iletken ittifakı", en: "Semiconductor alliance" },
      countries: ["japonya"],
      description: {
        tr: "Yabancı bir çip üreticisi ülkede fabrika kurmak için teşvik istiyor.",
        en: "A foreign chipmaker wants incentives to build a plant in the country.",
      },
      choices: [
        {
          title: { tr: "Teşviki ver", en: "Grant the incentive" },
          detail: {
            tr: "160 hazine harca, 30 bilim kazan.",
            en: "Spend 160 treasury, gain 30 science.",
          },
          effect: { money: -160, science: 30 },
        },
        {
          title: { tr: "Yerli şirketleri destekle", en: "Back domestic firms" },
          detail: {
            tr: "80 hazine harca, 15 bilim kazan, 2 istikrar kaybet.",
            en: "Spend 80 treasury, gain 15 science, lose 2 stability.",
          },
          effect: { money: -80, science: 15, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Balıkçılık kotası", en: "Fishing quota" },
      countries: ["japonya"],
      description: {
        tr: "Okyanusta balık azalıyor; balıkçılar kota istemiyor.",
        en: "Fish stocks are falling; fishers oppose quotas.",
      },
      choices: [
        {
          title: { tr: "Kota koy", en: "Set a quota" },
          detail: {
            tr: "25 gıda kaybet, 2 istikrar kaybet, 5 bilim kazan.",
            en: "Lose 25 food, lose 2 stability, gain 5 science.",
          },
          effect: { food: -25, stability: -2, science: 5 },
        },
        {
          title: { tr: "Kota koyma", en: "No quota" },
          detail: {
            tr: "20 gıda kazan, 2 istikrar kazan, 60 hazine harca.",
            en: "Gain 20 food, gain 2 stability, spend 60 treasury.",
          },
          effect: { food: 20, stability: 2, money: -60 },
        },
      ],
    },
    {
      title: { tr: "Amazon'da yangınlar", en: "Fires in the Amazon" },
      countries: ["brezilya"],
      description: {
        tr: "Uydu görüntüleri ormanda büyük yangınlar gösteriyor; dünya tepkili.",
        en: "Satellite images show huge fires in the rainforest; the world is alarmed.",
      },
      choices: [
        {
          title: { tr: "Orman polisini artır", en: "Expand forest police" },
          detail: {
            tr: "150 hazine harca, 2 istikrar kazan, 10 gıda kaybet.",
            en: "Spend 150 treasury, gain 2 stability, lose 10 food.",
          },
          effect: { money: -150, stability: 2, food: -10 },
        },
        {
          title: { tr: "Tarıma açılmasına göz yum", en: "Let farmland expand" },
          detail: {
            tr: "35 gıda kazan, 2 istikrar kaybet.",
            en: "Gain 35 food, lose 2 stability.",
          },
          effect: { food: 35, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Karnaval bütçesi", en: "Carnival budget" },
      countries: ["brezilya"],
      description: {
        tr: "Rio belediyesi karnaval için devlet desteği istiyor.",
        en: "Rio's city hall asks for state support for Carnival.",
      },
      choices: [
        {
          title: { tr: "Desteği ver", en: "Give the support" },
          detail: {
            tr: "90 hazine harca, 4 istikrar kazan.",
            en: "Spend 90 treasury, gain 4 stability.",
          },
          effect: { money: -90, stability: 4 },
        },
        {
          title: { tr: "Sponsorlara bırak", en: "Leave it to sponsors" },
          detail: {
            tr: "20 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 20 treasury, lose 2 stability.",
          },
          effect: { money: 20, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Soya ihracat anlaşması", en: "Soy export deal" },
      countries: ["brezilya"],
      description: {
        tr: "Büyük bir alıcı on yıllık soya anlaşması öneriyor; fiyat düşük ama sabit.",
        en: "A big buyer offers a ten-year soy deal; the price is low but fixed.",
      },
      choices: [
        {
          title: { tr: "Anlaşmayı imzala", en: "Sign the deal" },
          detail: {
            tr: "120 hazine kazan, 30 gıda kaybet.",
            en: "Gain 120 treasury, lose 30 food.",
          },
          effect: { money: 120, food: -30 },
        },
        {
          title: { tr: "Serbest piyasada kal", en: "Stay on the open market" },
          detail: {
            tr: "30 hazine harca, 2 istikrar kaybet, 10 gıda kazan.",
            en: "Spend 30 treasury, lose 2 stability, gain 10 food.",
          },
          effect: { money: -30, stability: -2, food: 10 },
        },
      ],
    },
    {
      title: { tr: "Favela dönüşümü", en: "Favela renewal" },
      countries: ["brezilya"],
      description: {
        tr: "Belediyeler gecekondu mahallelerini yenilemek için kredi istiyor.",
        en: "Cities ask for loans to renew the favelas.",
      },
      choices: [
        {
          title: { tr: "Kredi ver", en: "Grant the loans" },
          detail: {
            tr: "170 hazine harca, 5 istikrar kazan.",
            en: "Spend 170 treasury, gain 5 stability.",
          },
          effect: { money: -170, stability: 5 },
        },
        {
          title: { tr: "Polis operasyonu", en: "Police operation" },
          detail: {
            tr: "40 hazine harca, 2 istikrar kaybet.",
            en: "Spend 40 treasury, lose 2 stability.",
          },
          effect: { money: -40, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Muson gecikti", en: "The monsoon is late" },
      countries: ["hindistan"],
      description: {
        tr: "Yağmurlar iki hafta gecikti; çiftçiler ekimi erteledi.",
        en: "The rains are two weeks late; farmers have postponed planting.",
      },
      choices: [
        {
          title: { tr: "Tohum ve su yardımı", en: "Seed and water aid" },
          detail: {
            tr: "130 hazine harca, 20 gıda kazan, 2 istikrar kazan.",
            en: "Spend 130 treasury, gain 20 food, gain 2 stability.",
          },
          effect: { money: -130, food: 20, stability: 2 },
        },
        {
          title: { tr: "Tahıl stoğunu aç", en: "Release grain reserves" },
          detail: {
            tr: "40 gıda kaybet, 3 istikrar kazan.",
            en: "Lose 40 food, gain 3 stability.",
          },
          effect: { food: -40, stability: 3 },
        },
      ],
    },
    {
      title: { tr: "Yazılım ihracatı rekoru", en: "Software export record" },
      countries: ["hindistan"],
      description: {
        tr: "Yazılım şirketleri rekor ihracat yaptı; kentlerde ofis ve konut yetmiyor.",
        en: "Software firms broke export records; cities lack offices and housing.",
      },
      choices: [
        {
          title: { tr: "Teknoparklar kur", en: "Build tech parks" },
          detail: {
            tr: "140 hazine harca, 30 bilim kazan.",
            en: "Spend 140 treasury, gain 30 science.",
          },
          effect: { money: -140, science: 30 },
        },
        {
          title: { tr: "Vergiyi artır", en: "Raise the tax" },
          detail: {
            tr: "110 hazine kazan, 10 bilim harca, 2 istikrar kaybet.",
            en: "Gain 110 treasury, spend 10 science, lose 2 stability.",
          },
          effect: { money: 110, science: -10, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Hava kirliliği alarmı", en: "Air pollution alarm" },
      countries: ["hindistan"],
      description: {
        tr: "Başkentte hava kirliliği tehlikeli düzeye çıktı; okullar kapandı.",
        en: "Air pollution in the capital reached dangerous levels; schools are closed.",
      },
      choices: [
        {
          title: { tr: "Fabrikaları geçici durdur", en: "Pause factories" },
          detail: {
            tr: "120 hazine harca, 3 istikrar kazan.",
            en: "Spend 120 treasury, gain 3 stability.",
          },
          effect: { money: -120, stability: 3 },
        },
        {
          title: { tr: "Maske dağıt", en: "Hand out masks" },
          detail: {
            tr: "30 hazine harca, 2 istikrar kaybet.",
            en: "Spend 30 treasury, lose 2 stability.",
          },
          effect: { money: -30, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Demiryolu hızlandırma", en: "Railway upgrade" },
      countries: ["hindistan"],
      description: {
        tr: "Mühendisler büyük kentler arasında hızlı tren öneriyor.",
        en: "Engineers propose high-speed rail between the big cities.",
      },
      choices: [
        {
          title: { tr: "Hızlı treni yap", en: "Build the high-speed line" },
          detail: {
            tr: "190 hazine harca, 10 bilim kazan, 3 istikrar kazan.",
            en: "Spend 190 treasury, gain 10 science, gain 3 stability.",
          },
          effect: { money: -190, science: 10, stability: 3 },
        },
        {
          title: { tr: "Mevcut hatları onar", en: "Repair existing lines" },
          detail: {
            tr: "70 hazine harca, 1 istikrar kaybet.",
            en: "Spend 70 treasury, lose 1 stability.",
          },
          effect: { money: -70, stability: -1 },
        },
      ],
    },
    {
      title: { tr: "Yapay zekâ ve işsizlik", en: "AI and jobs" },
      era: "dijital",
      description: {
        tr: "Yapay zekâ büro işlerinin bir kısmını üstlendi; sendikalar eğitim programı istiyor.",
        en: "AI has taken over some office work; unions ask for a retraining program.",
      },
      choices: [
        {
          title: { tr: "Yeniden eğitim programı", en: "Retraining program" },
          detail: {
            tr: "170 hazine harca, 15 bilim kazan, 3 istikrar kazan.",
            en: "Spend 170 treasury, gain 15 science, gain 3 stability.",
          },
          effect: { money: -170, science: 15, stability: 3 },
        },
        {
          title: {
            tr: "Verimlilik kazancını al",
            en: "Take the productivity gain",
          },
          detail: {
            tr: "140 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 140 treasury, lose 2 stability.",
          },
          effect: { money: 140, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Veri sızıntısı", en: "Data leak" },
      era: "dijital",
      description: {
        tr: "Bir devlet sitesinden milyonlarca kişinin bilgisi sızdı.",
        en: "Millions of people's details leaked from a government site.",
      },
      choices: [
        {
          title: {
            tr: "Tam denetim ve tazminat",
            en: "Full audit and compensation",
          },
          detail: {
            tr: "150 hazine harca, 10 bilim harca, 2 istikrar kazan.",
            en: "Spend 150 treasury, spend 10 science, gain 2 stability.",
          },
          effect: { money: -150, science: -10, stability: 2 },
        },
        {
          title: { tr: "Sessizce kapat", en: "Patch it quietly" },
          detail: {
            tr: "20 hazine harca, 2 istikrar kaybet.",
            en: "Spend 20 treasury, lose 2 stability.",
          },
          effect: { money: -20, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Kripto para çılgınlığı", en: "Crypto craze" },
      era: "dijital",
      description: {
        tr: "Halk kripto paraya akın ediyor; merkez bankası uyarıyor.",
        en: "People are rushing into crypto; the central bank is warning.",
      },
      choices: [
        {
          title: { tr: "Sıkı düzenleme getir", en: "Bring strict rules" },
          detail: {
            tr: "40 hazine harca, 2 istikrar kaybet, 5 bilim kazan.",
            en: "Spend 40 treasury, lose 2 stability, gain 5 science.",
          },
          effect: { money: -40, stability: -2, science: 5 },
        },
        {
          title: { tr: "Serbest bırak, vergile", en: "Allow it and tax it" },
          detail: {
            tr: "100 hazine kazan, 2 istikrar kaybet.",
            en: "Gain 100 treasury, lose 2 stability.",
          },
          effect: { money: 100, stability: -2 },
        },
      ],
    },
    {
      title: {
        tr: "Sosyal medyada yalan haber",
        en: "Fake news on social media",
      },
      era: "dijital",
      description: {
        tr: "Seçmenleri kışkırtan yalan haberler hızla yayılıyor.",
        en: "Inflammatory fake news is spreading fast.",
      },
      choices: [
        {
          title: {
            tr: "Doğrulama merkezi kur",
            en: "Fund a fact-check centre",
          },
          detail: {
            tr: "90 hazine harca, 10 bilim kazan, 2 istikrar kazan.",
            en: "Spend 90 treasury, gain 10 science, gain 2 stability.",
          },
          effect: { money: -90, science: 10, stability: 2 },
        },
        {
          title: { tr: "Platformları cezalandır", en: "Fine the platforms" },
          detail: {
            tr: "60 hazine kazan, 10 bilim harca, 2 istikrar kaybet.",
            en: "Gain 60 treasury, spend 10 science, lose 2 stability.",
          },
          effect: { money: 60, science: -10, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Uzay madenciliği lisansı", en: "Space mining licence" },
      era: "uzay",
      description: {
        tr: "Bir şirket asteroitte maden aramak için lisans ve ortaklık istiyor.",
        en: "A company wants a licence and partnership to prospect an asteroid.",
      },
      choices: [
        {
          title: { tr: "Devlet ortak olsun", en: "Take a state stake" },
          detail: {
            tr: "190 hazine harca, 40 bilim kazan.",
            en: "Spend 190 treasury, gain 40 science.",
          },
          effect: { money: -190, science: 40 },
        },
        {
          title: { tr: "Yalnız lisans ver", en: "Grant a licence only" },
          detail: {
            tr: "80 hazine kazan, 10 bilim kazan, 2 istikrar kaybet.",
            en: "Gain 80 treasury, gain 10 science, lose 2 stability.",
          },
          effect: { money: 80, science: 10, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Uzay çöpü tehlikesi", en: "Space debris danger" },
      era: "uzay",
      description: {
        tr: "Yörüngedeki çöpler uydulara çarpmaya başladı.",
        en: "Debris in orbit has started hitting satellites.",
      },
      choices: [
        {
          title: {
            tr: "Temizlik görevi gönder",
            en: "Send a clean-up mission",
          },
          detail: {
            tr: "160 hazine harca, 20 bilim kazan.",
            en: "Spend 160 treasury, gain 20 science.",
          },
          effect: { money: -160, science: 20 },
        },
        {
          title: { tr: "Uyduları kaçır", en: "Move the satellites" },
          detail: {
            tr: "50 hazine harca, 15 bilim harca, 1 istikrar kaybet.",
            en: "Spend 50 treasury, spend 15 science, lose 1 stability.",
          },
          effect: { money: -50, science: -15, stability: -1 },
        },
      ],
    },
    {
      title: { tr: "Astronot adayları", en: "Astronaut candidates" },
      era: "uzay",
      description: {
        tr: "Ülkenin ilk astronot ekibi için binlerce genç başvurdu.",
        en: "Thousands of young people applied to be the country's first astronauts.",
      },
      choices: [
        {
          title: { tr: "Büyük bir program kur", en: "Build a full program" },
          detail: {
            tr: "150 hazine harca, 25 bilim kazan, 4 istikrar kazan.",
            en: "Spend 150 treasury, gain 25 science, gain 4 stability.",
          },
          effect: { money: -150, science: 25, stability: 4 },
        },
        {
          title: {
            tr: "İki kişi gönder, yeter",
            en: "Send two, that's enough",
          },
          detail: {
            tr: "60 hazine harca, 2 istikrar kazan, 5 bilim kazan.",
            en: "Spend 60 treasury, gain 2 stability, gain 5 science.",
          },
          effect: { money: -60, stability: 2, science: 5 },
        },
      ],
    },
    {
      title: { tr: "Güneş fırtınası", en: "Solar storm" },
      era: "uzay",
      description: {
        tr: "Güçlü bir güneş fırtınası elektrik şebekesini ve uyduları tehdit ediyor.",
        en: "A strong solar storm threatens the power grid and satellites.",
      },
      choices: [
        {
          title: {
            tr: "Şebekeyi bir gece kapat",
            en: "Shut the grid for a night",
          },
          detail: {
            tr: "100 hazine harca, 5 gıda kaybet, 2 istikrar kazan.",
            en: "Spend 100 treasury, lose 5 food, gain 2 stability.",
          },
          effect: { money: -100, food: -5, stability: 2 },
        },
        {
          title: { tr: "Riski al", en: "Take the risk" },
          detail: {
            tr: "30 hazine harca, 20 bilim harca, 2 istikrar kaybet.",
            en: "Spend 30 treasury, spend 20 science, lose 2 stability.",
          },
          effect: { money: -30, science: -20, stability: -2 },
        },
      ],
    },
  ];

  data.randomEvents = randomEvents;
})(globalThis);
