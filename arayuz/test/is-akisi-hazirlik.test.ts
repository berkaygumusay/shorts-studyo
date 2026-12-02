import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Butunluk } from "../src/butunluk.js";
import { isOku, isYaz, kesifYaz, olaylariOku, taslakOku } from "../src/durum.js";
import { AjanOturumYokHatasi, Bulunamadi, Cakisma, DiskDolu, GecersizGirdi, Kilitli, Reddedildi } from "../src/hatalar.js";
import { gecerliOturumKimligiMi } from "../src/gercek-ajan.js";
import { IsAkisi } from "../src/is-akisi.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { SahteAjan, type SahteAdim, type Senaryo } from "./yardimci/sahte-ajan.js";
import { MetinCiktisiSemasi } from "../src/semalar.js";
import { isKanali, OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import type { IsKaydi, Kesif, Konu, Olay } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";

const engel = vi.hoisted(() => ({ f: null as null | ((kayit: { asama: string; durum: string }) => boolean) }));
vi.mock("../src/durum.js", async (orijinal) => {
  const m = await orijinal<typeof import("../src/durum.js")>();
  return {
    ...m,
    isYaz: (...a: Parameters<typeof m.isYaz>) => {
      if (engel.f?.(a[2])) throw new Error("disk yazılamadı");
      return m.isYaz(...a);
    },
  };
});

const KAYNAK_DOSYASI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "is-akisi.ts");

const OYUN = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: "Rockstar Games" };
const ADAY = "red-dead-redemption-2--the-ghost-train";
const AD = "rdr2-the-ghost-train";
const ADAY2 = "red-dead-redemption-2--vampire";
const AD2 = "rdr2-vampire";
const KESIF = "k-abcdefghij";

const METIN = {
  goruntu_yetersiz: null,
  metin: "There's a ghost train in RDR2, and it only shows up at night. Nobody knows why it is there.",
  iddialar: [
    { iddia: "Tren geceleri görünür", kaynak: "A", zaman: 1.5, durum: "kanit" },
    { iddia: "Hikayede açıklaması yok", kaynak: "B", zaman: 0.5, durum: "kanit" },
  ],
  kanca_varyantlari: ["Bir.", "İki.", "Üç."],
};

const VIDEOLAR = ["AAAAAAAAAAA", "BBBBBBBBBBB"].map((id, i) => ({
  id,
  url: `https://www.youtube.com/watch?v=${id}`,
  baslik: `Video ${id}`,
  kanal: `Kanal ${i}`,
  kanal_kimligi: `UC${id}`,
  sure: 100,
}));
const DIGER_VIDEOLAR = [{ ...VIDEOLAR[0]!, id: "CCCCCCCCCCC", url: "https://www.youtube.com/watch?v=CCCCCCCCCCC" }, VIDEOLAR[1]!];
const hazirKayit = (videolar: unknown[] = VIDEOLAR): Record<string, unknown> => ({ durum: "hazir", tiklanabilir: true, videolar });
const onayliKayit = (videolar: unknown[] = VIDEOLAR): Record<string, unknown> => ({ durum: "onaylandi", tiklanabilir: true, videolar });

function kart(aday: string, baslik: string, tiklanabilir: boolean): Konu {
  return {
    aday,
    baslik,
    aciklama: "Geceleri demiryolunda beliren hayalet bir buharlı tren.",
    videolar: VIDEOLAR,
    ek_kaynaklar: [],
    video_kaynak: 2,
    tiklanabilir,
    neden_tiklanamaz: tiklanabilir ? null : "tek kaynak",
    surprizbozan: false,
    onerilen: true,
  };
}

let k: Kokler;
let kuyrukDizini: string;
let argvler: string[][];
let toplaKaynak: number;
let toplaHatasi: boolean;
let toplaKoku: ((isler: string, kuyruk: string) => void) | undefined;
/** topla çıkış 3 ile düşmeden ÖNCE motorun is.json'ı ve kaynak/ dizinini yazdığı durum (kısmi indirme). */
let toplaKismiYazar: boolean;
let diskGb: number;
let sira: Sira;
let rezervasyon: Rezervasyon;
let yayin: OlayYayini;
let butunluk: Butunluk;
let motor: Motor;
let uretimCagrilari: string[];
let uretimKancasi: ((ad: string) => Promise<void>) | undefined;
let kesifler: Record<string, Kesif>;
let onaylaYazar: boolean;
/** Motorun onayla adımının onaylanan.jsonl'a yazdığı video kümesi (null: dogrulama kaydındakiyle aynı). */
let onaylananVideolari: unknown[] | null;
let onaylaHatasi: boolean;

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const sayim = (komut: string): number => argvler.filter((a) => a[0] === komut).length;
const ac = (ad: string): string => path.join(k.isler, ad);

// Motor'un altındaki sahte süreç: motorun dosya yan etkilerini taklit eder.
const calistirici: Calistirici = async (_komut, arg, secenek) => {
  argvler.push(arg);
  const tamam = (out = "tamam\n") => ({ kod: 0, out, err: "" });
  if (arg[0] === "kimlik") {
    const konu = arg.find((a) => a.startsWith("--konu="))?.slice("--konu=".length);
    const oyun = arg.find((a) => a.startsWith("--oyun="))!.slice("--oyun=".length);
    return tamam(JSON.stringify({ oyun_slug: slug(oyun), varsayilan: false, kuyruk_dizini: kuyrukDizini, ...(konu !== undefined ? { aday: slug(konu) } : {}) }) + "\n");
  }
  if (arg[0] === "onayla") {
    if (onaylaHatasi) return { kod: 1, out: "", err: "onay başarısız" };
    const dosya = path.join(kuyrukDizini, "dogrulama.json");
    const tum: Record<string, unknown> = fs.existsSync(dosya) ? (JSON.parse(fs.readFileSync(dosya, "utf8")) as Record<string, unknown>) : {};
    const onceki = tum[arg[1]!] as { videolar?: unknown[] } | undefined;
    if (onaylaYazar) {
      tum[arg[1]!] = { ...(onceki ?? {}), durum: "onaylandi" };
      onaylananYaz(arg[1]!, onaylananVideolari ?? onceki?.videolar ?? VIDEOLAR);
    }
    fs.mkdirSync(kuyrukDizini, { recursive: true });
    fs.writeFileSync(dosya, JSON.stringify(tum));
    return tamam();
  }
  if (arg[0] === "topla") {
    const dizin = path.join(secenek.env.MOTOR_ISLER!, arg[1]!);
    toplaKoku?.(secenek.env.MOTOR_ISLER!, secenek.env.MOTOR_KUYRUK!);
    if (toplaHatasi && toplaKismiYazar) {
      const yol = path.join(dizin, "is.json");
      const mevcut = fs.existsSync(yol) ? (JSON.parse(fs.readFileSync(yol, "utf8")) as Record<string, unknown>) : {};
      fs.writeFileSync(yol, JSON.stringify({ ...mevcut, aday: arg[2], oyun: { ad: "motorun yazdığı" }, tur: "motorun-turu", motor_anahtari: 1 }));
      fs.mkdirSync(path.join(dizin, "kaynak"), { recursive: true });
      fs.writeFileSync(path.join(dizin, "kaynak", "A.mp4"), "x");
    }
    if (toplaHatasi) return { kod: 3, out: "", err: "indirme\nyt-dlp çöktü" };
    const yol = path.join(dizin, "is.json");
    const mevcut = fs.existsSync(yol) ? (JSON.parse(fs.readFileSync(yol, "utf8")) as Record<string, unknown>) : {};
    fs.writeFileSync(yol, JSON.stringify({ ...mevcut, aday: arg[2], oyun: { ad: "motorun yazdığı" }, tur: "motorun-turu", motor_anahtari: 1 }));
    const kaynaklar: Record<string, unknown> = {};
    fs.mkdirSync(path.join(dizin, "kaynak", "ham"), { recursive: true });
    for (const h of "ABCDEFGH".slice(0, toplaKaynak)) {
      kaynaklar[h] = { kanal: `Kanal ${h}`, url: `https://www.youtube.com/watch?v=${h.repeat(11)}` };
      fs.writeFileSync(path.join(dizin, "kaynak", `${h}.mp4`), "x");
    }
    fs.writeFileSync(path.join(dizin, "kaynaklar.json"), JSON.stringify(kaynaklar));
    return tamam();
  }
  if (arg[0] === "seslendir") {
    // Üretimin ilk motor adımı: bu dosyada üretimin başladığının işareti; sonra sahte motor hatası (iş hata olur).
    uretimCagrilari.push(arg[1]!);
    await uretimKancasi?.(arg[1]!);
    return { kod: 2, out: "", err: "sahte seslendir: üretim bu dosyada sınanmaz" };
  }
  return { kod: 2, out: "", err: `beklenmeyen komut: ${arg[0]}` };
};

function kesifKaydet(ek: Partial<Kesif> = {}): void {
  const kesif: Kesif = {
    kimlik: KESIF,
    girdi: "rdr2",
    durum: "konu_bekliyor",
    oyun: OYUN,
    belirsiz: [],
    turler: [],
    secilen_tur: "gizem",
    konular: [kart(ADAY, "The Ghost Train", true), kart("red-dead-redemption-2--frozen-couple", "Frozen Couple", false), kart(ADAY2, "Vampire", true)],
    reddedilen: [],
    oturum: null,
    hata: null,
    kesif_asamasi: null,
    tarama_baslangici: null,
    hata_asamasi: null,
    kalan_sure_tahmini_ms: null,
    olusturma: "2026-01-01T00:00:00.000Z",
    ...ek,
  };
  kesifler[KESIF] = kesif;
  kesifYaz(k, KESIF, kesif);
}

const AJAN_METIN: Senaryo = {
  metin: { cikti: METIN },
  metin_denetle: { cikti: { dayanaksiz: [] } },
  metin_duzelt: { cikti: { ...METIN, metin: "Düzeltilmiş metin: hayalet tren geceleri belirir." } },
};

type Kurulum = { akis: IsAkisi; ajan: SahteAjan };

let simdi = new Date(2026, 0, 2, 3, 4, 5).getTime();

function kur(senaryo: Senaryo = AJAN_METIN, uretim?: (ad: string) => Promise<void>, ajanOnce?: (asama: string, olay: (ileti: string) => void, oturum: string | null) => void, hazirlik?: string): Kurulum {
  uretimKancasi = uretim;
  const ajan = new SahteAjan(senaryo);
  const ajanSarmal = ajanOnce === undefined ? ajan : { calistir: async (i: Parameters<SahteAjan["calistir"]>[0]) => { ajanOnce(i.asama, i.olay, i.oturum); return ajan.calistir(i); } };
  const akis = new IsAkisi({
    k,
    motor,
    ajan: ajanSarmal as never,
    butunluk,
    sira,
    rezervasyon,
    yayin,
    diskBosGb: () => diskGb,
    ...(hazirlik === undefined ? {} : { onKosu: { kok: hazirlik, motor: (kok: Kokler) => new Motor(kok, calistirici, { HOME: "/h" }) } }),
    saat: () => new Date(simdi),
    kesifOku: (kimlik) => kesifler[kimlik] ?? null,
  });
  return { akis, ajan };
}

const dene = async <T>(f: () => T | Promise<T>): Promise<T | Error> => {
  try {
    return await f();
  } catch (h) {
    return h as Error;
  }
};

async function metinOnayinda(senaryo: Senaryo = AJAN_METIN, uretim?: (ad: string) => Promise<void>): Promise<Kurulum> {
  const x = kur(senaryo, uretim);
  await x.akis.konuSec(KESIF, ADAY);
  await sira.bosalt();
  expect(x.akis.oku(AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
  return x;
}

beforeEach(() => {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "is-akisi-")));
  k = {
    depo: path.join(t, "depo"),
    isler: path.join(t, "isler"),
    kuyruk: path.join(t, "kuyruk"),
    inceleme: path.join(t, "inceleme"),
    kesif: path.join(t, "kesif"),
    islenen: path.join(t, "islenen.jsonl"),
  };
  for (const d of [k.depo, k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(d, { recursive: true });
  kuyrukDizini = path.join(k.kuyruk, "rdr2");
  argvler = [];
  toplaKaynak = 3;
  toplaHatasi = false;
  toplaKoku = undefined;
  toplaKismiYazar = false;
  diskGb = 50;
  uretimCagrilari = [];
  uretimKancasi = undefined;
  kesifler = {};
  onaylaYazar = true;
  onaylananVideolari = null;
  engel.f = null;
  onaylaHatasi = false;
  sira = new Sira();
  rezervasyon = new Rezervasyon();
  yayin = new OlayYayini();
  butunluk = new Butunluk(k);
  motor = new Motor(k, calistirici, { HOME: "/h" });
  kesifKaydet();
  dogrulamaYaz({ [ADAY]: hazirKayit(), [ADAY2]: hazirKayit() });
});

function onaylananYaz(aday: string, videolar: unknown[]): void {
  fs.mkdirSync(kuyrukDizini, { recursive: true });
  fs.appendFileSync(path.join(kuyrukDizini, "onaylanan.jsonl"), JSON.stringify({ id: aday, durum: "onaylandi", videolar }) + "\n");
}

function dogrulamaYaz(tum: Record<string, unknown>): void {
  fs.mkdirSync(kuyrukDizini, { recursive: true });
  fs.writeFileSync(path.join(kuyrukDizini, "dogrulama.json"), JSON.stringify(tum));
}

/** metniOnayla isteği kabul eder ve hemen 'sirada' kaydıyla döner; karar kuyruk boşalınca verilir: buradaki yardımcı kararı bekler. */
async function onayla(akis: IsAkisi, metin: string, kabul: boolean, sha: string): Promise<IsKaydi> {
  const kabulEdilen = await akis.metniOnayla(AD, metin, kabul, sha);
  expect(kabulEdilen.durum).toBe("sirada");
  await sira.bosalt();
  return akis.oku(AD)!;
}

const taslakSha = (akis: IsAkisi, ad = AD): string => akis.taslakOku(ad)!.sha;

describe("konuSec", () => {
  it("Promise.all ile iki çağrı: biri Cakisma, onayla argv'si tam bir kez", async () => {
    const { akis } = kur();
    const sonuc = await Promise.all([dene(() => akis.konuSec(KESIF, ADAY)), dene(() => akis.konuSec(KESIF, ADAY))]);
    const hatalar = sonuc.filter((s): s is Error => s instanceof Error);
    expect(hatalar).toHaveLength(1);
    expect(hatalar[0]).toBeInstanceOf(Cakisma);
    await sira.bosalt();
    expect(argvler.filter((a) => a[0] === "onayla")).toEqual([["onayla", ADAY]]);
    // iş oluştuktan sonra da "bu aday için iş var"
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(Cakisma);
  });

  it("hemen sirada kaydı döner; iş adı kısa ad ve konu sluğundan; olay günlüğü yazılır", async () => {
    const { akis } = kur();
    const kayit = await akis.konuSec(KESIF, ADAY);
    expect(kayit).toMatchObject({ aday: ADAY, asama: "hazirlik", durum: "sirada", kesif: KESIF, baslik: "The Ghost Train", tur: "gizem" });
    expect(Object.values(kayit.adimlar).every((d) => d === "bekliyor")).toBe(true);
    expect(isOku(k, AD)?.durum).toBe("sirada");
    expect(kayit.adim_sureleri).toEqual([]); // süre kaydı baştan boş dizi (eski kayıtta alan yoktu)
    expect(isOku(k, AD)?.adim_sureleri).toBeDefined();
    await sira.bosalt();
    expect(olaylaraBak()).toContain("onay başlıyor");
  });

  it("tıklanamayan konu Reddedildi, onayla 0, iş yok", async () => {
    const { akis } = kur();
    expect(await dene(() => akis.konuSec(KESIF, "red-dead-redemption-2--frozen-couple"))).toBeInstanceOf(Reddedildi);
    expect(sayim("onayla")).toBe(0);
    expect(fs.readdirSync(k.isler)).toEqual([]);
  });

  it("disk 1 GB: DiskDolu, iş dizini yok, onayla 0; sonra rezervasyon bırakılmış, yeniden denenebilir", async () => {
    const { akis } = kur();
    diskGb = 1;
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(DiskDolu);
    expect(fs.readdirSync(k.isler)).toEqual([]);
    expect(sayim("onayla")).toBe(0);
    diskGb = 50;
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
  });

  it("kart yok, keşif yok, keşif konu_bekliyor değil", async () => {
    const { akis } = kur();
    expect(await dene(() => akis.konuSec(KESIF, "olmayan--kart"))).toBeInstanceOf(Bulunamadi);
    expect(await dene(() => akis.konuSec("k-yokyokyok1", ADAY))).toBeInstanceOf(Bulunamadi);
    kesifKaydet({ durum: "taraniyor" });
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(Cakisma);
    expect(sayim("onayla")).toBe(0);
  });

  it("kimlik çağrısı başarısız olursa aday rezervasyonu bırakılır; yeniden deneme çalışır", async () => {
    let bozuk = true;
    const asil = calistirici;
    motor = new Motor(k, async (c, a, s) => (bozuk && a[0] === "kimlik" ? { kod: 1, out: "", err: "yok" } : asil(c, a, s)), { HOME: "/h" });
    const { akis } = kur();
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(Error);
    expect(akis.oku(AD)).toBeNull();
    bozuk = false;
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(akis.oku(AD)?.asama).toBe("metin_onayi");
  });

  it("aynı ada sahip iş varsa -2 eklenir; ad 64 karaktere kırpılır", async () => {
    const { akis } = kur();
    fs.mkdirSync(ac(AD), { recursive: true });
    const kayit = await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, `${AD}-2`)?.aday).toBe(ADAY);
    expect(kayit).toBeDefined();

    const uzun = "u".repeat(80);
    kesifKaydet({ konular: [kart(`rdr2--${uzun}`, "Uzun", true)] });
    await akis.konuSec(KESIF, `rdr2--${uzun}`);
    await sira.bosalt();
    const adlar = fs.readdirSync(k.isler).filter((a) => a.startsWith("rdr2-u"));
    expect(adlar).toHaveLength(1);
    expect(adlar[0]!.length).toBeLessThanOrEqual(64);
  });

  it.each(["1", "2", "3"])("-v-%s ile biten ana iş adına -k ekler", async (sonek) => {
    const aday = `${ADAY}-v-${sonek}`;
    kesifKaydet({ konular: [kart(aday, "Uzun", true)] });
    const { akis } = kur();
    await akis.konuSec(KESIF, aday);
    await sira.bosalt();
    expect(isOku(k, `${AD}-v-${sonek}-k`)?.aday).toBe(aday);
    expect(isOku(k, `${AD}-v-${sonek}`)).toBeNull();
  });
});

function olaylaraBak(): string[] {
  return olaylariOku(k, AD).map((o) => o.ileti);
}

describe("hazırlık koşusu", () => {
  it("normal yol: metin_onayi'nda durur, taslak yazılır, seslendir 0, motorun anahtarları sunucu kaydıyla düzelir", async () => {
    const { akis, ajan } = await metinOnayinda();
    const kayit = isOku(k, AD)!;
    expect(kayit).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", hata: null, oturum: "sahte-metin" });
    expect(kayit.adimlar).toMatchObject({ onay: "bitti", topla: "bitti", metin: "bitti", seslendir: "bekliyor" });
    expect(kayit.oyun).toEqual(OYUN);
    expect(kayit.tur).toBe("gizem");
    expect(JSON.parse(fs.readFileSync(path.join(ac(AD), "is.json"), "utf8"))).toMatchObject({ motor_anahtari: 1, aday: ADAY, tur: "gizem" });
    expect(MetinCiktisiSemasi.parse(JSON.parse(taslakOku(k, AD, "metin.json")!))).toEqual(METIN);
    expect(sayim("seslendir")).toBe(0);
    expect(uretimCagrilari).toEqual([]);
    expect(fs.existsSync(path.join(ac(AD), "metin.txt"))).toBe(false);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["metin"]);
    expect(ajan.cagrilar[0]!.girdi).toMatchObject({
      oyun: OYUN,
      tur: "gizem",
      baslik: "The Ghost Train",
      aciklama: expect.stringContaining("hayalet"),
      is_dizini: ac(AD),
    });
    expect(Object.keys((ajan.cagrilar[0]!.girdi as { kaynaklar: object }).kaynaklar)).toEqual(["A", "B", "C"]);
    expect(butunluk.kilitli).toBe(false);
    expect(akis.oku(AD)?.durum).toBe("bekliyor");
  });

  it("tek kaynak indi: goruntu_yetersiz, ajan metin çağrısı 0, kaynaklar silindi", async () => {
    toplaKaynak = 1;
    const { akis, ajan } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const kayit = isOku(k, AD)!;
    expect(kayit.durum).toBe("goruntu_yetersiz");
    expect(kayit.hata).toEqual({ adim: "topla", ileti: "yalnız 1 kaynak indirilebildi" });
    expect(ajan.cagrilar).toEqual([]);
    expect(fs.existsSync(path.join(ac(AD), "kaynak"))).toBe(false);
    expect(sayim("seslendir")).toBe(0);
  });

  it("ajan goruntu_yetersiz dönerse aynı son; seslendir 0", async () => {
    const { akis } = kur({ metin: { cikti: { goruntu_yetersiz: { neden: "kareler bulanık" }, metin: "", iddialar: [], kanca_varyantlari: [] } } });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const kayit = isOku(k, AD)!;
    expect(kayit).toMatchObject({ durum: "goruntu_yetersiz", hata: { adim: "metin", ileti: "kareler bulanık" } });
    expect(fs.existsSync(path.join(ac(AD), "kaynak"))).toBe(false);
    expect(sayim("seslendir")).toBe(0);
    expect(akis.oku(AD)?.durum).toBe("goruntu_yetersiz");
  });

  it("ajan metin aşamasında is.json'a yazarsa kapı ihlali: hata", async () => {
    const { akis } = kur({ metin: { cikti: METIN, dosyalar: { "is.json": JSON.stringify({ kotu: true }) } } });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const kayit = isOku(k, AD)!;
    expect(kayit.durum).toBe("hata");
    expect(kayit.hata?.ileti).toContain("kapı ihlali:");
    expect(kayit.hata?.ileti).toContain("is.json");
    expect(kayit.adimlar.metin).toBe("hata");
    expect(kayit.asama).toBe("hazirlik");
  });

  it("MotorHatasi topla'da: iş hata, yeniden sürdürülebilir; surdur onay'ı yeniden çağırmaz, topla'yı çağırır", async () => {
    toplaHatasi = true;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const hata = isOku(k, AD)!;
    expect(hata.durum).toBe("hata");
    expect(hata.adimlar).toMatchObject({ onay: "bitti", topla: "hata", metin: "bekliyor" });
    expect(hata.hata?.adim).toBe("topla");
    expect(hata.hata?.ileti).toContain("topla");
    expect(hata.hata?.ileti).toContain("yt-dlp çöktü");
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(1);

    toplaHatasi = false;
    const donen = akis.surdur(AD);
    expect(donen.durum).toBe("sirada");
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(2);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", hata: null });
  });

  it("topla çıkış hatasında (kısmi is.json yazmış motor): sunucu kaydı motorun yazımından sonra geri yazılır; kaynaklar silinmez; surdur topla'yı yeniden çalıştırır", async () => {
    toplaHatasi = true;
    toplaKismiYazar = true;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const disk = JSON.parse(fs.readFileSync(path.join(ac(AD), "is.json"), "utf8")) as Record<string, unknown>;
    expect(disk).toMatchObject({ durum: "hata", aday: ADAY, tur: "gizem", oyun: OYUN, motor_anahtari: 1 });
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", hata: { adim: "topla" } });
    expect(fs.existsSync(path.join(ac(AD), "kaynak", "A.mp4"))).toBe(true);
    toplaHatasi = false;
    akis.surdur(AD);
    await sira.bosalt();
    expect(sayim("topla")).toBe(2);
    expect(sayim("onayla")).toBe(1);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
  });

  it("goruntu_yetersiz (yetersiz kaynak) iş surdur ile topla'dan yeniden denenir; onay yinelenmez, topla sıfırlanır", async () => {
    toplaKaynak = 1;
    const { akis, ajan } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "goruntu_yetersiz", adimlar: { onay: "bitti", topla: "hata" } });
    toplaKaynak = 3;
    const donen = akis.surdur(AD);
    expect(donen).toMatchObject({ durum: "sirada", hata: null, asama: "hazirlik" });
    expect(donen.adimlar).toMatchObject({ onay: "bitti", topla: "bekliyor", metin: "bekliyor" });
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(2);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["metin"]);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", hata: null });
  });

  it("metin ajanı görüntüyü yetersiz bulan iş (kaynaklar silinmişti) surdur ile topla'dan yeniden başlar; eski oturum bırakılır", async () => {
    const { akis, ajan } = kur({
      metin: [{ cikti: { goruntu_yetersiz: { neden: "kareler bulanık" }, metin: "", iddialar: [], kanca_varyantlari: [] } }, { cikti: METIN }],
    });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "goruntu_yetersiz", adimlar: { topla: "bitti", metin: "hata" } });
    expect(fs.existsSync(path.join(ac(AD), "kaynak"))).toBe(false);
    akis.surdur(AD);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(2);
    expect(ajan.cagrilar.map((c) => c.oturum)).toEqual([null, null]);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", hata: null });
    expect(fs.existsSync(path.join(ac(AD), "kaynak", "A.mp4"))).toBe(true);
  });

  it("surdur: goruntu_yetersiz yalnız hazırlıkta sürdürülür; diskte 2 GB'tan az yer varsa DiskDolu, iş değişmez", async () => {
    toplaKaynak = 1;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    diskGb = 1.9;
    expect(() => akis.surdur(AD)).toThrow(DiskDolu);
    expect(isOku(k, AD)?.durum).toBe("goruntu_yetersiz");
    diskGb = 50;
    toplaKaynak = 3;
    akis.surdur(AD);
    await sira.bosalt();
    expect(isOku(k, AD)?.durum).toBe("bekliyor");
  });

  it("metniOnayla: diskte 2 GB'tan az yer varsa DiskDolu (507), hiçbir şey yazılmaz; metin onayı beklemeye devam eder", async () => {
    const { akis } = await metinOnayinda();
    const sha = akis.taslakOku(AD)!.sha;
    diskGb = 1.5;
    const h = await dene(() => akis.metniOnayla(AD, METIN.metin, false, sha));
    expect(h).toBeInstanceOf(DiskDolu);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null });
    expect(fs.existsSync(path.join(ac(AD), "onay", "metin.txt"))).toBe(false);
    expect(sayim("seslendir")).toBe(0);
    diskGb = 50;
    await onayla(akis, METIN.metin, false, sha);
    expect(isOku(k, AD)?.onayli_metin_sha).not.toBeNull();
  });

  it("surdur metin_onayi'nda (yalnız kayıt değişir) disk denetlenmez", async () => {
    const { akis } = await metinOnayinda();
    isYaz(k, AD, { ...isOku(k, AD)!, durum: "hata" });
    diskGb = 0.5;
    expect(() => akis.surdur(AD)).not.toThrow();
  });

  it("surdur onay ve topla bitti iken onları yeniden çağırmaz", async () => {
    const { akis } = kur({ metin: [{ cikti: METIN, gecikmeMs: 5000 }, { cikti: METIN }] });
    await akis.konuSec(KESIF, ADAY);
    await beklePencere(() => sira.calisan() !== null && akis.oku(AD)?.adimlar.metin === "suruyor");
    await new Promise((r) => setTimeout(r, 20));
    akis.durdur(AD);
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "durduruldu" });
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(1);
    akis.surdur(AD);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(1);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
  });

  it("durdur metin ajanı çalışırken: adım bekliyor'a döner, durum durduruldu", async () => {
    const { akis } = kur({ metin: { cikti: METIN, gecikmeMs: 5000 } });
    await akis.konuSec(KESIF, ADAY);
    await beklePencere(() => akis.oku(AD)?.adimlar.metin === "suruyor");
    await new Promise((r) => setTimeout(r, 20));
    expect(sira.calisanlar()).toEqual([{ etiket: `is:${AD}`, serit: "ajan" }]);
    const donen = akis.durdur(AD);
    expect(donen.durum).toBe(akis.oku(AD)?.durum); // depolanan kayıt, tahmin değil
    await sira.bosalt();
    const kayit = isOku(k, AD)!;
    expect(sira.calisanlar()).toEqual([]);
    expect(kayit.durum).toBe("durduruldu");
    expect(kayit.adimlar).toMatchObject({ onay: "bitti", topla: "bitti", metin: "bekliyor" });
    expect(butunluk.kilitli).toBe(false);
  });

  it("onayla önceden onaylanmış kuyruk kaydında atlanır", async () => {
    fs.mkdirSync(kuyrukDizini, { recursive: true });
    fs.writeFileSync(path.join(kuyrukDizini, "dogrulama.json"), JSON.stringify({ [ADAY]: onayliKayit() }));
    onaylananYaz(ADAY, VIDEOLAR);
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(0);
    expect(isOku(k, AD)?.adimlar.onay).toBe("bitti");
  });
});

async function beklePencere(kosul: () => boolean): Promise<void> {
  for (let n = 0; n < 500; n++) {
    if (kosul()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error("koşul sağlanmadı");
}

describe.skipIf(process.platform !== "darwin")("işin ön koşusu", () => {
  it.each(["temiz", "yan kök değişti", "konu onaysız", "asıl dizin değişti"])("%s: ajan ve asıl disk beklerken yalnız uygun topla çalışır", async (kip) => {
    const hazirlik = path.join(path.dirname(k.isler), "hazirlik");
    if (kip !== "konu onaysız") {
      dogrulamaYaz({ [ADAY]: onayliKayit() });
      onaylananYaz(ADAY, VIDEOLAR);
    }
    sira = new Sira({ onKosuAcik: () => true });
    const { akis, ajan } = kur(AJAN_METIN, undefined, undefined, hazirlik);
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    const olaylar: Olay[] = [];
    const abonelik = yayin.abone(isKanali(AD), (olay) => olaylar.push(olay));
    const kokler: string[] = [];
    let anaBaslarkenAtildi = false;
    toplaKoku = (isler, kuyruk) => {
      kokler.push(isler);
      if (isler !== k.isler && kip === "yan kök değişti") fs.writeFileSync(path.join(kuyruk, "degisti"), "ön koşu");
      if (isler === k.isler) anaBaslarkenAtildi = fs.readdirSync(hazirlik).length === 0;
    };

    let devam!: () => void;
    const engel = new Promise<void>((coz) => { devam = coz; });
    const ilk = sira.ekle("is:baska", async () => {
      try {
        await butunluk.korumali([], async () => {
          void sira.ajanda(true);
          await engel;
        });
      } finally {
        if (kip === "asıl dizin değişti") {
          fs.mkdirSync(ac(AD), { recursive: true });
          fs.writeFileSync(path.join(ac(AD), "elle"), "özgün iş");
        }
        await sira.ajanda(false);
      }
    });
    try {
      await akis.konuSec(KESIF, ADAY);
      await beklePencere(() => sira.onKosuDurumu(`is:${AD}`) === "sirada");
      expect(kokler).toHaveLength(kip === "konu onaysız" ? 0 : 1);
      expect(ajan.cagrilar).toHaveLength(0);
      expect(fs.existsSync(ac(AD))).toBe(false);
      expect(olaylariOku(k, AD)).toEqual([]);
      expect(sayim("onayla")).toBe(0);
      expect(sayim("seslendir")).toBe(0);
      if (kip === "temiz" || kip === "asıl dizin değişti") {
        const kopya = { ...k, isler: kokler[0]! };
        expect(path.relative(hazirlik, kopya.isler)).toMatch(/^[^/]+\/isler$/u);
        expect(isOku(kopya, AD)?.adimlar).toMatchObject({ topla: "bitti", metin: "bekliyor", seslendir: "bekliyor" });
        expect(olaylariOku(kopya, AD).map((olay) => ({ ...olay, sira: 0 }))).toEqual(olaylar);
        expect(olaylar).toEqual(expect.arrayContaining([expect.objectContaining({ adim: "topla", ileti: "topla bitti" })]));
      } else {
        expect(fs.readdirSync(hazirlik)).toEqual([]);
      }
      if (kip === "yan kök değişti") {
        expect(uyari).toHaveBeenCalledWith(expect.stringContaining("yan kökleri değiştirdi"));
        expect(fs.existsSync(path.join(k.kuyruk, "degisti"))).toBe(false);
      }
      if (kip === "temiz") akis.basligiAyarla(AD, "Yeni başlık");
      devam();
      await sira.bosalt();
      const tasindi = kip === "temiz";
      expect(kokler.at(-1) === k.isler).toBe(!tasindi);
      expect(anaBaslarkenAtildi).toBe(!tasindi);
      expect(sayim("topla")).toBe(kip === "yan kök değişti" || kip === "asıl dizin değişti" ? 2 : 1);
      expect(sayim("seslendir")).toBe(0);
      expect(ajan.cagrilar.map((cagri) => cagri.asama)).toEqual(["metin"]);
      expect(isOku(k, AD)?.asama).toBe("metin_onayi");
      const gunluk = olaylariOku(k, AD);
      expect(gunluk.map(({ sira }) => sira)).toEqual(gunluk.map((_, i) => i + 1));
      if (tasindi) {
        expect(olaylar.filter(({ sira }) => sira > 0)).toEqual(gunluk);
        expect(isOku(k, AD)?.baslik).toBe("Yeni başlık");
      }
      if (kip === "asıl dizin değişti") expect(fs.readFileSync(path.join(ac(AD), "elle"), "utf8")).toBe("özgün iş");
      expect(fs.readdirSync(hazirlik)).toEqual([]);
      expect(fs.readdirSync(k.isler).filter((ad) => ad.startsWith(".tasi"))).toEqual([]);
      expect(butunluk.kilitli).toBe(false);
    } finally {
      devam();
      await Promise.all([ilk, sira.bosalt()]);
      abonelik();
      uyari.mockRestore();
      fs.rmSync(path.dirname(k.isler), { recursive: true, force: true });
    }
  });
});

describe("ertelenmiş yazım", () => {
  it("başka iş kapı içindeyken konuSec ihlal üretmez; kayıt kendi koşusu başlayınca yazılır, oku hemen döner", async () => {
    const { akis } = kur();
    let serbest!: () => void;
    const tutan = new Promise<void>((c) => (serbest = c));
    const baska = sira.ekle("is:baska", () => butunluk.korumali([], () => tutan));
    await beklePencere(() => sira.calisan() === "is:baska");
    const kayit = await akis.konuSec(KESIF, ADAY);
    expect(kayit.durum).toBe("sirada");
    expect(fs.existsSync(path.join(ac(AD), "is.json"))).toBe(false);
    expect(akis.oku(AD)?.durum).toBe("sirada");
    serbest();
    await expect(baska).resolves.toBeUndefined();
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(false);
    expect(isOku(k, AD)?.asama).toBe("metin_onayi");
    expect(akis.oku(AD)?.asama).toBe("metin_onayi");
  });
});

describe("metniDuzelt", () => {
  it("not doğrulanır; metin_onayi dışında Cakisma; ajan taslağı günceller, uyarılar temizlenir", async () => {
    const { akis, ajan } = await metinOnayinda();
    expect(() => akis.metniDuzelt(AD, "   ")).toThrow(GecersizGirdi);
    expect(() => akis.metniDuzelt(AD, "a".repeat(501))).toThrow(GecersizGirdi);
    const donen = akis.metniDuzelt(AD, "  daha kısa olsun  ");
    expect(donen.durum).toBe("sirada");
    expect(() => akis.metniDuzelt(AD, "ikinci")).toThrow(Cakisma);
    await sira.bosalt();
    expect(ajan.cagrilar.at(-1)).toMatchObject({ asama: "metin_duzelt", girdi: { oyun: OYUN, taslak: METIN, not: "daha kısa olsun" } });
    expect(JSON.parse(taslakOku(k, AD, "metin.json")!)).toMatchObject({ metin: expect.stringContaining("Düzeltilmiş") });
    expect(isOku(k, AD)).toMatchObject({ durum: "bekliyor", asama: "metin_onayi", metin_uyarilari: [] });
  });

  it("hazırlıkta olan işte Cakisma", async () => {
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    expect(() => akis.metniDuzelt(AD, "x")).toThrow(Cakisma);
    await sira.bosalt();
  });
});

describe("metniOnayla", () => {
  it("taslakla aynı metin: metin_denetle çağrılmaz, dondurulur, üretim sıraya girer (seslendir 0)", async () => {
    const { akis, ajan } = await metinOnayinda();
    const kayit = await onayla(akis, METIN.metin + "\r\n", false, taslakSha(akis));
    expect(kayit).toMatchObject({ asama: "uretim", geri_donus_nedeni: null }); // yardımcı üretim koşusunu da bekler (sahte seslendir hata verir)
    expect(kayit.onayli_metin_sha).toMatch(/^[0-9a-f]{64}$/);
    expect(ajan.cagrilar.map((c) => c.asama)).not.toContain("metin_denetle");
    expect(uretimCagrilari).toEqual([AD]);
    expect(sayim("seslendir")).toBe(1); // üretimin ilk motor adımı (bu dosyada sahte, hata döner)
    expect(fs.readFileSync(path.join(ac(AD), "metin.txt"), "utf8")).toBe(METIN.metin + "\n");
    expect(isOku(k, AD)?.onayli_metin_sha).toBe(kayit.onayli_metin_sha);
    expect(butunluk.kilitli).toBe(false);
  });

  it("Promise.all ile iki çağrı: biri Cakisma, üretim işlevi bir kez", async () => {
    const { akis } = await metinOnayinda();
    const sonuc = await Promise.all([dene(() => akis.metniOnayla(AD, METIN.metin, false, taslakSha(akis))), dene(() => akis.metniOnayla(AD, METIN.metin, false, taslakSha(akis)))]);
    expect(sonuc.filter((s) => s instanceof Cakisma)).toHaveLength(1);
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD]);
  });

  it("elle değiştirilmiş metin + dayanaksız cümle: dondurulmaz, uyarı yazılır; uyarilariKabul ile dondurulur", async () => {
    const dayanaksiz = [{ cumle: "Tren aslında bir hayalet.", neden: "kanıt yok" }];
    const { akis, ajan } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: { cikti: { dayanaksiz } } });
    const elle = METIN.metin + " Tren aslında bir hayalet.";
    const uyari = await onayla(akis, elle, false, taslakSha(akis));
    expect(uyari).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", metin_uyarilari: dayanaksiz, onayli_metin_sha: null });
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([]);
    expect(fs.existsSync(path.join(ac(AD), "metin.txt"))).toBe(false);
    expect(isOku(k, AD)?.metin_uyarilari).toEqual(dayanaksiz);
    expect(ajan.cagrilar.at(-1)).toMatchObject({ asama: "metin_denetle", girdi: { metin: elle, iddialar: METIN.iddialar } });

    const son = await onayla(akis, elle, true, taslakSha(akis));
    expect(son).toMatchObject({ asama: "uretim" }); // yardımcı üretim koşusunun sonunu da bekler (sahte seslendir hata verir)
    expect(uretimCagrilari).toEqual([AD]);
    expect(fs.readFileSync(path.join(ac(AD), "metin.txt"), "utf8")).toBe(elle + "\n");
  });

  it("metin_denetle_yeni_oturum: denetim her zaman oturumsuz çağrılır, yazar oturumu değişmez (uyarılı dönüşte de, dondurmada da)", async () => {
    const dayanaksiz = [{ cumle: "Tren aslında bir hayalet.", neden: "kanıt yok" }];
    const { akis, ajan } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: { cikti: { dayanaksiz } } });
    expect(isOku(k, AD)?.oturum).toBe("sahte-metin");
    const elle = METIN.metin + " Tren aslında bir hayalet.";
    await onayla(akis, elle, false, taslakSha(akis));
    const denetimler = () => ajan.cagrilar.filter((c) => c.asama === "metin_denetle");
    expect(denetimler()).toHaveLength(1);
    expect(denetimler()[0]!.oturum).toBeNull();
    expect(isOku(k, AD)).toMatchObject({ durum: "bekliyor", oturum: "sahte-metin" }); // uyarılı dönüş
    await onayla(akis, elle, true, taslakSha(akis));
    expect(denetimler()).toHaveLength(1); // eşleşen kabul yeniden denetlemez
    expect(denetimler().every((c) => c.oturum === null)).toBe(true);
    expect(isOku(k, AD)?.oturum).toBe("sahte-metin"); // dondurma
  });

  it("uyarilariKabul yalnız kayıtlı uyarılar için geçerli: yeni dayanaksız cümle yeniden uyarı üretir", async () => {
    const w = { cumle: "Tren aslında bir hayalet.", neden: "kanıt yok" };
    const yeniUyari = { cumle: "Rockstar bunu doğruladı.", neden: "kaynak yok" };
    const { akis } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: [{ cikti: { dayanaksiz: [w] } }, { cikti: { dayanaksiz: [w, yeniUyari] } }, { cikti: { dayanaksiz: [w] } }] });
    const e1 = METIN.metin + " Tren aslında bir hayalet.";
    await onayla(akis, e1, false, taslakSha(akis));
    expect(isOku(k, AD)?.metin_uyarilari).toEqual([w]);
    // Kullanıcı metni düzenledi, kabul bayrağını yine gönderdi; denetim yeni bir cümle işaretledi.
    const e2 = e1 + " Rockstar bunu doğruladı.";
    const geri = await onayla(akis, e2, true, taslakSha(akis));
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null, metin_uyarilari: [w, yeniUyari] });
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([]);
    expect(fs.existsSync(path.join(ac(AD), "metin.txt"))).toBe(false);
    // Uyarılar kayıtlı kümenin alt kümesiyse kabul geçerli.
    const son = await onayla(akis, e2, true, taslakSha(akis));
    expect(son).toMatchObject({ asama: "uretim" });
    expect(uretimCagrilari).toEqual([AD]);
  });

  describe("uyarı sha'sı", () => {
    const W = { cumle: "X", neden: "y" };
    const sha256 = (m: string): string => createHash("sha256").update(m, "utf8").digest("hex");
    const denetimler = (ajan: SahteAjan): number => ajan.cagrilar.filter((c) => c.asama === "metin_denetle").length;
    const elle = METIN.metin + " X.";

    it("eslesen_kabul_yeniden_denetlemez", async () => {
      const { akis, ajan } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: [{ cikti: { dayanaksiz: [W] } }] });
      const uyari = await onayla(akis, elle, false, taslakSha(akis));
      expect(uyari).toMatchObject({ durum: "bekliyor", metin_uyarilari: [W], metin_uyarilari_sha: sha256(elle) });
      expect(denetimler(ajan)).toBe(1);
      const son = await onayla(akis, elle, true, taslakSha(akis));
      expect(denetimler(ajan)).toBe(1);
      expect(son).toMatchObject({ asama: "uretim", metin_uyarilari: [W] });
      expect(["sirada", "calisiyor", "hata"]).toContain(son.durum);
    });

    it("farkli_metin_yeniden_denetler", async () => {
      const { akis, ajan } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: [{ cikti: { dayanaksiz: [W] } }, { cikti: { dayanaksiz: [W] } }] });
      await onayla(akis, elle, false, taslakSha(akis));
      await onayla(akis, elle + "!", true, taslakSha(akis));
      expect(denetimler(ajan)).toBe(2);
    });

    it("kabulsuz_ayni_metin_yeniden_denetler", async () => {
      const { akis, ajan } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: [{ cikti: { dayanaksiz: [W] } }, { cikti: { dayanaksiz: [W] } }] });
      await onayla(akis, elle, false, taslakSha(akis));
      await onayla(akis, elle, false, taslakSha(akis));
      expect(denetimler(ajan)).toBe(2);
    });

    it("eski_kayit_alansiz", async () => {
      const { akis, ajan } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: [{ cikti: { dayanaksiz: [W] } }, { cikti: { dayanaksiz: [W] } }] });
      await onayla(akis, elle, false, taslakSha(akis));
      const yol = path.join(k.isler, AD, "is.json");
      const ham = JSON.parse(fs.readFileSync(yol, "utf8")) as Record<string, unknown>;
      delete ham.metin_uyarilari_sha;
      fs.writeFileSync(yol, JSON.stringify(ham));
      expect(isOku(k, AD)?.metin_uyarilari_sha).toBeUndefined();
      await onayla(akis, elle, true, taslakSha(akis));
      expect(denetimler(ajan)).toBe(2);
    });

    it("duzelt_sha_sifirlar", async () => {
      const { akis } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: [{ cikti: { dayanaksiz: [W] } }] });
      await onayla(akis, elle, false, taslakSha(akis));
      expect(isOku(k, AD)?.metin_uyarilari_sha).toBe(sha256(elle));
      akis.metniDuzelt(AD, "kısalt");
      await sira.bosalt();
      expect(isOku(k, AD)).toMatchObject({ metin_uyarilari: [], metin_uyarilari_sha: null });
    });
  });

  it("boş ve 3001 karakterlik metin GecersizGirdi; rezervasyon tutulmaz", async () => {
    const { akis } = await metinOnayinda();
    expect(await dene(() => akis.metniOnayla(AD, "  \n ", false, taslakSha(akis)))).toBeInstanceOf(GecersizGirdi);
    expect(await dene(() => akis.metniOnayla(AD, "a".repeat(3001), false, taslakSha(akis)))).toBeInstanceOf(GecersizGirdi);
    await onayla(akis, `There's a ghost in RDR2. ${"a".repeat(2970)}`, true, taslakSha(akis));
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD]);
  });

  it("kanca ve kelime kuralı: ihlalde Reddedildi (Türkçe yönlendirme), hiçbir şey yazılmaz, ücretli adım ve rezervasyon yok", async () => {
    const { akis, ajan } = await metinOnayinda();
    const sha = taslakSha(akis);
    const once = isOku(k, AD)!;
    const cagri = ajan.cagrilar.length;
    const adsiz = await dene(() => akis.metniOnayla(AD, "There's a ghost train. It is in RDR2.", false, sha));
    expect(adsiz).toBeInstanceOf(Reddedildi);
    expect((adsiz as Error).message).toMatch(/ilk cümle oyun adını içermiyor.*RDR2/);
    const uzun = await dene(() => akis.metniOnayla(AD, `There's a ghost in RDR2, ${"word ".repeat(210)}`, false, sha));
    expect(uzun).toBeInstanceOf(Reddedildi);
    expect((uzun as Error).message).toMatch(/kelime.*kısalt/);
    expect(isOku(k, AD)).toEqual(once);
    expect(ajan.cagrilar.length).toBe(cagri); // denetim ajanı bile çağrılmadı
    expect(fs.existsSync(path.join(k.isler, AD, "onay"))).toBe(false);
    expect(uretimCagrilari).toEqual([]);
    await onayla(akis, "There's a ghost in RDR2. Wait.", true, sha); // rezervasyon tutulmamıştı
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD]);
  });

  it("kanca kuralı kontrolün okuduğu oyunla (diskteki is.json > oyun) ölçülür", async () => {
    const { akis } = await metinOnayinda();
    const sha = taslakSha(akis);
    const yol = path.join(k.isler, AD, "is.json");
    const j = JSON.parse(fs.readFileSync(yol, "utf8")) as Record<string, unknown>;
    j.oyun = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: null }; // kontrol bunu okur (kayıt RDR2 diyor)
    fs.writeFileSync(yol, JSON.stringify(j));
    const rdr = await dene(() => akis.metniOnayla(AD, "There's a ghost in RDR2. Wait.", false, sha));
    expect(rdr).toBeInstanceOf(Reddedildi);
    expect((rdr as Error).message).toMatch(/GTA 6/);
    await onayla(akis, "There's a ghost in GTA 6. Wait.", true, sha);
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD]);
  });

  it("denetim, biçim, vekil ve ayırıcı karakterli metin GecersizGirdi (\\n serbest); rezervasyon tutulmaz", async () => {
    const { akis } = await metinOnayinda();
    const sha = taslakSha(akis);
    for (const kotu of ["a\u0007b", "a\tb", "a\u202eb", "a\u200db", "a\ud800b", "a\u2028b", "a\u2029b"]) {
      expect(await dene(() => akis.metniOnayla(AD, `Metin ${kotu} sonu`, true, sha)), JSON.stringify(kotu)).toBeInstanceOf(GecersizGirdi);
    }
    expect(uretimCagrilari).toEqual([]);
    await onayla(akis, "There's a ghost in RDR2.\nİkinci satır.", true, sha); // rezervasyon bırakılmış, \n serbest
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD]);
  });

  it("metin_duzelt çıktısında gizli karakter varsa ajan çıktısı geçersiz: taslak değişmez", async () => {
    const { akis } = await metinOnayinda({ ...AJAN_METIN, metin_duzelt: { cikti: { ...METIN, metin: "Düzeltilmiş\u202e metin" } } });
    const once = taslakSha(akis);
    akis.metniDuzelt(AD, "kısalt");
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "bekliyor" });
    expect(isOku(k, AD)?.hata?.ileti).toContain("ajan çıktısı geçersiz");
    expect(taslakSha(akis)).toBe(once);
  });

  it("ajanın olay metni iş günlüğüne ve yayına geçmez; sabit satır koşu başına 5 sn'de en çok bir kez", async () => {
    const yayinlanan: string[] = [];
    yayin.abone("is:" + AD, (o) => yayinlanan.push(o.ileti));
    const { akis } = kur(AJAN_METIN, undefined, (_asama, olay) => {
      for (let n = 0; n < 5; n++) olay("GIZLI-MODEL-METNI");
    });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const iletiler = olaylariOku(k, AD).map((o) => o.ileti);
    expect(JSON.stringify(iletiler)).not.toContain("GIZLI");
    expect(iletiler.some((i) => i.includes("sahte ajan"))).toBe(false);
    expect(iletiler.filter((i) => i === "ajan çalışıyor")).toHaveLength(1);
    expect(yayinlanan).toContain("ajan çalışıyor");
    expect(yayinlanan.join("|")).not.toContain("GIZLI");
  });

  it("ajanın sabit ret ve araç satırları olay günlüğüne geçer (I1); başka metin geçmez", async () => {
    const { akis } = kur(AJAN_METIN, undefined, (_asama, olay) => {
      olay("ajan izin dışı bir yolu denedi");
      olay("ajan aracı: Read");
    });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const iletiler = olaylariOku(k, AD).map((o) => o.ileti);
    expect(iletiler).toContain("ajan izin dışı bir yolu denedi");
  });

  it("ret satırı kendi süzgecinde: araç satırından 10 ms sonra gelen ret kaybolmaz; art arda retler tek; 5 sn sonra yine geçer (I1)", async () => {
    simdi = new Date(2026, 0, 2, 3, 4, 5).getTime();
    const { akis } = kur(AJAN_METIN, undefined, (_asama, olay) => {
      olay("ajan aracı: Glob");
      simdi += 10;
      olay("ajan izin dışı bir yolu denedi");
      simdi += 10;
      olay("ajan izin dışı bir yolu denedi");
      simdi += 5000;
      olay("ajan izin dışı bir yolu denedi");
      olay("ajan aracı: Read");
    });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const iletiler = olaylariOku(k, AD).map((o) => o.ileti);
    expect(iletiler.filter((i) => i === "ajan aracı: Glob")).toHaveLength(1);
    expect(iletiler.filter((i) => i === "ajan izin dışı bir yolu denedi")).toHaveLength(2);
    expect(iletiler.filter((i) => i === "ajan aracı: Read")).toHaveLength(1);
  });

  it("metin_duzelt: kayıtlı eski sahte oturum kimliği (sahte-konu) tam bir oturumsuz yeniden denemeyle başarır", async () => {
    await metinOnayinda();
    const eski = isOku(k, AD)!;
    isYaz(k, AD, { ...eski, oturum: "sahte-konu" });
    // GercekAjan korumasının aynısı: UUID olmayan kimlik CLI'ya gitmeden AjanOturumYokHatasi olur.
    const x = kur(AJAN_METIN, undefined, (asama, _olay, oturum) => {
      if (oturum !== null && !gecerliOturumKimligiMi(oturum)) throw new AjanOturumYokHatasi();
    });
    x.akis.metniDuzelt(AD, "kısalt");
    await sira.bosalt();
    expect(x.ajan.cagrilar.filter((c) => c.asama === "metin_duzelt").map((c) => c.oturum)).toEqual([null]);
    expect(isOku(k, AD)).toMatchObject({ durum: "bekliyor", hata: null, oturum: "sahte-metin_duzelt" });
  });

  it("metin_duzelt: kayıtlı oturum yoksa alan boşalır, oturumsuz bir kez yeniden denenir (I3)", async () => {
    let atildi = false;
    await metinOnayinda();
    expect(isOku(k, AD)?.oturum).toBe("sahte-metin");
    // Yeni kurulum aynı kayıt üzerinde: duzelt çağrısında ajan ilk kez oturum yok der.
    const x = kur(AJAN_METIN, undefined, (asama) => {
      if (asama === "metin_duzelt" && !atildi) {
        atildi = true;
        throw new AjanOturumYokHatasi();
      }
    });
    x.akis.metniDuzelt(AD, "kısalt");
    await sira.bosalt();
    expect(atildi).toBe(true);
    expect(x.ajan.cagrilar.filter((c) => c.asama === "metin_duzelt").map((c) => c.oturum)).toEqual([null]);
    expect(isOku(k, AD)).toMatchObject({ durum: "bekliyor", hata: null, oturum: "sahte-metin_duzelt" });
  });

  it("metin_onayi dışında Cakisma; bilinmeyen iş Bulunamadi", async () => {
    const { akis } = kur();
    expect(await dene(() => akis.metniOnayla("yok-boyle-is", "x", false, "0"))).toBeInstanceOf(Bulunamadi);
    await akis.konuSec(KESIF, ADAY);
    expect(await dene(() => akis.metniOnayla(AD, "x", false, "0"))).toBeInstanceOf(Cakisma);
    await sira.bosalt();
  });

  it("denetim ajanı çalışırken durdur: iş metin_onayi'nda bekliyor kalır, dondurulmaz", async () => {
    const { akis } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: { cikti: { dayanaksiz: [] }, gecikmeMs: 5000 } });
    await akis.metniOnayla(AD, "There's a ghost in RDR2, başka bir metin", false, taslakSha(akis));
    await beklePencere(() => sira.calisan() === "is:" + AD);
    await new Promise((r) => setTimeout(r, 20));
    akis.durdur(AD);
    await sira.bosalt();
    const kayit = akis.oku(AD);
    expect(kayit).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null });
    expect(uretimCagrilari).toEqual([]);
    expect(await dene(() => akis.durdur(AD))).toBeInstanceOf(Cakisma); // artık durdurulacak bir şey yok
  });
});

describe("yazım girdisi etiketi", () => {
  it("sıra meşgulken yazım girdisi 'yaz:' etiketlidir: bekleyenler/durdur/durmusMu onu iş koşusu saymaz; yazım yine yapılır", async () => {
    const { akis } = await metinOnayinda();
    kaydiDegistir(AD, (o) => ({ ...o, durum: "hata", hata: { adim: null, ileti: "eski" } }));
    const m = await mesgulEt();
    akis.surdur(AD); // metin_onayi: yalnız kayıt değişir -> yalnız yazım girdisi sıraya girer
    expect(sira.bekleyenler()).toEqual(["yaz:" + AD]);
    expect(() => akis.durdur(AD)).toThrow(Cakisma); // iş koşusu yok; yazım girdisi düşürülmez
    expect(sira.bekleyenler()).toEqual(["yaz:" + AD]);
    m.serbest();
    await m.bitti;
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "bekliyor", hata: null });
  });
});

describe("durdur ve genel", () => {
  it("metin_onayi'nda bekleyen işte durdur Cakisma", async () => {
    const { akis } = await metinOnayinda();
    expect(() => akis.durdur(AD)).toThrow(Cakisma);
  });

  it("bilinmeyen iş: oku null, durdur/surdur Bulunamadi; geçersiz ad GecersizGirdi", () => {
    const { akis } = kur();
    expect(akis.oku("yok-is")).toBeNull();
    expect(() => akis.durdur("yok-is")).toThrow(Bulunamadi);
    expect(() => akis.surdur("yok-is")).toThrow(Bulunamadi);
    expect(() => akis.oku("../x")).toThrow(GecersizGirdi);
  });

  it("kaynak dosyasında Motor'un onay çağrısı tam bir kez geçer", () => {
    const kaynak = fs.readFileSync(KAYNAK_DOSYASI, "utf8");
    expect(kaynak.match(/\.onayla\(/g)).toHaveLength(1);
  });
});

async function mesgulEt(): Promise<{ serbest: () => void; bitti: Promise<void> }> {
  let serbest!: () => void;
  const tutan = new Promise<void>((c) => (serbest = c));
  const bitti = sira.ekle("is:baska", () => butunluk.korumali([], () => tutan));
  await beklePencere(() => sira.calisan() === "is:baska");
  return { serbest, bitti };
}

function kaydiDegistir(ad: string, f: (o: ReturnType<typeof isOku> & object) => object): void {
  isYaz(k, ad, f(isOku(k, ad)!) as never);
}

describe("kapı ihlali sonrası güven (inceleme 1)", () => {
  it("ajan BAŞKA işin is.json'ını yazarsa sunucu kilitlenir; o işin surdur'u Kilitli", async () => {
    const baskaIs = path.join(ac(AD2), "is.json");
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN }, { cikti: METIN, dosyalar: { [baskaIs]: JSON.stringify({ aday: "x" }) } }] });
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    kaydiDegistir(AD2, (o) => ({ ...o, asama: "hazirlik", durum: "durduruldu", adimlar: { ...o.adimlar, metin: "bekliyor" } }));
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(true);
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(() => akis.surdur(AD2)).toThrow(Kilitli);
    expect(await dene(() => akis.konuSec(KESIF, ADAY2))).toBeInstanceOf(Kilitli);
  });

  it("ajan BAŞKA işin dosyasını değiştirirse o iş de kurcalandi + hata işaretlenir (kilit + kurban)", async () => {
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN }, { cikti: METIN, dosyalar: { [path.join(ac(AD2), "notlar.txt")]: "ajan yazdı" } }] });
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(true);
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(isOku(k, AD2)).toMatchObject({ durum: "hata", kurcalandi: true, hata: { adim: null, ileti: "başka bir ajan bu işi değiştirdi" } });
  });

  it("ajan BAŞKA işin is.json'ını şema-geçerli biçimde sahteler (uretim + sahte sha): kilit, o iş kurcalandi + hata", async () => {
    const sahteAdim: SahteAdim = { cikti: METIN };
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN }, sahteAdim] });
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    const yol = path.join(ac(AD2), "is.json");
    const sahte = { ...(JSON.parse(fs.readFileSync(yol, "utf8")) as object), asama: "uretim", durum: "bitti", onayli_metin_sha: "f".repeat(64) };
    sahteAdim.dosyalar = { [yol]: JSON.stringify(sahte) };
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(true);
    expect(isOku(k, AD2)).toMatchObject({ durum: "hata", kurcalandi: true, hata: { adim: null, ileti: "başka bir ajan bu işi değiştirdi" } });
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", kurcalandi: true });
  });

  it("kurban iş ihlalli koşunun ARKASINDA sıradaysa da işareti Kilitli dalı ezmez", async () => {
    const { akis } = kur({
      ...AJAN_METIN,
      metin: [{ cikti: METIN }, { cikti: METIN, gecikmeMs: 80, dosyalar: { [path.join(ac(AD2), "notlar.txt")]: "ajan yazdı" } }],
    });
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    kaydiDegistir(AD2, (o) => ({ ...o, asama: "hazirlik", durum: "durduruldu", adimlar: { ...o.adimlar, metin: "bekliyor" } }));
    await akis.konuSec(KESIF, ADAY);
    await beklePencere(() => sira.calisan() === "is:" + AD);
    akis.surdur(AD2); // AD'nin (ihlal edecek) koşusunun arkasına girer
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(true);
    expect(akis.oku(AD2)).toMatchObject({ durum: "hata", kurcalandi: true, hata: { adim: null, ileti: "başka bir ajan bu işi değiştirdi" } });
    expect(isOku(k, AD2)).toMatchObject({ durum: "hata", kurcalandi: true, hata: { ileti: "başka bir ajan bu işi değiştirdi" } });
  });

  it("ajan kendi taslak/metin.json'ını yazarsa: iş hata + kurcalandi; metniOnayla/metniDuzelt/surdur Reddedildi; kilit yok", async () => {
    const { akis } = await metinOnayinda({ ...AJAN_METIN, metin_duzelt: { cikti: METIN, dosyalar: { "taslak/metin.json": "{}" } } });
    akis.metniDuzelt(AD, "not");
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", kurcalandi: true, asama: "metin_onayi" });
    expect(butunluk.kilitli).toBe(false);
    expect(await dene(() => akis.metniOnayla(AD, METIN.metin, false, "x"))).toBeInstanceOf(Reddedildi);
    expect(() => akis.metniDuzelt(AD, "yine")).toThrow(Reddedildi);
    expect(() => akis.surdur(AD)).toThrow(Reddedildi);
    expect(uretimCagrilari).toEqual([]);
  });

  it("metin_denetle de kapıdan geçer: korunan dosyaya yazarsa hata + kurcalandi", async () => {
    const { akis } = await metinOnayinda({ ...AJAN_METIN, metin_denetle: { cikti: { dayanaksiz: [] }, dosyalar: { "kaynaklar.json": "{}" } } });
    const son = await onayla(akis, "There's a ghost in RDR2, elle yazılmış başka metin", false, taslakSha(akis));
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true, asama: "metin_onayi" });
    expect(fs.existsSync(path.join(ac(AD), "metin.txt"))).toBe(false);
    expect(uretimCagrilari).toEqual([]);
  });

  it("kurcalanan işin konusu yeniden seçilebilir: yeni ad (-2) alır", async () => {
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN, dosyalar: { "is.json": JSON.stringify({ kotu: 1 }) } }, { cikti: METIN }] });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, AD)?.kurcalandi).toBe(true);
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, `${AD}-2`)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
  });
});

describe("onay tıklamasız çalışmaz (inceleme 1)", () => {
  it("onay hata iken surdur: Reddedildi ve onayla çağrılmaz; kuyruk kaydı onaylandi ise motorsuz devam eder", async () => {
    onaylaHatasi = true;
    onaylaYazar = false;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", adimlar: { onay: "hata" } });
    expect(sayim("onayla")).toBe(1);
    onaylaHatasi = false;
    expect(() => akis.surdur(AD)).toThrow(Reddedildi);
    expect(sayim("onayla")).toBe(1); // yazılmayan onay: ikinci çağrı görünür olurdu
    dogrulamaYaz({ [ADAY]: onayliKayit() });
    onaylananYaz(ADAY, VIDEOLAR);
    akis.surdur(AD);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(1);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", adimlar: { onay: "bitti" } });
  });

  it("başka adayın onaylandi kaydı bu adayı onaylı saymaz; onayla bir kez çağrılır", async () => {
    dogrulamaYaz({ [ADAY2]: onayliKayit(), [ADAY]: hazirKayit() });
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(argvler.filter((a) => a[0] === "onayla")).toEqual([["onayla", ADAY]]);
  });

  it("onay adımı hatalı iş (onay bitmemiş) aynı konu yeniden seçilince aynı adla yeni kayıtla değişir", async () => {
    onaylaHatasi = true;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
    onaylaHatasi = false;
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(2); // yeni tıklama = yeni onay
    expect(fs.readdirSync(k.isler)).toEqual([AD]);
    expect(isOku(k, AD)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", hata: null });
  });

  it("adayın tüm işleri değerlendirilir: x kurcalanmış + x-2 çalışıyorsa yeni tıklama Cakisma, x-3 açılmaz", async () => {
    const { akis } = kur({
      ...AJAN_METIN,
      metin: [{ cikti: METIN, dosyalar: { "is.json": JSON.stringify({ kotu: 1 }) } }, { cikti: METIN, gecikmeMs: 5000 }],
    });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, AD)?.kurcalandi).toBe(true);
    await akis.konuSec(KESIF, ADAY); // kurcalanan yeniden kullanılmaz: -2
    await beklePencere(() => sira.calisan() === `is:${AD}-2`);
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(Cakisma);
    expect(fs.readdirSync(k.isler).sort()).toEqual([AD, `${AD}-2`]);
    akis.durdur(`${AD}-2`);
    await sira.bosalt();
  });

  it("diskte x kurcalanmış + x-2 metin onayında bekliyorsa (bellekte değil) yeni tıklama Cakisma; x-3 açılmaz, x-2 durmuşsa yeniden kullanılır", async () => {
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN, dosyalar: { "is.json": JSON.stringify({ kotu: 1 }) } }, { cikti: METIN }] });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(isOku(k, `${AD}-2`)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(Cakisma);
    expect(fs.readdirSync(k.isler).sort()).toEqual([AD, `${AD}-2`]);
    // x-2 onayı hiç tamamlanmadan durmuş olsaydı yeni tıklama onu (aynı adla) yeniden başlatırdı
    kaydiDegistir(`${AD}-2`, (o) => ({ ...o, asama: "hazirlik", durum: "durduruldu", adimlar: { ...o.adimlar, onay: "bekliyor", topla: "bekliyor", metin: "bekliyor" } }));
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(fs.readdirSync(k.isler).sort()).toEqual([AD, `${AD}-2`]);
  });

  it("onay bitmişse aynı konu yeniden seçilemez (Cakisma)", async () => {
    const { akis } = await metinOnayinda();
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(Cakisma);
  });

  it("motor onayından hemen önce kayıt hazir ve tiklanabilir değilse onay adımı hata, onayla 0", async () => {
    dogrulamaYaz({ [ADAY]: { durum: "eksik", tiklanabilir: false, videolar: VIDEOLAR } });
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const kayit = isOku(k, AD)!;
    expect(kayit).toMatchObject({ durum: "hata", adimlar: { onay: "hata" } });
    expect(kayit.hata?.ileti).toContain("konu artık onaylanabilir değil");
    expect(sayim("onayla")).toBe(0);
    expect(sayim("topla")).toBe(0);
  });
});

describe("tıklanan kart = onaylanan = indirilen kayıt", () => {
  const KONU_DEGISTI = "konu değişti; keşfi yenile";

  it("konuSec kartın video kimliklerini işe yazar", async () => {
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    expect(akis.oku(AD)?.kart_videolari).toEqual(["AAAAAAAAAAA", "BBBBBBBBBBB"]);
    await sira.bosalt();
    expect(isOku(k, AD)?.kart_videolari).toEqual(["AAAAAAAAAAA", "BBBBBBBBBBB"]);
  });

  it("tıklama ile koşu arasında motor kaydının videoları değişirse onayla çağrılmaz", async () => {
    const { akis } = kur();
    let serbest!: () => void;
    const tutan = new Promise<void>((c) => (serbest = c));
    const baska = sira.ekle("is:baska", () => tutan); // kapısız tutucu: motor kaydı dışarıdan değiştirilebilir
    await beklePencere(() => sira.calisan() === "is:baska");
    await akis.konuSec(KESIF, ADAY);
    dogrulamaYaz({ [ADAY]: hazirKayit(DIGER_VIDEOLAR) });
    serbest();
    await baska;
    await sira.bosalt();
    expect(sayim("onayla")).toBe(0);
    expect(sayim("topla")).toBe(0);
    const kayit = isOku(k, AD)!;
    expect(kayit).toMatchObject({ durum: "hata", adimlar: { onay: "hata" } });
    expect(kayit.hata?.ileti).toContain(KONU_DEGISTI);
  });

  it("kayıt zaten onaylandi ama farklı kümedeyse (sürdürme) onay adımı hata, hiçbir şey indirilmez", async () => {
    fs.mkdirSync(kuyrukDizini, { recursive: true });
    dogrulamaYaz({ [ADAY]: onayliKayit(DIGER_VIDEOLAR) });
    onaylananYaz(ADAY, DIGER_VIDEOLAR);
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(0);
    expect(sayim("topla")).toBe(0);
    expect(isOku(k, AD)?.hata?.ileti).toContain(KONU_DEGISTI);
  });

  it("onaylanan.jsonl satırı topla'dan önce başka kümeyle yazılmışsa topla çağrılmaz", async () => {
    onaylananVideolari = DIGER_VIDEOLAR;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1); // onay adımı geçti: kayıt tıklanan kartla aynıydı
    expect(sayim("topla")).toBe(0);
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", adimlar: { onay: "bitti", topla: "hata" } });
    expect(isOku(k, AD)?.hata?.ileti).toContain(KONU_DEGISTI);
  });

  it("aynı adayın İKİNCİ onaylanan.jsonl satırı farklıysa (topla hepsini indirir) topla çağrılmaz", async () => {
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    // onay geçtikten sonra, topla'dan önce: ikinci satır eklenir (uretimKancasi yok; sıra arası değil, kayıt elle)
    await sira.bosalt();
    expect(sayim("topla")).toBe(1);
    onaylananYaz(ADAY, DIGER_VIDEOLAR);
    kaydiDegistir(AD, (o) => ({ ...o, asama: "hazirlik", durum: "durduruldu", adimlar: { ...o.adimlar, topla: "bekliyor", metin: "bekliyor" } }));
    akis.surdur(AD);
    await sira.bosalt();
    expect(sayim("topla")).toBe(1);
    expect(isOku(k, AD)?.hata?.ileti).toContain(KONU_DEGISTI);
  });

  it("video adresi kendi kimliğine çözülmüyorsa topla çağrılmaz", async () => {
    onaylananVideolari = [{ ...VIDEOLAR[0]!, url: "https://www.youtube.com/watch?v=ZZZZZZZZZZZ" }, VIDEOLAR[1]!];
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("topla")).toBe(0);
    expect(isOku(k, AD)?.hata?.ileti).toContain(KONU_DEGISTI);
  });

  it("kart_videolari olmayan (eski) kayıt kapalı başarısız olur: surdur Reddedildi", async () => {
    onaylaHatasi = true;
    onaylaYazar = false;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    onaylaHatasi = false;
    const yol = path.join(ac(AD), "is.json"); // eski sürümde yazılmış kayıt: alan hiç yok
    const ham = JSON.parse(fs.readFileSync(yol, "utf8")) as Record<string, unknown>;
    delete ham.kart_videolari;
    fs.writeFileSync(yol, JSON.stringify(ham));
    dogrulamaYaz({ [ADAY]: onayliKayit() });
    onaylananYaz(ADAY, VIDEOLAR);
    expect(() => akis.surdur(AD)).toThrow(Reddedildi);
    expect(sayim("topla")).toBe(0);
  });

  it("surdur: kuyruk kaydı onaylandi ama farklı kümedeyse Reddedildi, adım bitti sayılmaz", async () => {
    onaylaHatasi = true;
    onaylaYazar = false;
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    onaylaHatasi = false;
    dogrulamaYaz({ [ADAY]: onayliKayit(DIGER_VIDEOLAR) });
    onaylananYaz(ADAY, DIGER_VIDEOLAR);
    expect(() => akis.surdur(AD)).toThrow(KONU_DEGISTI);
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", adimlar: { onay: "hata" } });
    expect(sayim("topla")).toBe(0);
  });
});

describe("taslak kimliği (inceleme 1)", () => {
  it("taslakOku: içerik ve sha; yanlış sha Cakisma ve rezervasyon bırakılır; düzeltme sonrası eski sha geçersiz", async () => {
    const { akis } = await metinOnayinda();
    const t = akis.taslakOku(AD)!;
    expect(t.cikti).toEqual(METIN);
    expect(t.sha).toMatch(/^[0-9a-f]{64}$/);
    expect(await dene(() => akis.metniOnayla(AD, METIN.metin, false, "0".repeat(64)))).toBeInstanceOf(Cakisma);
    akis.metniDuzelt(AD, "kısalt");
    await sira.bosalt();
    expect(akis.taslakOku(AD)!.sha).not.toBe(t.sha);
    expect(await dene(() => akis.metniOnayla(AD, METIN.metin, false, t.sha))).toBeInstanceOf(Cakisma);
    const son = await onayla(akis, "There's a ghost in RDR2, düz metin", true, akis.taslakOku(AD)!.sha);
    expect(son.asama).toBe("uretim");
  });
});

describe("yazım sırası ve ertelenmiş yazımlar (inceleme 1)", () => {
  it("dondurma sonrası olay günlüğü yazılamasa da üretim sıraya girer", async () => {
    const { akis } = await metinOnayinda();
    const gunluk = path.join(ac(AD), "olaylar.jsonl");
    fs.rmSync(gunluk);
    fs.mkdirSync(gunluk);
    const kayit = await onayla(akis, METIN.metin, false, taslakSha(akis));
    expect(kayit.asama).toBe("uretim");
    await sira.bosalt();
    // Üretim sıraya girdi ve koştu; adım günlüğü de yazılamadığından ilk adımda hata verdi (motor çağrılmadı).
    expect(isOku(k, AD)).toMatchObject({ asama: "uretim", durum: "hata", hata: { adim: "seslendir" } });
    expect(sayim("seslendir")).toBe(0);
  });

  it("uretim aşamasında hata kalan iş surdur ile üretimi yeniden sıraya alır", async () => {
    const { akis } = await metinOnayinda();
    await onayla(akis, METIN.metin, false, taslakSha(akis));
    await sira.bosalt();
    kaydiDegistir(AD, (o) => ({ ...o, durum: "hata", hata: { adim: null, ileti: "x" } }));
    akis.surdur(AD, { ucretli_onay: true, metin_sha256: isOku(k, AD)!.onayli_metin_sha! });
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD, AD]);
  });

  it("surdur metin_onayi'nda sıra meşgulken: kayıt bellekte, kapı bozulmaz, sıra boşalınca diske yazılır", async () => {
    const { akis } = await metinOnayinda();
    kaydiDegistir(AD, (o) => ({ ...o, durum: "hata", hata: { adim: null, ileti: "x" } }));
    const m = await mesgulEt();
    const donen = akis.surdur(AD);
    expect(donen.durum).toBe("bekliyor");
    expect(akis.oku(AD)?.durum).toBe("bekliyor");
    expect(isOku(k, AD)?.durum).toBe("hata");
    m.serbest();
    await m.bitti;
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(false);
    expect(isOku(k, AD)).toMatchObject({ durum: "bekliyor", hata: null });
  });

  it("surdur (hazırlık) ve metniOnayla başka iş kapıdayken ihlal üretmez", async () => {
    const { akis } = await metinOnayinda();
    const sha = taslakSha(akis);
    let m = await mesgulEt();
    const kabul = await akis.metniOnayla(AD, METIN.metin, false, sha);
    expect(kabul.durum).toBe("sirada");
    expect(isOku(k, AD)?.durum).toBe("bekliyor");
    m.serbest();
    await m.bitti;
    await sira.bosalt();
    expect(akis.oku(AD)?.asama).toBe("uretim");
    expect(butunluk.kilitli).toBe(false);

    // ikinci iş: durdurulmuş hazırlık
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    kaydiDegistir(AD2, (o) => ({ ...o, asama: "hazirlik", durum: "durduruldu", adimlar: { ...o.adimlar, metin: "bekliyor" } }));
    m = await mesgulEt();
    akis.surdur(AD2);
    expect(isOku(k, AD2)?.durum).toBe("durduruldu");
    expect(akis.oku(AD2)?.durum).toBe("sirada");
    m.serbest();
    await m.bitti;
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(false);
    expect(isOku(k, AD2)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
  });

  it("hiç çalışmadan durdurulan iş başka iş kapıdayken ihlal üretmez; kayıt sonra diske yazılır", async () => {
    const { akis } = kur();
    const m = await mesgulEt();
    await akis.konuSec(KESIF, ADAY);
    expect(fs.existsSync(path.join(ac(AD), "is.json"))).toBe(false);
    akis.durdur(AD);
    m.serbest();
    await m.bitti;
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(false);
    expect(isOku(k, AD)).toMatchObject({ durum: "durduruldu" });
    expect(sayim("onayla")).toBe(0);
  });
});

describe("küçük düzeltmeler (inceleme 1)", () => {
  it("kartta tür (keşifte secilen_tur) yoksa Reddedildi", async () => {
    kesifKaydet({ secilen_tur: null });
    const { akis } = kur();
    expect(await dene(() => akis.konuSec(KESIF, ADAY))).toBeInstanceOf(Reddedildi);
    expect(fs.readdirSync(k.isler)).toEqual([]);
  });

  it("ajanın goruntu_yetersiz nedeni 300 karaktere kesilir, denetim/biçim karakterleri atılır", async () => {
    const neden = "kötü\u202e\u0007\nneden " + "x".repeat(400);
    const { akis } = kur({ metin: { cikti: { goruntu_yetersiz: { neden }, metin: "", iddialar: [], kanca_varyantlari: [] } } });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    const ileti = isOku(k, AD)!.hata!.ileti;
    expect(ileti.length).toBeLessThanOrEqual(300);
    expect(/[\p{Cc}\p{Cf}]/u.test(ileti)).toBe(false);
    expect(ileti).toContain("kötü");
  });
});

describe("kilit sıradaki koşuları da durdurur (inceleme 2)", () => {
  it("hazırlık koşusu başka işin arkasında beklerken sunucu kilitlenirse onayla ve topla çağrılmaz", async () => {
    const { akis } = kur();
    const m = await mesgulEt();
    await akis.konuSec(KESIF, ADAY);
    butunluk.kilitle("deneme");
    m.serbest();
    await m.bitti;
    await sira.bosalt();
    expect(sayim("onayla")).toBe(0);
    expect(sayim("topla")).toBe(0);
    expect(isOku(k, AD)).toMatchObject({ durum: "hata" });
    expect(isOku(k, AD)?.hata?.ileti).toContain("sunucu kilitli");
  });

  it("onay koşusu beklerken kilitlenirse hiçbir şey dondurulmaz, üretim sıraya girmez", async () => {
    const { akis } = await metinOnayinda();
    const sha = taslakSha(akis);
    const m = await mesgulEt();
    await akis.metniOnayla(AD, METIN.metin, false, sha);
    butunluk.kilitle("deneme");
    m.serbest();
    await m.bitti;
    await sira.bosalt();
    const kayit = akis.oku(AD);
    expect(kayit).toMatchObject({ asama: "metin_onayi", durum: "hata", onayli_metin_sha: null });
    expect(fs.existsSync(path.join(ac(AD), "metin.txt"))).toBe(false);
    expect(uretimCagrilari).toEqual([]);
  });

  it("üretim girişi beklerken kilitlenirse üretim işlevi çağrılmaz", async () => {
    const { akis } = await metinOnayinda();
    const sha = taslakSha(akis);
    // Dondurma olayı yayınlandığında üretim girişi sıradadır, henüz başlamamıştır.
    yayin.abone("is:" + AD, (o) => {
      if (o.ileti.includes("donduruldu")) butunluk.kilitle("deneme");
    });
    await onayla(akis, METIN.metin, false, sha);
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([]);
    expect(isOku(k, AD)).toMatchObject({ asama: "uretim", durum: "hata" });
  });

  it("kapı ihlali kaydı bulunamasa da kilit kararı verilir (disk yazımı başarısız olsa bile)", async () => {
    const baskaIs = path.join(ac(AD2), "is.json");
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN }, { cikti: METIN, dosyalar: { [baskaIs]: "{}" } }] });
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    engel.f = (r) => r.durum === "hata";
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(true);
  });
});

describe("üretim onaylı metni yeniden doğrular (inceleme 2)", () => {
  it("surdur uretim: sha yoksa Reddedildi; dondurulmuş metin değişmişse iş hata+kurcalandi, sunucu kilitlenmez, üretim çağrılmaz", async () => {
    const { akis } = await metinOnayinda();
    await onayla(akis, METIN.metin, false, taslakSha(akis));
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD]);

    kaydiDegistir(AD, (o) => ({ ...o, durum: "hata", hata: { adim: null, ileti: "x" }, onayli_metin_sha: null }));
    expect(() => akis.surdur(AD)).toThrow(Reddedildi);

    const sha = (await import("node:crypto")).createHash("sha256").update(METIN.metin + "\n").digest("hex");
    kaydiDegistir(AD, (o) => ({ ...o, onayli_metin_sha: sha }));
    fs.rmSync(path.join(ac(AD), "metin.txt"), { force: true });
    fs.writeFileSync(path.join(ac(AD), "metin.txt"), "sonradan değiştirildi\n");
    fs.rmSync(path.join(ac(AD), "onay", "metin.txt"));
    akis.surdur(AD, { ucretli_onay: true, metin_sha256: isOku(k, AD)!.onayli_metin_sha! });
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(isOku(k, AD)?.hata?.ileti).toContain("kapı ihlali");
    expect(butunluk.kilitli).toBe(false);
    expect(uretimCagrilari).toEqual([AD]);
  });

  it("onay koşusu çalışırken taslak değişmişse dondurulmaz: metin_onayi/bekliyor, geri_donus_nedeni", async () => {
    const { akis } = await metinOnayinda();
    const sha = taslakSha(akis);
    let serbest!: () => void;
    const tutan = new Promise<void>((c) => (serbest = c));
    const bitti = sira.ekle("is:baska", () => tutan); // kapısız tutucu: taslak serbestçe değiştirilebilir
    await beklePencere(() => sira.calisan() === "is:baska");
    await akis.metniOnayla(AD, METIN.metin, false, sha);
    fs.writeFileSync(path.join(ac(AD), "taslak", "metin.json"), JSON.stringify({ ...METIN, metin: "başka taslak" }));
    serbest();
    await bitti;
    await sira.bosalt();
    const kayit = akis.oku(AD);
    expect(kayit).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", geri_donus_nedeni: "taslak değişti", onayli_metin_sha: null });
    expect(fs.existsSync(path.join(ac(AD), "metin.txt"))).toBe(false);
    expect(uretimCagrilari).toEqual([]);
  });

  it("asama: uretim yazımı başarısız olursa bellek kaydı uretim kalmaz; metniOnayla yeniden çalışır", async () => {
    const { akis } = await metinOnayinda();
    engel.f = (r) => r.asama === "uretim";
    const ilk = await dene(() => akis.metniOnayla(AD, METIN.metin, false, taslakSha(akis)));
    expect(ilk instanceof Error ? "hata" : (ilk as { asama: string }).asama).not.toBe("uretim");
    expect(akis.oku(AD)?.asama).toBe("metin_onayi");
    expect(uretimCagrilari).toEqual([]);
    engel.f = null;
    const kayit = await onayla(akis, METIN.metin, false, taslakSha(akis));
    expect(kayit.asama).toBe("uretim");
    await sira.bosalt();
    expect(uretimCagrilari).toEqual([AD]);
  });
});

describe("ihlal yolu son bileşeni izlenmeden çözülür (inceleme 3)", () => {
  async function ikiIs(ajanOnce: (asama: string) => void): Promise<IsAkisi> {
    // B hazırlanır (ilk metin ajanı), sonra A'nın metin ajanı B'nin is.json'ını sembolik bağla değiştirir.
    let ikinci = false;
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN }, { cikti: METIN }] }, undefined, (asama) => {
      if (asama === "metin" && ikinci) ajanOnce(asama);
    });
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    ikinci = true;
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    return akis;
  }

  it("başka işin is.json'ı bu işin içine sembolik bağ olursa sunucu yine kilitlenir", async () => {
    await ikiIs(() => {
      const hedef = path.join(ac(AD2), "is.json");
      fs.rmSync(hedef);
      fs.symlinkSync(path.join(ac(AD), "kaynaklar.json"), hedef);
    });
    expect(butunluk.kilitli).toBe(true);
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", kurcalandi: true });
  });

  it("ihlal yolunda sembolik bağ döngüsü: sunucu kilitlenir, iş hata olur", async () => {
    await ikiIs(() => {
      const hedef = path.join(ac(AD2), "is.json");
      fs.rmSync(hedef);
      fs.symlinkSync("is.json", hedef);
    });
    expect(butunluk.kilitli).toBe(true);
    expect(isOku(k, AD)).toMatchObject({ durum: "hata", kurcalandi: true });
  });

  it("onayla çağrısı sürerken kilitlenirse topla çağrılmaz", async () => {
    const asil = calistirici;
    motor = new Motor(k, async (c, a, sn) => {
      const r = await asil(c, a, sn);
      if (a[0] === "onayla") butunluk.kilitle("deneme");
      return r;
    }, { HOME: "/h" });
    const { akis } = kur();
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    expect(sayim("onayla")).toBe(1);
    expect(sayim("topla")).toBe(0);
    expect(isOku(k, AD)?.hata?.ileti).toContain("sunucu kilitli");
  });
});

describe("iş dizininin kendisi kurcalanırsa (inceleme 4)", () => {
  async function dizinDegistir(degistir: () => void): Promise<IsAkisi> {
    let ikinci = false;
    const { akis } = kur({ ...AJAN_METIN, metin: [{ cikti: METIN }, { cikti: METIN }] }, undefined, (asama) => {
      if (asama === "metin" && ikinci) degistir();
    });
    await akis.konuSec(KESIF, ADAY2);
    await sira.bosalt();
    ikinci = true;
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    return akis;
  }

  it("iş dizini '..' bağına çevrilir ve başka işin is.json'ı değişir: sunucu kilitlenir", async () => {
    await dizinDegistir(() => {
      fs.appendFileSync(path.join(ac(AD2), "is.json"), " ");
      fs.rmSync(ac(AD), { recursive: true, force: true });
      fs.symlinkSync("..", ac(AD));
    });
    expect(butunluk.kilitli).toBe(true);
  });

  it("iş dizini kendi kendine bağ döngüsü olur: sunucu kilitlenir, iş hata olur", async () => {
    const akis = await dizinDegistir(() => {
      fs.rmSync(ac(AD), { recursive: true, force: true });
      fs.symlinkSync(AD, ac(AD));
    });
    expect(butunluk.kilitli).toBe(true);
    expect(akis.oku(AD)).toMatchObject({ durum: "hata", kurcalandi: true });
  });

  it("iş dizini düz dosyayla değiştirilir: sunucu kilitlenir", async () => {
    await dizinDegistir(() => {
      fs.rmSync(ac(AD), { recursive: true, force: true });
      fs.writeFileSync(ac(AD), "x");
    });
    expect(butunluk.kilitli).toBe(true);
  });

  it("üst dizin değiştirilip isler kökü başka ağaca taşınırsa (kök sabitlenmiştir) sunucu kilitlenir", async () => {
    const t = path.dirname(k.isler);
    const eski = t + "-eski";
    let degistirildi = false;
    const { akis } = kur(AJAN_METIN, undefined, (asama) => {
      if (asama !== "metin_duzelt") return;
      degistirildi = true;
      // Ortak üst dizin kenara alınır; yerine, bu işin kendi dizininde kurulmuş bir ağaca bağ konur. Yeni
      // ağaçta yalnız bu iş vardır: tüm ihlal yolları "iş dizini içinde" çözülür, yalnız kök taşınmıştır.
      fs.renameSync(t, eski);
      const sahte = path.join(eski, "isler", AD, "sahte");
      fs.mkdirSync(path.join(sahte, "isler", AD), { recursive: true });
      fs.writeFileSync(path.join(sahte, "isler", AD, "x"), "x");
      fs.symlinkSync(sahte, t);
    });
    await akis.konuSec(KESIF, ADAY);
    await sira.bosalt();
    for (const d of [k.kuyruk, k.kesif, k.inceleme, k.depo]) fs.rmSync(d, { recursive: true, force: true }); // yalnız isler/ kalır
    akis.metniDuzelt(AD, "not");
    await sira.bosalt();
    expect(degistirildi).toBe(true);
    expect(butunluk.kilitli).toBe(true);
    expect(akis.oku(AD)).toMatchObject({ durum: "hata", kurcalandi: true });
    fs.rmSync(eski, { recursive: true, force: true });
  });
});
