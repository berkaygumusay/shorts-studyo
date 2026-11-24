// Uygulamanın üretmediği `inceleme/<tarih>-<ad>/` paketlerinin SALT OKUNUR görünümü (komut satırıyla üretilmiş videolar).
// Hiçbir yol dosya yazmaz, oluşturmaz, taşımaz; paket içeriği güvenilmez ajan çıktısıdır.
import fs from "node:fs";
import path from "node:path";
import { duzDosyaOku } from "./duz-dosya.js";
import { duzOku, EK_AZAMI, kes } from "./is-ekleri.js";
import { paketMedyaYolu } from "./medya.js";
import type { PaketAyrintisi, PaketOzeti, Yayin } from "./tipler.js";
import { gercekYol, type Kokler } from "./yollar.js";

export const PAKET_AZAMI = 200;
const KIMLIK_DESENI = /^(\d{4})-(\d{2})-(\d{2})-([a-z0-9][a-z0-9-]{0,63})$/;
const YAYIN_AZAMI = 1024 * 1024; // bundan büyük YAYIN.md ayrıştırılmaz (paket.py'nin yazdığı dosya bunun çok altındadır)

/** Kimlik deseni + geçerli takvim günü; değilse null. */
export function kimlikCoz(kimlik: string): { tarih: string; ad: string } | null {
  const m = KIMLIK_DESENI.exec(kimlik);
  if (m === null) return null;
  const [, y = "", a = "", g = "", ad = ""] = m;
  const d = new Date(0);
  d.setUTCFullYear(Number(y), Number(a) - 1, Number(g));
  if (d.getUTCFullYear() !== Number(y) || d.getUTCMonth() !== Number(a) - 1 || d.getUTCDate() !== Number(g)) return null;
  return { tarih: `${y}-${a}-${g}`, ad };
}

/**
 * Uygulamanın işleri iş ekranında görünür, burada değil: (1) işin `paket` alanı aynı gerçek yolu gösteriyorsa; (2) paket henüz
 * yazılmamışken (üretimde, hatalı, durdurulmuş) aynı `ad`lı OKUNAKLI bir iş kaydı var ve kaydın YEREL oluşturma günü paket gününden
 * eski ya da eşitse (paket.py yerel bugünün tarihini kullanır). Daha eski tarihli komut satırı paketi ya da kaydı olmayan paket kalır.
 */
export type Dislama = {
  yollar: Set<string>;
  kayit: (ad: string) => { paket: string | null; olusturma: string } | null;
};

export function uygulamaPaketleri(paketler: (string | null)[]): Set<string> {
  const s = new Set<string>();
  for (const p of paketler) {
    if (p === null) continue;
    try {
      s.add(gercekYol(p));
    } catch {
      /* çözülemeyen yol hiçbir paketle eşleşmez */
    }
  }
  return s;
}

/** ISO zaman damgasının YEREL takvim günü (`yyyy-aa-gg`); çözülemezse null. */
export function yerelGun(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const iki = (n: number): string => String(n).padStart(2, "0");
  return `${String(d.getFullYear()).padStart(4, "0")}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

function yarimPaketMi(dislama: Dislama, ad: string, paketGunu: string): boolean {
  let r: { paket: string | null; olusturma: string } | null = null;
  try {
    r = dislama.kayit(ad);
  } catch {
    return false; // okunamayan kayıt hiçbir şeyi dışlamaz
  }
  if (r === null || r.paket !== null) return false;
  const g = yerelGun(r.olusturma);
  return g !== null && g <= paketGunu;
}

/** Dizin içinde bu ad HARFİ HARFİNE var mı (büyük/küçük harfi duyarsız dosya sistemi `Bigfoot.mp4`'ü `bigfoot.mp4` saymasın). */
export function tamAdVar(dizin: string, ad: string): boolean {
  try {
    return fs.readdirSync(dizin).includes(ad);
  } catch {
    return false;
  }
}

function duzDosyaMi(yol: string): boolean {
  try {
    const st = fs.lstatSync(yol);
    return st.isFile() && st.nlink === 1 && tamAdVar(path.dirname(yol), path.basename(yol));
  } catch {
    return false;
  }
}

/** Listeleme kurallarını sağlayan paket (gerçek yolu `dislanan` içinde olmayan, kendisi bağ olmayan, düz `<ad>.mp4`'lü); yoksa null. */
export function paketBul(k: Kokler, kimlik: string, dislama: Dislama): (PaketOzeti & { dizin: string }) | null {
  const c = kimlikCoz(kimlik);
  if (c === null) return null;
  try {
    const kok = gercekYol(k.inceleme);
    const dizin = path.join(kok, kimlik);
    const st = fs.lstatSync(dizin);
    if (!st.isDirectory()) return null; // bağ, dosya vb. değil
    if (gercekYol(dizin) !== dizin || dislama.yollar.has(dizin) || yarimPaketMi(dislama, c.ad, c.tarih)) return null;
    if (!duzDosyaMi(path.join(dizin, `${c.ad}.mp4`))) return null;
    return { kimlik, ad: c.ad, tarih: c.tarih, dizin };
  } catch {
    return null;
  }
}

export function paketleriListele(k: Kokler, dislama: Dislama): PaketOzeti[] {
  let adlar: string[];
  try {
    adlar = fs.readdirSync(gercekYol(k.inceleme));
  } catch (e) {
    const kod = (e as NodeJS.ErrnoException).code;
    if (kod === "ENOENT" || kod === "ENOTDIR") return [];
    throw e;
  }
  const liste: PaketOzeti[] = [];
  for (const a of adlar) {
    const p = paketBul(k, a, dislama);
    if (p !== null) liste.push({ kimlik: p.kimlik, ad: p.ad, tarih: p.tarih });
  }
  const sirala = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  liste.sort((a, b) => sirala(b.tarih, a.tarih) || sirala(a.ad, b.ad));
  return liste.slice(0, PAKET_AZAMI);
}

/** Bir medya anahtarı güvenle sunulabilir mi (aynı yol kuralı + düz tek bağlı dosya)? */
function medyaVar(k: Kokler, kimlik: string, ad: string, anahtar: string): boolean {
  try {
    return duzDosyaMi(paketMedyaYolu(k, kimlik, ad, anahtar).yol);
  } catch {
    return false;
  }
}

export function paketOku(k: Kokler, kimlik: string, dislama: Dislama): PaketAyrintisi | null {
  const p = paketBul(k, kimlik, dislama);
  if (p === null) return null;
  // Boyut okumadan önce sınırlanır: KONTROL.md'nin yalnız ilk 64 KB'ı, YAYIN.md en çok YAYIN_AZAMI okunur.
  const rapor = duzOku(path.join(p.dizin, "KONTROL.md"), EK_AZAMI + 4);
  const yayin = duzOkuSinirli(path.join(p.dizin, "YAYIN.md"), YAYIN_AZAMI);
  return {
    kimlik: p.kimlik,
    ad: p.ad,
    tarih: p.tarih,
    dizin: p.dizin,
    yayin: yayin === null ? null : yayinAyristir(yayin.toString("utf8")),
    kontrol_raporu: rapor === null ? null : kes(rapor.toString("utf8")),
    medya: { video: true, paylas: medyaVar(k, kimlik, p.ad, "paylas"), kareler: medyaVar(k, kimlik, p.ad, "kareler"), kanca: medyaVar(k, kimlik, p.ad, "kanca") },
  };
}

/** `enFazla` bayttan büyük dosya okunmaz (null): ayrıştırma yarım metinle yapılmaz. */
function duzOkuSinirli(yol: string, enFazla: number): Buffer | null {
  try {
    const o = duzDosyaOku(yol, undefined, enFazla);
    return o.tur === "dosya" && o.kesik !== true ? o.bytes : null;
  } catch {
    return null;
  }
}

const BASLIKLAR = "## Başlık önerileri";
const ACIKLAMA = "## Açıklama taslağı";
const YORUM = "## Sabit yorum önerisi";
const NOTLAR = "## Notlar";

/**
 * `bin/paket.py`'nin yazdığı YAYIN.md: numaralı başlık listesi + iki çitli blok. Bölüm sonu bir sonraki `## ` satırıdır;
 * çit kapanışı o satırdan (ya da dosya sonundan) önceki SON çit satırıdır. Bölüm eksik, yinelenen ya da bozuksa null döner
 * (varsayılan metin uydurulmaz). Sonuç güvenilmez ajan metnidir: yorumlanmaz, yalnız 64 KB'ye kesilir.
 */
export function yayinAyristir(metin: string): Yayin | null {
  const satirlar = metin.split(/\r?\n/);
  const bolumler = new Map<string, string[]>();
  let simdiki: string[] | null = null;
  const sira: { baslik: string; bilinen: boolean }[] = []; // `## ` başlıkları, görüldükleri sırayla
  for (const s of satirlar) {
    if (s.startsWith("## ")) {
      const baslik = s.trimEnd();
      if (baslik === BASLIKLAR || baslik === ACIKLAMA || baslik === YORUM) {
        if (bolumler.has(baslik)) return null; // yinelenen bölüm belirsizdir
        simdiki = [];
        bolumler.set(baslik, simdiki);
        sira.push({ baslik, bilinen: true });
      } else {
        simdiki = null;
        sira.push({ baslik, bilinen: false });
      }
      continue;
    }
    simdiki?.push(s);
  }
  // Bilinen bölümlerin arasına giren bilinmeyen `## ` başlığı bölümü bölerdi (içerik eksik kalır): belirsiz, null.
  // Son bilinen bölümden sonra yalnız `## Notlar` gelebilir (başka başlık, bölümün gövdesini ikiye bölerdi).
  let ilk = -1, son = -1;
  sira.forEach((h, i) => {
    if (!h.bilinen) return;
    if (ilk < 0) ilk = i;
    son = i;
  });
  if (ilk >= 0 && sira.slice(ilk, son + 1).some((h) => !h.bilinen)) return null;
  if (son >= 0 && sira.slice(son + 1).some((h) => h.baslik !== NOTLAR)) return null;
  const bs = bolumler.get(BASLIKLAR);
  const ac = bolumler.get(ACIKLAMA);
  const yr = bolumler.get(YORUM);
  if (bs === undefined || ac === undefined || yr === undefined) return null;

  const basliklar: string[] = [];
  for (const s of bs) {
    if (s.trim() === "") continue;
    const m = /^(\d+)\. (.+)$/.exec(s);
    if (m === null || Number(m[1]) !== basliklar.length + 1) return null;
    basliklar.push(m[2] ?? "");
  }
  if (basliklar.length === 0) return null;

  const aciklama = citliBlok(ac);
  const sabitYorum = citliBlok(yr);
  if (aciklama === null || sabitYorum === null) return null;
  return { basliklar: basliklar.map(kes), aciklama: kes(aciklama), sabit_yorum: kes(sabitYorum) };
}

/** İlk çit satırı ile son çit satırı arası; çit çifti yoksa null. Çitten önce/sonra yalnız boş satır olabilir. */
function citliBlok(satirlar: string[]): string | null {
  const acilis = satirlar.findIndex((s) => /^```[^`]*$/.test(s));
  if (acilis < 0 || satirlar.slice(0, acilis).some((s) => s.trim() !== "")) return null;
  let kapanis = -1;
  for (let i = satirlar.length - 1; i > acilis; i--) {
    if (satirlar[i] === "```") {
      kapanis = i;
      break;
    }
  }
  if (kapanis < 0 || satirlar.slice(kapanis + 1).some((s) => s.trim() !== "")) return null;
  return satirlar.slice(acilis + 1, kapanis).join("\n");
}
