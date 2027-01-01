"use strict";

// FAZ B2 — Bakanlık sistemi (kabinet):
// - Oyuncu tüm bakanları kendisi atar.
// - Her bakanlık için en az4 rastgele aday (kadın + erkek, farklı
//   isim/özellikler) üretilir; aday havuzu kayda gömülüdür.
// - Aday özellikleri: ad/soyad, yaş, cinsiyet, portre, eğitim, meslek,
//   uzmanlık, tecrübe, başarı puanı, halk itibarı, sadakat.
// - Aynı aday yalnız bir bakanlıkta görev yapar (başka bakanlığa
//   atanırsa önceki görevinden alınır).
// - Atama/görevden alma işlemleri `ministerHistory` geçmişine yazılır.
// - Günlük rapor, performans değişimi ve öneri onayı FAZ B3'te bağlanır;
//   alanlar şimdiden `cabinetProposals` içinde hazır tutulur.
(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});

  // Bakanlıklar: id → i18n `ministry.<id>`; domain → uzmanlık alanı ve
  // FAZ B3 performans etkisi (ilgili oyun göstergesi).
  const MINISTRIES = [
    { id: "icisleri", domain: "order" },
    { id: "disisleri", domain: "diplomacy" },
    { id: "saglik", domain: "health" },
    { id: "ulasim", domain: "transport" },
    { id: "tarim", domain: "agriculture" },
    { id: "savunma", domain: "defense" },
    { id: "hazine", domain: "treasury" },
    { id: "adalet", domain: "justice" },
    { id: "egitim", domain: "education" },
    { id: "enerji", domain: "energy" },
    { id: "sanayi", domain: "industry" },
    { id: "calisma", domain: "labor" },
  ];

  const POOL_PER_MINISTRY = 4; // her bakanlık için asgari aday sayısı
  const HISTORY_LIMIT = 80;
  const PROPOSAL_LIMIT = 30;

  // Günlük performans eşikleri: uyum + gürültü bu değerin üstündeyse
  // bakan başarılı sayılır ve itibarı artar; altındaysa düşer.
  const SUCCESS_THRESHOLD = 65;
  // Bakan başına günlük öneri olasılığı. 0.21.0: 0,05 → 0,012; öneriler
  // artık hazineye göre ölçeklendiği için çoğu alınabiliyor (yılda ~50).
  const PROPOSAL_CHANCE = 0.012;
  // 0.20.0: öneriler eskiden süresiz birikiyordu (30'a kadar) ve Devlet
  // sekmesinin rozeti bütün yıl "9+" kalıyordu. Artık aynı anda en çok 3
  // öneri bekler; 20 gün içinde karar verilmeyen öneri düşer.
  const PROPOSAL_MAX_PENDING = 3;
  const PROPOSAL_DAYS = 20;

  const AGE_MIN = 24;
  const AGE_MAX = 68;
  const ABILITY_MIN = 30;
  const ABILITY_MAX = 95;
  const POPULARITY_MIN = 25;
  const LOYALTY_MIN = 20;

  // Eğitim kademeleri: yıllar (tecrübe hesabı) ve i18n anahtarı.
  const EDUCATION = [
    { id: "lisans", years: 4 },
    { id: "yuksekLisans", years: 6 },
    { id: "doktora", years: 9 },
  ];

  // Uzmanlık alanına göre meslekler (adayın bakanlığa uyumu hissedilir).
  const PROFESSIONS_BY_DOMAIN = {
    order: ["Emniyet Müdürü", "Hukukçu", "Bürokrat", "Güvenlik Uzmanı"],
    diplomacy: ["Diplomat", "Hukukçu", "Büyükelçi", "Dış Ticaret Uzmanı"],
    health: ["Doktor", "Hemşire", "Halk Sağlığı Uzmanı", "Akademisyen"],
    transport: ["Mühendis", "Ulaşım Planlayıcı", "Mimar", "Bürokrat"],
    agriculture: [
      "Ziraat Mühendisi",
      "Orman Mühendisi",
      "Köy Muhtarı",
      "Gıda Uzmanı",
    ],
    defense: ["Asker", "Savunma Sanayi Uzmanı", "Emniyet Müdürü", "Mühendis"],
    treasury: ["Ekonomist", "Bankacı", "Mali Müşavir", "Akademisyen"],
    justice: ["Hakim", "Avukat", "Hukukçu", "Bürokrat"],
    education: ["Öğretmen", "Akademisyen", "Eğitim Uzmanı", "Müdür"],
    energy: ["Mühendis", "Maden Mühendisi", "Jeolog", "Akademisyen"],
    industry: ["Mühendis", "Sanayici", "İş İnsanı", "Teknolog"],
    labor: ["İş İnsanı", "Sendikacı", "Sosyolog", "Bürokrat"],
  };

  const FIRST_NAMES_M = [
    "Ahmet",
    "Mehmet",
    "Mustafa",
    "Ali",
    "Hüseyin",
    "Hasan",
    "İbrahim",
    "Osman",
    "Yusuf",
    "Murat",
    "Emre",
    "Kerem",
    "Barış",
    "Cem",
    "Deniz",
    "Eren",
    "Furkan",
    "Gökhan",
    "Hakan",
    "İsmail",
    "Kaan",
    "Levent",
    "Mert",
    "Onur",
    "Tolga",
    "Uğur",
    "Volkan",
    "Yasin",
    "Alper",
    "Boran",
    "Cengiz",
    "Doruk",
    "Erdem",
    "Fatih",
    "Güray",
    "Halil",
    "İlker",
    "Kuzey",
    "Nazım",
    "Orhan",
  ];

  const FIRST_NAMES_F = [
    "Ayşe",
    "Fatma",
    "Emine",
    "Hatice",
    "Zeynep",
    "Elif",
    "Merve",
    "Şeyma",
    "Büşra",
    "Esra",
    "Gizem",
    "Hande",
    "İpek",
    "Jale",
    "Leyla",
    "Melis",
    "Nurgül",
    "Öykü",
    "Pınar",
    "Selin",
    "Tuğba",
    "Yasemin",
    "Zehra",
    "Aslı",
    "Ceren",
    "Duygu",
    "Ebru",
    "Filiz",
    "Gülşen",
    "Hazal",
    "Işıl",
    "Jülide",
    "Kader",
    "Lale",
    "Meral",
    "Nurcan",
    "Oya",
    "Pelin",
    "Reyhan",
    "Sibel",
  ];

  const LAST_NAMES = [
    "Yılmaz",
    "Kaya",
    "Demir",
    "Şahin",
    "Çelik",
    "Yıldız",
    "Öztürk",
    "Aydın",
    "Özdemir",
    "Arslan",
    "Doğan",
    "Kılıç",
    "Aslan",
    "Çetin",
    "Kara",
    "Koç",
    "Kurt",
    "Özkan",
    "Polat",
    "Bulut",
    "Acar",
    "Ateş",
    "Başaran",
    "Duran",
    "Ergin",
    "Gündüz",
    "Harman",
    "İnce",
    "Kaplan",
    "Mercan",
    "Okan",
    "Pekcan",
    "Sarı",
    "Tekin",
    "Uçar",
    "Varol",
    "Zengin",
    "Erdem",
    "Güneş",
    "Toprak",
    "Aksoy",
    "Bayram",
    "Coşkun",
    "Durmaz",
    "Erdoğdu",
    "Gök",
    "Işık",
    "Karaca",
    "Keskin",
    "Oral",
    "Önal",
    "Sezer",
    "Soylu",
    "Tunç",
    "Turan",
    "Uysal",
    "Yavuz",
    "Yücel",
    "Akın",
    "Balcı",
  ];

  // Büyük proje / önemli politika türleri: oyuncu onayı gerekir.
  // 0.21.0 — öneri bedeli hazineye göre: üretildiği gün hazinenin
  // %15–35'i (taban `min`, tavan `cost[1]`). Böylece öneri çoğu zaman
  // alınabilir ve hazineyi tek tıkla boşaltmaz. Fayda değişmedi; öneri artık
  // alınabildiği için sıklığı düşürüldü (zorluk aynı kalsın).
  // 0.27.0: pay %10–20'ye indi (Japonya'da 30 günde öneriler vergi
  // gelirinin çoğunu yutuyordu) ve her öneri ülkeye somut bir şey verir.
  const PROPOSAL_SHARE = [0.1, 0.2];
  // 0.73.0 — bedelin tabanı ve tavanı fiyat ölçeğiyle (`config.price`)
  // büyür. Eskiden ham birimle kırpılıyordu (en çok 2.600/1.400/4.200); geç
  // oyunda en pahalı öneri günlük gelirin %5–20'si kalıyordu.
  // Önerilerden gelen kalıcı gelir ve bilim katkısı azalan ve tavanlı: toplam
  // en çok +%30; her onay yazılı yüzdeyi (1 − birikmiş / %30) ile çarparak
  // ekler. Birikmiş katkı kayıtta (`cabinet.proposalGain`, kesir). Eskiden
  // her onay çarpanı ×1,02–1,03 büyütüyordu; 3 yılda gelir 4,7–9,2 kat.
  // 0.0.0-a26 — madde 76: tavan %30'dan %20'ye. Her öneriyi onaylayan
  // Almanya'da 1.100 günde reddedenin 1,51 katı gelir alıyordu (kabul ≤1,4);
  // şimdi 1,36 katı. Eski kayıtta çarpan olduğu gibi kalır, birikmiş katkı
  // %20'ye kırpılır (yeni öneri o zaman çarpan eklemez).
  const PROPOSAL_GAIN_CAP = 0.2;
  const GAIN_KEYS = { incomePct: "money", sciencePct: "science" };
  // Bu istikrarın üstünde +istikrar önerisi gelmez (fayda boşa gider).
  const STABILITY_FULL = 90;
  // Bakana yazılan faydalar (oyun durumuna değil).
  const MINISTER_BENEFITS = {
    popularity: [POPULARITY_MIN, 100],
    ability: [ABILITY_MIN, ABILITY_MAX],
  };
  const PROPOSAL_KINDS = [
    {
      kind: "project",
      cost: [800, 2600],
      min: 200,
      // Örnek fayda; gerçeği bakanlığa göre benefitFor() verir.
      benefit: { industry: 2, stability: 2 },
    },
    {
      kind: "policy",
      cost: [300, 1400],
      min: 120,
      // 0.22.0: fayda öneriyi getiren bakana yazılır. Eskiden oyun durumunda
      // olmayan `state.popularity` aranıyordu; para düşüp hiçbir şey olmuyordu.
      // Başarı (ability) bakanın günlük performansını, dolayısıyla
      // bakanlığın oyundaki etkisini yükseltir.
      benefit: { incomePct: 2, popularity: 4, ability: 3 },
    },
    {
      kind: "reform",
      cost: [1600, 4200],
      min: 300,
      benefit: { incomePct: 3, sciencePct: 3 },
    },
  ];

  // 0.27.0 — önerinin ülkeye somut faydası bakanlığın alanına göre:
  //  yatırım paketi o alanda 2 tesis kurar (+2 istikrar),
  //  politika kalıcı gelir ya da bilim yüzdesi ya da istikrar getirir
  //  (bakana +4 itibar, +3 başarı da yazılır),
  //  reform kalıcı gelir ve bilim yüzdesini birlikte artırır.
  // Eskiden birçok öneri yalnız "+6 bakan itibarı · +4 bakan başarısı"
  // veriyor, ülkeye ne kazandırdığı belli olmuyordu.
  const DOMAIN_BUILDING = {
    industry: "industry",
    energy: "industry",
    labor: "industry",
    transport: "industry",
    treasury: "industry",
    agriculture: "farms",
    defense: "power",
    order: "power",
    education: "labs",
    health: "labs",
    justice: "labs",
    diplomacy: "labs",
  };
  const SCIENCE_DOMAINS = ["education", "health", "justice", "diplomacy"];
  const ORDER_DOMAINS = ["order", "defense"];
  function benefitFor(spec, ministryId, stabilityFull = false) {
    const domain = domainOf(ministryId);
    if (spec.kind === "project")
      return stabilityFull
        ? { [DOMAIN_BUILDING[domain] ?? "industry"]: 2 }
        : { [DOMAIN_BUILDING[domain] ?? "industry"]: 2, stability: 2 };
    if (spec.kind === "policy") {
      const country = SCIENCE_DOMAINS.includes(domain)
        ? { sciencePct: 3 }
        : ORDER_DOMAINS.includes(domain) && !stabilityFull
          ? { stability: 5 }
          : { incomePct: 2 };
      return { ...country, popularity: 4, ability: 3 };
    }
    if (spec.kind === "reform") return { incomePct: 3, sciencePct: 3 };
    return { ...spec.benefit };
  }

  const isRecord = (value) =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const t = (key) => (data.i18n ? data.i18n.t(key) : key);

  /** Deterministik renk tonu (portre arka planı) — kimlikten türetilir. */
  function hueOf(text) {
    let hash = 0;
    for (let i = 0; i < text.length; i += 1)
      hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return hash % 360;
  }

  /** Portre: adayın baş harfleri + kimlikten türeyen renk tonu. */
  function portraitFor(firstName, lastName, key) {
    const initials =
      `${firstName.charAt(0)}${lastName.charAt(0)}`.toLocaleUpperCase("tr-TR");
    return { initials, hue: hueOf(key || `${firstName}${lastName}`) };
  }

  function ministryById(ministryId) {
    return MINISTRIES.find((m) => m.id === ministryId) ?? null;
  }

  function domainOf(ministryId) {
    return ministryById(ministryId)?.domain ?? null;
  }

  // 0.25.0 — ülkeye göre ad havuzları. Önceden Brezilya'nın, ABD'nin,
  // Japonya'nın bakanları da "Gökhan Kaplan", "Mert Şahin" gibi Türk adları
  // taşıyordu. Türkiye yukarıdaki havuzları kullanır.
  const NAMES_BY_COUNTRY = {
    abd: {
      m: [
        "James",
        "Michael",
        "Robert",
        "David",
        "William",
        "Richard",
        "Joseph",
        "Thomas",
        "Daniel",
        "Matthew",
        "Anthony",
        "Mark",
        "Steven",
        "Andrew",
        "Joshua",
        "Kevin",
        "Brian",
        "Ryan",
        "Jason",
        "Eric",
        "Marcus",
        "Carlos",
        "Tyler",
        "Nathan",
      ],
      f: [
        "Mary",
        "Patricia",
        "Jennifer",
        "Linda",
        "Elizabeth",
        "Susan",
        "Jessica",
        "Sarah",
        "Karen",
        "Nancy",
        "Emily",
        "Michelle",
        "Amanda",
        "Laura",
        "Rachel",
        "Megan",
        "Hannah",
        "Olivia",
        "Grace",
        "Maria",
        "Keisha",
        "Diana",
        "Rebecca",
        "Julia",
      ],
      last: [
        "Smith",
        "Johnson",
        "Williams",
        "Brown",
        "Jones",
        "Miller",
        "Davis",
        "Garcia",
        "Wilson",
        "Anderson",
        "Taylor",
        "Thomas",
        "Moore",
        "Martin",
        "Jackson",
        "Thompson",
        "White",
        "Harris",
        "Clark",
        "Lewis",
        "Walker",
        "Hall",
        "Allen",
        "Young",
        "King",
        "Wright",
        "Scott",
        "Green",
        "Baker",
        "Adams",
        "Nelson",
        "Carter",
        "Mitchell",
        "Roberts",
        "Turner",
        "Phillips",
        "Campbell",
        "Parker",
        "Evans",
        "Collins",
        "Edwards",
        "Stewart",
        "Morris",
        "Murphy",
        "Cook",
        "Rogers",
        "Morgan",
        "Peterson",
        "Cooper",
        "Reed",
        "Bailey",
        "Bell",
        "Gomez",
        "Kelly",
        "Howard",
        "Ward",
        "Cox",
        "Diaz",
        "Richardson",
        "Wood",
      ],
    },
    brezilya: {
      m: [
        "João",
        "José",
        "Antônio",
        "Francisco",
        "Carlos",
        "Paulo",
        "Pedro",
        "Lucas",
        "Luiz",
        "Marcos",
        "Rafael",
        "Gabriel",
        "Fernando",
        "Rodrigo",
        "Thiago",
        "Bruno",
        "Eduardo",
        "Felipe",
        "Gustavo",
        "Leandro",
        "Ricardo",
        "Diego",
        "Sérgio",
        "Vinícius",
      ],
      f: [
        "Maria",
        "Ana",
        "Francisca",
        "Antônia",
        "Adriana",
        "Juliana",
        "Márcia",
        "Fernanda",
        "Patrícia",
        "Aline",
        "Camila",
        "Beatriz",
        "Larissa",
        "Letícia",
        "Gabriela",
        "Mariana",
        "Renata",
        "Luciana",
        "Vanessa",
        "Tatiana",
        "Simone",
        "Débora",
        "Cláudia",
        "Bianca",
      ],
      last: [
        "Silva",
        "Santos",
        "Oliveira",
        "Souza",
        "Rodrigues",
        "Ferreira",
        "Alves",
        "Pereira",
        "Lima",
        "Gomes",
        "Costa",
        "Ribeiro",
        "Martins",
        "Carvalho",
        "Almeida",
        "Lopes",
        "Soares",
        "Fernandes",
        "Vieira",
        "Barbosa",
        "Rocha",
        "Dias",
        "Nascimento",
        "Andrade",
        "Moreira",
        "Nunes",
        "Marques",
        "Machado",
        "Mendes",
        "Freitas",
        "Cardoso",
        "Ramos",
        "Teixeira",
        "Araújo",
        "Monteiro",
        "Correia",
        "Pinto",
        "Moura",
        "Cavalcanti",
        "Batista",
        "Barros",
        "Campos",
        "Castro",
        "Cunha",
        "Farias",
        "Fonseca",
        "Leite",
        "Macedo",
        "Medeiros",
        "Miranda",
        "Morais",
        "Neves",
        "Pacheco",
        "Queiroz",
        "Rezende",
        "Sampaio",
        "Siqueira",
        "Tavares",
        "Valente",
        "Xavier",
      ],
    },
    almanya: {
      m: [
        "Thomas",
        "Michael",
        "Andreas",
        "Stefan",
        "Christian",
        "Markus",
        "Frank",
        "Jürgen",
        "Matthias",
        "Tobias",
        "Jan",
        "Florian",
        "Sebastian",
        "Daniel",
        "Martin",
        "Lukas",
        "Felix",
        "Jonas",
        "Klaus",
        "Wolfgang",
        "Uwe",
        "Ralf",
        "Dirk",
        "Niklas",
      ],
      f: [
        "Anna",
        "Julia",
        "Katharina",
        "Sabine",
        "Petra",
        "Claudia",
        "Andrea",
        "Stefanie",
        "Monika",
        "Susanne",
        "Laura",
        "Lena",
        "Sarah",
        "Lisa",
        "Christina",
        "Nicole",
        "Birgit",
        "Anja",
        "Franziska",
        "Johanna",
        "Hannah",
        "Miriam",
        "Ursula",
        "Carola",
      ],
      last: [
        "Müller",
        "Schmidt",
        "Schneider",
        "Fischer",
        "Weber",
        "Meyer",
        "Wagner",
        "Becker",
        "Schulz",
        "Hoffmann",
        "Schäfer",
        "Koch",
        "Bauer",
        "Richter",
        "Klein",
        "Wolf",
        "Schröder",
        "Neumann",
        "Schwarz",
        "Zimmermann",
        "Braun",
        "Krüger",
        "Hofmann",
        "Hartmann",
        "Lange",
        "Schmitt",
        "Werner",
        "Krause",
        "Meier",
        "Lehmann",
        "Schmid",
        "Schulze",
        "Maier",
        "Köhler",
        "Herrmann",
        "König",
        "Walter",
        "Mayer",
        "Huber",
        "Kaiser",
        "Fuchs",
        "Peters",
        "Lang",
        "Scholz",
        "Möller",
        "Weiß",
        "Jung",
        "Hahn",
        "Schubert",
        "Vogel",
        "Friedrich",
        "Keller",
        "Günther",
        "Frank",
        "Berger",
        "Winkler",
        "Roth",
        "Beck",
        "Lorenz",
        "Baumann",
      ],
    },
    hindistan: {
      m: [
        "Rahul",
        "Amit",
        "Rajesh",
        "Sanjay",
        "Vikram",
        "Arjun",
        "Anil",
        "Suresh",
        "Ravi",
        "Deepak",
        "Manoj",
        "Rohan",
        "Karan",
        "Aditya",
        "Nikhil",
        "Prakash",
        "Sunil",
        "Vivek",
        "Harish",
        "Gaurav",
        "Imran",
        "Farhan",
        "Harpreet",
        "Venkat",
      ],
      f: [
        "Priya",
        "Anjali",
        "Sunita",
        "Kavita",
        "Pooja",
        "Neha",
        "Deepika",
        "Meera",
        "Lakshmi",
        "Shreya",
        "Divya",
        "Aarti",
        "Nisha",
        "Rekha",
        "Swati",
        "Ananya",
        "Isha",
        "Radhika",
        "Shalini",
        "Geeta",
        "Fatima",
        "Simran",
        "Padma",
        "Kiran",
      ],
      last: [
        "Sharma",
        "Verma",
        "Gupta",
        "Singh",
        "Kumar",
        "Patel",
        "Reddy",
        "Rao",
        "Iyer",
        "Nair",
        "Menon",
        "Mehta",
        "Shah",
        "Joshi",
        "Desai",
        "Chopra",
        "Kapoor",
        "Malhotra",
        "Bose",
        "Banerjee",
        "Chatterjee",
        "Mukherjee",
        "Das",
        "Pillai",
        "Naidu",
        "Agarwal",
        "Bhatt",
        "Saxena",
        "Trivedi",
        "Pandey",
        "Mishra",
        "Yadav",
        "Chauhan",
        "Thakur",
        "Khan",
        "Qureshi",
        "Gill",
        "Sandhu",
        "Krishnan",
        "Subramanian",
        "Ghosh",
        "Sen",
        "Dutta",
        "Roy",
        "Basu",
        "Kulkarni",
        "Deshpande",
        "Jain",
        "Arora",
        "Bhatia",
        "Sethi",
        "Ahuja",
        "Sinha",
        "Tiwari",
        "Dubey",
        "Rathore",
        "Rajput",
        "Hegde",
        "Shetty",
        "Varma",
      ],
    },
    japonya: {
      m: [
        "Hiroshi",
        "Takashi",
        "Kenji",
        "Satoshi",
        "Yuki",
        "Daisuke",
        "Kazuo",
        "Makoto",
        "Naoki",
        "Shota",
        "Haruto",
        "Ren",
        "Sota",
        "Takumi",
        "Kaito",
        "Yusuke",
        "Ryo",
        "Taro",
        "Akira",
        "Masato",
        "Koji",
        "Tetsuya",
        "Hideo",
        "Shin",
      ],
      f: [
        "Yuko",
        "Keiko",
        "Naomi",
        "Yumi",
        "Akiko",
        "Haruka",
        "Sakura",
        "Aoi",
        "Mei",
        "Yui",
        "Rin",
        "Hina",
        "Emi",
        "Mariko",
        "Noriko",
        "Kaori",
        "Ayaka",
        "Misaki",
        "Nanami",
        "Chika",
        "Tomoko",
        "Reiko",
        "Eri",
        "Kana",
      ],
      last: [
        "Sato",
        "Suzuki",
        "Takahashi",
        "Tanaka",
        "Watanabe",
        "Ito",
        "Yamamoto",
        "Nakamura",
        "Kobayashi",
        "Kato",
        "Yoshida",
        "Yamada",
        "Sasaki",
        "Yamaguchi",
        "Matsumoto",
        "Inoue",
        "Kimura",
        "Hayashi",
        "Shimizu",
        "Yamazaki",
        "Mori",
        "Abe",
        "Ikeda",
        "Hashimoto",
        "Ishikawa",
        "Ogawa",
        "Fujita",
        "Okada",
        "Goto",
        "Hasegawa",
        "Murakami",
        "Kondo",
        "Ishii",
        "Saito",
        "Sakamoto",
        "Endo",
        "Aoki",
        "Fujii",
        "Nishimura",
        "Fukuda",
        "Ota",
        "Miura",
        "Fujiwara",
        "Okamoto",
        "Matsuda",
        "Nakagawa",
        "Nakano",
        "Harada",
        "Ono",
        "Tamura",
        "Takeuchi",
        "Kaneko",
        "Wada",
        "Nakayama",
        "Ishida",
        "Ueda",
        "Morita",
        "Hara",
        "Shibata",
        "Sakai",
      ],
    },
  };

  /** Ülkenin ad havuzu; bilinmeyen ülke ve Türkiye için Türkçe havuz. */
  function namesFor(countryId) {
    const pool = NAMES_BY_COUNTRY[countryId];
    if (pool) return pool;
    return { m: FIRST_NAMES_M, f: FIRST_NAMES_F, last: LAST_NAMES };
  }

  /** Bir adayın verilen bakanlığa uyum puanı (uzmanlık eşleşmesi bonusu). */
  function fitScore(candidate, ministryId) {
    if (!isRecord(candidate)) return 0;
    const ministry = ministryById(ministryId);
    const bonus = ministry && candidate.expertise === ministry.domain ? 25 : 0;
    return (Number(candidate.ability) || 0) + bonus;
  }

  /**
   * Tek bir aday üretir. `gender` verilirse zorlanır (havuzda kadın+erkek
   * dengesi); `rng` testler için enjekte edilebilir.
   */
  function makeCandidate(index, ministry, usedNames, rng, gender, names) {
    const sex =
      gender === "m" || gender === "f" ? gender : rng() < 0.5 ? "m" : "f";
    const pools = names ?? namesFor(null);
    const firstPool = sex === "m" ? pools.m : pools.f;
    const lastPool = pools.last;
    let firstName = firstPool[Math.floor(rng() * firstPool.length)];
    let lastName = lastPool[Math.floor(rng() * lastPool.length)];

    // İsim çakışmasını soyadı değiştirerek gider (havuz tekil kalır).
    // 0.33.0 — aynı kadroda iki kişi aynı soyadını taşımaz ve "Robert
    // Roberts" gibi adını soyadında tekrarlayan bir ad çıkmaz.
    const clash = () =>
      usedNames.has(`${firstName} ${lastName}`) ||
      usedNames.has(`soyad:${lastName}`) ||
      lastName
        .toLocaleLowerCase("tr")
        .startsWith(firstName.toLocaleLowerCase("tr"));
    let guard = 0;
    while (clash() && guard < 60) {
      lastName = lastPool[Math.floor(rng() * lastPool.length)];
      if (guard % 4 === 3)
        firstName = firstPool[Math.floor(rng() * firstPool.length)];
      guard += 1;
    }
    usedNames.add(`${firstName} ${lastName}`);
    usedNames.add(`soyad:${lastName}`);

    const age = Math.round(
      clamp(AGE_MIN + rng() * (AGE_MAX - AGE_MIN), AGE_MIN, AGE_MAX),
    );
    const education = EDUCATION[Math.floor(rng() * EDUCATION.length)];
    // Tecrübe: eğitim süresi + işe giriş yaşı (22) sonrası geçen yıllar.
    const experience = Math.round(
      clamp(age - (22 + education.years), 0, AGE_MAX - 22),
    );
    const professions = PROFESSIONS_BY_DOMAIN[ministry.domain] ?? ["Bürokrat"];
    const profession = professions[Math.floor(rng() * professions.length)];

    const id = `c-${ministry.id}-${index}-${Math.floor(rng() * 1e6).toString(36)}`;
    return {
      id,
      firstName,
      lastName,
      gender: sex,
      age,
      portrait: portraitFor(firstName, lastName, id),
      education: education.id,
      profession,
      expertise: ministry.domain,
      experience,
      ability: Math.round(
        clamp(
          ABILITY_MIN + rng() * (ABILITY_MAX - ABILITY_MIN),
          ABILITY_MIN,
          ABILITY_MAX,
        ),
      ),
      popularity: Math.round(
        clamp(
          POPULARITY_MIN + rng() * (100 - POPULARITY_MIN),
          POPULARITY_MIN,
          100,
        ),
      ),
      loyalty: Math.round(
        clamp(LOYALTY_MIN + rng() * (100 - LOYALTY_MIN), LOYALTY_MIN, 100),
      ),
    };
  }

  /** Her bakanlık için POOL_PER_MINISTRY adaylık havuz üretir. */
  function generatePool(rng = Math.random, countryId = null) {
    const names = namesFor(countryId);
    const usedNames = new Set();
    const pool = [];
    for (const ministry of MINISTRIES) {
      const genders = [];
      for (let i = 0; i < POOL_PER_MINISTRY; i += 1)
        genders.push(rng() < 0.5 ? "m" : "f");
      // Her bakanlıkta kadın + erkek aday bulunmalı (spec).
      if (!genders.includes("m")) genders[0] = "m";
      if (!genders.includes("f")) genders[genders.length - 1] = "f";
      for (let i = 0; i < POOL_PER_MINISTRY; i += 1)
        pool.push(
          makeCandidate(i, ministry, usedNames, rng, genders[i], names),
        );
    }
    return pool;
  }

  /**
   * Havuzdaki her uzmanlık alanında asgari aday sayısını sağlar.
   * Mevcut adaylar korunur; eksik kalan alanlar tamamlanır (idempotent).
   */
  function ensurePool(state, rng = Math.random) {
    if (!isRecord(state)) return [];
    if (!isRecord(state.cabinet)) state.cabinet = {};
    if (!Array.isArray(state.cabinet.pool)) state.cabinet.pool = [];
    const pool = state.cabinet.pool;
    const names = namesFor(state.countryId);
    // Eski kayıt: Türkiye dışındaki ülkede Türkçe adla üretilmiş adayları
    // bir kez ülkenin ad havuzundan yeniden adlandır (cinsiyet korunur).
    if (state.cabinet.namesCountry !== state.countryId) {
      if (NAMES_BY_COUNTRY[state.countryId]) {
        const used = new Set();
        for (const c of pool) {
          if (!isRecord(c)) continue;
          const firstPool = c.gender === "f" ? names.f : names.m;
          let guard = 0;
          do {
            c.firstName = firstPool[Math.floor(rng() * firstPool.length)];
            c.lastName = names.last[Math.floor(rng() * names.last.length)];
            guard += 1;
          } while (used.has(`${c.firstName} ${c.lastName}`) && guard < 40);
          used.add(`${c.firstName} ${c.lastName}`);
        }
      }
      state.cabinet.namesCountry = state.countryId;
    }

    for (const ministry of MINISTRIES) {
      const count = pool.filter(
        (c) => isRecord(c) && c.expertise === ministry.domain,
      ).length;
      const have = pool.filter(
        (c) => isRecord(c) && c.expertise === ministry.domain,
      );
      const haveGenders = new Set(have.map((c) => c.gender));
      const genders = [];
      for (let i = count; i < POOL_PER_MINISTRY; i += 1)
        genders.push(rng() < 0.5 ? "m" : "f");
      if (!haveGenders.has("m") && !genders.includes("m")) genders[0] = "m";
      if (!haveGenders.has("f") && !genders.includes("f"))
        genders[genders.length - 1] = "f";
      for (let i = 0; i < genders.length; i += 1) {
        const used = new Set(
          pool
            .filter((c) => isRecord(c))
            .map((c) => `${c.firstName} ${c.lastName}`),
        );
        pool.push(
          makeCandidate(count + i, ministry, used, rng, genders[i], names),
        );
      }
    }
    return pool;
  }

  /** Bakanlığa atanmış aday id (yoksa null). */
  function ministerOf(state, ministryId) {
    const appointed = isRecord(state?.cabinet) ? state.cabinet.appointed : null;
    if (!isRecord(appointed)) return null;
    const id = appointed[ministryId];
    return typeof id === "string" ? id : null;
  }

  /** Adayın şu anda görevde olduğu bakanlık (yoksa null). */
  function ministryOf(state, candidateId) {
    const appointed = isRecord(state?.cabinet) ? state.cabinet.appointed : null;
    if (!isRecord(appointed) || typeof candidateId !== "string") return null;
    for (const [ministryId, id] of Object.entries(appointed))
      if (id === candidateId) return ministryId;
    return null;
  }

  /**
   * Bir bakanlık için sunulan adaylar: uzmanlığı eşleşen ve boştaki
   * adaylar; asgari sayı sağlanamazsa en yüksek uyumlulardan tamamlanır.
   */
  function candidatesFor(state, ministryId) {
    const ministry = ministryById(ministryId);
    if (!ministry || !isRecord(state)) return [];
    const pool = ensurePool(state);
    const taken = new Set(Object.values(state.cabinet?.appointed ?? {}));
    const free = pool.filter(
      (c) => isRecord(c) && typeof c.id === "string" && !taken.has(c.id),
    );
    const matched = free.filter((c) => c.expertise === ministry.domain);
    const others = free
      .filter((c) => c.expertise !== ministry.domain)
      .sort((a, b) => fitScore(b, ministryId) - fitScore(a, ministryId));

    const list = [...matched];
    if (list.length < POOL_PER_MINISTRY)
      list.push(...others.slice(0, POOL_PER_MINISTRY - list.length));
    return list;
  }

  /** Geçmişe kayıt (en yeni başta, sınır korunarak). */
  function pushHistory(state, entry) {
    if (!Array.isArray(state.ministerHistory)) state.ministerHistory = [];
    state.ministerHistory.unshift(entry);
    if (state.ministerHistory.length > HISTORY_LIMIT)
      state.ministerHistory.length = HISTORY_LIMIT;
  }

  /** Adayı bakanlığa atar; aday başka görevdeyse önce oradan alınır. */
  function appoint(state, ministryId, candidateId) {
    if (!isRecord(state) || state.ended)
      return { ok: false, error: state?.ended ? "ended" : "state" };
    const ministry = ministryById(ministryId);
    if (!ministry) return { ok: false, error: "ministry" };
    const pool = ensurePool(state);
    const candidate = pool.find((c) => isRecord(c) && c.id === candidateId);
    if (!candidate) return { ok: false, error: "candidate" };
    if (!isRecord(state.cabinet.appointed)) state.cabinet.appointed = {};

    const previous = ministryOf(state, candidateId);
    if (previous === ministryId) return { ok: false, error: "sameMinistry" };
    // Aynı aday tek bakanlık: önceki görevden alınır.
    if (previous) delete state.cabinet.appointed[previous];

    const replaced = ministerOf(state, ministryId);
    state.cabinet.appointed[ministryId] = candidateId;

    pushHistory(state, {
      day: Number.isInteger(state.day) ? state.day : 0,
      type: "appoint",
      ministryId,
      candidateId,
      name: `${candidate.firstName} ${candidate.lastName}`,
      replaced: replaced ?? null,
      from: previous ?? null,
    });
    return {
      ok: true,
      ministryId,
      candidateId,
      previous,
      replaced,
      name: `${candidate.firstName} ${candidate.lastName}`,
      toast: t("ministry.appointedToast").replace(
        "{n}",
        `${candidate.firstName} ${candidate.lastName}`,
      ),
    };
  }

  /** Bakanlıktan görevden alma (aday havuzda kalır, yeniden atanabilir). */
  function dismiss(state, ministryId) {
    if (!isRecord(state)) return { ok: false, error: "state" };
    const ministry = ministryById(ministryId);
    if (!ministry) return { ok: false, error: "ministry" };
    const candidateId = ministerOf(state, ministryId);
    if (!candidateId) return { ok: false, error: "notAppointed" };

    delete state.cabinet.appointed[ministryId];
    const pool = Array.isArray(state.cabinet.pool) ? state.cabinet.pool : [];
    const candidate = pool.find((c) => isRecord(c) && c.id === candidateId);
    const name = candidate
      ? `${candidate.firstName} ${candidate.lastName}`
      : candidateId;

    pushHistory(state, {
      day: Number.isInteger(state.day) ? state.day : 0,
      type: "dismiss",
      ministryId,
      candidateId,
      name,
    });
    return {
      ok: true,
      ministryId,
      candidateId,
      name,
      toast: t("ministry.dismissedToast").replace("{n}", name),
    };
  }

  /** Atanmış tüm bakanlar (bakanlık sırasıyla). */
  function cabinet(state) {
    const out = [];
    for (const ministry of MINISTRIES) {
      const candidateId = ministerOf(state, ministry.id);
      const candidate = candidateId
        ? (state.cabinet?.pool ?? []).find(
            (c) => isRecord(c) && c.id === candidateId,
          )
        : null;
      out.push({ ministry, candidate: candidate ?? null });
    }
    return out;
  }

  /**
   * Günlük bakan performansı: uyum + rastgelelikle başarı puanı ve halk
   * itibarı kayar; sorun tespit edilir; bakan başına düşük olasılıkla
   * büyük proje/önemli politika önerisi üretilir (oyuncu onayı bekler).
   */
  function advanceDaily(state, rng = Math.random) {
    if (!isRecord(state)) return { reports: [], proposals: [] };
    normalizeState(state, rng);
    const pool = state.cabinet.pool;
    const reports = [];
    const proposals = [];
    const today = Number.isInteger(state.day) ? state.day : 0;
    for (const p of state.cabinetProposals) {
      if (
        isRecord(p) &&
        p.status === "pending" &&
        today - (Number(p.day) || 0) >= PROPOSAL_DAYS
      ) {
        p.status = "expired";
        p.resolvedDay = today;
      }
    }
    let pendingCount = pendingProposals(state).length;

    for (const ministry of MINISTRIES) {
      const candidateId = state.cabinet.appointed[ministry.id];
      if (!candidateId) continue;
      const candidate = pool.find((c) => isRecord(c) && c.id === candidateId);
      if (!candidate) continue;

      const fit = fitScore(candidate, ministry.id);
      const score = fit + (rng() - 0.5) * 30;
      const success = score >= SUCCESS_THRESHOLD;

      // Başarı puanı (30–95): başarılı bakan yükselir, başarısız düşer.
      const abilityDelta = clamp((score - 72) / 22, -1.5, 1.5);
      candidate.ability = Math.round(
        clamp(candidate.ability + abilityDelta, ABILITY_MIN, ABILITY_MAX),
      );
      // Halk itibarı başarıyı izler.
      const repDelta = success ? 0.4 + rng() * 0.9 : -(0.4 + rng() * 0.9);
      candidate.popularity = Math.round(
        clamp(candidate.popularity + repDelta, POPULARITY_MIN, 100),
      );
      // Sadakat: performans ve görevde kalma süresiyle yavaşça kayar.
      const loyaltyDelta = success ? rng() * 0.5 : -rng() * 0.7;
      candidate.loyalty = Math.round(
        clamp(candidate.loyalty + loyaltyDelta, LOYALTY_MIN, 100),
      );

      // Günlük rapor: sorun tespiti ya da sorunsuz durum.
      const problem = !success && rng() < 0.55;
      candidate.lastReport = {
        day: Number.isInteger(state.day) ? state.day : 0,
        kind: problem ? "problem" : "ok",
        score: Math.round(clamp(score, 0, 150)),
      };
      reports.push({
        ministryId: ministry.id,
        candidateId,
        name: `${candidate.firstName} ${candidate.lastName}`,
        kind: candidate.lastReport.kind,
        score: candidate.lastReport.score,
      });

      // Büyük proje / önemli politika → oyuncu onayına sunulur.
      if (rng() < PROPOSAL_CHANCE && pendingCount < PROPOSAL_MAX_PENDING) {
        // 0.22.0: istikrar neredeyse doluyken +istikrar faydası verilmez;
        // onaylanınca hiçbir şey değiştirmiyordu (0.27.0: yerine başka fayda).
        const full = (Number(state.stability) || 0) >= STABILITY_FULL;
        const spec = PROPOSAL_KINDS[Math.floor(rng() * PROPOSAL_KINDS.length)];
        const benefit = benefitFor(spec, ministry.id, full);
        const share =
          PROPOSAL_SHARE[0] + rng() * (PROPOSAL_SHARE[1] - PROPOSAL_SHARE[0]);
        const cost = proposalCost(state, spec, share);
        const proposal = {
          id: `p-${ministry.id}-${state.day}-${Math.floor(rng() * 1e6).toString(36)}`,
          day: Number.isInteger(state.day) ? state.day : 0,
          ministryId: ministry.id,
          candidateId,
          name: `${candidate.firstName} ${candidate.lastName}`,
          kind: spec.kind,
          cost,
          benefit,
          status: "pending",
        };
        state.cabinetProposals.unshift(proposal);
        proposals.push(proposal);
        pendingCount += 1;
      }
    }

    if (state.cabinetProposals.length > PROPOSAL_LIMIT)
      state.cabinetProposals.length = PROPOSAL_LIMIT;
    return { reports, proposals };
  }

  const scaled = (state, base) =>
    data.config?.price ? data.config.price(state, base) : base;

  /**
   * Öneri bedeli: hazinenin `share` payı, taban ve tavan price() ile.
   * 0.75.0 — "hazine" rezervlerin satış değerini de sayar
   * (centralBank.wealth, V14); rezerve park edip bedeli tabana indirmek
   * kapandı.
   */
  function proposalCost(state, spec, share) {
    const w = Number(data.centralBank?.wealth?.(state));
    const base = Number.isFinite(w) ? w : Number(state?.money) || 0;
    return Math.round(
      clamp(
        base * share,
        scaled(state, spec.min ?? spec.cost[0]),
        scaled(state, spec.cost[1]),
      ),
    );
  }

  /** Önerilerden birikmiş kalıcı katkı (kesir): { money, science }. */
  function proposalGain(state) {
    const gain = isRecord(state?.cabinet?.proposalGain)
      ? state.cabinet.proposalGain
      : {};
    const out = {};
    for (const key of Object.values(GAIN_KEYS))
      out[key] = clamp(Number(gain[key]) || 0, 0, PROPOSAL_GAIN_CAP);
    return out;
  }

  /**
   * Yazılı yüzdenin (ör. incomePct 2) bugün onaylanınca gerçekten eklediği
   * yüzde: tavana yaklaştıkça azalır, tavanda 0.
   */
  function effectivePct(state, key, value) {
    const target = GAIN_KEYS[key];
    if (!target) return Number(value) || 0;
    const have = proposalGain(state)[target];
    const room = Math.max(0, 1 - have / PROPOSAL_GAIN_CAP);
    const pct = Math.max(0, Number(value) || 0) * room;
    return Math.min(pct, (PROPOSAL_GAIN_CAP - have) * 100);
  }

  /** Tavana kalan pay (yüzde puanı): { money, science }. */
  function proposalRoom(state) {
    const gain = proposalGain(state);
    const out = {};
    for (const key of Object.values(GAIN_KEYS))
      out[key] = Math.max(0, (PROPOSAL_GAIN_CAP - gain[key]) * 100);
    return out;
  }

  /** Oyuncunun onayladığı öneri: maliyet düşer, fayda uygulanır. */
  function approveProposal(state, proposalId) {
    if (!isRecord(state)) return { ok: false, error: "state" };
    const proposal = (state.cabinetProposals ?? []).find(
      (p) => isRecord(p) && p.id === proposalId,
    );
    if (!proposal) return { ok: false, error: "missing" };
    if (proposal.status !== "pending")
      return { ok: false, error: "alreadyDecided" };
    const cost = Number(proposal.cost) || 0;
    if ((Number(state.money) || 0) < cost) return { ok: false, error: "money" };

    state.money = Math.max(0, (Number(state.money) || 0) - cost);
    const applied = {};
    // Öneriyi getiren bakan; görevden alındıysa bakanlığın şimdiki bakanı.
    const pool = Array.isArray(state.cabinet?.pool) ? state.cabinet.pool : [];
    const byId = (id) => pool.find((c) => isRecord(c) && c.id === id);
    const minister =
      byId(proposal.candidateId) ??
      byId(state.cabinet?.appointed?.[proposal.ministryId]);
    for (const [key, value] of Object.entries(proposal.benefit ?? {})) {
      const range = MINISTER_BENEFITS[key];
      if (range) {
        if (!minister) continue;
        const next = Math.round(
          clamp(
            (Number(minister[key]) || 0) + Number(value),
            range[0],
            range[1],
          ),
        );
        minister[key] = next;
        applied[key] = next;
        continue;
      }
      // Kalıcı çarpan faydaları (gelir/bilim yüzdesi): azalan ve tavanlı.
      // Önerilerin toplam payı (1 + birikmiş) olarak çarpanın içinde durur;
      // birikmiş a'dan b'ye çıkınca çarpan (1 + b) / (1 + a) ile büyür.
      const pct = GAIN_KEYS[key];
      if (pct) {
        if (!isRecord(state.multipliers)) continue;
        const have = proposalGain(state)[pct];
        const add = effectivePct(state, key, value) / 100;
        const next = Math.min(PROPOSAL_GAIN_CAP, have + add);
        const before = Number(state.multipliers[pct]) || 1;
        state.multipliers[pct] = (before * (1 + next)) / (1 + have);
        if (!isRecord(state.cabinet)) state.cabinet = {};
        state.cabinet.proposalGain = {
          ...proposalGain(state),
          [pct]: next,
        };
        applied[key] = Math.round((next - have) * 1000) / 10;
        continue;
      }
      if (!Number.isFinite(Number(state[key]))) continue;
      const next = Number(state[key]) + Number(value);
      applied[key] =
        key === "stability" || key === "popularity"
          ? clamp(next, 0, 100)
          : Math.max(0, next);
      state[key] = applied[key];
    }
    proposal.status = "approved";
    proposal.resolvedDay = Number.isInteger(state.day) ? state.day : 0;
    return {
      ok: true,
      proposal,
      cost,
      applied,
      toast: t("proposal.approvedToast").replace(
        "{n}",
        data.currency?.format(state, cost) ?? cost.toLocaleString("tr-TR"),
      ),
    };
  }

  /** Öneriyi reddeder (kayıt geçmişte kalır, etkisi uygulanmaz). */
  function rejectProposal(state, proposalId) {
    if (!isRecord(state)) return { ok: false, error: "state" };
    const proposal = (state.cabinetProposals ?? []).find(
      (p) => isRecord(p) && p.id === proposalId,
    );
    if (!proposal) return { ok: false, error: "missing" };
    if (proposal.status !== "pending")
      return { ok: false, error: "alreadyDecided" };
    proposal.status = "rejected";
    proposal.resolvedDay = Number.isInteger(state.day) ? state.day : 0;
    return { ok: true, proposal, toast: t("proposal.rejectedToast") };
  }

  /** Bekleyen öneriler (en yeni başta). */
  function pendingProposals(state) {
    if (!isRecord(state) || !Array.isArray(state.cabinetProposals)) return [];
    return state.cabinetProposals.filter(
      (p) => isRecord(p) && p.status === "pending",
    );
  }

  /** Eksik/bozuk kayıtları tamamlar (kayıt sürümü geçişi). */
  function normalizeState(state, rng = Math.random) {
    if (!isRecord(state)) return state;
    if (!isRecord(state.cabinet)) state.cabinet = {};
    if (!Array.isArray(state.cabinet.pool)) state.cabinet.pool = [];
    if (!isRecord(state.cabinet.appointed)) state.cabinet.appointed = {};
    ensurePool(state, rng);

    // 0.73.0 — önerilerin birikmiş katkısı. Eski kayıtta alan yoksa
    // mevcut çarpan korunur ve katkı çarpandan hesaplanır (tavanı geçmişse
    // yeni öneri çarpan eklemez).
    if (!isRecord(state.cabinet.proposalGain)) {
      const multipliers = isRecord(state.multipliers) ? state.multipliers : {};
      const derived = {};
      for (const key of Object.values(GAIN_KEYS))
        derived[key] = clamp(
          (Number(multipliers[key]) || 1) - 1,
          0,
          PROPOSAL_GAIN_CAP,
        );
      state.cabinet.proposalGain = derived;
    } else {
      state.cabinet.proposalGain = proposalGain(state);
    }
    // Hizip etkisinin son günü (bakanlık başına; factions.applyAppointment).
    const gainDay = isRecord(state.cabinet.factionGainDay)
      ? state.cabinet.factionGainDay
      : {};
    const today = Number.isInteger(state.day) ? state.day : 0;
    const days = {};
    for (const ministry of MINISTRIES) {
      const value = gainDay[ministry.id];
      if (Number.isInteger(value) && value >= 0)
        days[ministry.id] = Math.min(value, today);
    }
    state.cabinet.factionGainDay = days;

    // Atamalar: yalnız geçerli aday kimlikleri; tek aday tek bakanlık.
    const seen = new Set();
    for (const ministry of MINISTRIES) {
      const id = state.cabinet.appointed[ministry.id];
      const valid =
        typeof id === "string" &&
        state.cabinet.pool.some((c) => isRecord(c) && c.id === id) &&
        !seen.has(id);
      if (valid) {
        state.cabinet.appointed[ministry.id] = id;
        seen.add(id);
      } else {
        delete state.cabinet.appointed[ministry.id];
      }
    }
    for (const key of Object.keys(state.cabinet.appointed))
      if (!ministryById(key)) delete state.cabinet.appointed[key];

    if (!Array.isArray(state.ministerHistory)) state.ministerHistory = [];
    else if (state.ministerHistory.length > HISTORY_LIMIT)
      state.ministerHistory.length = HISTORY_LIMIT;
    state.ministerHistory = state.ministerHistory.filter(
      (entry) => isRecord(entry) && typeof entry.type === "string",
    );

    if (!Array.isArray(state.cabinetProposals)) state.cabinetProposals = [];
    else if (state.cabinetProposals.length > PROPOSAL_LIMIT)
      state.cabinetProposals.length = PROPOSAL_LIMIT;
    state.cabinetProposals = state.cabinetProposals.filter(isRecord);

    return state;
  }

  data.ministers = {
    benefitFor,
    MINISTRIES,
    POOL_PER_MINISTRY,
    HISTORY_LIMIT,
    EDUCATION,
    hueOf,
    portraitFor,
    ministryById,
    domainOf,
    fitScore,
    generatePool,
    namesFor,
    ensurePool,
    ministerOf,
    ministryOf,
    candidatesFor,
    appoint,
    dismiss,
    cabinet,
    advanceDaily,
    approveProposal,
    rejectProposal,
    pendingProposals,
    PROPOSAL_KINDS,
    PROPOSAL_SHARE,
    proposalCost,
    PROPOSAL_MAX_PENDING,
    PROPOSAL_DAYS,
    PROPOSAL_GAIN_CAP,
    proposalGain,
    proposalRoom,
    effectivePct,
    normalizeState,
  };
})(globalThis);
