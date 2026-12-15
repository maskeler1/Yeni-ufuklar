"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const researchTopics = [
    {
      id: "smart-grid",
      name: "Akıllı şebeke",
      description: "Enerji üretimini kalıcı olarak %20 artırır.",
      cost: 45,
      money: 120,
      icon: "ϟ",
      prerequisite: null,
      effect: "energyMultiplier",
      factor: 1.2,
    },
    {
      id: "precision-farming",
      name: "Hassas tarım",
      description: "Gıda üretimini kalıcı olarak %25 artırır.",
      cost: 55,
      money: 140,
      icon: "✳",
      prerequisite: null,
      effect: "foodMultiplier",
      factor: 1.25,
    },
    {
      id: "logistics",
      name: "Lojistik ağı",
      description: "Sanayi ve ticaret gelirini kalıcı olarak %15 artırır.",
      cost: 40,
      money: 110,
      icon: "⇄",
      prerequisite: null,
      effect: "moneyMultiplier",
      factor: 1.15,
    },
    {
      id: "automation",
      name: "Endüstriyel otomasyon",
      description: "Sanayi gelirini kalıcı olarak %25 artırır.",
      cost: 75,
      money: 190,
      icon: "↗",
      prerequisite: "smart-grid",
      effect: "moneyMultiplier",
      factor: 1.2,
    },
    {
      id: "renewables",
      name: "Yenilenebilir kaynaklar",
      description: "Enerji üretimini kalıcı olarak %25 artırır.",
      cost: 60,
      money: 150,
      icon: "☀",
      prerequisite: "smart-grid",
      effect: "energyMultiplier",
      factor: 1.25,
    },
    {
      id: "greenhouse",
      name: "Sera teknolojileri",
      description: "Gıda üretimini kalıcı olarak %20 artırır.",
      cost: 65,
      money: 155,
      icon: "❀",
      prerequisite: "precision-farming",
      effect: "foodMultiplier",
      factor: 1.2,
    },
    {
      id: "open-science",
      name: "Açık bilim ağı",
      description: "Bilim üretimini kalıcı olarak %30 artırır.",
      cost: 90,
      money: 220,
      icon: "⌬",
      prerequisite: "precision-farming",
      effect: "scienceMultiplier",
      factor: 1.3,
    },
    {
      id: "robotics",
      name: "Robotik üretim",
      description: "Sanayi gelirini kalıcı olarak %25 artırır.",
      cost: 95,
      money: 230,
      icon: "⚙",
      prerequisite: "automation",
      effect: "moneyMultiplier",
      factor: 1.25,
    },
    {
      id: "nuclear",
      name: "Nükleer enerji",
      description: "Enerji üretimini kalıcı olarak %30 artırır.",
      cost: 120,
      money: 260,
      icon: "☢",
      prerequisite: "renewables",
      effect: "energyMultiplier",
      factor: 1.3,
    },
    {
      id: "data-center",
      name: "Ulusal veri merkezi",
      description: "Bilim üretimini kalıcı olarak %25 artırır.",
      cost: 100,
      money: 240,
      icon: "▤",
      prerequisite: "open-science",
      effect: "scienceMultiplier",
      factor: 1.25,
    },
  ];
  data.researchTopics = researchTopics;

  // FAZ6 — Geri dönüşsüz dal seçimleri: aynı ebeveyni paylaşan çiftler.
  const researchBranches = [
    ["automation", "renewables"],
    ["greenhouse", "open-science"],
  ];

  function branchPartner(topicId) {
    for (const pair of researchBranches) {
      if (pair[0] === topicId) return pair[1];
      if (pair[1] === topicId) return pair[0];
    }
    return null;
  }

  function branchLocked(topicId, researched) {
    if (!Array.isArray(researched) || researched.includes(topicId))
      return false;
    const partner = branchPartner(topicId);
    return Boolean(partner) && researched.includes(partner);
  }

  data.researchBranches = researchBranches;
  data.research = { branchPartner, branchLocked };
})(globalThis);
