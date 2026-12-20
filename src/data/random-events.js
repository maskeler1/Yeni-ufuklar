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
    {
      title: {
        tr: "Enerji tasarrufu kampanyası",
        en: "Energy saving campaign",
      },
      description: {
        tr: "Hane ve fabrikalarda enerji tüketimi düşürülmeye çalışılıyor.",
        en: "Households and factories are being asked to cut energy use.",
      },
      choices: [
        {
          title: { tr: "Kampanyayı başlat", en: "Launch the campaign" },
          detail: {
            tr: "120 hazine harca,10 enerji kazan.",
            en: "Spend120 treasury, gain10 energy.",
          },
          effect: { money: -120, energy: 10 },
        },
        {
          title: { tr: "Gönüllülere teşekkür et", en: "Thank the volunteers" },
          detail: { tr: "3 istikrar kazan.", en: "Gain3 stability." },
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
            tr: "180 hazine ve20 enerji harca,50 gıda kazan.",
            en: "Spend180 treasury and20 energy, gain50 food.",
          },
          effect: { money: -180, energy: -20, food: 50 },
        },
        {
          title: { tr: "Projeyi ertele", en: "Postpone the project" },
          detail: { tr: "5 istikrar kaybet.", en: "Lose5 stability." },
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
            tr: "150 hazine harca,6 istikrar kazan.",
            en: "Spend150 treasury, gain6 stability.",
          },
          effect: { money: -150, stability: 6 },
        },
        {
          title: { tr: "Sponsor bul", en: "Find a sponsor" },
          detail: {
            tr: "40 hazine kazan,2 istikrar kaybet.",
            en: "Gain40 treasury, lose2 stability.",
          },
          effect: { money: 40, stability: -2 },
        },
      ],
    },
    {
      title: { tr: "Tohum bankası projesi", en: "Seed bank project" },
      description: {
        tr: "Kuraklığa dayaklı tohumlar tarıma kazandırılıyor.",
        en: "Drought-resistant seeds are being introduced to farming.",
      },
      choices: [
        {
          title: { tr: "Bankayı kur", en: "Set up the bank" },
          detail: {
            tr: "100 hazine ve10 enerji harca,45 gıda kazan.",
            en: "Spend100 treasury and10 energy, gain45 food.",
          },
          effect: { money: -100, energy: -10, food: 45 },
        },
        {
          title: { tr: "Dışarıdan al", en: "Import instead" },
          detail: {
            tr: "60 hazine harca,25 gıda kazan.",
            en: "Spend60 treasury, gain25 food.",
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
            tr: "160 hazine harca,12 bilim kazan.",
            en: "Spend160 treasury, gain12 science.",
          },
          effect: { money: -160, science: 12 },
        },
        {
          title: { tr: "Açık rekabet", en: "Open competition" },
          detail: {
            tr: "8 bilim kazan,20 hazine kazan.",
            en: "Gain8 science and20 treasury.",
          },
          effect: { science: 8, money: 20 },
        },
      ],
    },
    {
      title: { tr: "Uzaktan çalışma teşvigi", en: "Remote work incentive" },
      description: {
        tr: "Büyük şehirlerde trafik yükü ve maliyetler azalıyor.",
        en: "Traffic load and costs drop in major cities.",
      },
      choices: [
        {
          title: { tr: "Teşviki ver", en: "Offer the incentive" },
          detail: {
            tr: "90 hazine harca,4 istikrar kazan.",
            en: "Spend90 treasury, gain4 stability.",
          },
          effect: { money: -90, stability: 4 },
        },
        {
          title: { tr: "Vergi indirimi", en: "Tax break" },
          detail: {
            tr: "120 hazine harca,6 istikrar kazan.",
            en: "Spend120 treasury, gain6 stability.",
          },
          effect: { money: -120, stability: 6 },
        },
      ],
    },
    {
      title: { tr: "Jeotermal sondaj", en: "Geothermal drilling" },
      description: {
        tr: "İç bölgelerde yeni bir enerji kaynağı aranıyor.",
        en: "A new energy source is sought inland.",
      },
      choices: [
        {
          title: { tr: "Sondaja başla", en: "Start drilling" },
          detail: {
            tr: "200 hazine ve25 enerji harca,40 enerji kazan.",
            en: "Spend200 treasury and25 energy, gain40 energy.",
          },
          effect: { money: -200, energy: 15 },
        },
        {
          title: { tr: "Danışman çağır", en: "Call a consultant" },
          detail: {
            tr: "60 hazine harca,8 bilim kazan.",
            en: "Spend60 treasury, gain8 science.",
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
            tr: "110 hazine harca,10 bilim kazan.",
            en: "Spend110 treasury, gain10 science.",
          },
          effect: { money: -110, science: 10 },
        },
        {
          title: { tr: "Stajyerleri görevlendir", en: "Assign interns" },
          detail: {
            tr: "35 hazine harca,5 bilim ve2 istikrar kazan.",
            en: "Spend35 treasury, gain5 science and2 stability.",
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
            tr: "130 hazine ve15 enerji harca,5 istikrar kazan.",
            en: "Spend130 treasury and15 energy, gain5 stability.",
          },
          effect: { money: -130, energy: -15, stability: 5 },
        },
        {
          title: { tr: "Helikopter kirala", en: "Rent a helicopter" },
          detail: {
            tr: "90 hazine harca,3 istikrar kazan.",
            en: "Spend90 treasury, gain3 stability.",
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
            tr: "140 hazine harca,7 istikrar kazan.",
            en: "Spend140 treasury, gain7 stability.",
          },
          effect: { money: -140, stability: 7 },
        },
        {
          title: { tr: "Faiz desteği ver", en: "Subsidise the rate" },
          detail: {
            tr: "70 hazine harca,4 istikrar kazan.",
            en: "Spend70 treasury, gain4 stability.",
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
            tr: "240 hazine ve30 enerji harca,10 istikrar kazan.",
            en: "Spend240 treasury and30 energy, gain10 stability.",
          },
          effect: { money: -200, energy: -30, stability: 10 },
        },
        {
          title: { tr: "Fizibilite yap", en: "Run a feasibility study" },
          detail: {
            tr: "50 hazine harca,6 bilim kazan.",
            en: "Spend50 treasury, gain6 science.",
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
            tr: "80 hazine harca,9 bilim kazan.",
            en: "Spend80 treasury, gain9 science.",
          },
          effect: { money: -80, science: 9 },
        },
        {
          title: { tr: "Ekipleri eğit", en: "Train the teams" },
          detail: {
            tr: "55 hazine harca,6 bilim kazan.",
            en: "Spend55 treasury, gain6 science.",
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
            tr: "70 hazine kazan,30 gıda kazan.",
            en: "Gain70 treasury and30 food.",
          },
          effect: { money: 70, food: 30 },
        },
        {
          title: { tr: "İhracata gönder", en: "Ship it for export" },
          detail: {
            tr: "45 hazine kazan,20 gıda kazan.",
            en: "Gain45 treasury and20 food.",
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
            tr: "120 hazine harca,8 istikrar kazan.",
            en: "Spend120 treasury, gain8 stability.",
          },
          effect: { money: -120, stability: 8 },
        },
        {
          title: { tr: "Gönüllü destek", en: "Volunteer support" },
          detail: {
            tr: "40 hazine harca,4 istikrar kazan.",
            en: "Spend40 treasury, gain4 stability.",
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
            tr: "100 hazine ve20 enerji harca,3 istikrar kaybet.",
            en: "Spend100 treasury and20 energy, lose3 stability.",
          },
          effect: { money: -100, energy: -20, stability: -3 },
        },
        {
          title: { tr: "Stok devri", en: "Draw down stock" },
          detail: {
            tr: "25 gıda ve2 istikrar kaybet.",
            en: "Lose25 food and2 stability.",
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
          title: { tr: "Gözlemeviyi kur", en: "Build the observatory" },
          detail: {
            tr: "210 hazine ve25 enerji harca,16 bilim kazan.",
            en: "Spend210 treasury and25 energy, gain16 science.",
          },
          effect: { money: -200, energy: -25, science: 16 },
        },
        {
          title: { tr: "Ortaklık öner", en: "Propose a partnership" },
          detail: {
            tr: "9 bilim kazan,30 hazine kazan.",
            en: "Gain9 science and30 treasury.",
          },
          effect: { science: 9, money: 30 },
        },
      ],
    },
  ];

  data.randomEvents = randomEvents;
})(globalThis);
