"use strict";

(function (global) {
  const data = global.YeniUfuklarData || (global.YeniUfuklarData = {});
  const regions = [
    {
      id: "capital",
      name: "Başkent bölgesi",
      description: "Yönetim ve hizmetler",
      icon: "⌂",
    },
    {
      id: "north",
      name: "Kuzey bölgesi",
      description: "Sanayi ve lojistik koridoru",
      icon: "↗",
    },
    {
      id: "south",
      name: "Güney bölgesi",
      description: "Tarım ve ticaret merkezi",
      icon: "✳",
    },
  ];
  data.regions = regions;
})(globalThis);
