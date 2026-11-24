import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { duzDosyaOku } from "../src/duz-dosya.js";

let t: string;
beforeEach(() => {
  t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "duz-")));
});
afterEach(() => fs.rmSync(t, { recursive: true, force: true }));

describe("duzDosyaOku", () => {
  it("tek_bagli_duz_dosya_okunur_eksik_yok_sayilir", () => {
    const d = path.join(t, "a.txt");
    fs.writeFileSync(d, "içerik");
    const o = duzDosyaOku(d);
    expect(o.tur).toBe("dosya");
    if (o.tur === "dosya") expect(o.bytes.toString("utf8")).toBe("içerik");
    expect(duzDosyaOku(path.join(t, "yok"))).toEqual({ tur: "yok" });
  });

  it("sert_bagli_dosya_iki_adiyla_da_reddedilir", () => {
    const d = path.join(t, "a.txt");
    const ikinci = path.join(t, "b.txt");
    fs.writeFileSync(d, "gizli");
    fs.linkSync(d, ikinci);
    expect(duzDosyaOku(d)).toEqual({ tur: "baska" });
    expect(duzDosyaOku(ikinci)).toEqual({ tur: "baska" });
    fs.unlinkSync(ikinci); // bağ kalkınca yeniden okunur
    expect(duzDosyaOku(d).tur).toBe("dosya");
  });

  it("sembolik_bag_ve_dizin_reddedilir", () => {
    const d = path.join(t, "a.txt");
    fs.writeFileSync(d, "x");
    fs.symlinkSync(d, path.join(t, "bag"));
    fs.mkdirSync(path.join(t, "dizin"));
    expect(duzDosyaOku(path.join(t, "bag"))).toEqual({ tur: "baska" });
    expect(duzDosyaOku(path.join(t, "dizin"))).toEqual({ tur: "baska" });
  });

  it("lstat_ile_acilis_arasinda_sert_bag_eklenirse_fstat_yakalar", () => {
    const d = path.join(t, "a.txt");
    fs.writeFileSync(d, "x");
    // lstat tek bağlı görür; açılıştan önce sert bağ eklenir -> fstat nlink 2.
    const lstat = ((y: string) => {
      const st = fs.lstatSync(y);
      fs.linkSync(d, path.join(t, "gec.txt"));
      return st;
    }) as typeof fs.lstatSync;
    expect(duzDosyaOku(d, lstat)).toEqual({ tur: "baska" });
  });
});
