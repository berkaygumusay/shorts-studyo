import { existsSync, symlinkSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AjanCiktiHatasi } from "../src/hatalar.js";
import { ADIMLAR, IsKaydiSemasi } from "../src/tipler.js";
import { SahteAjan, senaryoyuYukle } from "./yardimci/sahte-ajan.js";
import {
  KonuCiktisiSemasi,
  KurguBakisiSemasi,
  KurguCiktisiSemasi,
  MetinCiktisiSemasi,
  MetinDenetimiSemasi,
  TurCiktisiSemasi,
} from "../src/semalar.js";

const oyun = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
const konu = {
  baslik: "Hayalet Tren",
  aciklama: "Geceleri raylarda beliren hayalet bir tren; hikayede açıklaması yok.",
  video_idler: ["KdiQCp0mqqk"],
  ek_kaynaklar: ["https://reddead.fandom.com/wiki/Vampire"],
  surprizbozan: false,
  onerilen: true,
};
const iddia = { iddia: "x", kaynak: "A", zaman: 1, durum: "kanit" };
const metin = {
  goruntu_yetersiz: null,
  metin: "Merhaba dünya.",
  iddialar: [iddia],
  kanca_varyantlari: ["a", "b", "c"],
};

describe("şemalar", () => {
  it("tur", () => {
    expect(TurCiktisiSemasi.safeParse({ oyun, belirsiz: [], turler: [{ anahtar: "gizem", aciklama: "x" }] }).success).toBe(true);
    expect(TurCiktisiSemasi.safeParse({ oyun: null, belirsiz: [], turler: [] }).success).toBe(false);
    expect(TurCiktisiSemasi.safeParse({ oyun: { ...oyun, kisa_ad: "a".repeat(21) }, belirsiz: [], turler: [] }).success).toBe(false);
    expect(TurCiktisiSemasi.safeParse({ oyun: null, belirsiz: [{ ad: "RDR", aciklama: "hangisi" }], turler: [] }).success).toBe(true);
  });
  it("konu", () => {
    expect(KonuCiktisiSemasi.safeParse({ konular: [konu] }).success).toBe(true);
    expect(KonuCiktisiSemasi.safeParse({ konular: [{ ...konu, video_idler: ["KdiQCp0mqq"] }] }).success).toBe(false);
    expect(KonuCiktisiSemasi.safeParse({ konular: [{ ...konu, ek_kaynaklar: ["http://x.com/a"] }] }).success).toBe(false);
    expect(KonuCiktisiSemasi.safeParse({ konular: [{ ...konu, aciklama: "kısa" }] }).success).toBe(false);
    expect(KonuCiktisiSemasi.safeParse({ konular: [] }).success).toBe(true);
    expect(KonuCiktisiSemasi.safeParse({ konular: [{ ...konu, video_idler: [] }] }).success).toBe(false);
  });
  it("metin", () => {
    expect(MetinCiktisiSemasi.safeParse(metin).success).toBe(true);
    expect(MetinCiktisiSemasi.safeParse({ ...metin, kanca_varyantlari: ["a", "b"] }).success).toBe(false);
    expect(MetinCiktisiSemasi.safeParse({ ...metin, metin: "" }).success).toBe(false);
    expect(MetinCiktisiSemasi.safeParse({ ...metin, iddialar: [{ ...iddia, zaman: -1 }] }).success).toBe(false);
    expect(MetinCiktisiSemasi.safeParse({ ...metin, iddialar: [{ ...iddia, zaman: 0 }, { ...iddia, zaman: null }] }).success).toBe(true);
    expect(MetinCiktisiSemasi.safeParse({ goruntu_yetersiz: { neden: "karanlık" }, metin: "", iddialar: [], kanca_varyantlari: [] }).success).toBe(true);
  });
  it("metin denetimi", () => {
    expect(MetinDenetimiSemasi.safeParse({ dayanaksiz: [{ cumle: "a", neden: "b" }] }).success).toBe(true);
    expect(MetinDenetimiSemasi.safeParse({ dayanaksiz: [{ cumle: "a" }] }).success).toBe(false);
  });
  it("kurgu", () => {
    expect(KurguCiktisiSemasi.safeParse({ metin_degismeli: null, ozet: "x", emin_olunmayan_kareler: [{ zaman: 1, neden: "bulanık" }], kurgu: {}, paket: {} }).success).toBe(true);
    expect(KurguCiktisiSemasi.safeParse({ metin_degismeli: null, ozet: "x", emin_olunmayan_kareler: [{ zaman: "1", neden: "b" }] }).success).toBe(false);
    expect(KurguCiktisiSemasi.safeParse({ metin_degismeli: { neden: "uzun" } }).success).toBe(false);
    expect(KurguCiktisiSemasi.safeParse({ metin_degismeli: null, ozet: "x", emin_olunmayan_kareler: [{ zaman: -0.5, neden: "b" }], kurgu: {}, paket: {} }).success).toBe(false);
  });
  it("kurgu_ciktisi_taslak_alanlari", () => {
    const t = { metin_degismeli: null, ozet: "x", emin_olunmayan_kareler: [] };
    expect(KurguCiktisiSemasi.safeParse({ ...t, paket: {} }).success).toBe(false);
    expect(KurguCiktisiSemasi.safeParse({ ...t, kurgu: {} }).success).toBe(false);
    expect(KurguCiktisiSemasi.safeParse({ ...t, kurgu: null, paket: {} }).success).toBe(false);
    expect(KurguCiktisiSemasi.safeParse({ ...t, kurgu: {}, paket: null }).success).toBe(false);
    expect(KurguCiktisiSemasi.safeParse({ ...t, kurgu: {}, paket: {} }).success).toBe(true);
    expect((z.toJSONSchema(KurguCiktisiSemasi) as { required: string[] }).required).toEqual(expect.arrayContaining(["kurgu", "paket"]));
  });
});

describe("SahteAjan", () => {
  let dizin: string;
  beforeEach(async () => {
    dizin = await mkdtemp(join(tmpdir(), "sahte-ajan-"));
  });
  afterEach(async () => {
    await rm(dizin, { recursive: true, force: true });
  });
  const istek = (d: string, ek: Record<string, unknown> = {}) => ({
    asama: "metin_denetle" as const,
    girdi: { a: 1 },
    sema: MetinDenetimiSemasi,
    calismaDizini: d,
    okunur: [],
    oturum: null,
    sinyal: new AbortController().signal,
    olay: () => {},
    ...ek,
  });

  it("çıktıyı döndürür, çağrıyı kaydeder, oturum uydurur", async () => {
    const ajan = new SahteAjan({ metin_denetle: { cikti: { dayanaksiz: [] } } });
    const olaylar: string[] = [];
    const s = await ajan.calistir(istek(dizin, { olay: (i: string) => olaylar.push(i) }));
    expect(s).toEqual({ cikti: { dayanaksiz: [] }, oturum: "sahte-metin_denetle" });
    expect(ajan.cagrilar).toEqual([{ asama: "metin_denetle", girdi: { a: 1 }, oturum: null }]);
    expect(olaylar).toHaveLength(1);
    const s2 = await new SahteAjan({ metin_denetle: { cikti: { dayanaksiz: [] } } }).calistir(istek(dizin, { oturum: "o1" }));
    expect(s2.oturum).toBe("o1");
  });

  it("diziyi sırayla tüketir, bitince Error", async () => {
    const ajan = new SahteAjan({
      metin_denetle: [{ cikti: { dayanaksiz: [] } }, { cikti: { dayanaksiz: [{ cumle: "c", neden: "n" }] } }],
    });
    expect((await ajan.calistir(istek(dizin))).cikti.dayanaksiz).toHaveLength(0);
    expect((await ajan.calistir(istek(dizin))).cikti.dayanaksiz).toHaveLength(1);
    await expect(ajan.calistir(istek(dizin))).rejects.toThrow(/metin_denetle/);
  });

  it("senaryosu olmayan aşama Error", async () => {
    await expect(new SahteAjan({}).calistir(istek(dizin))).rejects.toThrow(/metin_denetle/);
  });

  it("dosyaları yazar (göreli ve mutlak), izin listesine bakmaz", async () => {
    const mutlak = join(dizin, "baska", "x.txt");
    const ajan = new SahteAjan({
      metin_denetle: { cikti: { dayanaksiz: [] }, dosyalar: { "taslak/a.json": "A", [mutlak]: "B" } },
    });
    await ajan.calistir(istek(dizin));
    expect(await readFile(join(dizin, "taslak/a.json"), "utf8")).toBe("A");
    expect(await readFile(mutlak, "utf8")).toBe("B");
  });

  it("test kipinde gerçek depoya yazmayı reddeder, hiçbir şey yazmaz", async () => {
    const gercekDepo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
    const hedef = join(gercekDepo, "arayuz", "test", "__sahte_ajan_yazmamali__.txt");
    const gorelisi = relative(dizin, join(gercekDepo, "arayuz", "test", "__sahte_ajan_yazmamali2__.txt"));
    const once = new SahteAjan({ metin_denetle: { cikti: { dayanaksiz: [] }, dosyalar: { "taslak/ok.json": "A", [hedef]: "X" } } });
    await expect(once.calistir(istek(dizin))).rejects.toThrow(/gerçek depo/);
    expect(existsSync(hedef)).toBe(false);
    expect(existsSync(join(dizin, "taslak/ok.json"))).toBe(false); // hiçbir şey yazılmadan reddedilir
    const g = new SahteAjan({ metin_denetle: { cikti: { dayanaksiz: [] }, dosyalar: { [gorelisi]: "X" } } });
    await expect(g.calistir(istek(dizin))).rejects.toThrow(/gerçek depo/);
    expect(existsSync(join(dizin, gorelisi))).toBe(false);
  });

  it("test kipinde sembolik bağlı üst dizin ve '..' ile gerçek depoya kaçış reddedilir", async () => {
    const gercekDepo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
    const kacis = join(gercekDepo, "arayuz", "test");
    symlinkSync(kacis, join(dizin, "bag"));
    const g1 = new SahteAjan({ metin_denetle: { cikti: { dayanaksiz: [] }, dosyalar: { "bag/__sahte_bag__.txt": "X" } } });
    await expect(g1.calistir(istek(dizin))).rejects.toThrow(/gerçek depo/);
    expect(existsSync(join(kacis, "__sahte_bag__.txt"))).toBe(false);
    // sallanan son bileşen bağı
    symlinkSync(join(kacis, "__sahte_sallanan__.txt"), join(dizin, "sallanan"));
    const g2 = new SahteAjan({ metin_denetle: { cikti: { dayanaksiz: [] }, dosyalar: { sallanan: "X" } } });
    await expect(g2.calistir(istek(dizin))).rejects.toThrow(/gerçek depo/);
    expect(existsSync(join(kacis, "__sahte_sallanan__.txt"))).toBe(false);
  });

  it("geçersiz çıktı AjanCiktiHatasi", async () => {
    const ajan = new SahteAjan({ metin_denetle: { cikti: { dayanaksiz: "x" } } });
    const hata = await ajan.calistir(istek(dizin)).catch((e) => e);
    expect(hata).toBeInstanceOf(AjanCiktiHatasi);
    expect(hata.asama).toBe("metin_denetle");
    expect(hata.ayrinti.length).toBeGreaterThan(0);
  });

  it("hata alanı Error fırlatır", async () => {
    const ajan = new SahteAjan({ metin_denetle: { cikti: {}, hata: "patladı" } });
    await expect(ajan.calistir(istek(dizin))).rejects.toThrow("patladı");
  });

  it("iptal: önceden iptal edilmiş ve beklerken", async () => {
    const onceden = new AbortController();
    onceden.abort();
    const ajan = new SahteAjan({ metin_denetle: [{ cikti: { dayanaksiz: [] } }, { cikti: { dayanaksiz: [] }, gecikmeMs: 60_000 }] });
    await expect(ajan.calistir(istek(dizin, { sinyal: onceden.signal }))).rejects.toThrow();
    expect(ajan.cagrilar).toHaveLength(0);
    const c = new AbortController();
    const p = ajan.calistir(istek(dizin, { sinyal: c.signal }));
    // ilk adım tüketilmedi (iptal erken reddetti), bu çağrı ilk adımı alır; ikinci için gecikmeli çağrı
    await p;
    const c2 = new AbortController();
    const p2 = ajan.calistir(istek(dizin, { sinyal: c2.signal }));
    setTimeout(() => c2.abort(), 10);
    const t0 = Date.now();
    const hata = await p2.catch((e) => e);
    expect(hata.name).toBe("AbortError");
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

describe("kayıtlar", () => {
  const kok = join(import.meta.dirname, "kayitlar");
  it("senaryoyuYukle: mutlak yol ister", () => {
    expect(() => senaryoyuYukle("kayitlar")).toThrow();
  });
  it("kayıtlar kendi şemalarına uyar ve tutarlıdır", async () => {
    const s = senaryoyuYukle(kok);
    const al = (a: keyof typeof s) => (Array.isArray(s[a]) ? s[a][0] : s[a])!;
    expect(TurCiktisiSemasi.safeParse(al("tur").cikti).success).toBe(true);
    const konular = KonuCiktisiSemasi.parse(al("konu").cikti).konular;
    expect(konular.some((k) => k.video_idler.length === 1)).toBe(true);
    expect(konular.some((k) => k.surprizbozan)).toBe(true);
    const m = MetinCiktisiSemasi.parse(al("metin").cikti);
    expect(m.metin.split(/[.!?]/)[0]).toContain("Red Dead Redemption 2");
    expect(m.kanca_varyantlari).toHaveLength(3);
    expect(MetinDenetimiSemasi.parse(al("metin_denetle").cikti).dayanaksiz).toEqual([]);
    KurguCiktisiSemasi.parse(al("kurgu").cikti);
    expect(KurguBakisiSemasi.parse(al("kurgu_bak").cikti).sorun).toBeNull();
  });
  it("kurgu taslağı izin listesine uyar ve 6 sn", async () => {
    const s = senaryoyuYukle(kok);
    const adim = (s.kurgu as { cikti: { kurgu: unknown; paket: unknown } }).cikti;
    const k = adim.kurgu as { ayar: Record<string, unknown>; cekimler: Record<string, any>[] };
    expect(Object.keys(k).sort()).toEqual(["ayar", "cekimler"]);
    expect(Object.keys(k.ayar).every((a) => ["konu", "sayac", "flas", "altyazi", "kunye", "muzik", "ust_baslik"].includes(a))).toBe(true);
    const izinli = ["bas", "son", "kaynak", "kt", "hiz", "kadraj", "parlaklik", "gama", "bulanik", "karart", "altyazi", "isaret", "katman"];
    let onceki = 0;
    const toplam: Record<string, number> = { A: 0, B: 0 };
    for (const c of k.cekimler) {
      expect(Object.keys(c).every((a) => izinli.includes(a))).toBe(true);
      expect(c.bas).toBe(onceki);
      expect(c.son - c.bas).toBeLessThanOrEqual(4);
      expect(c.kt).toBeGreaterThanOrEqual(0);
      expect(c.kt).toBeLessThanOrEqual(3);
      toplam[c.kaynak]! += c.son - c.bas;
      onceki = c.son;
    }
    expect(onceki).toBe(6);
    expect(toplam.A! / 6).toBeLessThanOrEqual(0.55);
    expect(toplam.B! / 6).toBeLessThanOrEqual(0.55);
    const p = adim.paket as { basliklar: string[] };
    expect(p.basliklar).toHaveLength(3);
    expect(p.basliklar.every((b: string) => b.length <= 100)).toBe(true);
  });
});

describe("kurgu_bak", () => {
  it("KurguBakisiSemasi: geçerli ve geçersiz örnek", () => {
    expect(KurguBakisiSemasi.safeParse({ sorun: { neden: "x" }, emin_olunmayan_kareler: [{ zaman: 0, neden: "y" }] }).success).toBe(true);
    expect(KurguBakisiSemasi.safeParse({ sorun: null, emin_olunmayan_kareler: [] }).success).toBe(true);
    expect(KurguBakisiSemasi.safeParse({ sorun: "x", emin_olunmayan_kareler: [] }).success).toBe(false);
    expect(KurguBakisiSemasi.safeParse({ sorun: null, emin_olunmayan_kareler: [{ zaman: -1, neden: "y" }] }).success).toBe(false);
    expect(KurguBakisiSemasi.safeParse({ sorun: null }).success).toBe(false);
  });
});

describe("eski kayıt", () => {
  it("eski_kayit_kurgu_oturumsuz_okunur: kurgu_oturum alanı olmayan is.json şemadan geçer", () => {
    const eski = {
      aday: "a--b",
      oyun,
      tur: "gizem",
      baslik: "B",
      kesif: "k-abcdefghij",
      asama: "hazirlik",
      durum: "sirada",
      adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, "bekliyor"])),
      onayli_metin_sha: null,
      cekimler_sha: null,
      metin_uyarilari: [],
      geri_donus_nedeni: null,
      kare_uyarilari: [],
      oturum: null,
      kontrol_turu: 0,
      hata: null,
      olusturma: "2026-01-01T00:00:00.000Z",
      guncelleme: "2026-01-01T00:00:00.000Z",
      paket: null,
    };
    expect(IsKaydiSemasi.parse(eski).kurgu_oturum).toBeUndefined();
  });
});
