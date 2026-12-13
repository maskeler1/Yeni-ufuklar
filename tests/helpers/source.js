"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "../..");

// Oyun kodu üç modüle bölündü; testler paket sırasıyla okur.
const gameFiles = [
  "src/app/core.js",
  "src/app/render.js",
  "src/app/actions.js",
];

function readProjectFile(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

function readGameBundle() {
  return gameFiles.map((file) => readProjectFile(file)).join("\n");
}

module.exports = { root, gameFiles, readProjectFile, readGameBundle };
