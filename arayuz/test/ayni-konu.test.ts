import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { cekimleriKur, metniDondur } from "../src/dondur.js";
import { isOku, isYaz, kesifYaz } from "../src/durum.js";
import type { Calistirici } from "../src/motor.js";
import type { Kesif } from "../src/tipler.js";
import { kokleriCoz } from "../src/yollar.js";
import { SahteAjan } from "./yardimci/sahte-ajan.js";

const AD = "ornek-gizli-tren";
const ADAY = "ornek-oyun--gizli-tren";
const KESIF = "k-abcdefghij";
const KONU = `/api/kesif/${KESIF}/konu`;
const AYAR = "/api/uretim";
const METIN = "There's a hidden train in Ornek. Look for it by the bridge.";
const VIDEOLAR = ["AAAAAAAAAAA", "BBBBBBBBBBB"].map((id, i) => ({
  id, url: `https://www.youtube.com/watch?v=${id}`, baslik: `Video ${id}`, kanal: `Kanal ${i}`,
  kanal_kimligi: `UC${id}`, sure: 100,
}));
const KART = {
  aday: ADAY, baslik: "Gizli tren", aciklama: "Köprü yakınındaki tren", videolar: VIDEOLAR,
  ek_kaynaklar: [], video_kaynak: 2, tiklanabilir: true, neden_tiklanamaz: null, surprizbozan: false, onerilen: true,
};

let kok: string;
let ayarYolu: string;
let kuyrukYolu: string;
let sunucu: Uygulama;
let cerez: string;
let ajan: SahteAjan;
let motorCagrilari: string[][];

function dogrulamaYaz(durum: string): void {
  fs.writeFileSync(path.join(kuyrukYolu, "dogrulama.json"), JSON.stringify({ [ADAY]: { durum, tiklanabilir: true, videolar: VIDEOLAR } }));
}

const calistirici: Calistirici = async (_komut, arg) => {
  motorCagrilari.push(arg);
  if (arg[0] === "kimlik") {
    return { kod: 0, out: JSON.stringify({ oyun_slug: "ornek", kuyruk_dizini: kuyrukYolu, varsayilan: false }), err: "" };
  }
  if (arg[0] === "onayla") {
    dogrulamaYaz("onaylandi");
    fs.writeFileSync(path.join(kuyrukYolu, "onaylanan.jsonl"), JSON.stringify({ id: ADAY, videolar: VIDEOLAR }) + "\n");
  } else if (arg[0] === "topla") {
    const dizin = path.join(sunucu.k.isler, arg[1]!);
    fs.writeFileSync(path.join(dizin, "kaynaklar.json"), JSON.stringify({ A: VIDEOLAR[0], B: VIDEOLAR[1] }));
  } else {
    return { kod: 2, out: "", err: `beklenmeyen sahte motor çağrısı: ${arg[0]}` };
  }
  return { kod: 0, out: "", err: "" };
};

function kur(): void {
  sunucu = uygulamaKur({
    env: { MOTOR_DEPO: kok, ARAYUZ_TEST: "1", MOTOR_MUZIK: path.join(kok, "muzik") },
    ajan, calistirici, diskBosGb: () => 50,
  });
  cerez = sunucu.oturum.degistir(sunucu.oturum.tekKullanimlik)!;
}

function kesifYenile(ek: Partial<Kesif> = {}): void {
  kesifYaz(sunucu.k, KESIF, {
    kimlik: KESIF, girdi: "ornek oyun", durum: "konu_bekliyor",
    oyun: { ad: "Ornek Oyun", kisa_ad: "Ornek", takma_adlar: [], yayinci: null },
    belirsiz: [], turler: [], secilen_tur: "gizem", konular: [KART], reddedilen: [], oturum: null,
    hata: null, olusturma: "2026-01-01T00:00:00.000Z", ...ek,
  });
}

function istek(yol: string, girdi?: object): Promise<Response> {
  const headers = { Host: `127.0.0.1:${sunucu.port}`, Cookie: `arayuz_oturum=${cerez}` };
  return Promise.resolve(sunucu.app.request(yol, girdi === undefined ? { headers } : {
    method: "POST",
    headers: { ...headers, "X-Arayuz": "1", "Content-Type": "application/json" },
    body: JSON.stringify(girdi),
  }));
}

async function beklemede(ad: string): Promise<void> {
  await sunucu.sira.bosalt();
  const yanit = await istek(`/api/is/${ad}`);
  expect(yanit.status).toBe(200);
  expect(await yanit.json()).toMatchObject({ kayit: { asama: "metin_onayi", durum: "bekliyor" } });
}

async function sinir(n: number): Promise<void> {
  const yanit = await istek(KONU, { aday: ADAY, ek: true });
  expect(yanit.status).toBe(409);
  expect(await yanit.json()).toEqual({ kod: "sinir", hata: `bu konudan en çok ${n} video açılabilir` });
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ayni-konu-")));
  kesitKanaliYaz(kok);
  const k = kokleriCoz({ MOTOR_DEPO: kok });
  for (const dizin of [k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(dizin);
  fs.writeFileSync(path.join(kok, "ayar.json"), JSON.stringify({ turler: {}, kara_liste: { spoiler: [], ciplak: [], supheli: [] } }));
  ayarYolu = path.join(k.isler, ".arayuz-uretim.json");
  kuyrukYolu = path.join(k.kuyruk, "ornek");
  fs.mkdirSync(kuyrukYolu);
  dogrulamaYaz("hazir");
  motorCagrilari = [];
  ajan = new SahteAjan({ metin: { cikti: { goruntu_yetersiz: null, metin: METIN, iddialar: [], kanca_varyantlari: ["A.", "B.", "C."] } } });
  kur();
  kesifYenile();
});

afterEach(async () => {
  await sunucu?.kapat();
  fs.rmSync(kok, { recursive: true, force: true });
});

describe("aynı konudan ek iş", () => {
  it("üretim ayarı 1 ve kapalı başlar, kısmi POST öteki alanı korur ve ayarlar yeniden açılışta okunur", async () => {
    const ilk = await istek(AYAR);
    expect(ilk.status).toBe(200);
    expect(await ilk.json()).toEqual({ ayni_konu_en_cok: 1, paralel: false });
    expect(fs.existsSync(ayarYolu)).toBe(false);
    const yanit = await istek(AYAR, { ayni_konu_en_cok: 2 });
    expect(yanit.status).toBe(200);
    expect(await yanit.json()).toEqual({ ayni_konu_en_cok: 2, paralel: false });
    const ac = await istek(AYAR, { paralel: true });
    expect(ac.status).toBe(200);
    expect(await ac.json()).toEqual({ ayni_konu_en_cok: 2, paralel: true });
    expect(JSON.parse(fs.readFileSync(ayarYolu, "utf8"))).toEqual({ ayni_konu_en_cok: 2, paralel: true });
    await sunucu.kapat();
    kur();
    expect(await (await istek(AYAR)).json()).toEqual({ ayni_konu_en_cok: 2, paralel: true });
    const kapa = await istek(AYAR, { ayni_konu_en_cok: 3, paralel: false });
    expect(kapa.status).toBe(200);
    expect(await kapa.json()).toEqual({ ayni_konu_en_cok: 3, paralel: false });
  });

  it("eski üretim ayarında konu sınırını korur ve paraleli kapalı okur", async () => {
    await sunucu.kapat();
    fs.writeFileSync(ayarYolu, JSON.stringify({ ayni_konu_en_cok: 3 }));
    kur();
    expect(await (await istek(AYAR)).json()).toEqual({ ayni_konu_en_cok: 3, paralel: false });
  });

  it("bozuk kayıtta 1 kullanır ve geçersiz gövdeleri 400 ile reddeder", async () => {
    await sunucu.kapat();
    fs.writeFileSync(ayarYolu, "{");
    kur();
    const gecersiz = [
      ...[0, 4, 1.5, "2", null].map((n) => ({ ayni_konu_en_cok: n })),
      ...[0, "true", null].map((paralel) => ({ paralel })),
      { ayni_konu_en_cok: 2, ekstra: true }, { paralel: true, ekstra: false }, {},
    ];
    for (const girdi of gecersiz) {
      expect((await istek(AYAR, girdi)).status).toBe(400);
    }
    expect((await istek(KONU, { aday: ADAY, ek: "true" })).status).toBe(400);
    expect(await (await istek(AYAR)).json()).toEqual({ ayni_konu_en_cok: 1, paralel: false });
    expect(fs.readFileSync(ayarYolu, "utf8")).toBe("{");
  });

  it("bütünlük kilitliyken ayar yazımını 423 ile reddeder", async () => {
    sunucu.butunluk.kilitle("test");
    expect((await istek(AYAR, { ayni_konu_en_cok: 2 })).status).toBe(423);
    expect(await (await istek(AYAR)).json()).toEqual({ ayni_konu_en_cok: 1, paralel: false });
    expect(fs.existsSync(ayarYolu)).toBe(false);
  });

  it("korumalı koşu sırasında ayar bellekte görünür ve son değer sonra yazılır", async () => {
    await sunucu.sira.ekle("is:deneme", () => sunucu.butunluk.korumali([], async () => {
      expect((await istek(AYAR, { ayni_konu_en_cok: 2 })).status).toBe(200);
      expect((await istek(AYAR, { ayni_konu_en_cok: 3 })).status).toBe(200);
      expect((await istek(AYAR, { paralel: true })).status).toBe(200);
      expect(await (await istek(AYAR)).json()).toEqual({ ayni_konu_en_cok: 3, paralel: true });
      expect(fs.existsSync(ayarYolu)).toBe(false);
    }));
    await sunucu.sira.bosalt();
    expect(JSON.parse(fs.readFileSync(ayarYolu, "utf8"))).toEqual({ ayni_konu_en_cok: 3, paralel: true });
  });

  it("ek: true ile ilk işi açar, varsayılan ayarda ikinciyi sınırlar ve eski 409'u korur", async () => {
    expect((await istek(KONU, { aday: ADAY, ek: true })).status).toBe(202);
    await beklemede(AD);
    await sinir(1);
    for (const girdi of [{ aday: ADAY }, { aday: ADAY, ek: false }]) {
      const yanit = await istek(KONU, girdi);
      expect(yanit.status).toBe(409);
      expect(await yanit.json()).toEqual({ hata: "bu konu için iş zaten var" });
    }
    expect(sunucu.is.listele()).toEqual([AD]);
    expect(sunucu.is.oku(AD)).not.toHaveProperty("kardes");
  });

  it("kart duruyorsa ikinci ve üçüncü işi ayrı açar, aynı adayı toplar ve metin onayında durur", async () => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 3 })).status).toBe(200);
    expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
    await beklemede(AD);
    expect(sunucu.is.oku(AD)).not.toHaveProperty("kardes");
    kesifYenile({ durum: "hata", konular: [{ ...KART, tiklanabilir: false, neden_tiklanamaz: "tek kaynak" }] });
    const kapali = await istek(KONU, { aday: ADAY, ek: true });
    expect(kapali.status).toBe(422);
    expect(await kapali.json()).toEqual({ hata: "tek kaynak" });
    kesifYenile({ durum: "hata" });
    for (const sira of [2, 3]) {
      const yanit = await istek(KONU, { aday: ADAY, ek: true });
      expect(yanit.status).toBe(202);
      expect(await yanit.json()).toMatchObject({ kardes: { grup: AD, sira }, kart_videolari: VIDEOLAR.map((v) => v.id) });
      await beklemede(`${AD}-${sira}`);
    }
    await sinir(3);
    expect(sunucu.is.listele()).toEqual([AD, `${AD}-2`, `${AD}-3`]);
    for (const [i, ad] of sunucu.is.listele().entries()) {
      expect(isOku(sunucu.k, ad)?.kardes).toEqual({ grup: AD, sira: i + 1 });
    }
    expect(motorCagrilari.filter(([komut]) => komut === "topla").map((arg) => arg.slice(1, 3)))
      .toEqual([[AD, ADAY], [`${AD}-2`, ADAY], [`${AD}-3`, ADAY]]);
    expect(motorCagrilari.filter(([komut]) => komut === "seslendir")).toHaveLength(0);
    expect(ajan.cagrilar[0]?.girdi).not.toHaveProperty("onceki_metinler");
    expect(ajan.cagrilar[1]?.girdi).not.toHaveProperty("onceki_metinler");
  });

  it("ilk işin kaydını korumalı koşu sırasında yalnız bellekte günceller", async () => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 3 })).status).toBe(200);
    await sunucu.sira.ekle("is:deneme", () => sunucu.butunluk.korumali([], async () => {
      expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
      const ekler = await Promise.all([istek(KONU, { aday: ADAY, ek: true }), istek(KONU, { aday: ADAY, ek: true })]);
      expect(ekler.map((r) => r.status)).toEqual([202, 202]);
      await sinir(3);
      expect(sunucu.is.oku(AD)?.kardes).toEqual({ grup: AD, sira: 1 });
      expect(isOku(sunucu.k, AD)).toBeNull();
      expect(isOku(sunucu.k, `${AD}-2`)).toBeNull();
      expect(isOku(sunucu.k, `${AD}-3`)).toBeNull();
    }));
    await beklemede(`${AD}-3`);
    expect(isOku(sunucu.k, AD)?.kardes).toEqual({ grup: AD, sira: 1 });
  });

  it("yalnız onaylı metni alır ve 3000 karakterle sınırlar", async () => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 3 })).status).toBe(200);
    expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
    await beklemede(AD);
    const onayli = "Approved text. ".repeat(220);
    const sha = metniDondur(sunucu.k, AD, onayli, []);
    isYaz(sunucu.k, AD, { ...isOku(sunucu.k, AD)!, onayli_metin_sha: sha });
    for (const sira of [2, 3]) {
      expect((await istek(KONU, { aday: ADAY, ek: true })).status).toBe(202);
      await beklemede(`${AD}-${sira}`);
    }
    expect(sunucu.is.taslakOku(`${AD}-2`)?.cikti.metin).toBe(METIN);
    expect(ajan.cagrilar[2]?.girdi).toHaveProperty("onceki_metinler", [onayli.slice(0, 3000)]);
  });

  it.each([
    [`${AD}-v`],
    [`${"a".repeat(60)}-vxy`],
    [`${"a".repeat(61)}-xy`],
  ])("ek iş adını geçerli ve varyant adlarından ayrı üretir (%s)", async (ilk) => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 2 })).status).toBe(200);
    expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
    await beklemede(AD);
    fs.renameSync(path.join(sunucu.k.isler, AD), path.join(sunucu.k.isler, ilk));

    const yanit = await istek(KONU, { aday: ADAY, ek: true });
    expect(yanit.status).toBe(202);
    expect(await yanit.json()).toMatchObject({ kardes: { grup: ilk, sira: 2 } });
    await sunucu.sira.bosalt();
    const ek = sunucu.is.listele().find((ad) => ad !== ilk)!;
    expect(ek).toMatch(/^[a-z0-9][a-z0-9-]{0,63}$/u);
    expect(ek).not.toMatch(/-v-[1-3]$|--2$/u);
    await beklemede(ek);
  });

  it("kuyrukta bekleyen ve dizini henüz olmayan bir varyantın adını ek işe vermez", async () => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 2 })).status).toBe(200);
    expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
    await beklemede(AD);
    const ilk = `${AD}-v`;
    const dizin = path.join(sunucu.k.isler, AD);
    fs.renameSync(dizin, path.join(sunucu.k.isler, ilk));
    const paket = path.join(sunucu.k.inceleme, AD);
    fs.mkdirSync(paket);
    fs.mkdirSync(path.join(dizin, "kaynak"), { recursive: true });
    fs.mkdirSync(path.join(dizin, "zaman"));
    fs.mkdirSync(`${dizin}-v-1`);
    const kaynaklar = Object.fromEntries(["A", "B"].map((harf, i) => {
      const dosya = `kaynak/${harf}.mp4`;
      fs.writeFileSync(path.join(dizin, dosya), "sahte video");
      return [harf, { ...VIDEOLAR[i], dosya, etiket: `@${harf}` }];
    }));
    fs.writeFileSync(path.join(dizin, "kaynaklar.json"), JSON.stringify(kaynaklar));
    fs.writeFileSync(path.join(dizin, "zaman", "anlatim.json"), JSON.stringify({ duration: 4, words: [{ word: "There's", start: 0, end: 0.5 }] }));
    const kayit = { ...isOku(sunucu.k, ilk)!, aday: "ornek-oyun--ayri-konu", asama: "bitti" as const, durum: "bitti" as const,
      paket, onayli_metin_sha: metniDondur(sunucu.k, AD, METIN, []) };
    const cekimler_sha = cekimleriKur(sunucu.k, AD, kayit, { ayar: { konu: "TRAIN" }, cekimler: [
      { bas: 0, son: 2, kaynak: "A", kt: 0 },
      { bas: 2, son: 4, kaynak: "B", kt: 0 },
    ] }, () => 4, () => ({ w: 1920, h: 1080, sure: 60 }));
    isYaz(sunucu.k, AD, { ...kayit, cekimler_sha });

    let devam!: () => void;
    const blok = new Promise<void>((coz) => { devam = coz; });
    const kosu = sunucu.sira.ekle("test:beklet", () => blok);
    const etiket = `varyant:${AD}:v-2`;
    try {
      const varyant = await istek(`/api/is/${AD}/varyant`, { kanca: "Look inside Ornek.", ucretli_onay: true });
      expect(varyant.status, await varyant.text()).toBe(202);
      expect(sunucu.sira.bekleyenler()).toContain(etiket);
      const varyantAdi = `${AD}-v-2`;
      expect(fs.existsSync(path.join(sunucu.k.isler, varyantAdi))).toBe(false);
      const yanit = await istek(KONU, { aday: ADAY, ek: true });
      expect(yanit.status).toBe(202);
      expect(await yanit.json()).toMatchObject({ kardes: { grup: ilk, sira: 2 } });
      const ek = sunucu.is.listele(false).find((ad) => ad !== ilk && ad !== AD);
      expect(ek).toBeDefined();
      expect(ek).not.toBe(varyantAdi);
    } finally {
      sunucu.sira.iptal(etiket, true);
      devam();
      await kosu;
      await sunucu.sira.bosalt();
    }
    expect(motorCagrilari.some(([komut]) => komut === "seslendir")).toBe(false);
  });

  it("uzun ilk adı son eke yer açacak kadar kırpar ve silinen sırayı yeniden kullanır", async () => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 3 })).status).toBe(200);
    expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
    await beklemede(AD);
    const ilk = "a".repeat(64);
    fs.renameSync(path.join(sunucu.k.isler, AD), path.join(sunucu.k.isler, ilk));
    const taban = ilk.slice(0, 62);
    for (const sira of [2, 3]) {
      const yanit = await istek(KONU, { aday: ADAY, ek: true });
      expect(yanit.status).toBe(202);
      expect(await yanit.json()).toMatchObject({ kardes: { grup: ilk, sira } });
      await beklemede(`${taban}-${sira}`);
    }
    fs.rmSync(path.join(sunucu.k.isler, `${taban}-2`), { recursive: true });
    const yanit = await istek(KONU, { aday: ADAY, ek: true });
    expect(yanit.status).toBe(202);
    expect(await yanit.json()).toMatchObject({ kardes: { grup: ilk, sira: 2 } });
    await beklemede(`${taban}-2`);
  });

  it("kurcalanan kardeşi saymaz, metnini almaz ve dizininin üzerine yazmaz", async () => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 2 })).status).toBe(200);
    expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
    await beklemede(AD);
    const onayli_metin_sha = metniDondur(sunucu.k, AD, METIN, []);
    isYaz(sunucu.k, AD, { ...isOku(sunucu.k, AD)!, onayli_metin_sha });
    expect((await istek(KONU, { aday: ADAY, ek: true })).status).toBe(202);
    await beklemede(`${AD}-2`);
    const kurcalanan = { ...isOku(sunucu.k, `${AD}-2`)!, kurcalandi: true };
    isYaz(sunucu.k, `${AD}-2`, kurcalanan);

    const yanit = await istek(KONU, { aday: ADAY, ek: true });
    expect(yanit.status).toBe(202);
    expect(await yanit.json()).toMatchObject({ kardes: { grup: AD, sira: 3 } });
    await beklemede(`${AD}-3`);
    expect(isOku(sunucu.k, `${AD}-2`)).toEqual(kurcalanan);
    expect(ajan.cagrilar[2]?.girdi).toHaveProperty("onceki_metinler", [METIN]);
    await sinir(2);
  });

  it("kurcalanmış iki kardeş ek adları tutuyorsa sınır hatası döndürür", async () => {
    expect((await istek(AYAR, { ayni_konu_en_cok: 3 })).status).toBe(200);
    expect((await istek(KONU, { aday: ADAY })).status).toBe(202);
    await beklemede(AD);
    const ilk = isOku(sunucu.k, AD)!;
    for (const sira of [2, 3] as const) {
      isYaz(sunucu.k, `${AD}-${sira}`, { ...ilk, kurcalandi: true, kardes: { grup: AD, sira } });
    }
    await sinir(3);
  });
});
