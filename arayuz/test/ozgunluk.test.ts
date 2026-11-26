import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ozgunlukOlustur } from "../src/ozgunluk.js";
import type { IsKaydi } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";

let k: Kokler;
const kalip = { acilis: "soru-karti", ritim: "dengeli", kart: "panelli" };
const cekimler = [
  { bas: 0, son: 1, bulanik: 14 },
  { bas: 1, son: 2, bulanik: 15 },
  { bas: 2, son: 4, isaret: [{}] },
  { bas: 4, son: 7, kart: {} },
  { bas: 7, son: 10, katman: [{ tur: "panel" }] },
];

function isKur(ad: string, secim: IsKaydi["kalip"], stil: string | undefined, muzik: string | undefined, tablo: object[] = cekimler) {
  const dizin = path.join(k.isler, ad);
  fs.mkdirSync(path.join(dizin, "ses"), { recursive: true });
  const bytes = JSON.stringify({ ayar: { stil_hazir: stil }, kaynaklar: {}, cekimler: tablo });
  fs.writeFileSync(path.join(dizin, "cekimler.json"), bytes);
  if (muzik !== undefined) fs.writeFileSync(path.join(dizin, "ses", "muzik.json"), JSON.stringify({ kimlik: muzik }));
  return { ad, kayit: { baslik: ad, kalip: secim, cekimler_sha: createHash("sha256").update(bytes).digest("hex") } };
}

beforeEach(() => {
  const depo = fs.mkdtempSync(path.join(os.tmpdir(), "ozgunluk-"));
  k = { depo, isler: path.join(depo, "isler"), kuyruk: path.join(depo, "kuyruk"), inceleme: path.join(depo, "inceleme"), kesif: path.join(depo, "kesif"), islenen: path.join(depo, "islenen.jsonl") };
});
afterEach(() => fs.rmSync(k.depo, { recursive: true, force: true }));

describe("ozgunlukOlustur", () => {
  it("gerçek çekim süreleri, nüfus standart sapması ve katman payını ölçer", () => {
    const { ad, kayit } = isKur("asil", kalip, "sinema", "parca-1");
    const r = ozgunlukOlustur(k, ad, kayit, () => []);
    expect(Object.fromEntries(r.olcumler.map(({ ad, deger, birim }) => [ad, [deger, birim]]))).toEqual({
      cekim_sayisi: [5, "adet"],
      ortalama_cekim_sn: [2, "sn"],
      cekim_sure_ss: [Math.sqrt(0.8), "sn"],
      katmanli_pay: [0.9, "oran"],
      kart_sayisi: [1, "adet"],
      acilis: ["soru-karti", "kimlik"],
      ritim: ["dengeli", "kimlik"],
      kart: ["panelli", "kimlik"],
      stil_hazir: ["sinema", "kimlik"],
      muzik: ["parca-1", "kimlik"],
    });
  });

  it("en az iki ortak özellik arar ve en çok ortaklı işi öne alır", () => {
    const { ad, kayit } = isKur("asil", kalip, undefined, undefined);
    const kismen = isKur("kismen", { acilis: kalip.acilis, ritim: "hizli", kart: "isaretli" }, "sinema", "parca-2");
    const ayni = isKur("ayni", kalip, undefined, undefined);
    const farkli = isKur("farkli", null, "sinema", "parca-2");
    const sinir = isKur("sinir", null, undefined, "parca-2", [{ bas: 0, son: 2.3 }]);
    const gecersiz = isKur("gecersiz", kalip, undefined, undefined);
    fs.writeFileSync(path.join(k.isler, gecersiz.ad, "cekimler.json"), "{}");
    const r = ozgunlukOlustur(k, ad, kayit, () => [kismen, ayni, farkli, sinir, gecersiz]);
    expect(r.karsilastirilan).toBe(4);
    expect(r.benzerler).toEqual([
      { is: "ayni", baslik: "ayni", ortak: ["acilis", "ritim", "kart", "ritim_benzer"] },
      { is: "kismen", baslik: "kismen", ortak: ["acilis", "ritim_benzer"] },
    ]);
  });

  it("varsayılan stil ve geçici müziği yalnız ölçer, seçilmiş ortak değerleri sayar", () => {
    const varsayilan = isKur("varsayilan", null, undefined, undefined);
    const diger = isKur("diger", null, undefined, undefined);
    const r = ozgunlukOlustur(k, varsayilan.ad, varsayilan.kayit, () => [diger]);
    expect(r.karsilastirilan).toBe(1);
    expect(r.benzerler).toEqual([]);
    expect(r.olcumler).toEqual(expect.arrayContaining([
      expect.objectContaining({ ad: "stil_hazir", deger: "klasik" }),
      expect.objectContaining({ ad: "muzik", deger: "gecici" }),
    ]));
    const secilen = isKur("secilen", null, "sinema", "parca-1");
    const ayni = isKur("ayni", null, "sinema", "parca-1", [{ bas: 0, son: 4 }]);
    expect(ozgunlukOlustur(k, secilen.ad, secilen.kayit, () => [ayni]).benzerler).toEqual([
      { is: "ayni", baslik: "ayni", ortak: ["stil", "muzik"] },
    ]);
  });

  it("tablonun sha'sı tutmuyorsa ölçüm ve karşılaştırma yapılmaz", () => {
    const { ad, kayit } = isKur("asil", kalip, undefined, undefined);
    const digerleri = vi.fn(() => []);
    fs.writeFileSync(path.join(k.isler, ad, "cekimler.json"), "{}");
    expect(ozgunlukOlustur(k, ad, kayit, digerleri)).toEqual({ karsilastirilan: 0, olcumler: [], benzerler: [] });
    expect(digerleri).not.toHaveBeenCalled();
  });
});
