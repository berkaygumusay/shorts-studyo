import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cekimlerOku } from "../src/cekimler-oku.js";
import type { Kokler } from "../src/yollar.js";

let t: string;
let k: Kokler;
let dizin: string;
const sha = (b: string): string => createHash("sha256").update(b).digest("hex");

const TABLO = {
  ayar: { sure: 6, cikti: "cikti/x.mp4" },
  kaynaklar: {
    B: { dosya: "kaynak/B.mp4", kanal: "L", etiket: "@l", url: "https://x.test/b" },
    A: { dosya: "kaynak/A.mp4", kanal: "K", etiket: "@k", url: "https://x.test/a" },
    C: { dosya: "kaynak/C.mp4", kanal: "M", etiket: "@m", url: "https://x.test/c" },
  },
  cekimler: [
    { bas: 0, son: 1.5, kaynak: "A", kt: 2, hiz: 1.25, kadraj: [{ u: 0, x: 0.5, y: 0.5, z: 1 }], bulanik: 20, isaret: [{ sx: 1, sy: 2, r: 3, bas: 0, son: 1 }], katman: [{ tur: "ok" }, { tur: "panel" }], kart: { x0: 0 } },
    { bas: 1.5, son: 3, kaynak: "B", kt: 0.5, altyazi: false },
  ],
};

function yaz(tablo: unknown = TABLO): string {
  const metin = JSON.stringify(tablo);
  fs.writeFileSync(path.join(dizin, "cekimler.json"), metin);
  return sha(metin);
}
function kaynaklariKur(): void {
  fs.mkdirSync(path.join(dizin, "kaynak", "ham"), { recursive: true });
  for (const h of ["A", "B"]) {
    fs.writeFileSync(path.join(dizin, "kaynak", "ham", `${h}id.mp4`), "video");
    fs.symlinkSync(`ham/${h}id.mp4`, path.join(dizin, "kaynak", `${h}.mp4`)); // topla.py: göreli bağ
  }
}

beforeEach(() => {
  t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "cekimler-")));
  k = { depo: path.join(t, "depo"), isler: path.join(t, "isler"), kuyruk: path.join(t, "kuyruk"), inceleme: path.join(t, "inceleme"), kesif: path.join(t, "kesif"), islenen: path.join(t, "islenen.jsonl") };
  dizin = path.join(k.isler, "x");
  fs.mkdirSync(dizin, { recursive: true });
});
afterEach(() => fs.rmSync(t, { recursive: true, force: true }));

const BOS = { var: false, sha: null, sure_sn: null, kaynaklar_var: false, kaynaklar: [], cekimler: [] };

describe("cekimlerOku", () => {
  it("sha tutmayan kayıt, dosya yok ya da sha uyuşmuyor: var:false", () => {
    expect(cekimlerOku(k, "x", { cekimler_sha: null })).toEqual(BOS);
    expect(cekimlerOku(k, "x", {})).toEqual(BOS);
    expect(cekimlerOku(k, "x", { cekimler_sha: "a".repeat(64) })).toEqual(BOS);
    yaz();
    expect(cekimlerOku(k, "x", { cekimler_sha: "a".repeat(64) })).toEqual(BOS);
  });

  it("sha eşleşince tablo: varsayılanlar, katmanlar, kaynaklar harf sırasında, oneriler []", () => {
    const s = yaz();
    const r = cekimlerOku(k, "x", { cekimler_sha: s });
    expect(r).toMatchObject({ var: true, sha: s, sure_sn: 6 });
    expect(r.kaynaklar.map((e) => e.harf)).toEqual(["A", "B", "C"]);
    expect(r.kaynaklar[0]).toEqual({ harf: "A", kanal: "K", etiket: "@k", url: "https://x.test/a" });
    expect(r.cekimler[0]).toEqual({ sira: 0, bas: 0, son: 1.5, kaynak: "A", kt: 2, hiz: 1.25, altyazi: true, katmanlar: ["panel", "ok", "isaret", "kart", "bulanik"], kadraj: [{ u: 0, x: 0.5, y: 0.5, z: 1 }], oneriler: [] });
    expect(r.cekimler[1]).toMatchObject({ sira: 1, hiz: 1, altyazi: false, katmanlar: [], kadraj: [], oneriler: [] });
  });

  it("bozuk JSON ya da beklenmeyen şekil: var:false", () => {
    for (const tablo of ["[]", { cekimler: {}, kaynaklar: {} }, { cekimler: [5], kaynaklar: {} }]) {
      const s = yaz(tablo);
      expect(cekimlerOku(k, "x", { cekimler_sha: s })).toEqual(BOS);
    }
    const bozuk = "{ kesik";
    fs.writeFileSync(path.join(dizin, "cekimler.json"), bozuk);
    expect(cekimlerOku(k, "x", { cekimler_sha: sha(bozuk) })).toEqual(BOS);
  });

  it("kaynak analizi üç öneri türünü verir, ilk kesişen hareket penceresi kullanılır", () => {
    const id = "AAAAAAAAAAA";
    const tablo = { ...TABLO, kaynaklar: { ...TABLO.kaynaklar, A: { ...TABLO.kaynaklar.A, url: `https://www.youtube.com/watch?v=${id}` } } };
    const s = yaz(tablo);
    kaynaklariKur();
    fs.writeFileSync(path.join(dizin, "kaynaklar.json"), JSON.stringify(tablo.kaynaklar));
    const kare = path.join(dizin, "kare");
    fs.mkdirSync(kare);
    const kotu = { tur: "bulanik", bas: 3.5, son: 4 };
    const katman = { x0: 490, y0: 240, x1: 510, y1: 260 };
    const analiz = { surum: 1, kaynak: { w: 1000, h: 500, sure: 10 }, ornek_hz: 2, kotu: [kotu], katman: [katman], kadraj: [
      { bas: 0, son: 2, x: 0.1, y: 0.2 },
      { bas: 2, son: 3, x: 0.65, y: 0.4 },
      { bas: 3, son: 4, x: 0.9, y: 0.6 },
    ] };
    const yol = path.join(kare, `${id}_analiz.json`);
    fs.writeFileSync(yol, JSON.stringify(analiz));
    let sure = 10;
    const oku = () => cekimlerOku(k, "x", { cekimler_sha: s }, () => ({ w: 1000, h: 500, sure })).cekimler;
    expect(oku()[0]?.oneriler).toEqual([
      { tur: "kotu_goruntu", aciklama: expect.stringContaining("başka an seç"), deger: kotu },
      { tur: "katman_kadraj", aciklama: expect.stringContaining("sabit bir yazı/logo"), deger: katman },
      { tur: "kadraj", aciklama: "hareket merkezine göre öneri", deger: { x: 0.65, y: 0.4 } },
    ]);
    expect(oku()[1]?.oneriler).toEqual([]);
    sure = 10.501;
    expect(oku()[0]?.oneriler).toEqual([]);
    sure = 9.5;
    analiz.kadraj[1]!.x = 0.64;
    fs.writeFileSync(yol, JSON.stringify(analiz));
    expect(oku()[0]?.oneriler.map((o) => o.tur)).toEqual(["kotu_goruntu", "katman_kadraj"]);
    fs.writeFileSync(yol, JSON.stringify({ ...analiz, surum: 2 }));
    expect(oku()[0]?.oneriler).toEqual([]);
    fs.writeFileSync(yol, JSON.stringify(analiz) + " ".repeat(1024 * 1024));
    expect(oku()[0]?.oneriler).toEqual([]);
    const dis = path.join(t, "dis-kare");
    fs.renameSync(kare, dis);
    fs.writeFileSync(path.join(dis, path.basename(yol)), JSON.stringify(analiz));
    fs.symlinkSync(dis, kare);
    expect(oku()[0]?.oneriler).toEqual([]);
  });

  it("kaynaklar_var: kullanılan her kaynak bağ çözülünce iş dizininde düz dosya (kullanılmayan C aranmaz)", () => {
    const s = yaz();
    expect(cekimlerOku(k, "x", { cekimler_sha: s }).kaynaklar_var).toBe(false);
    kaynaklariKur();
    expect(cekimlerOku(k, "x", { cekimler_sha: s }).kaynaklar_var).toBe(true);
  });

  it("kaynaklar_var false: boşta kalan bağ, dışarıya kaçan bağ, dizin, yol kaçışı", () => {
    const s = yaz();
    kaynaklariKur();
    fs.rmSync(path.join(dizin, "kaynak", "ham", "Bid.mp4")); // B bağı boşta
    expect(cekimlerOku(k, "x", { cekimler_sha: s }).kaynaklar_var).toBe(false);
    fs.writeFileSync(path.join(t, "disarida.mp4"), "v");
    fs.symlinkSync(path.join(t, "disarida.mp4"), path.join(dizin, "kaynak", "ham", "Bid.mp4"));
    expect(cekimlerOku(k, "x", { cekimler_sha: s }).kaynaklar_var).toBe(false);
    fs.rmSync(path.join(dizin, "kaynak", "ham", "Bid.mp4"));
    fs.mkdirSync(path.join(dizin, "kaynak", "ham", "Bid.mp4"));
    expect(cekimlerOku(k, "x", { cekimler_sha: s }).kaynaklar_var).toBe(false);
    const kacis = { ...TABLO, kaynaklar: { ...TABLO.kaynaklar, A: { ...TABLO.kaynaklar.A, dosya: "../../disarida.mp4" } }, cekimler: [TABLO.cekimler[0]] };
    const s2 = yaz(kacis);
    expect(cekimlerOku(k, "x", { cekimler_sha: s2 }).kaynaklar_var).toBe(false);
  });

  it("iş dizini dışarıyı gösteren bağsa ya da cekimler.json bağsa var:false", () => {
    const s = yaz();
    const gercek = path.join(t, "baska");
    fs.renameSync(dizin, gercek);
    fs.symlinkSync(gercek, dizin);
    expect(cekimlerOku(k, "x", { cekimler_sha: s })).toEqual(BOS);
    fs.rmSync(dizin);
    fs.mkdirSync(dizin);
    fs.symlinkSync(path.join(gercek, "cekimler.json"), path.join(dizin, "cekimler.json"));
    expect(cekimlerOku(k, "x", { cekimler_sha: s })).toEqual(BOS);
  });
});
