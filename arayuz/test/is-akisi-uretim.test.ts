import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Butunluk } from "../src/butunluk.js";
import { cekimleriKur, metniDondur } from "../src/dondur.js";
import { isOku, isYaz, olayEkle, olaylariOku, taslakYaz, yaridaKalanlariIsaretle } from "../src/durum.js";
import { Cakisma, KapiIhlali } from "../src/hatalar.js";
import { AjanCiktiHatasi, AjanGirisHatasi, AjanOturumYokHatasi, AjanSinirHatasi, AltyapiHatasi, DiskDolu, Kilitli } from "../src/hatalar.js";
import { IsAkisi } from "../src/is-akisi.js";
import { IsSilme } from "../src/is-silme.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { SahteAjan, senaryoyuYukle, type SahteAdim, type Senaryo } from "./yardimci/sahte-ajan.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { ADIMLAR, type AdimSuresi, type IsKaydi, type Olay } from "../src/tipler.js";
import { Todolar } from "../src/todolar.js";
import type { Kokler } from "../src/yollar.js";
import { fifoYap, fifoYazicisi, MKFIFO_VAR } from "./yardimci/fifo.js";
import { sahteUretimIsi } from "./yardimci/sentetik.js";
import type { ChildProcess } from "node:child_process";

const KAYITLAR = path.join(path.dirname(fileURLToPath(import.meta.url)), "kayitlar");
const AD = "rdr2-the-ghost-train";
const ADAY = "red-dead-redemption-2--the-ghost-train";
const OYUN = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
const METIN = {
  goruntu_yetersiz: null,
  metin: "There's a ghost train in RDR2, and it only shows up at night. Nobody knows why it is there.",
  iddialar: [{ iddia: "Tren geceleri görünür", kaynak: "A", zaman: 1.5, durum: "kanit" as const }],
  kanca_varyantlari: ["Bir.", "İki.", "Üç."],
};

const KURGU = senaryoyuYukle(KAYITLAR).kurgu as SahteAdim;
const KURGU_CIKTISI = (KURGU.cikti ?? {}) as Record<string, unknown>;
const TASLAK_KURGU = JSON.stringify(KURGU_CIKTISI.kurgu, null, 1) + "\n";
const TASLAK_PAKET = JSON.stringify(KURGU_CIKTISI.paket, null, 1) + "\n";

let tmp: string;
let k: Kokler;
let argvler: string[][];
let kontrolSonuclari: number[];
let onceKancasi: Record<string, (arg: string[], s: Parameters<Calistirici>[2]) => void | Promise<void>>;
let sesiBekle: boolean;
let sira: Sira;
let yayin: OlayYayini;
let butunluk: Butunluk;
let motor: Motor;
let ajanOnce: ((asama: string) => void) | undefined;
let ajanSonra: ((asama: string) => void) | undefined;
let oturumYok: Set<string> | undefined;
let okunurKaydi: { asama: string; okunur: string[] }[] = [];
let sesBasladi: (() => void) | undefined;
/** Anlatım süresi ölçümü (varsayılan 6 sn); testler değiştirir. */
let sureHook: (yol: string) => number;
let diskHook: () => number;
/** Verilirse o aşamada ajan yerine bu hata fırlatılır (gerçek ajanın hata sınıfları). */
let ajanHatasiFirlat: ((asama: string) => Error | undefined) | undefined;
/** Sıradaki kontrol çağrılarının raporları (kod 1 iken yazılır); boşsa varsayılan düz rapor. */
let kontrolRaporlari: string[];
/** Kontrol çıkış 0 ile döner ama rapor yazmaz. */
let raporsuzKontrol: boolean;
/** Bu komut iptal sinyalini bekler (durdur testi). */
let bekleyenKomut: string | null;
/** IsAkisi saati (varsayılan sabit); süre testleri ilerleyen saat verir. */
let saatHook: () => Date;
let anlatimWav: Buffer | string;
let motorKokleri: Array<{ komut: string; isler: string }>;

const sayim = (komut: string): number => argvler.filter((a) => a[0] === komut).length;
const is = (): string => path.join(k.isler, AD);
const yaz = (yol: string, icerik: string | Buffer): void => {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.rmSync(yol, { force: true });
  fs.writeFileSync(yol, icerik);
};

function iptalHatasi(): Error {
  const e = new Error("iptal");
  e.name = "AbortError";
  return e;
}

// Motorun altındaki sahte süreç: motorun dosya yan etkilerini taklit eder, argv'yi kaydeder.
const calistirici: Calistirici = async (_komut, arg, s) => {
  argvler.push(arg);
  const isler = s.env.MOTOR_ISLER!;
  motorKokleri.push({ komut: arg[0]!, isler });
  await onceKancasi[arg[0]!]?.(arg, s);
  if (bekleyenKomut !== null && arg[0] === bekleyenKomut) {
    sesBasladi?.();
    await new Promise<void>((_coz, red) => {
      if (s.sinyal?.aborted) return red(iptalHatasi());
      s.sinyal?.addEventListener("abort", () => red(iptalHatasi()), { once: true });
      setTimeout(() => red(new Error(`sahte ${arg[0]}: iptal gelmedi`)), 30_000).unref();
    });
  }
  const ad = arg[1]!;
  const dizin = path.join(isler, ad);
  switch (arg[0]) {
    case "seslendir":
      if (sesiBekle) {
        sesBasladi?.();
        await new Promise<void>((_coz, red) => {
          if (s.sinyal?.aborted) return red(iptalHatasi());
          s.sinyal?.addEventListener("abort", () => red(iptalHatasi()), { once: true });
          setTimeout(() => red(new Error("sahte seslendir: iptal gelmedi")), 30_000).unref();
        });
      }
      yaz(path.join(dizin, "ses", "anlatim", "ham.mp3"), "mp3");
      yaz(path.join(dizin, "ses", "anlatim", "ham.json"), "{}");
      return { kod: 0, out: "", err: "" };
    case "sik":
      yaz(path.join(dizin, "ses", "anlatim.wav"), anlatimWav);
      return { kod: 0, out: "", err: "" };
    case "zaman":
      yaz(path.join(dizin, "zaman", "anlatim.json"), "{}");
      return { kod: 0, out: "", err: "" };
    case "muzik-gecici":
      yaz(path.join(dizin, "ses", "muzik.wav"), "wav");
      yaz(path.join(dizin, "ses", "muzik.json"), "{}");
      return { kod: 0, out: "", err: "" };
    case "muzik":
      if (arg[1] === "liste") {
        const oge = { kimlik: "m-abcdefghij", ad: "Parça", sanatci: "A", tur: "muzik", sure_sn: 20,
          lisans: { tur: "CC0", kaynak: "örnek", not: "" }, bpm: null, kullanim: 0, eklendi: "2026-11-25T18:00:00Z" };
        return { kod: 0, out: JSON.stringify({ gelen_dizin: "/gelen", ogeler: [oge], gelen: [] }), err: "" };
      }
      if (arg[1] === "sfx-kopyala") {
        yaz(path.join(isler, arg[2]!, "ses", "sfx", `${arg[3]}.wav`), "wav");
        return { kod: 0, out: "", err: "" };
      }
      if (arg[1] !== "sec") throw new Error(`beklenmeyen müzik alt komutu: ${arg[1]}`);
      yaz(path.join(isler, arg[2]!, "ses", "muzik.wav"), "wav");
      yaz(path.join(isler, arg[2]!, "ses", "muzik.json"), JSON.stringify({ gecici: arg[3] === "gecici", kimlik: arg[3] }));
      return { kod: 0, out: "", err: "" };
    case "kur":
      yaz(path.join(dizin, "cikti", `${ad}.mp4`), "mp4");
      return { kod: 0, out: "", err: "" };
    case "kontrol": {
      const kod = kontrolSonuclari.shift() ?? 0;
      if (kod === 1) yaz(path.join(dizin, "KONTROL.md"), kontrolRaporlari.shift() ?? `# Kontrol ${argvler.length}\n- kural kırıldı\n`);
      if (kod === 0 && !raporsuzKontrol) yaz(path.join(dizin, "KONTROL.md"), "# Kontrol\ngeçti\n");
      return { kod, out: "", err: kod === 2 ? "kontrol çöktü" : "" };
    }
    case "paket": {
      const paket = path.join(k.inceleme, ad);
      yaz(path.join(paket, "paket.json"), "{}");
      return { kod: 0, out: `${path.relative(k.depo, paket)}\n`, err: "" };
    }
    default:
      return { kod: 2, out: "", err: `beklenmeyen komut: ${arg[0]}` };
  }
};

const kurguAdimi = (taslakKurgu = TASLAK_KURGU, taslakPaket = TASLAK_PAKET, cikti: Record<string, unknown> = KURGU_CIKTISI): SahteAdim => ({
  cikti: { ...cikti, kurgu: JSON.parse(taslakKurgu), paket: JSON.parse(taslakPaket) },
});

const BAK_TEMIZ: SahteAdim = { cikti: { sorun: null, emin_olunmayan_kareler: [] } };
const BAK_SORUNLU: SahteAdim = { cikti: { sorun: { neden: "kanca karesi karanlık" }, emin_olunmayan_kareler: [{ zaman: 1.5, neden: "kare karanlık" }] } };

const ILK_SENARYO = (duzelt: SahteAdim[] = []): Senaryo => ({ kurgu: [kurguAdimi(), kurguAdimi()], kurgu_duzelt: duzelt });

let boyutOlcuHook: (yol: string) => { w: number; h: number; sure?: number | null } = () => ({ w: 1920, h: 1080, sure: 60 });

type Kurulum = { akis: IsAkisi; ajan: SahteAjan };

function kur(
  senaryo: Senaryo = ILK_SENARYO([kurguAdimi(), kurguAdimi()]),
  marka?: () => import("../src/marka.js").MarkaDurumu,
  hazirlik?: string,
): Kurulum {
  const ajan = new SahteAjan({ kurgu_bak: BAK_TEMIZ, ...senaryo });
  const sarmal = {
    calistir: async (i: Parameters<SahteAjan["calistir"]>[0]) => {
      okunurKaydi.push({ asama: i.asama, okunur: i.okunur });
      ajanOnce?.(i.asama);
      const firlat = ajanHatasiFirlat?.(i.asama);
      if (firlat !== undefined) throw firlat;
      if (i.oturum !== null && oturumYok?.has(i.oturum)) throw new AjanOturumYokHatasi();
      const sonuc = await ajan.calistir(i);
      ajanSonra?.(i.asama);
      return sonuc;
    },
  };
  const akis = new IsAkisi({
    k,
    motor,
    ajan: sarmal as never,
    butunluk,
    sira,
    rezervasyon: new Rezervasyon(),
    yayin,
    diskBosGb: () => diskHook(),
    ...(hazirlik === undefined ? {} : { onKosu: { kok: hazirlik, motor: (kok: Kokler) => new Motor(kok, calistirici, { HOME: "/h" }) } }),
    saat: () => saatHook(),
    kesifOku: () => null,
    sureOlcer: (y) => sureHook(y),
    boyutOlcer: (y) => boyutOlcuHook(y),
    marka,
  });
  return { akis, ajan };
}

function kayitHazirla(ek: Partial<IsKaydi> = {}): IsKaydi {
  const adimlar = Object.fromEntries(ADIMLAR.map((a) => [a, ["onay", "topla", "metin"].includes(a) ? "bitti" : "bekliyor"])) as IsKaydi["adimlar"];
  const sha = metniDondur(k, AD, METIN.metin, METIN.iddialar);
  taslakYaz(k, AD, "metin.json", JSON.stringify(METIN, null, 1) + "\n");
  const kayit: IsKaydi = {
    aday: ADAY,
    oyun: OYUN,
    tur: "gizem",
    baslik: "The Ghost Train",
    kesif: "k-abcdefghij",
    asama: "uretim",
    durum: "durduruldu",
    adimlar,
    onayli_metin_sha: sha,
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
    kurcalandi: false,
    ...ek,
  };
  isYaz(k, AD, kayit);
  return kayit;
}

function ucretliSurdur(akis: IsAkisi): IsKaydi {
  return akis.surdur(AD, { ucretli_onay: true, metin_sha256: isOku(k, AD)!.onayli_metin_sha! });
}

async function kos(akis: IsAkisi): Promise<IsKaydi> {
  const akisKaydi = isOku(k, AD)!;
  if (akisKaydi.adimlar.seslendir === "bitti") akis.surdur(AD);
  else ucretliSurdur(akis);
  await sira.bosalt();
  return isOku(k, AD)!;
}

const satirlar = (): Record<string, unknown>[] =>
  fs.existsSync(k.islenen)
    ? fs
        .readFileSync(k.islenen, "utf8")
        .split("\n")
        .filter((s) => s.trim() !== "")
        .map((s) => JSON.parse(s) as Record<string, unknown>)
    : [];

beforeEach(() => {
  vi.stubEnv("ARAYUZ_TEST", "1");
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "is-uretim-")));
  k = sahteUretimIsi(tmp, AD).koklar;
  for (const d of [k.kuyruk, k.inceleme, k.kesif, path.join(k.depo, "bin")]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(k.depo, "bin", "kontrol.py"), "# kontrol\n");
  argvler = [];
  motorKokleri = [];
  kontrolSonuclari = [];
  onceKancasi = {};
  sesiBekle = false;
  ajanOnce = undefined;
  okunurKaydi = [];
  ajanSonra = undefined;
  oturumYok = undefined;
  sesBasladi = undefined;
  saatHook = () => new Date(2026, 0, 2, 3, 4, 5);
  sureHook = () => 6;
  boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 60 });
  diskHook = () => 50;
  ajanHatasiFirlat = undefined;
  kontrolRaporlari = [];
  raporsuzKontrol = false;
  bekleyenKomut = null;
  anlatimWav = "wav";
  sira = new Sira();
  yayin = new OlayYayini(() => saatHook().getTime());
  butunluk = new Butunluk(k);
  motor = new Motor(k, calistirici, { HOME: "/h" });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe.skipIf(process.platform !== "darwin")("üretimin ön koşusu", () => {
  it.each(["metin onaysız", "onaylı metin değişti", "ücretli ses kapısı", "son bakış kapısı", "asıl kayıt değişti", "taşıma geri alındı"])("%s: yalnız doğrulanmış motor adımları çalışır", async (kip) => {
    const hazirlik = `${k.depo}-hazirlik`;
    sira = new Sira({ onKosuAcik: () => true });
    const { akis, ajan } = kur(undefined, undefined, hazirlik);
    const kayit = kayitHazirla(kip === "metin onaysız" ? { onayli_metin_sha: null } : {});
    if (kip === "onaylı metin değişti") yaz(path.join(is(), "onay", "metin.txt"), "değişti");
    const renderHazir = ["son bakış kapısı", "asıl kayıt değişti", "taşıma geri alındı"].includes(kip);
    if (renderHazir) {
      const sha = cekimleriKur(k, AD, kayit, JSON.parse(TASLAK_KURGU), () => 6, boyutOlcuHook);
      const adimlar = { ...kayit.adimlar, seslendir: "bitti", sik: "bitti", zaman: "bitti", muzik: "bitti", kurgu: "bitti" } as const;
      isYaz(k, AD, { ...kayit, adimlar, cekimler_sha: sha });
    }
    const ozgun = fs.readFileSync(path.join(is(), "is.json"));
    if (renderHazir) olayEkle(k, AD, { tur: "durum", ileti: "önceki koşu" });
    let zaman = Date.UTC(2026, 11, 2);
    saatHook = () => new Date(zaman);
    const kontrolSuresi = 125;
    onceKancasi.kontrol = () => { zaman += kontrolSuresi; };
    let geriAlinanKayit: Buffer | undefined;
    let geriAlinanRaporVar: boolean | undefined;
    let ikiRenameArasi: { asilVar: boolean; durdur: unknown; sil: Promise<unknown> } | undefined;
    let ajanGirdi!: () => void;
    const ajanBasladi = new Promise<void>((coz) => { ajanGirdi = coz; });
    let devam!: () => void;
    const engel = new Promise<void>((coz) => { devam = coz; });
    const ilk = sira.ekle("is:baska", async () => {
      try {
        await butunluk.korumali([], async () => {
          void sira.ajanda(true);
          ajanGirdi();
          await engel;
        });
      } finally {
        if (kip === "asıl kayıt değişti") {
          const yol = path.join(is(), "is.json");
          const { mtime, atime } = fs.statSync(yol);
          // Geçerli JSON, aynı dosya boyutu ve mtime. İçerik özeti değişti.
          fs.writeFileSync(yol, ozgun.toString().replace("The Ghost Train", "The Ghost Drift"));
          fs.utimesSync(yol, atime, mtime);
        }
        await sira.ajanda(false);
      }
    });
    try {
      await Promise.race([ajanBasladi, ilk]);
      expect(sira.calisanlar()).toEqual([{ etiket: "is:baska", serit: "ajan" }]);
      if (kip === "metin onaysız") {
        expect(() => akis.surdur(AD)).toThrow("onaylı metin yok");
        expect(sira.onKosuDurumu(`is:${AD}`)).toBeNull();
      } else {
        ucretliSurdur(akis);
        const onKosu = sira.ajanda(false);
        expect(onKosu).toBeDefined();
        await onKosu;
        expect(sira.onKosuDurumu(`is:${AD}`)).toBe("sirada");
      }
      const adimlar = renderHazir ? ["kur", "kontrol"] : [];
      expect(motorKokleri.map(({ komut }) => komut)).toEqual(adimlar);
      expect(motorKokleri.every(({ isler }) => path.relative(hazirlik, isler).endsWith("/isler"))).toBe(true);
      expect(ajan.cagrilar).toHaveLength(0);
      expect(fs.readFileSync(path.join(is(), "is.json"))).toEqual(ozgun);
      expect(olaylariOku(k, AD).map(({ ileti }) => ileti)).toEqual(renderHazir ? ["önceki koşu"] : []);
      let onKosuKontrolu: AdimSuresi | undefined;
      if (renderHazir) {
        const kopya = { ...k, isler: motorKokleri[0]!.isler };
        expect(isOku(kopya, AD)?.adimlar).toMatchObject({ kur: "bitti", kontrol: "suruyor", paket: "bekliyor" });
        expect(fs.existsSync(path.join(kopya.isler, AD, "KONTROL.md"))).toBe(true);
        onKosuKontrolu = isOku(kopya, AD)?.adim_sureleri?.find(({ adim }) => adim === "kontrol");
      }
      if (kip === "taşıma geri alındı") {
        const silme = new IsSilme({
          k, is: akis, sira, kilitli: () => butunluk.kilitli,
          todolar: new Todolar(k.isler, sira, () => false),
          dislama: () => ({ yollar: new Set(), kayit: () => null }),
        });
        const rename = fs.renameSync;
        vi.spyOn(fs, "renameSync").mockImplementation((kaynak, hedef) => {
          if (String(hedef) === is() && String(kaynak).startsWith(hazirlik)) {
            let durdur: unknown;
            try {
              akis.durdur(AD);
            } catch (h) {
              durdur = h;
            }
            ikiRenameArasi = { asilVar: fs.existsSync(is()), durdur, sil: silme.isSil(AD, AD).catch((h: unknown) => h) };
            throw Object.assign(new Error("sahte rename hatası"), { code: "EIO" });
          }
          rename(kaynak, hedef);
          if (String(hedef) === is() && path.basename(String(kaynak)).startsWith(".tasinan-")) {
            geriAlinanKayit = fs.readFileSync(path.join(is(), "is.json"));
            geriAlinanRaporVar = fs.existsSync(path.join(is(), "KONTROL.md"));
          }
        });
      }
      zaman += 60_000;
      devam();
      await sira.bosalt();
      expect(butunluk.kilitli).toBe(false);
      if (kip === "onaylı metin değişti") expect(motorKokleri).toEqual([]);
      if (kip === "ücretli ses kapısı") {
        expect(sayim("seslendir")).toBe(1);
        expect(motorKokleri[0]).toEqual({ komut: "seslendir", isler: k.isler });
      }
      if (renderHazir) {
        const kez = kip === "son bakış kapısı" ? 1 : 2;
        expect(sayim("kur")).toBe(kez);
        expect(sayim("kontrol")).toBe(kez);
        if (kip === "taşıma geri alındı") {
          expect(ikiRenameArasi?.asilVar).toBe(false);
          expect(ikiRenameArasi?.durdur).toMatchObject({ durum: 409, kod: "sirada" });
          expect(await ikiRenameArasi?.sil).toMatchObject({ durum: 409, kod: "sirada" });
          expect(geriAlinanKayit).toEqual(ozgun);
          expect(geriAlinanRaporVar).toBe(false);
        }
        expect(ajan.cagrilar.map(({ asama }) => asama)).toEqual(["kurgu_bak"]);
        expect(isOku(k, AD)?.adim_sureleri?.filter(({ adim }) => adim === "kur" || adim === "kontrol")).toEqual([
          expect.objectContaining({ adim: "kur", sonuc: "bitti" }),
          expect.objectContaining({ adim: "kontrol", sonuc: "bitti", sure_ms: kontrolSuresi }),
        ]);
        if (kip === "son bakış kapısı") {
          expect(onKosuKontrolu).toMatchObject({ sure_ms: kontrolSuresi });
          expect(isOku(k, AD)?.adim_sureleri?.find(({ adim }) => adim === "kontrol")).toMatchObject({
            baslangic: onKosuKontrolu!.baslangic, bitis: onKosuKontrolu!.bitis,
          });
        }
        const gunluk = olaylariOku(k, AD);
        expect(gunluk[0]?.ileti).toBe("önceki koşu");
        expect(gunluk.filter(({ ileti }) => ileti === "önceki koşu")).toHaveLength(1);
        expect(gunluk.map(({ sira }) => sira)).toEqual(gunluk.map((_, i) => i + 1));
        expect(fs.readFileSync(path.join(is(), "KONTROL.md"), "utf8")).toContain("geçti");
        expect(fs.readdirSync(k.isler).filter((ad) => ad.startsWith(".tasi"))).toEqual([]);
        expect(fs.readdirSync(hazirlik)).toEqual([]);
      }
    } finally {
      devam();
      await Promise.all([ilk, sira.bosalt()]);
      fs.rmSync(hazirlik, { recursive: true, force: true });
    }
  });
});

describe("üretim: kurgu kalıpları ve kaynak analizi", () => {
  const ayarYolu = fileURLToPath(new URL("../../ayar.json", import.meta.url));

  it("az kullanılan kalıbı seçer, kayda yazar ve düzeltmede ve tükenme sonrası aynı kalıbı verir", async () => {
    fs.copyFileSync(ayarYolu, path.join(k.depo, "ayar.json"));
    const kayit = kayitHazirla();
    isYaz(k, "onceki-1", { ...kayit, kalip: { acilis: "soguk-acilis", ritim: "hizli", kart: "kanit-karti" } });
    isYaz(k, "onceki-2", { ...kayit, kalip: { acilis: "yakinlasma", ritim: "hizli", kart: "kanit-karti" } });
    yaz(path.join(k.isler, "okunamayan", "is.json"), "{");
    kontrolSonuclari = [1, 1, 1];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    const secim = { acilis: "soru-karti", ritim: "dengeli", kart: "isaretli" };
    expect(ajan.cagrilar[0]?.girdi).toMatchObject({
      kalip: {
        acilis: { kimlik: secim.acilis, ad: expect.any(String), talimat: expect.any(String) },
        ritim: { kimlik: secim.ritim },
        kart: { kimlik: secim.kart },
      },
    });
    expect(son).toMatchObject({ kalip: secim, tukendi: true });
    const { kalip } = ajan.cagrilar[0]!.girdi as { kalip: unknown };
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu_duzelt")).toHaveLength(2);
    for (const cagri of ajan.cagrilar.filter((c) => c.asama === "kurgu_duzelt")) expect(cagri.girdi).toMatchObject({ kalip });
    isYaz(k, "onceki-3", { ...kayit, kalip: secim });
    const yeniden = await kos(akis);
    expect(yeniden).toMatchObject({ durum: "bitti", kalip: secim });
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu")[1]?.girdi).toMatchObject({ kalip });
  });

  it("27 üçlünün her birini yeniden kullanmadan önce bir kez seçer", () => {
    const katalog = JSON.parse(fs.readFileSync(ayarYolu, "utf8")).kurgu.kaliplar;
    const kayit = kayitHazirla();
    const { akis } = kur();
    const ilk = { acilis: "soguk-acilis", ritim: "hizli", kart: "kanit-karti" };
    const secimler = new Set<string>();
    for (let siraNo = 0; siraNo < 28; siraNo++) {
      const kalip = akis["kalipSec"](AD, katalog);
      if (siraNo === 0 || siraNo === 27) expect(kalip).toEqual(ilk);
      if (siraNo === 1) expect(kalip).toEqual({ acilis: "yakinlasma", ritim: "dengeli", kart: "isaretli" });
      if (siraNo === 3) expect(kalip).toEqual({ acilis: "soguk-acilis", ritim: "hizli", kart: "isaretli" });
      secimler.add(JSON.stringify(kalip));
      isYaz(k, `onceki-${siraNo}`, { ...kayit, kalip });
    }
    expect(secimler.size).toBe(27);
  });

  it.each([{}, { kaliplar: { acilis: [] } }])("kalıp kataloğu yoksa veya bozuksa alanı yazmaz, sonraki koşuda yeniden dener (%j)", async (kurgu) => {
    yaz(path.join(k.depo, "ayar.json"), JSON.stringify({ kurgu }));
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1];
    const { akis, ajan } = kur();
    expect(await kos(akis)).toMatchObject({ tukendi: true });
    expect(isOku(k, AD)).not.toHaveProperty("kalip");
    expect(ajan.cagrilar[0]?.girdi).not.toHaveProperty("kalip");
    fs.copyFileSync(ayarYolu, path.join(k.depo, "ayar.json"));
    expect(await kos(akis)).toMatchObject({ durum: "bitti", kalip: { acilis: "soguk-acilis", ritim: "hizli", kart: "kanit-karti" } });
    expect(ajan.cagrilar.filter((cagri) => cagri.asama === "kurgu")[1]?.girdi).toHaveProperty("kalip");
  });

  it("katalog geçici olarak okunamazsa kayıtlı kalıp korunur", async () => {
    const kalip = { acilis: "soru-karti", ritim: "dengeli", kart: "isaretli" };
    kayitHazirla({ kalip });
    const { akis, ajan } = kur();
    expect(await kos(akis)).toMatchObject({ durum: "bitti", kalip });
    expect(ajan.cagrilar[0]?.girdi).not.toHaveProperty("kalip");
  });

  it("yeniden metin onayına dönülse de ilk kalıp korunur", async () => {
    fs.copyFileSync(ayarYolu, path.join(k.depo, "ayar.json"));
    const kayit = kayitHazirla();
    const metinDegismeli = { cikti: { ...KURGU_CIKTISI, metin_degismeli: { neden: "Kancayı kısalt" }, kurgu: {}, paket: {} } };
    const { akis, ajan } = kur({ kurgu: [metinDegismeli, kurguAdimi()], metin_denetle: { cikti: { dayanaksiz: [] } } });
    const ilk = await kos(akis);
    const secim = { acilis: "soguk-acilis", ritim: "hizli", kart: "kanit-karti" };
    expect(ilk).toMatchObject({ asama: "metin_onayi", kalip: secim });
    isYaz(k, "onceki-1", { ...kayit, kalip: secim });
    const taslak = akis.taslakOku(AD)!;
    await akis.metniOnayla(AD, taslak.cikti.metin, true, taslak.sha);
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "bitti", kalip: secim });
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu")[1]?.girdi).toMatchObject({
      kalip: { acilis: { kimlik: secim.acilis }, ritim: { kimlik: secim.ritim }, kart: { kimlik: secim.kart } },
    });
  });

  it("geçerli kaynak analizini kurguya ve ön kapı uyarısına bağlar, bozuk JSON'u atlar", async () => {
    kayitHazirla();
    const analiz = { kotu: [{ tur: "siyah", bas: 0.5, son: 1 }], katman: [], kadraj: [] };
    yaz(path.join(is(), "kare", "AAAAAAAAAAA_analiz.json"), JSON.stringify({ surum: 1, kaynak: { w: 1920, h: 1080, sure: 60 }, ornek_hz: 2, ...analiz }));
    yaz(path.join(is(), "kare", "BBBBBBBBBBB_analiz.json"), "{");
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar[0]?.girdi).toMatchObject({ kaynaklar: { A: { analiz } } });
    expect(ajan.cagrilar[0]?.girdi).not.toHaveProperty("kaynaklar.B.analiz");
    expect(son).toMatchObject({ durum: "bitti", kare_uyarilari: [{ zaman: 0, neden: expect.stringMatching(/^ön kapı: .*siyah/) }] });
  });

  it("kurgu girdisinde ham süre farkı 0,5 sn'yi aşan analizi atlar", async () => {
    kayitHazirla();
    const analiz = { kotu: [{ tur: "donuk", bas: 0.5, son: 1 }], katman: [], kadraj: [] };
    for (const id of ["AAAAAAAAAAA", "BBBBBBBBBBB"]) {
      yaz(path.join(is(), "kare", `${id}_analiz.json`), JSON.stringify({ surum: 1, kaynak: { w: 1920, h: 1080, sure: 60 }, ...analiz }));
    }
    boyutOlcuHook = (yol) => ({ w: 1920, h: 1080, sure: yol.endsWith("A.mp4") ? 60.501 : 60.5 });
    const { akis, ajan } = kur();
    expect(await kos(akis)).toMatchObject({ durum: "bitti" });
    expect(ajan.cagrilar[0]?.girdi).toMatchObject({ kaynaklar: { A: { olculen_sure: 60.5 }, B: { olculen_sure: 60.5, analiz } } });
    expect(ajan.cagrilar[0]?.girdi).not.toHaveProperty("kaynaklar.A.analiz");
  });
});

describe("üretim: mutlu yol ve adım sırası", () => {
  it.each([["sinema", "sinema"], [null, "temiz"]])("iş stili %s, marka açılışı ve seçilen müzik uygulanır", async (stil, sonuc) => {
    fs.copyFileSync(new URL("../../ayar.json", import.meta.url), path.join(k.depo, "ayar.json"));
    kayitHazirla({ stil, muzik_secim: { kimlik: "m-abcdefghij", db: -14, ofset: 3 } });
    const kurgu = JSON.parse(TASLAK_KURGU);
    kurgu.ayar.muzik = { db: -28, ofset: 1 };
    sureHook = (yol) => yol.endsWith("muzik.wav") ? 20 : 6;
    const { akis, ajan } = kur({ kurgu: kurguAdimi(JSON.stringify(kurgu)) },
      () => ({ stil: "temiz", vurgu: "#aB01f0", acilis: "soru-karti", not: "", sfx: { kimlik: null, db: -18 } }));
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kalip: { acilis: "soru-karti" } });
    expect(ajan.cagrilar[0]?.girdi).toMatchObject({ kalip: { acilis: { kimlik: "soru-karti" } } });
    expect(argvler.find((arg) => arg[0] === "muzik" && arg[1] === "sec")).toEqual(["muzik", "sec", AD, "m-abcdefghij", "--uzerine-yaz"]);
    expect(JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8")).ayar).toMatchObject({
      stil_hazir: sonuc, stil: { renkler: { vurgu: [171, 1, 240] } }, muzik: { dosya: "ses/muzik.wav", db: -14, ofset: 3 },
    });
  });

  it("müzik bittiyse yan koşu seçimi geçici yatağa döndürür ve işin durumunu korur", async () => {
    const kayit = kayitHazirla();
    kayitHazirla({ adimlar: { ...kayit.adimlar, seslendir: "bitti", sik: "bitti", zaman: "bitti", muzik: "bitti" } });
    const { akis } = kur();
    expect(await akis.muzikAyarla(AD, { kimlik: null })).toMatchObject({ asama: "uretim", durum: "durduruldu" });
    await sira.bosalt();
    expect(argvler).toEqual([["muzik", "sec", AD, "gecici", "--uzerine-yaz"]]);
    expect(isOku(k, AD)).toMatchObject({ asama: "uretim", durum: "durduruldu", adimlar: { muzik: "bitti", kur: "bekliyor" } });
  });

  it("render sürerken kabul edilen müziği uygular ve kontrol öncesi tabloyu yeni seviyelerle render eder", async () => {
    kayitHazirla();
    sureHook = (yol) => yol.endsWith("muzik.wav") ? 20 : 6;
    const { akis } = kur();
    let ilkTablo: { ayar: { muzik: unknown }; cekimler: unknown; kaynaklar: unknown } | undefined;
    onceKancasi.kur = async () => {
      if (ilkTablo !== undefined) return;
      ilkTablo = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8"));
      await akis.muzikAyarla(AD, { kimlik: "m-abcdefghij", db: -18, ofset: 2 });
    };
    const son = await kos(akis);
    expect(son.durum).toBe("bitti");
    expect(argvler.map((a) => a[0] === "muzik" ? a.slice(0, 2).join(" ") : a[0])).toEqual([
      "seslendir", "sik", "zaman", "muzik-gecici", "kur", "muzik liste", "muzik sec", "kur", "kontrol", "paket",
    ]);
    expect(JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8"))).toEqual({
      ...ilkTablo, ayar: { ...ilkTablo?.ayar, muzik: { dosya: "ses/muzik.wav", db: -18, ofset: 2 } },
    });
  });

  it("donmuş tabloda yeniden seçimde belirtilmeyen seviyeyi ajan değerine döndürür", async () => {
    kayitHazirla({ muzik_secim: { kimlik: "m-abcdefghij", db: -14, ofset: 3 } });
    const kurgu = JSON.parse(TASLAK_KURGU);
    kurgu.ayar.muzik = { db: -28, ofset: 1 };
    sureHook = (yol) => yol.endsWith("muzik.wav") ? 20 : 6;
    const { akis } = kur({ kurgu: kurguAdimi(JSON.stringify(kurgu)) });
    onceKancasi.kur = () => { throw new Error("render durdu"); };
    expect(await kos(akis)).toMatchObject({ durum: "hata", adimlar: { kurgu: "bitti", kur: "hata" } });
    expect(await akis.muzikAyarla(AD, { kimlik: null, db: -18 })).toMatchObject({ durum: "hata" });
    await sira.bosalt();
    expect(JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8")).ayar.muzik).toEqual({
      dosya: "ses/muzik.wav", db: -18, ofset: 1,
    });
  });

  it("müzik tablosu yazıldıktan sonra kayıt tamamlanmadan kesilen işi sürdürür", async () => {
    kayitHazirla();
    sureHook = (yol) => yol.endsWith("muzik.wav") ? 20 : 6;
    const { akis } = kur();
    onceKancasi.kur = () => { throw new Error("render durdu"); };
    const onceki = await kos(akis);
    await akis.muzikAyarla(AD, { kimlik: "m-abcdefghij", db: -18 });
    await sira.bosalt();
    const sonraki = isOku(k, AD)!;
    expect(sonraki.cekimler_sha).not.toBe(onceki.cekimler_sha);
    isYaz(k, AD, {
      ...sonraki, durum: "yarida", cekimler_sha: onceki.cekimler_sha,
      adimlar: { ...sonraki.adimlar, muzik: "bekliyor" },
      ...{ muzik_tablo: { taban: { }, bekleyen_sha: sonraki.cekimler_sha } },
    });
    delete onceKancasi.kur;
    expect(await kos(akis)).toMatchObject({ durum: "bitti", cekimler_sha: sonraki.cekimler_sha });
  });

  it("seçilen parça artık yoksa ücretli seslendirmeyi başlatmaz", async () => {
    kayitHazirla({ muzik_secim: { kimlik: "m-0000000000" } });
    const { akis } = kur();
    expect(await kos(akis)).toMatchObject({ durum: "hata", hata: { adim: "seslendir" } });
    expect(argvler).toEqual([["muzik", "liste"]]);
  });

  it("yalnız müzik dosyası değiştiğinde eski önizlemeyi güncel saymaz", async () => {
    kayitHazirla();
    const { akis } = kur();
    onceKancasi.kur = () => { throw new Error("render durdu"); };
    const onceki = await kos(akis);
    yaz(path.join(is(), "cikti", `${AD}-taslak.mp4`), "mp4");
    yaz(path.join(is(), "ara", "taslak.json"), JSON.stringify({
      durum: "hazir", cekimler_sha: onceki.cekimler_sha, uretim: "2026-01-01T00:00:00Z", sure_ms: 10,
      genislik: 540, yukseklik: 960, hata: null,
    }));
    expect(akis.taslakDurumu(AD).durum).toBe("hazir");
    await akis.muzikAyarla(AD, { kimlik: "m-abcdefghij" });
    await sira.bosalt();
    expect(isOku(k, AD)?.cekimler_sha).toBe(onceki.cekimler_sha);
    expect(akis.taslakDurumu(AD).durum).toBe("eski");
  });

  it.each([
    [undefined, "m-abcdefghij", -24],
    [{ kimlik: "m-jihgfedcba" }, "m-jihgfedcba", -18],
    [{ kimlik: null }, null, null],
  ] as const)("üretimde etkin SFX seçimi %j", async (sfx_secim, kimlik, db) => {
    kayitHazirla(sfx_secim === undefined ? {} : { sfx_secim });
    const { akis } = kur(undefined, () => ({ stil: null, vurgu: null, acilis: null, not: "", sfx: { kimlik: "m-abcdefghij", db: -24 } }));
    expect((await kos(akis)).durum).toBe("bitti");
    const tablo = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8"));
    if (kimlik === null) {
      expect(argvler).not.toContainEqual(["muzik", "sfx-kopyala", AD, expect.anything()]);
      expect(tablo).not.toHaveProperty("sfx");
    } else {
      expect(argvler.slice(3, 5)).toEqual([["muzik-gecici", AD], ["muzik", "sfx-kopyala", AD, kimlik]]);
      const sinirlar = tablo.cekimler.slice(1).map((c: { bas: number }) => c.bas);
      expect(sinirlar.length).toBeGreaterThan(0);
      expect(tablo.sfx).toEqual(sinirlar.map((t: number) => ({ t, dosya: `ses/sfx/${kimlik}.wav`, db, kirp_sure_sn: 0.6, fade_cikis_sn: 0.1 })));
    }
  });

  it("kurgu sırasında değişen marka efektini tablo donmadan kopyalar", async () => {
    kayitHazirla();
    let kimlik = "m-abcdefghij";
    ajanOnce = (asama) => { if (asama === "kurgu") kimlik = "m-jihgfedcba"; };
    const { akis } = kur(undefined, () => ({ stil: null, vurgu: null, acilis: null, not: "", sfx: { kimlik, db: -24 } }));
    expect((await kos(akis)).durum).toBe("bitti");
    expect(argvler.filter((a) => a[1] === "sfx-kopyala")).toEqual([
      ["muzik", "sfx-kopyala", AD, "m-abcdefghij"], ["muzik", "sfx-kopyala", AD, "m-jihgfedcba"],
    ]);
    const tablo = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8"));
    expect(tablo.sfx).toEqual(tablo.cekimler.slice(1).map((c: { bas: number }) => ({ t: c.bas, db: -24, dosya: "ses/sfx/m-jihgfedcba.wav", kirp_sure_sn: 0.6, fade_cikis_sn: 0.1 })));
  });

  it("ilk kesimden başlayarak 1,5 sn aralıklı en fazla 24 kısa SFX yerleştirir", () => {
    const kimlik = "m-abcdefghij";
    const kayit = kayitHazirla({ sfx_secim: { kimlik } });
    const dosya = `ses/sfx/${kimlik}.wav`;
    yaz(path.join(is(), dosya), "efekt");
    const cekimler = Array.from({ length: 60 }, (_, i) => ({
      bas: i * 0.75, son: (i + 1) * 0.75, kaynak: i % 2 === 0 ? "A" : "B", kt: i * 0.75,
    }));
    cekimleriKur(k, AD, kayit, { ayar: { konu: "GHOST TRAIN" }, cekimler }, () => 45, () => ({ w: 1280, h: 720, sure: 6 }));
    const { sfx } = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8"));
    expect(sfx).toEqual(Array.from({ length: 24 }, (_, i) => ({
      t: 0.75 + i * 1.5, dosya, db: -18, kirp_sure_sn: 0.6, fade_cikis_sn: 0.1,
    })));
  });

  it("tam yol: motor adımları sırayla, sunucu taslağı yazar, paket + islenen + temizlik", async () => {
    kayitHazirla();
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(argvler.map((a) => a[0])).toEqual(["seslendir", "sik", "zaman", "muzik-gecici", "kur", "kontrol", "paket"]);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
    expect(fs.readFileSync(path.join(is(), "taslak", "kurgu.json"), "utf8")).toBe(JSON.stringify(KURGU_CIKTISI.kurgu, null, 1) + "\n");
    expect(fs.readFileSync(path.join(is(), "taslak", "paket.json"), "utf8")).toBe(JSON.stringify(KURGU_CIKTISI.paket, null, 1) + "\n");
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", hata: null, paket: path.join(k.inceleme, AD), kontrol_turu: 0 });
    expect(son.cekimler_sha).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.values(son.adimlar).every((d) => d === "bitti")).toBe(true);
    expect(fs.existsSync(path.join(is(), "kaynak"))).toBe(true); // temizlik
    expect(satirlar()).toEqual([
      { video_idler: ["AAAAAAAAAAA", "BBBBBBBBBBB"], anahtar: ["the", "ghost", "train"], oyun: OYUN.ad, aday: ADAY, durum: "inceleme" },
    ]);
    expect(butunluk.kilitli).toBe(false);
  });

  it("kurgu ajanının girdisi onaylı metni ve kaynakları taşır; kare uyarıları sınırlanır ve temizlenir", async () => {
    kayitHazirla();
    const kareler = Array.from({ length: 25 }, (_, i) => ({ zaman: i, neden: `neden ${i}‮\n${"x".repeat(400)}` }));
    const { akis, ajan } = kur({ ...ILK_SENARYO(), kurgu_bak: { cikti: { sorun: null, emin_olunmayan_kareler: kareler } } });
    const son = await kos(akis);
    expect(ajan.cagrilar[0]!.girdi).toMatchObject({ oyun: OYUN, metin: METIN.metin + "\n", kaynaklar: { A: expect.any(Object), B: expect.any(Object) } });
    expect(son.kare_uyarilari).toHaveLength(20);
    for (const u of son.kare_uyarilari) {
      expect(u.neden.length).toBeLessThanOrEqual(200);
      expect(u.neden).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    }
  });
});

describe("üretim: ajan güvenilmezdir", () => {
  it("kurgu ajanı metin.txt'yi değiştirirse: hata + kurcalandi; kur/kontrol/paket 0", async () => {
    kayitHazirla();
    ajanOnce = () => fs.chmodSync(path.join(is(), "metin.txt"), 0o644);
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { ...kurguAdimi().dosyalar, "metin.txt": "başka metin\n" } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("kapı ihlali");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
    expect(satirlar()).toEqual([]);
  });

  it("kurgu ajanı depodaki kontrol.py'yi değiştirirse: hata ve sunucu kilitlenir; surdur Kilitli, motor çağrısı 0", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { ...kurguAdimi().dosyalar, [path.join(k.depo, "bin", "kontrol.py")]: "sinsi\n" } } });
    const son = await kos(akis);
    expect(son.durum).toBe("hata");
    expect(butunluk.kilitli).toBe(true);
    const onceki = argvler.length;
    expect(() => akis.surdur(AD)).toThrow(Kilitli);
    await sira.bosalt();
    expect(isOku(k, AD)?.durum).toBe("hata");
    expect(argvler.length).toBe(onceki);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("taslaktaki tehlikeli alanlar render'a girmez: kur'dan önceki cekimler.json'da yoklar", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({
      ayar: { konu: "GHOST TRAIN", stil: "x", cikti: "/tmp/x.mp4", oyun: { ad: "Kötü", takma_adlar: ["There"] }, kaynak_ses_db: 12 },
      cikti: "/tmp/y.mp4",
      stil: { font: "x" },
      cekimler: (JSON.parse(TASLAK_KURGU) as { cekimler: unknown[] }).cekimler,
    });
    let gorulen: { ayar: Record<string, unknown>; cekimler: unknown[] } | null = null;
    onceKancasi.kur = () => {
      gorulen = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8")) as typeof gorulen;
    };
    const { akis } = kur({ kurgu: kurguAdimi(kotu) });
    await kos(akis);
    expect(sayim("kur")).toBe(1);
    expect(gorulen!.ayar.stil).toBeUndefined();
    expect(gorulen!.ayar.cikti).toBe(`cikti/${AD}.mp4`);
    expect(gorulen!.ayar.kaynak_ses_db).toBeNull();
    expect(gorulen!.ayar.oyun).toEqual(OYUN); // iş kaydındaki oyun; taslaktaki "Kötü" değil
    expect(JSON.stringify(gorulen)).not.toContain("There");
    expect(JSON.stringify(gorulen)).not.toContain("/tmp/");
  });

  it("kurgu ile kur arasında cekimler.json değişirse: hata, kur çağrılmaz", async () => {
    kayitHazirla();
    const bayrak = { yapildi: false };
    yayin.abone("is:" + AD, (o) => {
      if (o.ileti === "kur başlıyor" && !bayrak.yapildi) {
        bayrak.yapildi = true;
        const yol = path.join(is(), "cekimler.json");
        fs.chmodSync(yol, 0o644);
        fs.appendFileSync(yol, " ");
      }
    });
    const { akis } = kur();
    const son = await kos(akis);
    expect(bayrak.yapildi).toBe(true);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.adimlar.kur).toBe("hata");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("kurgu ajanı çalışırken kilit kapanırsa kendisinden sonra hiçbir şey çalışmaz", async () => {
    kayitHazirla();
    ajanOnce = () => butunluk.kilitle("deneme");
    const { akis } = kur();
    const son = await kos(akis);
    expect(son.durum).toBe("hata");
    expect(son.hata?.ileti).toContain("sunucu kilitli");
    expect(fs.existsSync(path.join(is(), "cekimler.json"))).toBe(false);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
    expect(satirlar()).toEqual([]);
  });
});

describe("üretim: reddedilen taslak ve kontrol turları", () => {
  it("okunur_akistan_gelir", async () => {
    const kontrolYolu = path.join(is(), "kontrol");
    const kontrolluMu = (asama: string): boolean[] => okunurKaydi.filter((o) => o.asama === asama).map((o) => o.okunur.includes(kontrolYolu));
    // ilk kurgu kontrol içermez; kontrol düşünce kurgu_duzelt içerir; kurgu_bak her zaman içerir
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    await kos(kur().akis);
    expect(okunurKaydi.map((o) => o.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect([kontrolluMu("kurgu"), kontrolluMu("kurgu_duzelt"), kontrolluMu("kurgu_bak")]).toEqual([[false], [true], [true]]);
    expect(okunurKaydi[0]!.okunur).toContain(path.join(is(), "taslak"));
    // taslak reddinden açılan kurgu_duzelt kontrol içermez
    okunurKaydi = [];
    kayitHazirla();
    kontrolSonuclari = [];
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    await kos(kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() }).akis);
    expect(okunurKaydi.map((o) => o.asama).slice(0, 2)).toEqual(["kurgu", "kurgu_duzelt"]);
    expect(kontrolluMu("kurgu_duzelt")).toEqual([false]);
  });

  it("bilinmeyen çekim anahtarı: kurgu_duzelt girdisinde anahtar adı var, tur sayılır", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "A", kt: 0, ffmpeg_filtre: "x" }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ rapor: null, red: expect.stringContaining("ffmpeg_filtre") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 0 });
  });

  it("kanıt kartı: kaynak boyutunu aşan bölge gerçek boyutla reddedilir, düzeltilen kart cekimler.json'a girer", async () => {
    kayitHazirla();
    const kartli = (x1: number) =>
      JSON.stringify({
        ayar: (JSON.parse(TASLAK_KURGU) as { ayar: unknown }).ayar,
        cekimler: (JSON.parse(TASLAK_KURGU) as { cekimler: Record<string, unknown>[] }).cekimler.map((c, i) =>
          i === 0 ? { ...c, hiz: 0.02, vurus: 0, altyazi: false, kart: { x0: 1500, y0: 40, x1, y1: 160 } } : c,
        ),
      });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kartli(2000)), kurgu_duzelt: kurguAdimi(kartli(1900)) });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ red: expect.stringContaining("1920×1080") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti" });
    const tablo = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8")) as { cekimler: Record<string, unknown>[] };
    expect(tablo.cekimler[0]).toMatchObject({ hiz: 0.02, vurus: 0, altyazi: false, kart: { x0: 1500, y0: 40, x1: 1900, y1: 160 } });
  });

  it("kurgu girdisi: kaynaklar gerçek boyut ve süreyle gelir; ölçülemeyen kaynak null (tur yanmaz)", async () => {
    kayitHazirla();
    boyutOlcuHook = (yol) => {
      if (yol.endsWith("B.mp4")) throw new Error("ölçülemedi");
      return { w: 1280, h: 720, sure: 12.345 };
    };
    try {
      const { akis, ajan } = kur();
      await kos(akis);
      const kaynaklar = (ajan.cagrilar[0]!.girdi as { kaynaklar: Record<string, { boyut: unknown; olculen_sure: unknown }> }).kaynaklar;
      expect(kaynaklar.A).toMatchObject({ boyut: { w: 1280, h: 720 }, olculen_sure: 12.35 });
      expect(kaynaklar.B).toMatchObject({ boyut: null, olculen_sure: null });
    } finally {
      boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 60 });
    }
  });

  it("kaynak ölçümü altyapı hatasıyla düşerse kurgu ajanı HİÇ çalışmaz: iş hata olur, sürdür yineler", async () => {
    kayitHazirla();
    boyutOlcuHook = () => {
      throw new AltyapiHatasi("kaynak boyutu ölçülemedi (ffprobe): A.mp4");
    };
    try {
      const { akis, ajan } = kur();
      const son = await kos(akis);
      expect(ajan.cagrilar.map((c) => c.asama)).toEqual([]); // ajan ölçüm girdisi hazırlanamadan çalıştırılmaz (tur ve bütçe yanmaz)
      expect(son).toMatchObject({ durum: "hata", kontrol_turu: 0 });
      expect(son.tukendi ?? false).toBe(false);
      expect(son.son_red ?? null).toBeNull();
      expect(son.hata?.ileti).toContain("ölçülemedi");
      boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 60 });
      akis.surdur(AD);
      await sira.bosalt();
      expect(isOku(k, AD)).toMatchObject({ asama: "bitti", durum: "bitti" });
    } finally {
      boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 60 });
    }
  });

  it("üç ardışık reddedilen taslak: kurgu adımı hata, render yok", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [kurguAdimi(kotu), kurguAdimi(kotu)] });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt"]);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kurgu" } });
    expect(son.adimlar.kurgu).toBe("hata");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("kontrol hep düşerse: kurgu_duzelt tam 2, 3 kontrol, hata, paket 0, islenen yok", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ rapor: expect.stringContaining("# Kontrol"), red: null });
    expect(sayim("kontrol")).toBe(3);
    expect(sayim("kur")).toBe(3);
    expect(sayim("paket")).toBe(0);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kontrol", ileti: "kontrol geçmedi (3 tur)" }, paket: null, kontrol_turu: 2 });
    expect(satirlar()).toEqual([]);
    expect(fs.existsSync(path.join(is(), "kaynak"))).toBe(true); // temizlik yapılmadı
  });

  it("kontrol ikinci turda geçer: paket 1, islenen'de bir satır, temizlik, asama bitti", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([2, 2, 1]);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 1, paket: path.join(k.inceleme, AD) });
    expect(satirlar()).toHaveLength(1);
    expect(fs.existsSync(path.join(is(), "kaynak"))).toBe(true);
  });

  it("kontrol çökerse (eski raporlu çıkış 1): hata, kurgu_duzelt çağrılmaz, paket 0", async () => {
    kayitHazirla();
    fs.writeFileSync(path.join(is(), "KONTROL.md"), "# eski rapor\n");
    // Çıkış 1 ama yeni rapor yazılmadı: eski rapor kenara alındığı için MotorHatasi olmalı.
    const eski = calistirici;
    motor = new Motor(
      k,
      async (komut, arg, s) => {
        if (arg[0] === "kontrol") {
          argvler.push(arg);
          return { kod: 1, out: "", err: "" };
        }
        return eski(komut, arg, s);
      },
      { HOME: "/h" },
    );
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]);
    expect(sayim("paket")).toBe(0);
    expect(satirlar()).toEqual([]);
  });

  it("kontrol metin_degismeli derse: metin onayına döner, sha'lar null, seslendir bekliyor; yeni onaya kadar ses yok; onayla yeniden bir kez seslendirir", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    const degismeli = { ...KURGU_CIKTISI, metin_degismeli: { neden: "Anlatım görüntüde olmayan bir şeyi söylüyor.‮" + "y".repeat(400) } };
    const { akis, ajan } = kur({
      kurgu: [kurguAdimi(), kurguAdimi()],
      kurgu_duzelt: kurguAdimi(TASLAK_KURGU, TASLAK_PAKET, degismeli),
      metin_denetle: { cikti: { dayanaksiz: [] } },
    });
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null, cekimler_sha: null, hata: null });
    expect(geri.geri_donus_nedeni!.length).toBeLessThanOrEqual(300);
    expect(geri.geri_donus_nedeni).toMatch(/^Anlatım görüntüde/);
    expect(geri.geri_donus_nedeni).not.toMatch(/\p{Cf}/u);
    expect(geri.adimlar).toMatchObject({ onay: "bitti", topla: "bitti", metin: "bitti", seslendir: "bekliyor", kur: "bekliyor", kontrol: "bekliyor", paket: "bekliyor" });
    expect(sayim("seslendir")).toBe(1);
    expect(sayim("paket")).toBe(0);
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(1); // yeni onaya kadar artmaz

    // İnsan metni yeniden onaylar: yeniden dondurulur, seslendir bir kez daha, bu sefer kontrol geçer.
    const sha = akis.taslakOku(AD)!.sha;
    await akis.metniOnayla(AD, METIN.metin, false, sha);
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(2);
    // Metne dönüş sonrası onay taslakla aynı metin olsa da denetlenir (insan metni "ajan metni" sayılmaz).
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "metin_denetle", "kurgu", "kurgu_bak"]);
    expect(isOku(k, AD)).toMatchObject({ asama: "bitti", durum: "bitti", geri_donus_nedeni: null, kontrol_turu: 0 });
    expect(sayim("paket")).toBe(1);
    expect(satirlar()).toHaveLength(1);
  });
});

describe("üretim: ön kapı reddi ayrı bütçe", () => {
  const reddedilen = kurguAdimi(JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] }));

  it("kardeş örtüşmesini kurgu düzeltmesine iletir ve düzeltilen tabloyu render eder", async () => {
    const ilk = `${AD}-ilk`;
    const kayit = kayitHazirla();
    const kaynaklar = fs.readFileSync(path.join(is(), "kaynaklar.json"), "utf8");
    const dizin = path.join(k.isler, ilk);
    yaz(path.join(dizin, "kaynaklar.json"), kaynaklar);
    const tablo = { ayar: { konu: "GHOST TRAIN" }, cekimler: [
      { bas: 0, son: 1.5, kaynak: "A", kt: 0 },
      { bas: 1.5, son: 3, kaynak: "B", kt: 0.5 },
      { bas: 3, son: 4.5, kaynak: "A", kt: 2.4 },
      { bas: 4.5, son: 6, kaynak: "B", kt: 20 },
    ] };
    const cekimler_sha = cekimleriKur(k, ilk, kayit, tablo, () => 6, boyutOlcuHook);
    isYaz(k, ilk, { ...kayit, kardes: { grup: ilk, sira: 1 }, cekimler_sha });
    isYaz(k, AD, { ...kayit, kardes: { grup: ilk, sira: 2 } });
    const duzeltme = JSON.parse(TASLAK_KURGU) as typeof tablo;
    for (const cekim of duzeltme.cekimler) cekim.kt += 30;
    const { akis, ajan } = kur({ kurgu: kurguAdimi(), kurgu_duzelt: kurguAdimi(JSON.stringify(duzeltme)) });

    expect(await kos(akis)).toMatchObject({ durum: "bitti", son_red: null, kontrol_turu: 0, on_kapi_turu: 0 });
    expect(ajan.cagrilar.filter((cagri) => cagri.asama === "kurgu_duzelt").map((cagri) => cagri.girdi)).toMatchObject([
      { rapor: null, red: `kaynak aralığı ${ilk} ile %60 örtüşüyor (sınır %50): aynı görüntüyü tekrar kullanma, başka kaynak ya da başka anlar seç` },
    ]);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([1, 1, 1]);
  });

  it("iki ret sonrası kabul edilen taslak kontrol turu harcamadan tamamlanır", async () => {
    kayitHazirla();
    const { akis, ajan } = kur({ kurgu: reddedilen, kurgu_duzelt: [reddedilen, kurguAdimi()] });
    const son = await kos(akis);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 0, on_kapi_turu: 0 });
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu_duzelt")).toHaveLength(2);
    expect([sayim("kontrol"), sayim("paket")]).toEqual([1, 1]);
  });

  it("üç ret ön kapı bütçesini tüketir ve paket çıkmaz", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: reddedilen, kurgu_duzelt: reddedilen });
    const son = await kos(akis);
    expect(son).toMatchObject({
      durum: "hata",
      adimlar: { kurgu: "hata" },
      tukendi: true,
      hata: { adim: "kurgu", ileti: expect.stringMatching(/^kurgu taslağı kabul edilmedi \(3 tur\)/) },
      kontrol_turu: 0,
      paket: null,
    });
    expect([sayim("kontrol"), sayim("paket")]).toEqual([0, 0]);
    expect(fs.existsSync(path.join(k.inceleme, AD))).toBe(false);
  });

  it("iki ön kapı reddinden sonra kontrol üçüncü denemede geçebilir", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 0];
    const { akis, ajan } = kur({
      kurgu: reddedilen,
      kurgu_duzelt: [reddedilen, kurguAdimi(), kurguAdimi(), kurguAdimi()],
    });
    const son = await kos(akis);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 2, on_kapi_turu: 0 });
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu_duzelt").map((c) => c.girdi)).toMatchObject([
      { rapor: null, red: expect.any(String) },
      { rapor: null, red: expect.any(String) },
      { rapor: expect.stringContaining("# Kontrol"), red: null },
      { rapor: expect.stringContaining("# Kontrol"), red: null },
    ]);
    expect([sayim("kontrol"), sayim("paket")]).toEqual([3, 1]);
  });

  it("ön kapı bütçesi tükenince sürdür iki sayacı da sıfırlar", async () => {
    kayitHazirla({ kontrol_turu: 1 });
    const { akis } = kur({ kurgu: [reddedilen, kurguAdimi()], kurgu_duzelt: [reddedilen, reddedilen] });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ tukendi: true, kontrol_turu: 1, on_kapi_turu: 2 });

    const sirada = akis.surdur(AD);
    await sira.bosalt();
    expect(sirada).toMatchObject({ durum: "sirada", tukendi: false, kontrol_turu: 0, on_kapi_turu: 0 });
    expect(isOku(k, AD)).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 0, on_kapi_turu: 0 });
  });
});

describe("üretim: son bakış (kurgu_bak)", () => {
  it("kaynak sonunu aşan çekim kabul edilir ve ön kapı uyarısı son bakışta korunur", async () => {
    kayitHazirla();
    const taslak = JSON.parse(TASLAK_KURGU) as { cekimler: { kt: number }[] };
    taslak.cekimler[0]!.kt = 9; // A: 9 + 1,5 sn, ölçülen 10 sn'yi aşar.
    boyutOlcuHook = (yol) => ({ w: 1920, h: 1080, sure: yol.endsWith("A.mp4") ? 10 : 60 });
    const kareler = Array.from({ length: 25 }, (_, i) => ({ zaman: i / 5, neden: `geçiş uyarısı ${i}` }));
    const { akis } = kur({
      kurgu: kurguAdimi(JSON.stringify(taslak)),
      kurgu_bak: { cikti: { sorun: null, emin_olunmayan_kareler: kareler } },
    });
    const son = await kos(akis);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 0, on_kapi_turu: 0 });
    expect(son.kare_uyarilari).toContainEqual({ zaman: 0, neden: expect.stringMatching(/^ön kapı: .*kaynağı aşıyor/) });
    expect(son.kare_uyarilari).toContainEqual(kareler[0]);
    expect(son.kare_uyarilari).toHaveLength(20);
  });

  it("bakis_temiz_paket", async () => {
    kayitHazirla();
    const kareler = [{ zaman: 2, neden: "geçiş sert" }];
    const { akis, ajan } = kur({ ...ILK_SENARYO(), kurgu_bak: { cikti: { sorun: null, emin_olunmayan_kareler: kareler } } });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ oyun: OYUN, baslik: "The Ghost Train", metin: METIN.metin + "\n", kontrol_raporu: expect.stringContaining("# Kontrol") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kare_uyarilari: kareler, kontrol_turu: 0 });
    expect(sayim("paket")).toBe(1);
  });

  it("bakis_sorun_duzeltir", async () => {
    kayitHazirla();
    const { akis, ajan } = kur({ ...ILK_SENARYO([kurguAdimi()]), kurgu_bak: [BAK_SORUNLU, BAK_TEMIZ] });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[2]!.girdi).toEqual({ oyun: OYUN, rapor: null, red: null, bakis: "kanca karesi karanlık", kaynaklar: expect.objectContaining({ A: expect.objectContaining({ boyut: { w: 1920, h: 1080 }, olculen_sure: 60 }) }), metin: fs.readFileSync(path.join(is(), "onay", "metin.txt"), "utf8") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 1, kare_uyarilari: [] });
    expect(sayim("kur")).toBe(2);
    expect(sayim("paket")).toBe(1);
  });

  it("bakis_son_turda_paket_yine_cikar", async () => {
    kayitHazirla({ kontrol_turu: 2 });
    fs.writeFileSync(path.join(is(), "KONTROL.md"), "# onceki tur raporu\n"); // sürdürülen tur: son rapor kurgu_duzelt'e girdi olur
    const { akis, ajan } = kur({ ...ILK_SENARYO([kurguAdimi()]), kurgu_bak: BAK_SORUNLU });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu_duzelt", "kurgu_bak"]); // kurgu_duzelt: sürdürülen tur 2
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 2, paket: path.join(k.inceleme, AD) });
    expect(son.tukendi ?? false).toBe(false);
    expect(son.kare_uyarilari).toEqual([
      { zaman: 1.5, neden: "kare karanlık" },
      { zaman: 0, neden: "son bakış: kanca karesi karanlık" },
    ]);
  });

  it("bakis_metin_json_dokunursa_ihlal", async () => {
    kayitHazirla();
    const { akis } = kur({ ...ILK_SENARYO(), kurgu_bak: { ...BAK_TEMIZ, dosyalar: { "taslak/metin.json": "{}" } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(sayim("paket")).toBe(0);
  });

  it("bakis_oturumu_surdurur", async () => {
    kayitHazirla();
    const { akis, ajan } = kur();
    const son = await kos(akis);
    // Son bakış her zaman YENİ oturumla koşar (girdisi yeterli); dönen oturum kurgu_oturum'u ezmez.
    expect(ajan.cagrilar.find((c) => c.asama === "kurgu_bak")!.oturum).toBeNull();
    expect(son.kurgu_oturum).toBe("sahte-kurgu");
  });
});

describe("üretim: kurgu oturumu", () => {
  it("kurgu_yeni_oturumla_baslar: kurgu oturumsuz çağrılır; kurgu_oturum kurgununki, oturum yazarınki", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu").map((c) => c.oturum)).toEqual([null]);
    expect(son.kurgu_oturum).toBe("sahte-kurgu");
    expect(son.oturum).toBe("sahte-metin");
  });

  it("kurgu_duzelt_kurgu_oturumunu_surdurur", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => [c.asama, c.oturum])).toEqual([["kurgu", null], ["kurgu_duzelt", "sahte-kurgu"], ["kurgu_bak", null]]);
    expect(son).toMatchObject({ kurgu_oturum: "sahte-kurgu", oturum: "sahte-metin" });
  });

  it("kurgu_duzelt girdisi her turda onaylı metni (onay/metin.txt) taşır (I3)", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() });
    await kos(akis);
    const onayli = fs.readFileSync(path.join(is(), "onay", "metin.txt"), "utf8");
    expect(onayli.length).toBeGreaterThan(0);
    expect(ajan.cagrilar.find((c) => c.asama === "kurgu_duzelt")!.girdi).toMatchObject({ metin: onayli, rapor: null, red: expect.any(String) });
  });

  it("kayıtlı kurgu oturumu yoksa: alan boşalır, oturumsuz bir kez yeniden denenir (I3)", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    oturumYok = new Set(["sahte-kurgu"]); // kurgu bu kimliği üretir; kurgu_duzelt onu sürdürmek ister ama CLI'da yok
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() });
    const son = await kos(akis);
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu_duzelt").map((c) => c.oturum)).toEqual([null]);
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu_bak").map((c) => c.oturum)).toEqual([null]); // son bakış hep yeni oturum
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kurgu_oturum: "sahte-kurgu_duzelt" });
  });

  it("metne_donus_kurgu_oturumunu_sifirlar", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    kontrolSonuclari = [1, 0];
    const degismeli = { ...KURGU_CIKTISI, metin_degismeli: { neden: "Anlatım görüntüde yok." } };
    const { akis } = kur({ kurgu: [kurguAdimi(), kurguAdimi()], kurgu_duzelt: kurguAdimi(TASLAK_KURGU, TASLAK_PAKET, degismeli) });
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", kurgu_oturum: null, oturum: "sahte-metin" });
  });
});

describe("üretim: sürdürme ve durdurma", () => {
  it("surdur, bitmemiş seslendirme için güncel metne bağlı ücret onayı ister", async () => {
    const kayit = kayitHazirla({ durum: "yarida" });
    const { akis } = kur();
    expect(() => akis.surdur(AD)).toThrow(expect.objectContaining({ durum: 422, kod: "ucretli_onay_gerekli" }));
    expect(() => akis.surdur(AD, { ucretli_onay: true, metin_sha256: "0".repeat(64) }))
      .toThrow(expect.objectContaining({ durum: 409, kod: "metin_degisti" }));
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(0);
    expect(isOku(k, AD)).toEqual(kayit);
    ucretliSurdur(akis);
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(1);
  });

  it("seslendir bitmişse surdur sesi yeniden üretmez: sik'ten devam eder", async () => {
    kayitHazirla({ durum: "yarida" });
    const kayit = isOku(k, AD)!;
    isYaz(k, AD, { ...kayit, adimlar: { ...kayit.adimlar, seslendir: "bitti" } });
    const { akis } = kur();
    const son = await kos(akis);
    expect(sayim("seslendir")).toBe(0);
    expect(argvler.map((a) => a[0])[0]).toBe("sik");
    expect(son.durum).toBe("bitti");
  });

  it("kuyrukta (sirada) kalmış üretim işi yeniden başlatmada yarida olur ve surdur kabul eder", async () => {
    kayitHazirla({ durum: "sirada" });
    expect(yaridaKalanlariIsaretle(k).isler).toEqual([AD]);
    expect(isOku(k, AD)).toMatchObject({ durum: "yarida", asama: "uretim" });
    const { akis } = kur();
    const son = await kos(akis); // surdur durum: yarida kabul eder
    expect(son.durum).toBe("bitti");
    expect(sayim("seslendir")).toBe(1);
  });

  it("çökme sonrası sürdürme: seslendir bütün koşularda tam bir kez", async () => {
    kayitHazirla();
    let ilk = true;
    onceKancasi.zaman = () => {
      if (ilk) {
        ilk = false;
        throw new Error("sahte çökme");
      }
    };
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "zaman" } });
    expect(hata.adimlar).toMatchObject({ seslendir: "bitti", sik: "bitti", zaman: "hata" });
    const son = await kos(akis);
    expect(son.durum).toBe("bitti");
    expect(sayim("seslendir")).toBe(1);
    expect(sayim("sik")).toBe(1);
    expect(sayim("zaman")).toBe(2);
  });

  it("durdur: bekleyen sahte adım iptal edilir; durduruldu, adım bekliyor", async () => {
    kayitHazirla();
    sesiBekle = true;
    const basladi = new Promise<void>((c) => (sesBasladi = c));
    const { akis } = kur();
    ucretliSurdur(akis);
    await basladi;
    akis.durdur(AD);
    await sira.bosalt(); // iptal işlenmeseydi sahte adım 30 sn bekler ve test zaman aşımına uğrardı
    expect(isOku(k, AD)).toMatchObject({ durum: "durduruldu", hata: null });
    expect(isOku(k, AD)?.adimlar.seslendir).toBe("bekliyor");
    expect([sayim("sik"), sayim("kur"), sayim("paket")]).toEqual([0, 0, 0]);
  });
});

describe("üretim: kapılar ve taslak bütünlüğü (inceleme 1)", () => {
  const bozmalar: [string, (yol: string) => void][] = [
    ["cekimler.json", (d) => { const y = path.join(d, "cekimler.json"); fs.chmodSync(y, 0o644); fs.appendFileSync(y, " "); }],
    ["onay/metin.txt", (d) => { const y = path.join(d, "onay", "metin.txt"); fs.chmodSync(y, 0o644); fs.writeFileSync(y, "sinsi\n"); }],
  ];
  for (const adim of ["kontrol", "paket"]) {
    for (const [dosya, boz] of bozmalar) {
      it(`${adim} başlarken ${dosya} bozulursa: hata, paket yok`, async () => {
        kayitHazirla();
        let yapildi = false;
        yayin.abone("is:" + AD, (o) => {
          if (o.ileti === `${adim} başlıyor` && !yapildi) {
            yapildi = true;
            boz(is());
          }
        });
        const { akis } = kur();
        const son = await kos(akis);
        expect(yapildi).toBe(true);
        expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
        expect(son.adimlar[adim as "kontrol"]).toBe("hata");
        expect(sayim(adim)).toBe(0);
        expect(sayim("paket")).toBe(0);
        expect(fs.existsSync(path.join(k.inceleme, AD))).toBe(false);
        expect(satirlar()).toEqual([]);
      });
    }
  }

  it("kontrol bittikten sonra çökme, cekimler.json değişir, surdur: paket yok", async () => {
    kayitHazirla();
    let ilk = true;
    onceKancasi.paket = () => {
      if (ilk) {
        ilk = false;
        throw new Error("sahte çökme");
      }
    };
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata.adimlar).toMatchObject({ kontrol: "bitti", paket: "hata" });
    bozmalar[0]![1](is());
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(sayim("paket")).toBe(1); // yalnız çöken ilk çağrı
    expect(fs.existsSync(path.join(k.inceleme, AD))).toBe(false);
    expect(satirlar()).toEqual([]);
  });

  it("sunucu_taslagi_kosudan_sonra_yazar: kapı açıkken (ajanSonra) taslak yok; akış bitince var ve cekimler_sha dolu", async () => {
    kayitHazirla();
    const gorulen: boolean[] = [];
    ajanSonra = (asama) => {
      if (asama === "kurgu") gorulen.push(fs.existsSync(path.join(is(), "taslak", "kurgu.json")));
    };
    const { akis } = kur();
    const son = await kos(akis);
    expect(gorulen).toEqual([false]);
    expect(fs.existsSync(path.join(is(), "taslak", "kurgu.json"))).toBe(true);
    expect(son.cekimler_sha).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ajan_taslaga_yazarsa_ihlal: taslak dizini kapıda izinli değildir", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { "taslak/kurgu.json": TASLAK_KURGU } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("taslak/kurgu.json");
    expect(butunluk.kilitli).toBe(false);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("metin_degismeli_taslak_yazilmaz: iş metin onayına döner, taslak/kurgu.json ve paket.json yok", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { cikti: { ...KURGU_CIKTISI, metin_degismeli: { neden: "x" }, kurgu: {}, paket: {} } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
    expect(fs.existsSync(path.join(is(), "taslak", "kurgu.json"))).toBe(false);
    expect(fs.existsSync(path.join(is(), "taslak", "paket.json"))).toBe(false);
  });

  it("bos_taslak_reddedilir_tur_sayar: kurgu {} → çekim yok reddi, kurgu_duzelt turu", async () => {
    kayitHazirla();
    const { akis, ajan } = kur({ kurgu: { cikti: { ...KURGU_CIKTISI, kurgu: {} } }, kurgu_duzelt: [kurguAdimi()], kurgu_bak: BAK_TEMIZ });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ red: expect.stringContaining("çekim yok") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 0 });
    expect(son.paket).not.toBeNull();
  });

  it("kurgu ajanı taslak/metin.json'ı yeniden yazarsa: hata + kurcalandi", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { ...kurguAdimi().dosyalar, "taslak/metin.json": "{}" } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("taslak/metin.json");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("kurgu ajanı taslak/metin.json'ı silerse: hata + kurcalandi", async () => {
    kayitHazirla();
    ajanSonra = () => fs.rmSync(path.join(is(), "taslak", "metin.json"));
    const { akis } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("taslak/metin.json");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("3 başarısız kontrolden sonra surdur: kontrol_turu sıfırlanır, kurgu yeniden çalışır, ses yeniden üretilmez", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1];
    const { akis, ajan } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kontrol" }, kontrol_turu: 2 });
    kontrolSonuclari = [0];
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt", "kurgu", "kurgu_bak"]);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 0 });
    expect(sayim("seslendir")).toBe(1);
    expect(sayim("paket")).toBe(1);
  });

  it("3 reddedilen taslaktan sonra surdur de aynı yoldan çıkar", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis } = kur({ kurgu: [kurguAdimi(kotu), kurguAdimi()], kurgu_duzelt: [kurguAdimi(kotu), kurguAdimi(kotu)] });
    expect((await kos(akis)).hata?.adim).toBe("kurgu");
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0 });
    expect(sayim("seslendir")).toBe(1);
  });

  it("kontrol_turu yalnız kurgu_duzelt döndükten sonra artar (ajan çökerse tur harcanmaz)", async () => {
    kayitHazirla();
    kontrolSonuclari = [1];
    const { akis } = kur({ kurgu: kurguAdimi(), kurgu_duzelt: { cikti: {}, hata: "ajan çöktü" } });
    const son = await kos(akis);
    expect(son.durum).toBe("hata");
    expect(son.kontrol_turu).toBe(0);
  });

  it("reddedilen taslak sonrası ajan çökerse surdur son red nedenini kurgu_duzelt'e verir; kabul edilince temizlenir", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "A", kt: 0, ffmpeg_filtre: "x" }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }, kurguAdimi()] });
    const hata = await kos(akis);
    expect(hata.son_red).toContain("ffmpeg_filtre");
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[2]!.girdi).toMatchObject({ rapor: null, red: expect.stringContaining("ffmpeg_filtre") });
    expect(son.durum).toBe("bitti");
    expect(son.son_red ?? null).toBeNull();
  });

  it("paket bittikten sonra çökme: sürdürmede islenen'de tam bir satır (dedupe)", async () => {
    kayitHazirla();
    const { akis } = kur();
    await kos(akis);
    expect(satirlar()).toHaveLength(1);
    const kayit = isOku(k, AD)!;
    isYaz(k, AD, { ...kayit, asama: "uretim", durum: "yarida", adimlar: { ...kayit.adimlar, temizlik: "bekliyor" } });
    const son = await kos(akis);
    expect(son.durum).toBe("bitti");
    expect(satirlar()).toHaveLength(1);
  });
});

describe("üretim: taslak anlık görüntüsü ve tükenme (inceleme 2)", () => {
  const metinYolu = (): string => path.join(is(), "taslak", "metin.json");
  const degistirmeler: [string, () => void][] = [
    ["dizinle", () => { fs.rmSync(metinYolu()); fs.mkdirSync(metinYolu()); }],
    ["özdeş bayt kopyasına sembolik bağla", () => {
      const kopya = path.join(is(), "taslak", "kopya.json");
      fs.copyFileSync(metinYolu(), kopya);
      fs.rmSync(metinYolu());
      fs.symlinkSync(kopya, metinYolu());
    }],
    ["FIFO ile", () => {
      fs.rmSync(metinYolu());
      fifoYap(metinYolu());
      yazici = fifoYazicisi(metinYolu()); // bloklayarak okuyan bir gerileme en çok birkaç sn takılır
    }],
  ];
  let yazici: ChildProcess | undefined;
  for (const [ad, degistir] of degistirmeler) {
    // mkfifo yoksa FIFO durumu ATLANIR (sessizce geçmez)
    it.skipIf(ad === "FIFO ile" && !MKFIFO_VAR)(`ajan taslak/metin.json'ı ${ad} değiştirirse: hata + kurcalandi, takılmaz`, async () => {
      kayitHazirla();
      ajanSonra = degistir;
      const { akis } = kur();
      try {
        const son = await kos(akis);
        expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
        expect(son.hata?.ileti).toContain("taslak/metin.json");
        expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
      } finally {
        yazici?.kill("SIGKILL");
        yazici = undefined;
      }
    });
  }

  it("kurgu ajanı metin.json'ı değiştirip ÇÖKERSE de ihlal sayılır (ajanın hatası değil)", async () => {
    kayitHazirla();
    ajanOnce = () => fs.writeFileSync(metinYolu(), "{}");
    const { akis } = kur({ kurgu: { cikti: {}, hata: "ajan çöktü" } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("kapı ihlali");
  });

  it("son_red temizlenir (denetim/biçim karakteri yok) ve 500 karakteri aşmaz; ajana da temiz gider", async () => {
    kayitHazirla();
    const anahtar = "x\u202Eevil" + "y".repeat(800);
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "A", kt: 0, [anahtar]: 1 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }] });
    const hata = await kos(akis);
    expect(hata.son_red).toBeTruthy();
    expect(hata.son_red).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    // Ret ajana kırpılmadan (en çok 4000) gider; kısa kalan ekran/olay metni ayrıdır.
    expect(hata.son_red!.length).toBeLessThanOrEqual(4000);
    const red = (ajan.cagrilar[1]!.girdi as { red: string }).red;
    expect(red).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    expect(red.length).toBeGreaterThan(500);
    expect(red.length).toBeLessThanOrEqual(4000);
  });

  it("tur tükenince tukendi: true; surdur sıfırlar ve temizler", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1];
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ tukendi: true, hata: { adim: "kontrol", ileti: "kontrol geçmedi (3 tur)" } });
    kontrolSonuclari = [0];
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0 });
    expect(son.tukendi ?? false).toBe(false);
  });

  it("kontrol motor çökmesi (tur 2 olsa da): tükenme sayılmaz, kontrol'den normal sürer, tur sıfırlanmaz", async () => {
    kayitHazirla({ kontrol_turu: 2 });
    fs.writeFileSync(path.join(is(), "KONTROL.md"), "# onceki tur raporu\n");
    kontrolSonuclari = [2, 0];
    const { akis, ajan } = kur({ kurgu_duzelt: kurguAdimi() });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
    expect(hata.tukendi ?? false).toBe(false);
    // Rapor üretmeden çöken kontrol: render güvenilmez, kur sıfırlanır; yalnız surdur yeniden render eder (kendiliğinden döngü yok).
    expect(hata.adimlar).toMatchObject({ kurgu: "bitti", kur: "bekliyor", kontrol: "bekliyor" });
    expect(sayim("kur")).toBe(1);
    expect(sayim("kontrol")).toBe(1);
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 2 });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu_duzelt", "kurgu_bak"]); // kurgu yeniden çalışmadı
    expect(sayim("kur")).toBe(2);
  });

  it("kurgu'da reddedilme dışı hata (tur 2 olsa da): tur sıfırlanmaz", async () => {
    kayitHazirla({ kontrol_turu: 2 });
    fs.writeFileSync(path.join(is(), "KONTROL.md"), "# onceki tur raporu\n");
    const { akis, ajan } = kur({ kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }, kurguAdimi()] });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kurgu" } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 2 });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu_duzelt", "kurgu_duzelt", "kurgu_bak"]);
  });
});


// ---- iş akışı hata yolları ----

const RAPOR_BASLIK = "# KONTROL — x.mp4\n\n| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n";
const SURE_SATIRI = "| Süre <= 59 sn (telif kuralı 5: 61-180 sn Shorts Content ID'de küresel engellenir) | HAYIR | 61.2 sn |\n";
const KANCA_SATIRI = "| Kanca kuralı: ilk cümlede 'RDR2' (B kalıbı) | HAYIR | ilk cümle: \"Nobody knows.\" |\n";
const SES_SATIRI = "| Ses yüksekliği -14 LUFS ±1, tepe <= -1 dBTP | HAYIR | -15.4 LUFS, tepe -1.4 dBTP |\n";
const DIGER_SATIR = "| Hiçbir kaynak videonun çoğu değil (<= %55) | HAYIR | A %80 |\n";
const EVET_SATIRI = "| Biçim 1080x1920 30 fps | EVET | 1080x1920 |\n";
const SENTEZ = "\n## SENTEZ §6 yayın öncesi listesi\n\n| # | Soru | Cevap |\n|---|---|---|\n| 5 | 4,0 sn'den uzun durağan plan yok mu? | HAYIR (tablo) |\n";

describe("üretim: anlatım süresi ve metin kaynaklı kontrol düşüşü", () => {
  it("sik sonrası anlatım > 59 sn: kurguya (ajan, render) geçmeden metne döner; onaylı metin taslağa geri yazılır", async () => {
    kayitHazirla();
    taslakYaz(k, AD, "metin.json", JSON.stringify({ ...METIN, metin: "Ajanın ilk taslağı; insan bunu düzeltip onaylamıştı." }, null, 1) + "\n");
    sureHook = (y) => (y.endsWith("anlatim.wav") ? 61.34 : 6);
    const { akis, ajan } = kur();
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null, cekimler_sha: null, hata: null, kontrol_turu: 0 });
    expect(geri.geri_donus_nedeni).toBe("anlatım 61.3 sn; 59 sn'yi aşıyor: metni kısalt");
    expect(geri.adimlar).toMatchObject({ seslendir: "bekliyor", sik: "bekliyor", zaman: "bekliyor", kurgu: "bekliyor", kur: "bekliyor" });
    expect(ajan.cagrilar).toEqual([]); // kurgu ajanı çağrılmadı
    expect([sayim("seslendir"), sayim("sik"), sayim("zaman"), sayim("kur"), sayim("kontrol")]).toEqual([1, 1, 0, 0, 0]);
    // İnsanın onayladığı metin taslağa döner (sha değişir: beklenen); iddialar ve kancalar kalır.
    const t = akis.taslakOku(AD)!;
    expect(t.cikti.metin).toBe(METIN.metin);
    expect(t.cikti.iddialar).toEqual(METIN.iddialar);
    expect(t.cikti.kanca_varyantlari).toEqual(METIN.kanca_varyantlari);
    expect(olaylariOku(k, AD).map((o) => o.ileti)).toContain("anlatım süresi aşıldı: metin onayı bekleniyor");
  });

  it("anlatım tam 59 sn: sınır aşılmaz, normal yol", async () => {
    kayitHazirla();
    sureHook = (y) => (y.endsWith("anlatim.wav") ? 59 : 6);
    // cekimleriKur son çekimi anlatım süresine çeker; kurgu 6 sn'lik olduğu için taslak reddedilir: asıl sınanan, metne DÖNÜLMEMESİDİR.
    const { akis } = kur();
    const son = await kos(akis);
    expect(son.asama).not.toBe("metin_onayi");
    expect(sayim("zaman")).toBe(1);
  });

  it("anlatım ölçülemezse denetim atlanır (kontrol aşaması zaten ölçer)", async () => {
    kayitHazirla();
    let cagri = 0;
    sureHook = () => {
      if (cagri++ === 0) throw new AltyapiHatasi("ffprobe yok");
      return 6;
    };
    const { akis } = kur();
    const son = await kos(akis);
    expect(son.asama).not.toBe("metin_onayi");
    expect(sayim("zaman")).toBe(1);
  });

  it("kontrol YALNIZ süre maddesinden düştü: kurgu_duzelt turu harcanmadan metne döner; onaylı metin taslağa geri yazılır", async () => {
    kayitHazirla();
    taslakYaz(k, AD, "metin.json", JSON.stringify({ ...METIN, metin: "Eski taslak." }, null, 1) + "\n");
    kontrolSonuclari = [1];
    kontrolRaporlari = [RAPOR_BASLIK + EVET_SATIRI + SURE_SATIRI + SENTEZ];
    const { akis, ajan } = kur();
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null, kontrol_turu: 0, hata: null });
    expect(geri.geri_donus_nedeni).toContain("Süre <= 59 sn: 61.2 sn");
    expect(geri.geri_donus_nedeni).toContain("metni düzelt");
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]); // kurgu_duzelt yok
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([1, 1, 0]);
    expect(akis.taslakOku(AD)!.cikti.metin).toBe(METIN.metin);
  });

  it("kontrol süre + kanca maddesinden düştü: yine metne döner", async () => {
    kayitHazirla();
    kontrolSonuclari = [1];
    kontrolRaporlari = [RAPOR_BASLIK + SURE_SATIRI + KANCA_SATIRI];
    const { akis, ajan } = kur();
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]);
  });

  it("karışık düşüş (metin + başka madde) bugünkü gibi: kurgu_duzelt turu", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    kontrolRaporlari = [RAPOR_BASLIK + SURE_SATIRI + DIGER_SATIR];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(son).toMatchObject({ asama: "bitti", kontrol_turu: 1 });
  });

  it("yalnız başka madde düştü ya da düşen madde ayrıştırılamadı (tablosuz rapor): bugünkü gibi kurgu_duzelt", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    kontrolRaporlari = [RAPOR_BASLIK + DIGER_SATIR + SENTEZ];
    const { akis, ajan } = kur();
    await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
  });

  it("SENTEZ tablosundaki 'HAYIR (tablo)' madde sayılmaz: ilk tabloda düşen yoksa boş küme bugünkü davranışa düşer", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    kontrolRaporlari = [RAPOR_BASLIK + EVET_SATIRI + SENTEZ];
    const { akis, ajan } = kur();
    await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
  });
});

describe("üretim: ses yüksekliği kontrolü", () => {
  it("yalnız ses yüksekliği düşerse kurgu ajanı çağrılmaz, tur harcanmaz ve Sürdür yeniden render eder", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    kontrolRaporlari = [RAPOR_BASLIK + EVET_SATIRI + SES_SATIRI + SENTEZ];
    const { akis, ajan } = kur();
    const hata = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]);
    expect(hata).toMatchObject({
      durum: "hata",
      adimlar: { kontrol: "hata" },
      hata: { adim: "kontrol", ileti: "ses yüksekliği hedefe getirilemedi (kurgu düzeltmesi sesi değiştirmez): -15.4 LUFS, tepe -1.4 dBTP" },
      kontrol_turu: 0,
      paket: null,
    });
    expect(hata.tukendi ?? false).toBe(false);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([1, 1, 0]);

    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0 });
    expect([sayim("kur"), sayim("kontrol"), sayim("seslendir")]).toEqual([2, 2, 1]);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
  });

  it("ses yüksekliği ve başka bir madde düşerse kurgu_duzelt çağrılır", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    kontrolRaporlari = [RAPOR_BASLIK + SES_SATIRI + DIGER_SATIR + SENTEZ];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 1 });
  });
});

describe("üretim: son bakıştan önceki geçen sürüm", () => {
  const gecen = () => path.join(is(), "ara", "gecen");
  const uyari = { zaman: 0, neden: "son bakışın önerisi uygulanamadı (yeni kurgu kontrolden geçmedi); kontrolden geçen önceki sürüm paketlendi. Öneri: kanca karesi karanlık" };

  it.each([
    { madde: "görüntü", satir: DIGER_SATIR, ilkDusme: false, tur: 1 },
    { madde: "metin", satir: SURE_SATIRI, ilkDusme: false, tur: 1 },
    { madde: "ses", satir: SES_SATIRI, ilkDusme: false, tur: 1 },
    { madde: "Capri (son hak)", satir: DIGER_SATIR, ilkDusme: true, tur: 2 },
  ])("$madde düşüşünde geçen sürümün dosyalarıyla paketler", async ({ satir, ilkDusme, tur }) => {
    kayitHazirla({ muzik_secim: { kimlik: null, db: -12 } });
    kontrolSonuclari = ilkDusme ? [1, 0, 1] : [0, 1];
    kontrolRaporlari = [...(ilkDusme ? [RAPOR_BASLIK + DIGER_SATIR] : []), RAPOR_BASLIK + satir];
    const taslak = JSON.parse(TASLAK_KURGU) as { ayar: { muzik?: { db: number } }; cekimler: { kt: number }[] };
    taslak.cekimler[0]!.kt += 0.5;
    taslak.ayar.muzik = { db: -22 };
    const paket = JSON.parse(TASLAK_PAKET) as { basliklar: string[] };
    paket.basliklar[0] = "Yeni kurgu";
    const yeniKurgu = kurguAdimi(JSON.stringify(taslak), JSON.stringify(paket));
    const videoYolu = path.join("cikti", `${AD}.mp4`);
    const dosyalar = ["cekimler.json", videoYolu, "paket.json", "KONTROL.md", "kontrol/kareler.jpg", "kontrol/kare-0.2.png"];
    const baytlariOku = (dizin: string) => dosyalar.map((yol) => fs.readFileSync(path.join(dizin, yol)));
    let ilkBaytlar: Buffer[] = [];
    let ilkTaban: IsKaydi["muzik_tablo"];
    let dustuguTur: number | undefined;
    let sonBaytlar: Buffer[] = [];
    let yeniTablo: Buffer | undefined;
    let yeniTaban: IsKaydi["muzik_tablo"];
    onceKancasi.kontrol = () => {
      const siraNo = sayim("kontrol");
      yaz(path.join(is(), videoYolu), `video ${siraNo}`);
      yaz(path.join(is(), "kontrol/kareler.jpg"), `jpg ${siraNo}`);
      yaz(path.join(is(), "kontrol/kare-0.2.png"), `png ${siraNo}`);
      if (siraNo === tur + 1) {
        yaz(path.join(is(), "kontrol/yeni.jpg"), "başarısız turun karesi");
        dustuguTur = isOku(k, AD)?.kontrol_turu;
        yeniTaban = isOku(k, AD)?.muzik_tablo;
        yeniTablo = fs.readFileSync(path.join(is(), "cekimler.json"));
      }
    };
    ajanOnce = (asama) => {
      if (asama === "kurgu_bak" && ilkBaytlar.length === 0) {
        ilkTaban = isOku(k, AD)?.muzik_tablo;
        ilkBaytlar = baytlariOku(is());
      }
      if (asama === "kurgu_duzelt" && ilkBaytlar.length > 0) {
        expect(isOku(k, AD)?.gecen_surum).toMatchObject({ neden: "kanca karesi karanlık", muzik_tablo: ilkTaban });
        expect(baytlariOku(gecen())).toEqual(ilkBaytlar);
      }
    };
    onceKancasi.paket = () => {
      sonBaytlar = baytlariOku(is());
    };
    const { akis, ajan } = kur({ ...ILK_SENARYO(ilkDusme ? [kurguAdimi(), yeniKurgu] : [yeniKurgu, yeniKurgu]), kurgu_bak: [BAK_SORUNLU, BAK_TEMIZ] });

    const son = await kos(akis);

    expect(son).toMatchObject({ durum: "bitti", adimlar: { kontrol: "bitti", paket: "bitti" }, kontrol_turu: tur, gecen_surum: null, kurcalandi: false });
    expect(dustuguTur).toBe(son.kontrol_turu);
    expect(son.tukendi).toBeUndefined();
    expect(son.kare_uyarilari).toContainEqual(uyari);
    expect(sayim("kontrol")).toBe(tur + 1);
    expect(sayim("paket")).toBe(1);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", ...(ilkDusme ? ["kurgu_duzelt"] : []), "kurgu_bak", "kurgu_duzelt"]);
    expect(sonBaytlar).toEqual(ilkBaytlar);
    expect(yeniTablo).not.toEqual(ilkBaytlar[0]);
    expect(son.cekimler_sha).toBe(createHash("sha256").update(ilkBaytlar[0]!).digest("hex"));
    expect(yeniTaban).not.toEqual(ilkTaban);
    expect(son.muzik_tablo).toEqual(ilkTaban);
    expect(fs.existsSync(path.join(is(), "kontrol/yeni.jpg"))).toBe(false);
    expect(fs.existsSync(gecen())).toBe(false);
  });

  it("düzeltme geçince yedeği temizler ve ikinci bakış sorununu yeni tur açmadan paketler", async () => {
    kayitHazirla();
    let paketOncesiYedek: boolean | undefined;
    onceKancasi.paket = () => { paketOncesiYedek = fs.existsSync(gecen()); };
    const { akis, ajan } = kur({ ...ILK_SENARYO([kurguAdimi(), kurguAdimi()]), kurgu_bak: [BAK_SORUNLU, BAK_SORUNLU, BAK_TEMIZ] });

    const son = await kos(akis);

    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak", "kurgu_duzelt", "kurgu_bak"]);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 1, gecen_surum: null });
    expect(son.kare_uyarilari).toContainEqual({ zaman: 0, neden: "son bakış: kanca karesi karanlık" });
    expect(paketOncesiYedek).toBe(false);
  });

  it("geri dönüşte geçen sürümün kare ve ön kapı uyarılarını notla birlikte sınır içinde paketler", async () => {
    kayitHazirla();
    kontrolSonuclari = [0, 1];
    boyutOlcuHook = (yol) => ({ w: 1920, h: 1080, sure: yol.endsWith("A.mp4") ? 10 : 60 });
    const taslak = JSON.parse(TASLAK_KURGU) as { cekimler: { kt: number }[] };
    taslak.cekimler[0]!.kt = 9;
    const ilkKurgu = kurguAdimi(JSON.stringify(taslak));
    taslak.cekimler[0]!.kt = 9.2;
    const yeniKurgu = kurguAdimi(JSON.stringify(taslak), TASLAK_PAKET, {
      ...KURGU_CIKTISI, emin_olunmayan_kareler: [{ zaman: 2, neden: "başarısız kurgunun karesi" }],
    });
    const kareler = Array.from({ length: 25 }, (_, i) => ({ zaman: i / 5, neden: `son bakış karesi ${i}` }));
    const kapi = { zaman: 0, neden: expect.stringMatching(/^ön kapı: .*kt 9 \+ .*kaynağı aşıyor/u) };
    let basarisiz: IsKaydi | null = null;
    onceKancasi.kontrol = () => {
      if (sayim("kontrol") === 2) basarisiz = isOku(k, AD);
    };
    const { akis } = kur({
      kurgu: ilkKurgu,
      kurgu_duzelt: yeniKurgu,
      kurgu_bak: { cikti: { sorun: { neden: "kanca karesi karanlık" }, emin_olunmayan_kareler: kareler } },
    });

    const son = await kos(akis);

    expect(son.durum).toBe("bitti");
    expect(basarisiz).toMatchObject({ kare_uyarilari: [
      { zaman: 2, neden: "başarısız kurgunun karesi" },
      { zaman: 0, neden: expect.stringMatching(/^ön kapı: .*kt 9,2 \+ .*kaynağı aşıyor/u) },
    ] });
    expect(son.kare_uyarilari).toEqual([...kareler.slice(0, 18), uyari, kapi]);
    expect(basarisiz).toMatchObject({ gecen_surum: { kare_uyarilari: [...kareler.slice(0, 18), kapi] } });
  });

  it.each(["gecen_surum", "geri_aliniyor"] as const)("%s varken müzik seçimi 409 döner, kayıt ve dosyalar korunur", async (durum) => {
    kayitHazirla();
    onceKancasi.kur = () => { if (sayim("kur") === 2) throw new Error("render durdu"); };
    const { akis } = kur({ ...ILK_SENARYO([kurguAdimi()]), kurgu_bak: BAK_SORUNLU });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", adimlar: { kur: "hata" }, gecen_surum: { neden: "kanca karesi karanlık" } });
    if (durum === "geri_aliniyor") isYaz(k, AD, { ...hata, gecen_surum: null, bakis_turu: "geri_aliniyor" });
    const dosyalar = ["is.json", "cekimler.json", "ses/muzik.wav", "ses/muzik.json", "ara/gecen/cekimler.json"];
    const oku = () => dosyalar.map((yol) => fs.readFileSync(path.join(is(), yol)));
    const once = oku();

    const sonuc = await akis.muzikAyarla(AD, { kimlik: "m-abcdefghij", db: -18 }).catch((h: unknown) => h);
    await sira.bosalt();

    expect(sonuc).toBeInstanceOf(Cakisma);
    expect(sonuc).toMatchObject({
      durum: 409, message: "önceki sürüm geri konurken müzik değiştirilemez; iş bitince değiştir",
    });
    expect(sayim("muzik")).toBe(0);
    expect(oku()).toEqual(once);
  });

  it("düzeltme ajanı metne döndürürse bırakılan geçen sürümü metin onayı nedeninde gösterir", async () => {
    kayitHazirla();
    const neden = "Kancayı kısalt. " + "x".repeat(400);
    const degismeli = { ...KURGU_CIKTISI, metin_degismeli: { neden } };
    const { akis } = kur({
      ...ILK_SENARYO([kurguAdimi(TASLAK_KURGU, TASLAK_PAKET, degismeli)]), kurgu_bak: BAK_SORUNLU,
    });

    const geri = await kos(akis);

    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", gecen_surum: null });
    expect(geri.geri_donus_nedeni).toMatch(/^Kancayı kısalt\. .* \(kontrolden geçen önceki sürüm bırakıldı\)$/u);
    expect(geri.geri_donus_nedeni!.length).toBeLessThanOrEqual(300);
    expect(fs.existsSync(gecen())).toBe(false);
    expect(sayim("paket")).toBe(0);
  });

  it("geçen tablonun SHA'sı tutmazsa paketlemez ve kurcalandı yazmaz", async () => {
    kayitHazirla();
    kontrolSonuclari = [0, 1];
    onceKancasi.kontrol = () => {
      if (sayim("kontrol") === 2 && fs.existsSync(gecen())) yaz(path.join(gecen(), "cekimler.json"), "{}");
    };
    const { akis } = kur({ ...ILK_SENARYO([kurguAdimi()]), kurgu_bak: BAK_SORUNLU });

    const son = await kos(akis);

    expect(son).toMatchObject({ durum: "hata", adimlar: { kontrol: "hata" }, hata: { ileti: expect.stringMatching(/^geçen sürüm geri konamadı: /u) }, kurcalandi: false });
    expect(sayim("paket")).toBe(0);
  });

  it("düzeltme ajanı çökerse geçen sürüm kayıtta kalır ve sürdürmede geri konur", async () => {
    kayitHazirla();
    kontrolSonuclari = [0, 1];
    const { akis } = kur({ ...ILK_SENARYO([{ cikti: {}, hata: "ajan çöktü" }]), kurgu_bak: BAK_SORUNLU });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", kontrol_turu: 0, gecen_surum: { neden: "kanca karesi karanlık" } });
    expect(sayim("paket")).toBe(0);

    const son = await kos(kur({ ...ILK_SENARYO([kurguAdimi()]) }).akis);

    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 1, gecen_surum: null });
    expect(son.kare_uyarilari).toContainEqual(uyari);
    expect([sayim("seslendir"), sayim("paket")]).toEqual([1, 1]);
  });

  it("yedek kopyalanamazsa mevcut düzeltme turu yine çalışır ve kalan hakla yeni bakış düzeltmesi açılır", async () => {
    kayitHazirla();
    const kopyala = fs.copyFileSync;
    const kopya = vi.spyOn(fs, "copyFileSync").mockImplementation((kaynak, hedef, kip) => {
      if (String(hedef).startsWith(gecen() + path.sep)) throw new Error("disk dolu");
      kopyala(kaynak, hedef, kip);
    });
    const { akis, ajan } = kur({ ...ILK_SENARYO([kurguAdimi(), kurguAdimi()]), kurgu_bak: [BAK_SORUNLU, BAK_SORUNLU, BAK_TEMIZ] });

    const son = await kos(akis);

    expect(kopya).toHaveBeenCalled();
    expect(son).not.toHaveProperty("gecen_surum");
    expect(son.bakis_turu).not.toBe("kullanildi");
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 2 });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak", "kurgu_duzelt", "kurgu_bak", "kurgu_duzelt", "kurgu_bak"]);
  });

  it("video geri konamazsa canlı tablo değişmez, sürdür yeni kontrol veya ajan çağırmaz", async () => {
    kayitHazirla();
    kontrolSonuclari = [0, 1];
    const video = path.join(is(), "cikti", `${AD}.mp4`);
    const tabloYolu = path.join(is(), "cekimler.json");
    const taslak = JSON.parse(TASLAK_KURGU) as { cekimler: { kt: number }[] };
    taslak.cekimler[0]!.kt += 0.5;
    let yeniTablo: Buffer | undefined;
    onceKancasi.kontrol = () => { if (sayim("kontrol") === 2) yeniTablo = fs.readFileSync(tabloYolu); };
    const yenidenAdlandir = fs.renameSync;
    const kesinti = vi.spyOn(fs, "renameSync").mockImplementation((kaynak, hedef) => {
      if (hedef === video) throw new Error("video yazılamadı");
      yenidenAdlandir(kaynak, hedef);
    });
    const { akis } = kur({ ...ILK_SENARYO([kurguAdimi(JSON.stringify(taslak))]), kurgu_bak: BAK_SORUNLU });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { ileti: expect.stringMatching(/^geçen sürüm geri konamadı: /u) }, kurcalandi: false });
    expect(sayim("paket")).toBe(0);
    expect(fs.readFileSync(path.join(gecen(), "cekimler.json"))).not.toEqual(yeniTablo);
    expect(fs.readFileSync(tabloYolu)).toEqual(yeniTablo);

    kesinti.mockRestore();
    const yeni = kur();
    const son = await kos(yeni.akis);

    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 1, gecen_surum: null });
    expect(son.kare_uyarilari).toContainEqual(uyari);
    expect(yeni.ajan.cagrilar).toEqual([]);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([2, 2, 1]);
  });

  it("geçen sürüm alanı olmayan eski kayıtta normal kontrol düzeltmesi çalışır", async () => {
    kayitHazirla();
    expect(isOku(k, AD)).not.toHaveProperty("gecen_surum");
    kontrolSonuclari = [1, 0];
    const { akis, ajan } = kur();

    const son = await kos(akis);

    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 1 });
    expect(son).not.toHaveProperty("gecen_surum");
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
  });
});

describe("üretim: kontrol raporsuz çökme, disk, temizlik", () => {
  it("kontrol çıkış 0 ama rapor yok: render güvenilmez, kur sıfırlanır, iş hata", async () => {
    kayitHazirla();
    raporsuzKontrol = true;
    const { akis, ajan } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
    expect(hata.adimlar).toMatchObject({ kurgu: "bitti", kur: "bekliyor", kontrol: "bekliyor" });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([1, 1, 0]);
    raporsuzKontrol = false;
    const son = await kos(akis);
    expect(son.durum).toBe("bitti");
    expect([sayim("kur"), sayim("kontrol")]).toEqual([2, 2]);
  });

  it("surdur: diskte 2 GB'tan az yer varsa DiskDolu; seslendir çağrılmaz, kayıt değişmez", async () => {
    kayitHazirla();
    diskHook = () => 1.5;
    const { akis } = kur();
    expect(() => akis.surdur(AD)).toThrow(DiskDolu);
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(0);
    expect(isOku(k, AD)).toMatchObject({ durum: "durduruldu" });
  });

  it("sırada beklerken disk dolarsa: koşu başlarken anlaşılır hata, ücretli seslendirme yok", async () => {
    kayitHazirla();
    const { akis } = kur();
    ucretliSurdur(akis); // disk yeterli: kabul edildi
    diskHook = () => 1.5; // koşu başlamadan önce doldu
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(0);
    const kayit = isOku(k, AD)!;
    expect(kayit.durum).toBe("hata");
    expect(kayit.hata?.ileti).toContain("disk boş alanı 2 GB'tan az");
  });

  it("temizlik: 5 GB altında kaynak/ ve ara/ silinir (yalnız iş dizini içinde), iş bitti", async () => {
    diskHook = () => 4.99;
    kayitHazirla();
    yaz(path.join(is(), "ara", "cekim", "onbellek.mp4"), "x");
    fs.mkdirSync(path.join(is(), "ara", "alt"), { recursive: true });
    fs.writeFileSync(path.join(is(), "ara", "alt", "gecici.wav"), "x");
    const { akis } = kur();
    const son = await kos(akis);
    expect(son.durum).toBe("bitti");
    expect(fs.existsSync(path.join(is(), "ara"))).toBe(false);
    expect(fs.existsSync(path.join(is(), "kaynak"))).toBe(false);
    expect(fs.existsSync(path.join(is(), "onay", "metin.txt"))).toBe(true);
  });

  it("temizlik: 5 GB varsa kaynakları ve çekim önbelleğini saklar", async () => {
    diskHook = () => 5;
    kayitHazirla();
    yaz(path.join(is(), "ara", "cekim", "onbellek.mp4"), "kal");
    yaz(path.join(is(), "ara", "alt", "gecici.wav"), "sil");
    const { akis } = kur();
    expect((await kos(akis)).durum).toBe("bitti");
    expect(fs.readdirSync(path.join(is(), "ara"))).toEqual(["cekim"]);
    expect(fs.readFileSync(path.join(is(), "ara", "cekim", "onbellek.mp4"), "utf8")).toBe("kal");
    expect(fs.existsSync(path.join(is(), "kaynak", "A.mp4"))).toBe(true);
    expect(olaylariOku(k, AD).map((o) => o.ileti)).toContain("kaynaklar ve çekim önbelleği saklandı");
  });

  it("temizlik: sembolik bağ olan ara/ izlenmez, hedefe dokunulmaz; iş hata olur", async () => {
    kayitHazirla();
    const hedef = path.join(k.depo, "dokunma");
    fs.mkdirSync(hedef, { recursive: true });
    fs.writeFileSync(path.join(hedef, "k.txt"), "kal");
    fs.symlinkSync(hedef, path.join(is(), "ara"));
    const { akis } = kur();
    const son = await kos(akis);
    expect(son.durum).toBe("hata");
    expect(fs.readFileSync(path.join(hedef, "k.txt"), "utf8")).toBe("kal");
  });

  it("bitti kaydı yazıldıktan sonra olay günlüğü yazılamazsa iş hata olmaz", async () => {
    kayitHazirla();
    const orijinal = fs.appendFileSync;
    vi.spyOn(fs, "appendFileSync").mockImplementation(((...a: Parameters<typeof fs.appendFileSync>) => {
      const icerik = String(a[1]);
      if (icerik.includes("temizlik bitti") || icerik.includes("iş bitti")) throw new Error("günlük yazılamadı");
      return orijinal(...a);
    }) as typeof fs.appendFileSync);
    const { akis } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", hata: null });
    expect(son.adimlar.temizlik).toBe("bitti");
  });
});

describe("üretim: iptal sinyali motor komutlarına ulaşır", () => {
  for (const komut of ["sik", "zaman", "muzik-gecici", "kur", "kontrol", "paket"]) {
    it(`durdur: ${komut} çalışırken iptal edilir (süreç öldürülür), iş durduruldu`, async () => {
      kayitHazirla();
      bekleyenKomut = komut;
      const basladi = new Promise<void>((c) => (sesBasladi = c));
      const { akis } = kur();
      ucretliSurdur(akis);
      await basladi;
      akis.durdur(AD);
      await sira.bosalt(); // iptal ulaşmasaydı sahte komut 30 sn bekler
      expect(isOku(k, AD)).toMatchObject({ durum: "durduruldu", hata: null });
      expect(sayim("paket")).toBe(komut === "paket" ? 1 : 0);
    }, 15_000);
  }
});

describe("üretim: son bakış ajanı başarısızsa iş hata olur, paketlenmez", () => {
  const bakisHatalari: [string, () => Error][] = [
    ["AjanSinirHatasi", () => new AjanSinirHatasi("kurgu_bak", "sure")],
    ["AjanCiktiHatasi", () => new AjanCiktiHatasi("kurgu_bak", "sorun: beklenmeyen")],
  ];
  for (const [ad, hata] of bakisHatalari) {
    it(`${ad}: kontrol adımı hata, iş hata, paket yok; surdur kontrolü ve bakışı yeniden dener`, async () => {
      kayitHazirla();
      let ilk = true;
      ajanHatasiFirlat = (asama) => {
        if (asama !== "kurgu_bak" || !ilk) return undefined;
        ilk = false;
        return hata();
      };
      const { akis } = kur({ kurgu: kurguAdimi(), kurgu_duzelt: [] });
      const son = await kos(akis);
      expect(son).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
      expect(son.adimlar.kontrol).toBe("hata");
      expect(son.kare_uyarilari.some((u) => u.neden.includes("son bakış yapılamadı"))).toBe(false);
      expect(sayim("paket")).toBe(0);
      expect(satirlar()).toEqual([]);
      const yeni = await kos(akis); // sürdür: kontrol + bakış yeniden
      expect(yeni).toMatchObject({ asama: "bitti", durum: "bitti" });
      expect(sayim("kontrol")).toBe(2);
      expect(sayim("paket")).toBe(1);
    });
  }

  it("giriş hatası (AjanGirisHatasi) bugünkü gibi: iş hata, paket yok", async () => {
    kayitHazirla();
    ajanHatasiFirlat = (asama) => (asama === "kurgu_bak" ? new AjanGirisHatasi() : undefined);
    const { akis } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
    expect(sayim("paket")).toBe(0);
  });

  it("başka hata türü bugünkü gibi: iş hata, paket yok", async () => {
    kayitHazirla();
    ajanHatasiFirlat = (asama) => (asama === "kurgu_bak" ? new Error("beklenmeyen") : undefined);
    const { akis } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
    expect(sayim("paket")).toBe(0);
  });

  it("ajan metin.json'a dokunup sonra sınır hatasıyla düşerse kapı ihlali kazanır: hata + kurcalandi, paket yok", async () => {
    kayitHazirla();
    ajanHatasiFirlat = (asama) => {
      if (asama !== "kurgu_bak") return undefined;
      fs.writeFileSync(path.join(is(), "taslak", "metin.json"), "{}");
      return new AjanSinirHatasi("kurgu_bak", "butce");
    };
    const { akis } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(sayim("paket")).toBe(0);
  });
});

describe("üretim: düzeltme turundan sonra sürdürme", () => {
  it("düzeltme turundan dönen taslak diske yazıldıysa surdur ajanı yeniden koşturmadan taslaktan kurar", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    let olc = false;
    boyutOlcuHook = () => {
      if (olc) {
        olc = false;
        throw new AltyapiHatasi("kaynak boyutu ölçülemedi (ffprobe): A.mp4"); // taslak yazıldıktan sonra, kabulünden önce altyapı hatası
      }
      return { w: 1920, h: 1080, sure: 60 };
    };
    ajanSonra = (asama) => {
      if (asama === "kurgu_duzelt") olc = true;
    };
    const { akis, ajan } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kurgu" }, taslak_hazir: true, kontrol_turu: 1 });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt"]);
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]); // kurgu_duzelt yeniden koşmadı
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", taslak_hazir: false, kontrol_turu: 1 });
    expect(sayim("kur")).toBe(2);
  });

  it("taslak reddedilince hazır işareti düşer: çöken ajandan sonra surdur son red nedeniyle kurgu_duzelt'i yeniden koşturur", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }, kurguAdimi()] });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kurgu" }, taslak_hazir: false });
    expect(hata.son_red).toEqual(expect.any(String));
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt", "kurgu_bak"]);
    expect(son.durum).toBe("bitti");
  });

  it("bakış nedeni kalıcıdır: düzeltme ajanı çökerse surdur kurgu_duzelt'i bakis girdisiyle çağırır; kabulde temizlenir", async () => {
    kayitHazirla();
    const { akis, ajan } = kur({
      kurgu: kurguAdimi(),
      kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }, kurguAdimi()],
      kurgu_bak: [BAK_SORUNLU, BAK_TEMIZ],
    });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", bakis: "kanca karesi karanlık", taslak_hazir: false, kontrol_turu: 0 });
    const son = await kos(akis);
    const duzeltmeler = ajan.cagrilar.filter((c) => c.asama === "kurgu_duzelt");
    expect(duzeltmeler).toHaveLength(2);
    expect(duzeltmeler[1]!.girdi).toMatchObject({ rapor: null, red: null, bakis: "kanca karesi karanlık" });
    expect(son).toMatchObject({ durum: "bitti", bakis: null, taslak_hazir: false });
  });

  it("rapor, red ve bakış üçü de yoksa ajana boş girdi gönderilmez: kurgu yeniden", async () => {
    kayitHazirla({ kontrol_turu: 1 }); // KONTROL.md yok (motor kontrolden önce kenara alır)
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
    expect(ajan.cagrilar[0]!.oturum).toBeNull();
    expect(son.durum).toBe("bitti");
  });

  it("tur tükenip surdur edilince bakış ve taslak işaretleri de sıfırlanır", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1, 0];
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata.tukendi).toBe(true);
    isYaz(k, AD, { ...isOku(k, AD)!, bakis: "eski bakış", taslak_hazir: true });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", bakis: null, taslak_hazir: false });
  });
});

// ---- adım süre kayıtları, 59 sn, disk, red/bakış turu ----

/** Her okuma 50 ms ilerleyen saat: süreler deterministik ve > 0. */
function ilerleyenSaat(): void {
  let tik = 0;
  saatHook = () => new Date(Date.UTC(2026, 0, 2) + tik++ * 50);
}

const sureler = (kayit: IsKaydi | null) => kayit?.adim_sureleri ?? [];

describe("üretim: adım süre kayıtları", () => {
  it("tam yol: her adım bir kayıt, 'bitti', bitiş ve sure_ms dolu; adım bitti olayı aynı sure_ms'i taşır", async () => {
    kayitHazirla();
    ilerleyenSaat();
    const { akis } = kur();
    const son = await kos(akis);
    const l = sureler(son);
    expect(l.map((e) => e.adim)).toEqual(["seslendir", "sik", "zaman", "muzik", "kurgu", "kur", "kontrol", "paket", "temizlik"]);
    for (const e of l) {
      expect(e.sonuc).toBe("bitti");
      expect(e.bitis).not.toBeNull();
      expect(Number.isInteger(e.sure_ms)).toBe(true);
      expect(e.sure_ms!).toBeGreaterThan(0);
      expect(Date.parse(e.bitis!) - Date.parse(e.baslangic)).toBe(e.sure_ms);
    }
    const olaylar = olaylariOku(k, AD).filter((o) => o.tur === "adim" && o.ileti.endsWith(" bitti"));
    expect(olaylar).toHaveLength(l.length);
    olaylar.forEach((o, i) => expect(o.sure_ms).toBe(l[i]!.sure_ms));
    // başlıyor olaylarında süre yok
    expect(olaylariOku(k, AD).filter((o) => o.ileti.endsWith("başlıyor")).every((o) => o.sure_ms === undefined)).toBe(true);
  });

  it("motor adımı hata verirse kayıt 'hata' (süre dolu) ve hata olayı sure_ms taşır; sürdürme YENİ kayıt açar, eski silinmez", async () => {
    kayitHazirla();
    ilerleyenSaat();
    kontrolSonuclari = [2];
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata.durum).toBe("hata");
    const k1 = sureler(hata).filter((e) => e.adim === "kontrol");
    expect(k1).toHaveLength(1);
    expect(k1[0]).toMatchObject({ sonuc: "hata", bitis: expect.any(String) });
    expect(k1[0]!.sure_ms).toBeGreaterThan(0);
    expect(olaylariOku(k, AD).find((o) => o.tur === "hata")?.sure_ms).toBe(k1[0]!.sure_ms);
    const son = await kos(akis); // sürdür
    const k2 = sureler(son).filter((e) => e.adim === "kontrol");
    expect(k2.map((e) => e.sonuc)).toEqual(["hata", "bitti"]);
    expect(sureler(son).length).toBeGreaterThan(sureler(hata).length);
    expect(sureler(son).slice(0, sureler(hata).length)).toEqual(sureler(hata));
  });

  it("durdur: kesilen adımın kaydı 'iptal'", async () => {
    kayitHazirla();
    ilerleyenSaat();
    bekleyenKomut = "kur";
    const basladi = new Promise<void>((c) => (sesBasladi = c));
    const { akis } = kur();
    ucretliSurdur(akis);
    await basladi;
    akis.durdur(AD);
    await sira.bosalt();
    const kur_ = sureler(isOku(k, AD)).filter((e) => e.adim === "kur");
    expect(kur_).toHaveLength(1);
    expect(kur_[0]).toMatchObject({ sonuc: "iptal", bitis: expect.any(String) });
    expect(kur_[0]!.sure_ms).toBeGreaterThan(0);
  });

  it("kontrol düşüp düzeltme turuna girince bitmeden sıfırlanan kontrol kaydı 'tekrar' olur", async () => {
    kayitHazirla();
    ilerleyenSaat();
    kontrolSonuclari = [1, 0];
    const { akis } = kur();
    const son = await kos(akis);
    const kontrol = sureler(son).filter((e) => e.adim === "kontrol");
    expect(kontrol.map((e) => e.sonuc)).toEqual(["tekrar", "bitti"]);
    expect(kontrol[0]!.bitis).not.toBeNull();
    expect(kontrol[0]!.sure_ms).toBeGreaterThan(0);
    // 1. kurgu (ajan + kabul), düzeltme ajanı süresi (kontrol kaydı kapanınca açılan kurgu kaydı), taslaktan kurulan kurgu
    expect(sureler(son).filter((e) => e.adim === "kurgu").map((e) => e.sonuc)).toEqual(["bitti", "bitti", "taslaktan"]);
    expect(sureler(son).filter((e) => e.sonuc === "suruyor")).toEqual([]);
  });

  it("düzeltme ajanı sürerken açık kayıt kurgudur (kontrol kapanmıştır); adım durumları değişmez", async () => {
    kayitHazirla();
    ilerleyenSaat();
    kontrolSonuclari = [1, 0];
    let gorulen: IsKaydi | null = null;
    ajanOnce = (asama) => {
      if (asama === "kurgu_duzelt") gorulen = isOku(k, AD);
    };
    const { akis } = kur();
    await kos(akis);
    const g = gorulen as IsKaydi | null;
    expect(g).not.toBeNull();
    const acik = sureler(g).filter((e) => e.sonuc === "suruyor");
    expect(acik.map((e) => e.adim)).toEqual(["kurgu"]);
    expect(sureler(g).filter((e) => e.adim === "kontrol").map((e) => e.sonuc)).toEqual(["tekrar"]);
    expect(g!.adimlar.kontrol).toBe("suruyor"); // durum makinesi aynı: kontrol sürüyor, kurgu bitmiş
    expect(g!.adimlar.kurgu).toBe("bitti");
  });

  it("taslaktan (ajansız) kurulan kurgu 'taslaktan' kapanır ve süre tahminine girmez", async () => {
    kayitHazirla();
    ilerleyenSaat();
    kontrolSonuclari = [1, 0];
    let olc = false;
    boyutOlcuHook = () => {
      if (olc) {
        olc = false;
        throw new AltyapiHatasi("kaynak boyutu ölçülemedi (ffprobe): A.mp4");
      }
      return { w: 1920, h: 1080, sure: 60 };
    };
    ajanSonra = (asama) => {
      if (asama === "kurgu_duzelt") olc = true;
    };
    const { akis, ajan } = kur();
    await kos(akis);
    const son = await kos(akis);
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu_duzelt")).toHaveLength(1); // yeniden koşmadı
    const kurguSonuclari = sureler(son).filter((e) => e.adim === "kurgu").map((e) => e.sonuc);
    expect(kurguSonuclari[kurguSonuclari.length - 1]).toBe("taslaktan");
    expect(kurguSonuclari).toContain("hata");
  });

  it("kontrol çökünce (kur sıfırlanır) kontrol kaydı yine kapanır: açık kayıt kalmaz", async () => {
    kayitHazirla();
    ilerleyenSaat();
    kontrolSonuclari = [2];
    const { akis } = kur();
    const hata = await kos(akis);
    expect(sureler(hata).filter((e) => e.sonuc === "suruyor")).toEqual([]);
    expect(hata.adimlar.kur).toBe("bekliyor");
  });

  it("en çok son 200 kayıt tutulur; eski kayıtlar bozulmaz", async () => {
    const eski = Array.from({ length: 199 }, (_, i) => ({ adim: "seslendir" as const, baslangic: `2025-01-01T00:00:${String(i % 60).padStart(2, "0")}.000Z`, bitis: "2025-01-01T00:10:00.000Z", sure_ms: i, sonuc: "bitti" }));
    kayitHazirla({ adim_sureleri: eski });
    ilerleyenSaat();
    const { akis } = kur();
    const son = await kos(akis);
    const l = sureler(son);
    expect(l).toHaveLength(200);
    expect(l[l.length - 1]!.adim).toBe("temizlik");
    expect(l[0]).toEqual(eski[eski.length - (200 - 9)]); // 199 + 9 yeni = 208 -> ilk 8 atılır
  });

  it("anlatım > 59 sn: sik kaydı kapanır ('tekrar'), ham süre yuvarlanmadan karşılaştırılır (59,04 geçmez)", async () => {
    kayitHazirla();
    ilerleyenSaat();
    sureHook = (y) => (y.endsWith("anlatim.wav") ? 59.04 : 6);
    const { akis, ajan } = kur();
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
    expect(geri.geri_donus_nedeni).toContain("59.04");
    expect(ajan.cagrilar).toEqual([]);
    const sik = sureler(geri).filter((e) => e.adim === "sik");
    expect(sik.map((e) => e.sonuc)).toEqual(["tekrar"]);
    expect(sik[0]!.bitis).not.toBeNull();
    expect(sureler(geri).filter((e) => e.sonuc === "suruyor")).toEqual([]);
    expect(geri.adimlar.sik).toBe("bekliyor");
  });

  it("anlatım tam 59,00 sn geçer", async () => {
    kayitHazirla();
    sureHook = (y) => (y.endsWith("anlatim.wav") ? 59 : 6);
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(son.geri_donus_nedeni).toBeNull(); // metne dönülmedi: kurguya geçildi (59 sn'lik anlatıma 6 sn'lik çekim tablosu kabul edilmez, ayrı konu)
    expect(ajan.cagrilar.map((c) => c.asama)).toContain("kurgu");
  });

  it("kurgu girişinde 59 sn yeniden denetlenir (sik bittikten sonra çökme aralığı): ajan çalışmaz, metne dönülür", async () => {
    kayitHazirla({ adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, ["onay", "topla", "metin", "seslendir", "sik", "zaman", "muzik"].includes(a) ? "bitti" : "bekliyor"])) as IsKaydi["adimlar"] });
    sureHook = (y) => (y.endsWith("anlatim.wav") ? 60.2 : 6);
    const { akis, ajan } = kur();
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
    expect(geri.geri_donus_nedeni).toContain("60.2");
    expect(ajan.cagrilar).toEqual([]);
    expect(geri.adimlar.seslendir).toBe("bekliyor");
  });
});

describe("üretim: disk denetimi temizlikte atlanır", () => {
  const temizlikKalan = (): Partial<IsKaydi> => ({
    adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, a === "temizlik" ? "bekliyor" : "bitti"])) as IsKaydi["adimlar"],
    cekimler_sha: "0".repeat(64),
  });

  it("yalnız temizlik kalmışsa disk dolu olsa da sürdürülür; başka adımda DiskDolu", async () => {
    diskHook = () => 0.1;
    kayitHazirla({ ...temizlikKalan(), paket: path.join(k.inceleme, AD) });
    fs.mkdirSync(path.join(k.inceleme, AD), { recursive: true });
    const { akis } = kur();
    expect(() => akis.surdur(AD)).not.toThrow();
    await sira.bosalt();
    expect(isOku(k, AD)).toMatchObject({ durum: "bitti", asama: "bitti" });
    // başka adım kalmışsa disk denetimi sürer
    isYaz(k, AD, { ...isOku(k, AD)!, asama: "uretim", durum: "durduruldu", adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, a === "paket" || a === "temizlik" ? "bekliyor" : "bitti"])) as IsKaydi["adimlar"] });
    expect(() => akis.surdur(AD)).toThrow(DiskDolu);
  });

  it("bitiş temizliği geri yükleme yedeklerini ve yan koşu durumlarını korur", async () => {
    kayitHazirla({ ...temizlikKalan(), paket: path.join(k.inceleme, AD) });
    fs.mkdirSync(path.join(k.inceleme, AD), { recursive: true });
    const korunan = ["muzik-yedek/kosu-test/niyet.json", "muzik-degisim.json", "cekim-yeniden.json", "cekim-yedek-test/0", "varyantlar.json"];
    for (const alt of [...korunan, "sil.tmp"]) yaz(path.join(is(), "ara", alt), alt);
    const { akis } = kur();
    expect((await kos(akis)).durum).toBe("bitti");
    for (const alt of korunan) expect(fs.readFileSync(path.join(is(), "ara", alt), "utf8")).toBe(alt);
    expect(fs.existsSync(path.join(is(), "ara", "sil.tmp"))).toBe(false);
  });
});

describe("üretim: red/bakış ile sürdürülen düzeltme tur sayar", () => {
  it("son_red ile sürdürülen kurgu_duzelt ön kapı sayacını artırır (kontrol turunu değil)", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }, kurguAdimi()] });
    const hata = await kos(akis);
    expect(hata.kontrol_turu).toBe(0); // çöken tur harcanmaz
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt", "kurgu_bak"]);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0 }); // red kapı sayacını harcar, kontrol turunu değil
  });

  it("rapor yoluyla sürdürülen düzeltme tur artırmaz", async () => {
    kayitHazirla({ kontrol_turu: 1 });
    fs.writeFileSync(path.join(is(), "KONTROL.md"), "# onceki tur raporu\n");
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar[0]!.asama).toBe("kurgu_duzelt");
    expect(son.kontrol_turu).toBe(1);
  });
});

describe("üretim: kurgu reddi ve bakış nedeni boyutları", () => {
  it("kurgu_duzelt girdisi oyun nesnesini taşır", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    const { akis, ajan } = kur();
    await kos(akis);
    const d = ajan.cagrilar.find((c) => c.asama === "kurgu_duzelt")!;
    expect((d.girdi as { oyun: unknown }).oyun).toEqual(OYUN);
  });

  it("kaynak süresi aşımı ret değil uyarı: kurgu_duzelt turu yok, uyarılar 'ön kapı: ' önekiyle kare_uyarilari'nda (6 örnek + N tane daha)", async () => {
    kayitHazirla();
    const cekimler = Array.from({ length: 12 }, (_, i) => ({ bas: i * 0.5, son: (i + 1) * 0.5, kaynak: i % 2 ? "B" : "A", kt: 59 }));
    const kotu = JSON.stringify({ ayar: { konu: "UFO" }, cekimler });
    boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 10 }); // kt 59 her çekimde kaynağı aşar
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu) });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0 });
    const kapi = son.kare_uyarilari.filter((u) => u.neden.startsWith("ön kapı: "));
    expect(kapi).toHaveLength(7);
    expect(kapi[6]!.neden).toMatch(/ve 6 tane daha/);
    for (const u of son.kare_uyarilari) expect(u.neden.length).toBeLessThanOrEqual(200);
  });

  it("ön kapı retleri kontrol turu bütçesini yemez: kapı sayacı ayrı (sınır 3)", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [kurguAdimi(kotu), kurguAdimi()] });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt", "kurgu_bak"]);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0, on_kapi_turu: 0 }); // kabulde kapı sayacı sıfırlanır
  });

  it("bakış nedeni ajana 500 karakterle sınırlı gider", async () => {
    kayitHazirla();
    const uzun: SahteAdim = { cikti: { sorun: { neden: "k".repeat(900) }, emin_olunmayan_kareler: [] } };
    const { akis, ajan } = kur({ ...ILK_SENARYO([kurguAdimi()]), kurgu_bak: [uzun, BAK_TEMIZ] as never });
    await kos(akis);
    const girdi = ajan.cagrilar.find((c) => c.asama === "kurgu_duzelt")!.girdi as { bakis: string };
    expect(girdi.bakis.length).toBe(500);
  });
});

describe("üretim: rapor ayrıştırma ve ajan kapı ihlali önceliği", () => {
  it("tablo ile SENTEZ arasında başka satır varsa rapor ayrıştırılamaz sayılır: metne dönülmez, kurgu düzeltilir", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    kontrolRaporlari = [RAPOR_BASLIK + SURE_SATIRI + "\nbeklenmeyen araya giren satır\n" + SENTEZ];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(son.durum).toBe("bitti");
  });

  it("aynı rapor araya satır girmeden metin kaynaklı madde sayılır ve metne dönülür", async () => {
    kayitHazirla();
    kontrolSonuclari = [1];
    kontrolRaporlari = [RAPOR_BASLIK + SURE_SATIRI + SENTEZ];
    const { akis, ajan } = kur();
    const geri = await kos(akis);
    expect(geri.asama).toBe("metin_onayi");
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]);
  });

  it("ajan hem KapiIhlali fırlatır hem metin.json'ı değiştirirse ajanın kendi ihlali önce gelir", async () => {
    kayitHazirla();
    ajanOnce = (asama) => {
      if (asama !== "kurgu") return;
      fs.writeFileSync(path.join(is(), "ajanin-ihlali.txt"), "x");
      fs.writeFileSync(path.join(is(), "taslak", "metin.json"), "{}");
    };
    ajanHatasiFirlat = (asama) => (asama === "kurgu" ? new KapiIhlali([{ yol: `${AD}/ajanin-ihlali.txt`, tur: "eklendi" }], false, "ajan ihlali") : undefined);
    const { akis } = kur();
    const son = await kos(akis);
    expect(son.hata?.ileti).toContain("ajanin-ihlali.txt");
    expect(son.hata?.ileti).toContain("metin.json"); // ajanın tam ihlal listesi (yalnız taslak karşılaştırmasının tek yolu değil)
  });
});

describe("üretim: hata ve iptal olayları adım ve süre taşır", () => {
  it("motor hatası: tur 'hata' kalır, adım ve sure_ms eklenir", async () => {
    kayitHazirla();
    ilerleyenSaat();
    kontrolSonuclari = [2];
    const { akis } = kur();
    await kos(akis);
    const o = olaylariOku(k, AD).find((x) => x.tur === "hata")!;
    expect(o.adim).toBe("kontrol");
    expect(o.sure_ms).toBeGreaterThan(0);
  });

  it("iptal olayı da adım ve sure_ms taşır", async () => {
    kayitHazirla();
    ilerleyenSaat();
    bekleyenKomut = "kur";
    const basladi = new Promise<void>((c) => (sesBasladi = c));
    const { akis } = kur();
    ucretliSurdur(akis);
    await basladi;
    akis.durdur(AD);
    await sira.bosalt();
    const o = olaylariOku(k, AD).find((x) => x.tur === "hata")!;
    expect(o).toMatchObject({ tur: "hata", adim: "kur" });
    expect(o.sure_ms).toBeGreaterThan(0);
  });
});



describe("canlı üretim verisi", () => {
  it("sessiz kontrol sürerken önceki ölçümden ilerleme tahmini verir", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      let ms = Date.parse("2026-12-02T12:00:00.000Z");
      saatHook = () => new Date(ms);
      kayitHazirla({ adim_sureleri: [{
        adim: "kontrol", baslangic: "2026-12-01T12:00:00.000Z", bitis: "2026-12-01T12:00:04.000Z",
        sure_ms: 4000, sonuc: "bitti",
      }] });
      let kontroluBitir!: () => void;
      const basladi = new Promise<void>((coz) => {
        onceKancasi.kontrol = () => new Promise<void>((bitir) => {
          kontroluBitir = bitir;
          coz();
        });
      });
      const olaylar: Olay[] = [];
      yayin.abone("is:" + AD, (o) => olaylar.push(o));
      const { akis } = kur();
      const kosu = kos(akis);
      await basladi;
      ms += 1000;
      await vi.advanceTimersByTimeAsync(1000);
      kontroluBitir();
      await kosu;
      expect(olaylar.flatMap((o) => o.ilerleme ? [o.ilerleme] : [])).toEqual([
        { yuzde: 0, kalan_sure_tahmini_ms: null },
        { yuzde: 25, kalan_sure_tahmini_ms: 3000 },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("render ve kontrol ilerlemesini iş başına saniyede bir numarasız yayınlar", async () => {
    let ms = Date.parse("2026-12-02T12:00:00.000Z");
    saatHook = () => new Date(ms);
    const motorGunlugu = (ad: string | null, _akis: string, ileti: string): void => {
      if (ad !== null) olayEkle(k, ad, { tur: "motor", ileti });
    };
    motor = new Motor(k, calistirici, { HOME: "/h" }, motorGunlugu);
    onceKancasi.kur = (_arg, { satir }) => {
      ms += 1000;
      satir?.("err", "ILERLEME 20");
      ms += 100;
      satir?.("err", "ILERLEME 25");
      ms += 900;
      const kare = path.join(is(), "ara/cekim/son-kare.jpg");
      yaz(kare, "jpeg");
      fs.utimesSync(kare, new Date(ms), new Date(ms));
      satir?.("err", "ILERLEME 50");
      satir?.("err", "SON_KARE");
    };
    onceKancasi.kontrol = (_arg, { satir }) => {
      satir?.("out", "ILERLEME 5");
      ms += 1000;
      satir?.("out", "ILERLEME 60");
      ms += 1000;
      satir?.("out", "kareler: kontrol/kareler.jpg");
    };
    const olaylar: Olay[] = [];
    yayin.abone("is:" + AD, (o) => olaylar.push(o));
    kayitHazirla();
    const { akis } = kur();
    expect((await kos(akis)).durum).toBe("bitti");
    const canli = olaylar.filter((o) => o.ilerleme !== undefined || o.ek?.cesit === "son_kare");
    expect(canli.map(({ sira, adim, ilerleme, ek }) => ({ sira, adim, ilerleme, ek }))).toEqual([
      { sira: 0, adim: "kur", ilerleme: { yuzde: 20, kalan_sure_tahmini_ms: 4000 }, ek: undefined },
      { sira: 0, adim: "kur", ilerleme: { yuzde: 50, kalan_sure_tahmini_ms: 2000 },
        ek: { cesit: "son_kare", medya_anahtari: "son-kare", uretim_zamani: "2026-12-02T12:00:02.000Z" } },
      { sira: 0, adim: "kontrol", ilerleme: { yuzde: 60, kalan_sure_tahmini_ms: 667 }, ek: undefined },
      { sira: 0, adim: "kontrol", ilerleme: { yuzde: 100, kalan_sure_tahmini_ms: 0 }, ek: undefined },
    ]);
    expect(fs.readFileSync(path.join(is(), "olaylar.jsonl"), "utf8")).not.toMatch(/ILERLEME|SON_KARE|"ilerleme"|"son_kare"/u);
  });

  it("WAV hazır olduğunda 600 adet normalleştirilmiş tepeyi bir kez günlüğe yazar", async () => {
    // 1199 ms, 24 bit mono WAVE_FORMAT_EXTENSIBLE. Tek baytlık JUNK parçası dolgulu.
    const kareler = 1199;
    const wav = Buffer.alloc(78 + kareler * 3 + 1);
    wav.write("RIFF");
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(40, 16);
    wav.writeUInt16LE(0xfffe, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(1000, 24);
    wav.writeUInt32LE(3000, 28);
    wav.writeUInt16LE(3, 32);
    wav.writeUInt16LE(24, 34);
    wav.writeUInt16LE(22, 36);
    wav.writeUInt16LE(24, 38);
    Buffer.from("0100000000001000800000aa00389b71", "hex").copy(wav, 44);
    wav.write("JUNK", 60);
    wav.writeUInt32LE(1, 64);
    wav.write("data", 70);
    wav.writeUInt32LE(kareler * 3, 74);
    wav.writeIntLE(-4194304, 81, 3);
    wav.writeIntLE(-8388608, 84, 3);
    anlatimWav = wav;

    kayitHazirla();
    kontrolSonuclari = [1, 0];
    const { akis } = kur();
    expect((await kos(akis)).durum).toBe("bitti");
    const zarflar = olaylariOku(k, AD).filter((o) => o.ek?.cesit === "ses_zarfi");
    expect(zarflar).toHaveLength(1);
    expect(zarflar[0]!.sira).toBeGreaterThan(0);
    expect(zarflar[0]!.ek).toEqual({ cesit: "ses_zarfi", ornek_araligi_ms: 2, tepe_degerleri: [0.5, 1, ...Array(598).fill(0)] });
  });
});
