import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const out = join(root, "dist");

const copyPaths = [
  "index.html",
  "css",
  "js",
  "icons",
  "images",
  "assets",
  "fonts",
  "site.webmanifest",
  "site-light.webmanifest",
  ".nojekyll",
];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

for (const path of copyPaths) {
  cpSync(join(root, path), join(out, path), { recursive: true });
}

mkdirSync(join(out, "privacy"), { recursive: true });
const privacyPolicyUrl = "https://bunhouselabs.com/critterwave/privacy/";
writeFileSync(join(out, "privacy", "index.html"), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="0; url=${privacyPolicyUrl}">
  <link rel="canonical" href="${privacyPolicyUrl}">
  <title>Critterwave Privacy Policy</title>
</head>
<body><p>The <a href="${privacyPolicyUrl}">Critterwave Privacy Policy</a> is now on Bunhouse Labs.</p></body>
</html>
`);

console.log(`Site artifact written to ${out}`);
