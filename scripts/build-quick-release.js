"use strict";

const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const releaseRoot = path.join(projectRoot, "quick-release");
const runtimeFiles = [
  "content.js",
  "manifest.json",
  "options.css",
  "options.html",
  "options.js",
  "settings.js",
];

fs.mkdirSync(releaseRoot, { recursive: true });

const unexpectedEntries = fs
  .readdirSync(releaseRoot)
  .filter((entry) => !runtimeFiles.includes(entry));
if (unexpectedEntries.length > 0) {
  throw new Error(
    `Refusing to overwrite quick-release with unexpected entries: ${unexpectedEntries.join(", ")}`,
  );
}

for (const fileName of runtimeFiles) {
  fs.copyFileSync(
    path.join(projectRoot, fileName),
    path.join(releaseRoot, fileName),
  );
}

console.log(`Built quick-release (${runtimeFiles.join(", ")})`);
