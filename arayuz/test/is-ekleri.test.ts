import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { isEkleriOku } from "../src/is-ekleri.js";
import type { IsKaydi } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";

let k: Kokler;
let dizin: string;
const kayit = (ek: Record<string, unknown> = {}): IsKaydi => ({ adimlar: { kontrol: "bitti" }, cekimler_sha: null, ...ek }) as unknown as IsKaydi;
const sha = (s: string): string => createHash("sha256").update(s).digest("hex");

beforeEach(() => {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ekler-")));
  k = { depo: path.join(t, "depo"), isler: path.join(t, "isler"), kuyruk: path.join(t, "kuyruk"), inceleme: path.join(t, "inceleme"), kesif: path.join(t, "kesif"), islenen: path.join(t, "islenen.jsonl") };
  dizin = path.join(k.isler, "x");
  fs.mkdirSync(dizin, { recursive: true });
});

describe("isEkleriOku", () => {
  it("rapor_yalniz_kontrol_bitti_ya_da_hata", () => {
    fs.writeFileSync(path.join(dizin, "KONTROL.md"), "rapor");
    expect(isEkleriOku(k, "x", kayit({ adimlar: { kontrol: "suruyor" } })).kontrol_raporu).toBeNull();
    expect(isEkleriOku(k, "x", kayit({ adimlar: { kontrol: "hata" } })).kontrol_raporu).toBe("rapor");
    expect(isEkleriOku(k, "x", kayit()).kontrol_raporu).toBe("rapor");
    fs.rmSync(path.join(dizin, "KONTROL.md"));
    fs.mkdirSync(k.depo, { recursive: true });
    const hedef = path.join(k.depo, "gizli.md");
    fs.writeFileSync(hedef, "gizli");
    fs.symlinkSync(hedef, path.join(dizin, "KONTROL.md"));
    expect(isEkleriOku(k, "x", kayit()).kontrol_raporu).toBeNull();
  });

  it("ekran_yazilari_paneller_ve_sayac", () => {
    const panel = (...s: [string, number, string][]) => ({ katman: [{ tur: "pin" }, { tur: "panel", satirlar: s }] });
    const icerik = JSON.stringify({
      ayar: { sayac: [{ t: 1, metin: "3" }, { t: 2, metin: null }] },
      cekimler: [panel(["GECE", 60, "#fff"]), panel(["TREN", 40, "#fff"])],
      kaynaklar: {},
    });
    fs.writeFileSync(path.join(dizin, "cekimler.json"), icerik);
    expect(isEkleriOku(k, "x", kayit({ cekimler_sha: sha(icerik) })).ekran_yazilari).toEqual(["GECE", "TREN", "3"]);
    expect(isEkleriOku(k, "x", kayit()).ekran_yazilari).toEqual([]);
    expect(isEkleriOku(k, "x", kayit({ cekimler_sha: "0".repeat(64) })).ekran_yazilari).toEqual([]);
    fs.writeFileSync(path.join(dizin, "cekimler.json"), "{bozuk");
    expect(isEkleriOku(k, "x", kayit({ cekimler_sha: sha("{bozuk") })).ekran_yazilari).toEqual([]);
  });

  it("yayin_paketten", () => {
    expect(isEkleriOku(k, "x", kayit()).yayin).toBeNull();
    fs.writeFileSync(path.join(dizin, "paket.json"), JSON.stringify({ basliklar: ["a", "b", "c"], aciklama: "ac", sabit_yorum: "sy", hashtag: ["#x"], notlar: ["n"] }));
    const y = isEkleriOku(k, "x", kayit());
    expect(y.yayin).toEqual({ basliklar: ["a", "b", "c"], aciklama: "ac", sabit_yorum: "sy" });
    expect(Object.keys(y.yayin!)).not.toContain("hashtag");
    expect(JSON.stringify(y)).not.toContain("notlar");
  });

  it("alanlar_64kb_ile_sinirli", () => {
    fs.writeFileSync(path.join(dizin, "KONTROL.md"), "a".repeat(100 * 1024));
    expect(isEkleriOku(k, "x", kayit()).kontrol_raporu!.length).toBeLessThanOrEqual(65536);
    const uzun = Array.from({ length: 50 }, () => ["z".repeat(5000), 60, "#fff"]);
    const icerik = JSON.stringify({ ayar: {}, cekimler: [{ katman: [{ tur: "panel", satirlar: uzun }] }], kaynaklar: {} });
    fs.writeFileSync(path.join(dizin, "cekimler.json"), icerik);
    const e = isEkleriOku(k, "x", kayit({ cekimler_sha: sha(icerik) })).ekran_yazilari;
    expect(e.join("").length).toBeLessThanOrEqual(65536);
    expect(e.length).toBeGreaterThan(0);
  });
});
