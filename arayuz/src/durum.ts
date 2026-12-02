import nodeFs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { duzDosyaOku } from "./duz-dosya.js";
import { GecersizGirdi } from "./hatalar.js";
import {
  ADIMLAR,
  KesifSemasi,
  IsKaydiSemasi,
  OlaySemasi,
  type Adim,
  type AdimDurumu,
  type IsKaydi,
  type Kesif,
  type Olay,
} from "./tipler.js";
import { adGecerli, isYolu, type Kokler } from "./yollar.js";

export type Dosyalar = Pick<
  typeof import("node:fs"),
  "readFileSync" | "lstatSync" | "openSync" | "fstatSync" | "closeSync" | "writeFileSync" | "renameSync" | "appendFileSync" | "existsSync" | "mkdirSync" | "readdirSync" | "rmSync"
>;

type Saat = () => Date;
const simdi: Saat = () => new Date();

function kimlikDenetle(kimlik: string): void {
  if (!adGecerli(kimlik)) throw new GecersizGirdi(`geçersiz keşif kimliği: ${kimlik}`);
}

function kesifYolu(k: Kokler, kimlik: string): string {
  kimlikDenetle(kimlik);
  return path.join(k.kesif, `${kimlik}.json`);
}

function kesifGunlukYolu(k: Kokler, kimlik: string): string {
  kimlikDenetle(kimlik);
  return path.join(k.kesif, `${kimlik}.olaylar.jsonl`);
}

// Aynı dizinde geçici dosya + rename: okuyan ya eski ya yeni dosyayı görür, yarım dosyayı hiç görmez.
function atomikYaz(yol: string, icerik: string, fs: Dosyalar): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  const gecici = `${yol}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(gecici, icerik);
    fs.renameSync(gecici, yol);
  } catch (e) {
    try {
      fs.rmSync(gecici, { force: true });
    } catch {
      /* geçici dosya zaten yok */
    }
    throw e;
  }
}

/** Dosya var ama JSON olarak ayrıştırılamıyor (kesik yazım); okuma hatalarından ayırt edilir. */
class BozukJson extends Error {}

function jsonOku(yol: string, fs: Dosyalar): unknown {
  if (!fs.existsSync(yol)) return null;
  const metin = fs.readFileSync(yol, "utf8");
  try {
    return JSON.parse(metin);
  } catch (e) {
    throw new BozukJson(`${yol} okunamadı: ${(e as Error).message}`);
  }
}

function semayla<T>(sema: z.ZodType<T>, veri: unknown, yol: string): T {
  const s = sema.safeParse(veri);
  if (!s.success) throw new Error(`${yol} geçersiz: ${s.error.message}`);
  return s.data;
}

function nesneMi(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ---- iş kaydı ----

export function isOku(k: Kokler, ad: string, fs: Dosyalar = nodeFs): IsKaydi | null {
  const yol = path.join(isYolu(k, ad), "is.json");
  const ham = jsonOku(yol, fs);
  if (ham === null) return null;
  return semayla(IsKaydiSemasi, ham, yol);
}

export function isYaz(k: Kokler, ad: string, kayit: IsKaydi, fs: Dosyalar = nodeFs): void {
  const yol = path.join(isYolu(k, ad), "is.json");
  const gecerli = semayla(IsKaydiSemasi, kayit, yol);
  // Motor (topla.py) aynı dosyaya başka anahtarlar yazabilir; tanımadıklarımızı koru.
  let mevcut: unknown = null;
  if (fs.lstatSync(yol, { throwIfNoEntry: false })?.isFile()) {
    const fd = fs.openSync(yol, nodeFs.constants.O_RDONLY | nodeFs.constants.O_NOFOLLOW | nodeFs.constants.O_NONBLOCK);
    let icerik: Buffer;
    try {
      if (!fs.fstatSync(fd).isFile()) throw new Error(`iş kaydı düz dosya değil: ${yol}`);
      icerik = fs.readFileSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    try {
      mevcut = JSON.parse(icerik.toString("utf8"));
    } catch {
      // Kesik dosyayı bir kez yedekle. Atomik yazım başarısız olursa asıl dosya yerinde kalır.
      try {
        fs.writeFileSync(`${yol}.bozuk`, icerik, { flag: "wx" });
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      }
    }
  }
  const korunan = nesneMi(mevcut) ? mevcut : {};
  atomikYaz(yol, JSON.stringify({ ...korunan, ...gecerli }, null, 1) + "\n", fs);
}

function adlariListele(dizin: string, fs: Dosyalar, uygun: (girdi: string) => string | null): string[] {
  if (!fs.existsSync(dizin)) return [];
  const sonuc: string[] = [];
  for (const g of fs.readdirSync(dizin)) {
    const ad = uygun(g);
    if (ad !== null && adGecerli(ad)) sonuc.push(ad);
  }
  return sonuc.sort();
}

export function isListele(k: Kokler, fs: Dosyalar = nodeFs): string[] {
  return adlariListele(k.isler, fs, (g) => (fs.existsSync(path.join(k.isler, g, "is.json")) ? g : null));
}

export const isSilmeGunluguYolu = (isler: string, ad: string): string => path.join(isler, `.silme-${ad}.json`);
export const SILINEN_ONEKI = ".silinen-";
const SILINEN_IS_DESENI = /^\.silinen-([a-z0-9][a-z0-9-]{0,63})-(?:\d+|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))$/u;

export function isSiliniyor(isler: string, ad: string): boolean {
  return nodeFs.lstatSync(isSilmeGunluguYolu(isler, ad), { throwIfNoEntry: false }) !== undefined;
}

export function silinenIsAdi(girdi: string): string | undefined {
  return SILINEN_IS_DESENI.exec(girdi)?.[1];
}

// ---- olay günlüğü ----

export const isOlayGunluguYolu = (k: Kokler, ad: string): string => path.join(isYolu(k, ad), "olaylar.jsonl");

function gunlukSatirlari(yol: string, fs: Dosyalar): { metin: string; olaylar: Olay[]; sonaNewlineVar: boolean } {
  const metin = fs.existsSync(yol) ? fs.readFileSync(yol, "utf8") : "";
  const olaylar: Olay[] = [];
  for (const satir of metin.split("\n")) {
    if (satir.trim() === "") continue;
    try {
      const s = OlaySemasi.safeParse(JSON.parse(satir));
      if (s.success) olaylar.push(s.data);
    } catch {
      /* yarım (çökme sırasında kesilmiş) satır: atla */
    }
  }
  return { metin, olaylar, sonaNewlineVar: metin === "" || metin.endsWith("\n") };
}

type SiraKaydi = { sira: number; boyut: number; ino: number; sonaNewline: boolean };
const siraOnbellegi = new Map<string, SiraKaydi>();

/** Yalnız testler için. */
export function siraOnbelleginiTemizle(): void {
  siraOnbellegi.clear();
}

function dosyaKimligi(yol: string, fs: Dosyalar): { boyut: number; ino: number } | null {
  try {
    const st = fs.lstatSync(yol);
    return { boyut: st.size, ino: st.ino };
  } catch {
    return null;
  }
}

function olayEkleYol(yol: string, olay: Omit<Olay, "sira" | "zaman">, saat: Saat, fs: Dosyalar): Olay {
  const kimlik = dosyaKimligi(yol, fs);
  let onceki = siraOnbellegi.get(yol);
  if (onceki && (!kimlik || onceki.boyut !== kimlik.boyut || onceki.ino !== kimlik.ino)) onceki = undefined;
  let sira: number;
  let sonaNewlineVar: boolean;
  if (onceki) {
    sira = onceki.sira + 1;
    sonaNewlineVar = onceki.sonaNewline;
  } else {
    siraOnbellegi.delete(yol);
    const okunan = gunlukSatirlari(yol, fs);
    sira = okunan.olaylar.reduce((en, o) => Math.max(en, o.sira), 0) + 1;
    sonaNewlineVar = okunan.sonaNewlineVar;
  }
  const tam = semayla(OlaySemasi, { sira, zaman: saat().toISOString(), ...olay }, yol);
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  // Yarım satırın sonuna yapışmasın diye önce satır sonu.
  const yazilan = (sonaNewlineVar ? "" : "\n") + JSON.stringify(tam) + "\n";
  fs.appendFileSync(yol, yazilan);
  // Yalnız yazımın tam bizim yazdığımız kadar büyüttüğü doğrulanırsa önbelleğe al
  // (araya giren dış yazım varsa bir sonraki çağrı dosyayı yeniden okur).
  const yeni = dosyaKimligi(yol, fs);
  const beklenen = (kimlik?.boyut ?? 0) + Buffer.byteLength(yazilan);
  if (yeni && yeni.boyut === beklenen) siraOnbellegi.set(yol, { sira, boyut: yeni.boyut, ino: yeni.ino, sonaNewline: true });
  else siraOnbellegi.delete(yol);
  return tam;
}

export function olayEkle(
  k: Kokler,
  ad: string,
  olay: Omit<Olay, "sira" | "zaman">,
  saat: Saat = simdi,
  fs: Dosyalar = nodeFs,
): Olay {
  return olayEkleYol(isOlayGunluguYolu(k, ad), olay, saat, fs);
}

export function olaylariOku(k: Kokler, ad: string, sonra = 0, fs: Dosyalar = nodeFs): Olay[] {
  return gunlukSatirlari(isOlayGunluguYolu(k, ad), fs).olaylar.filter((o) => o.sira > sonra);
}

/** Birleşik günlüğü taşıma için klonda hazırlar. Asıl günlük yalnız dizin taşınırsa değişir. */
export function hazirlikOlaylariniBirlestir(k: Kokler, klon: Kokler, ad: string): Olay[] {
  const asil = gunlukSatirlari(isOlayGunluguYolu(k, ad), nodeFs);
  const hedef = isOlayGunluguYolu(klon, ad);
  let son = asil.olaylar.reduce((en, olay) => Math.max(en, olay.sira), 0);
  const eklenenler = olaylariOku(klon, ad).map((olay) => ({ ...olay, sira: ++son }));
  if (asil.metin !== "" || eklenenler.length > 0) {
    const ek = eklenenler.map((olay) => JSON.stringify(olay) + "\n").join("");
    atomikYaz(hedef, asil.metin + (ek !== "" && !asil.sonaNewlineVar ? "\n" : "") + ek, nodeFs);
  }
  return eklenenler;
}

// Keşif günlüğü: `kimlik` çıplak keşif kimliğidir; günlük yolu kesif/<kimlik>.olaylar.jsonl.
export function kesifOlayEkle(
  k: Kokler,
  kimlik: string,
  olay: Omit<Olay, "sira" | "zaman">,
  saat: Saat = simdi,
  fs: Dosyalar = nodeFs,
): Olay {
  return olayEkleYol(kesifGunlukYolu(k, kimlik), olay, saat, fs);
}

// `kimlik` çıplak keşif kimliğidir (günlük yolu kesif/<kimlik>.olaylar.jsonl).
export function kesifOlaylariOku(k: Kokler, kimlik: string, sonra = 0, fs: Dosyalar = nodeFs): Olay[] {
  return gunlukSatirlari(kesifGunlukYolu(k, kimlik), fs).olaylar.filter((o) => o.sira > sonra);
}

// ---- durum makinesi ----

export function gecis(kayit: IsKaydi, adim: Adim, yeni: AdimDurumu): IsKaydi {
  const eski = kayit.adimlar[adim];
  if (yeni === "bekliyor" && eski !== "suruyor") {
    throw new Error(`${adim}: ${eski} -> bekliyor geçersiz (geri dönüş için sifirla)`);
  }
  if ((yeni === "bitti" || yeni === "hata") && eski !== "suruyor") {
    throw new Error(`${adim}: ${eski} -> ${yeni} geçersiz (bitti/hata yalnız suruyor'dan)`);
  }
  if (yeni === "suruyor" && eski === "bitti") {
    throw new Error(`${adim}: bitmiş adım doğrudan yeniden başlatılamaz (önce sıfırla)`);
  }
  // Kapılar adıma girerken de, bitirirken de denetlenir (çalışırken kontrol sıfırlanmış olabilir).
  if (yeni === "suruyor" || yeni === "bitti") {
    if (adim === "seslendir" && kayit.onayli_metin_sha === null) {
      throw new Error("seslendir: onaylı metin yok");
    }
    if ((adim === "kur" || adim === "kontrol" || adim === "paket") && kayit.cekimler_sha === null) {
      throw new Error(`${adim}: çekimler kaydı yok`);
    }
    if (adim === "paket" && kayit.adimlar.kontrol !== "bitti") {
      throw new Error("paket: kontrol bitmedi");
    }
  }
  return { ...kayit, adimlar: { ...kayit.adimlar, [adim]: yeni } };
}

// Verilen adımları ve ADIMLAR sırasında en erken olandan sonraki her adımı bekliyor yapar.
export function sifirla(kayit: IsKaydi, adimlar: Adim[]): IsKaydi {
  if (adimlar.length === 0) return { ...kayit, adimlar: { ...kayit.adimlar } };
  const ilk = Math.min(...adimlar.map((a) => ADIMLAR.indexOf(a)));
  const yeni = { ...kayit.adimlar };
  for (const a of ADIMLAR.slice(ilk)) yeni[a] = "bekliyor";
  return { ...kayit, adimlar: yeni };
}

// ---- keşif ----

export function kesifOku(k: Kokler, kimlik: string, fs: Dosyalar = nodeFs): Kesif | null {
  const yol = kesifYolu(k, kimlik);
  const ham = jsonOku(yol, fs);
  if (ham === null) return null;
  return semayla(KesifSemasi, ham, yol);
}

export function kesifYaz(k: Kokler, kimlik: string, kesif: z.input<typeof KesifSemasi>, fs: Dosyalar = nodeFs): void {
  const yol = kesifYolu(k, kimlik);
  const gecerli = semayla(KesifSemasi, kesif, yol);
  atomikYaz(yol, JSON.stringify(gecerli, null, 1) + "\n", fs);
}

export function kesifListele(k: Kokler, fs: Dosyalar = nodeFs): string[] {
  return adlariListele(k.kesif, fs, (g) => (g.endsWith(".json") ? g.slice(0, -".json".length) : null));
}

// ---- yarıda kalanlar ----

export type OkunamayanKayit = { ad: string; neden: string };

export function yaridaKalanlariIsaretle(
  k: Kokler,
  saat: Saat = simdi,
  fs: Dosyalar = nodeFs,
): { isler: string[]; kesifler: string[]; okunamayan: OkunamayanKayit[] } {
  const isler: string[] = [];
  const kesifler: string[] = [];
  const okunamayan: OkunamayanKayit[] = [];
  for (const ad of isListele(k, fs)) {
    let kayit: IsKaydi | null;
    try {
      kayit = isOku(k, ad, fs);
    } catch (e) {
      okunamayan.push({ ad, neden: (e as Error).message });
      continue;
    }
    // Kuyruğa girmiş ama başlamamış (sirada) iş de yeniden başlatmada sonsuza dek "sirada" kalırdı.
    if (kayit === null || (kayit.durum !== "calisiyor" && kayit.durum !== "sirada")) continue;
    const adimlar = { ...kayit.adimlar };
    for (const a of ADIMLAR) if (adimlar[a] === "suruyor") adimlar[a] = "bekliyor";
    // Açık süre kayıtları "yarida" olur; bitiş ve süre bilinmez (uydurulmaz).
    const sureleri = kayit.adim_sureleri?.map((e) => (e.sonuc === "suruyor" ? { ...e, bitis: null, sure_ms: null, sonuc: "yarida" } : e));
    try {
      isYaz(k, ad, { ...kayit, durum: "yarida", adimlar, ...(sureleri !== undefined ? { adim_sureleri: sureleri } : {}), guncelleme: saat().toISOString() }, fs);
      isler.push(ad);
    } catch (e) {
      okunamayan.push({ ad, neden: `yazılamadı: ${(e as Error).message}` });
    }
  }
  for (const kimlik of kesifListele(k, fs)) {
    let kesif: Kesif | null;
    try {
      kesif = kesifOku(k, kimlik, fs);
    } catch (e) {
      okunamayan.push({ ad: `kesif-${kimlik}`, neden: (e as Error).message });
      continue;
    }
    if (kesif === null || (kesif.durum !== "calisiyor" && kesif.durum !== "taraniyor")) continue;
    try {
      kesifYaz(k, kimlik, {
        ...kesif, durum: "hata", hata: "yarıda kaldı", hata_asamasi: kesif.kesif_asamasi,
        kesif_asamasi: null, kalan_sure_tahmini_ms: null,
      }, fs);
      kesifler.push(kimlik);
    } catch (e) {
      okunamayan.push({ ad: `kesif-${kimlik}`, neden: `yazılamadı: ${(e as Error).message}` });
    }
  }
  return { isler, kesifler, okunamayan };
}

// ---- taslak ----

function taslakYolu(k: Kokler, ad: string, dosya: string): string {
  if (dosya === "" || dosya === "." || dosya === ".." || /[/\\\0]/.test(dosya)) {
    throw new GecersizGirdi(`geçersiz taslak dosya adı: ${dosya}`);
  }
  return path.join(isYolu(k, ad), "taslak", dosya);
}

export function taslakOku(k: Kokler, ad: string, dosya: string, fs: Dosyalar = nodeFs): string | null {
  const yol = taslakYolu(k, ad, dosya);
  // Ajanın bıraktığı sembolik bağ, dizin, FIFO ya da sert bağlı dosya okunmaz (FIFO okuması sunucuyu dondururdu).
  const r = duzDosyaOku(yol, fs.lstatSync);
  if (r.tur === "yok") return null;
  if (r.tur === "baska") throw new Error(`taslak dosyası düz dosya değil: ${dosya}`);
  return r.bytes.toString("utf8");
}

export function taslakYaz(k: Kokler, ad: string, dosya: string, icerik: string, fs: Dosyalar = nodeFs): void {
  atomikYaz(taslakYolu(k, ad, dosya), icerik, fs);
}
