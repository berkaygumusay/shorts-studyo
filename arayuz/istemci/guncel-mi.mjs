// Derlenmiş istemci kaynağından eski mi? `--yaz`: derlemeden sonra özeti dist/.kaynak-ozeti'ne yazar.
// Argümansız: dist/index.html var ve özet eşitse çıkış 0, değilse 1.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const istemci = path.dirname(fileURLToPath(import.meta.url));
const arayuz = path.dirname(istemci);
const dist = path.join(istemci, "dist");
const ozetYolu = path.join(dist, ".kaynak-ozeti");

function dosyalar(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? dosyalar(p) : [p];
  });
}

function ozet() {
  const liste = [
    ...dosyalar(path.join(istemci, "src")),
    path.join(istemci, "index.html"),
    path.join(istemci, "vite.config.ts"),
    path.join(istemci, "tsconfig.json"),
    path.join(arayuz, "package-lock.json"),
  ]
    .map((p) => path.relative(arayuz, p).split(path.sep).join("/"))
    .sort();
  const h = createHash("sha256");
  for (const goreli of liste) {
    h.update(goreli).update("\0").update(fs.readFileSync(path.join(arayuz, goreli))).update("\0");
  }
  return h.digest("hex");
}

if (process.argv.includes("--yaz")) {
  fs.writeFileSync(ozetYolu, ozet() + "\n");
} else {
  let guncel = false;
  try {
    guncel = fs.statSync(path.join(dist, "index.html")).isFile() && fs.readFileSync(ozetYolu, "utf8").trim() === ozet();
  } catch {
    guncel = false;
  }
  process.exit(guncel ? 0 : 1);
}
