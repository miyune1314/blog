/* global hexo */
"use strict";

const { deepFreeze } = require("../schema/schema-utils");
const pkg = require("../../package.json");

const repositoryValue = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
const repository = repositoryValue.replace(/^git\+/, "").replace(/\.git$/, "");
const displayName = pkg.name
  .replace(/^hexo-theme-/, "")
  .replace(/(^|-)([a-z])/g, (_, separator, letter) => `${separator ? " " : ""}${letter.toUpperCase()}`);

// Asset cache-busting version: theme version + content hash of the
// theme's JS/CSS sources. The vendored theme is customized locally, so
// ?v=<theme version> alone never changed and Safari kept serving stale
// cached modules after deploys.
const fs = require("fs");
const path = require("path");
const { createHash } = require("crypto");
function assetHash() {
  const hash = createHash("sha256");
  const walk = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|css|styl)$/.test(entry.name)) hash.update(fs.readFileSync(full));
    }
  };
  try { walk(path.join(__dirname, "../../source")); } catch { /* keep version-only */ }
  return hash.digest("hex").slice(0, 10);
}

module.exports = deepFreeze({
  name: displayName,
  version: pkg.version,
  assetVersion: `${pkg.version}-${assetHash()}`,
  homepage: pkg.homepage,
  repository,
  assets: {
    mainCss: "/css/main.css",
    mainJs: "/js/main.js"
  }
});
