import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bantGenisligi, bantSorunu, enKucukBoy, ustBaslik } from "../src/bant.js";

const DEPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const STIL = { boyut: 84, kontur: 8, azami_genislik: 1010 };

const METINLER = [
  "UFO IN GTA 6?", "GHOST TRAIN IN GTA 6?", "AV TA WA 6? IN RDR2?", "MISSION: IMPOSSIBLE (FAKE) IN GTA 6?",
  "WWWWWWWWWWWWWWWWWWWW IN GTA 6?", "IIIIIIIIIIIIIIIIIIIIIIIIIIIIII IN GTA 6?", "SECRET AREA 51 IN ASSASSIN'S CREED?",
  "A-B/C & D, E. F! IN X?", "ÇILGIN ŞEY IN OYUN?", "THE 1-2-3 TRAIN IN GTA 6?",
];

describe("bant genişliği", () => {
  it("en küçük boy kur.py döngüsüyle aynı", () => {
    expect([84, 80, 41, 40, 36, 30].map(enKucukBoy)).toEqual([36, 36, 37, 36, 36, 30]);
  });

  it("konu büyük harfe çevrilir", () => {
    expect(ustBaslik("ufo", "gta 6")).toBe("UFO IN GTA 6?");
  });

  it("Pillow'un gerçek ölçümünden (montaj/kur.py metin_rgba, 36 px Black) küçük çıkmaz", () => {
    const betik = [
      "import json, sys",
      "from PIL import ImageFont",
      `f = ImageFont.truetype(${JSON.stringify(join(DEPO, "montaj", "font", "Montserrat.ttf"))}, 36)`,
      "f.set_variation_by_name('Black')",
      "for m in json.load(sys.stdin):",
      "    p = m.split()",
      "    print(int(sum(f.getlength(x) for x in p) + f.getlength(' ') * (len(p) - 1) + 2 * (8 + 18)))",
    ].join("\n");
    const r = spawnSync("python3", ["-I", "-c", betik], { input: JSON.stringify(METINLER), encoding: "utf8", timeout: 30_000 });
    if (r.status !== 0) {
      console.warn("Pillow yok; ölçüm eşitliği atlandı:", r.stderr.slice(0, 120));
      return;
    }
    const gercek = r.stdout.trim().split("\n").map(Number);
    METINLER.forEach((m, i) => {
      const tahmin = bantGenisligi(m, STIL);
      expect(tahmin, m).toBeGreaterThanOrEqual(gercek[i]!);
      if (!/[ÇŞ]/.test(m)) expect(tahmin - gercek[i]!, m).toBeLessThanOrEqual(2); // bilinen karakterlerde sıkı
    });
  });

  it("bilinmeyen karakter en geniş sayılır", () => {
    expect(bantGenisligi("Ж", STIL)).toBeGreaterThan(bantGenisligi("I", STIL));
  });

  it("sığan null, sığmayan konuyu kısaltmayı söyler", () => {
    expect(bantSorunu("GHOST TRAIN", "GTA 6", STIL)).toBeNull();
    expect(bantSorunu("W".repeat(30), "GTA 6", STIL)).toMatch(/kısalt/);
  });
});
