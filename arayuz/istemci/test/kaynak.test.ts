import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src");

function dosyalar(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? dosyalar(p) : [p];
  });
}

describe("kaynak", () => {
  it("html_olarak_islenmez", () => {
    const liste = dosyalar(SRC);
    expect(liste.length).toBeGreaterThan(0);
    for (const f of liste) {
      const s = fs.readFileSync(f, "utf8");
      for (const yasak of ["dangerouslySetInnerHTML", "innerHTML", "insertAdjacentHTML"]) {
        expect(s.includes(yasak), `${path.basename(f)} içinde ${yasak}`).toBe(false);
      }
    }
  });

  it("gunluk_uzun_yollari_sarar", () => {
    const css = fs.readFileSync(path.join(SRC, "stil.css"), "utf8");
    const kural = /\.gunluk\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(kural).toContain("overflow-wrap: anywhere");
    expect(kural).toContain("white-space: pre-wrap");
  });
});
