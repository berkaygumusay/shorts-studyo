// Salt okunur iş medyası: anahtar → dosya eşlemesi, bağ reddi ve tek aralıklı Range.
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { Bulunamadi, Reddedildi } from "./hatalar.js";
import type { IsKaydi } from "./tipler.js";
import { gercekYol as gercekYolHam, goreliYolGecerli, icinde, isYolu, type Kokler } from "./yollar.js";

type KapakAnahtari = "kapak" | `kapak-${1 | 2 | 3 | 4 | 5 | 6}`;
export type MedyaAnahtari = "video" | "paylas" | "kareler" | "kanca" | "taslak" | "son-kare" | KapakAnahtari;
export const SON_KARE_ALT_YOL = path.join("ara", "cekim", "son-kare.jpg");

export function varyantMedyaYolu(k: Kokler, paket: string, kimlik: string) {
  if (!/^v-[1-3]$/.test(kimlik)) throw new Bulunamadi("medya bulunamadı");
  const kok = isPaketiKoku(k, paket);
  if (!fs.lstatSync(paket, { throwIfNoEntry: false })?.isDirectory()) throw new Reddedildi(REDDEDILDI);
  return koktenYol(paket, kok, { altYol: path.join("kancalar", `${kimlik}.mp4`), tur: "video/mp4" });
}

const REDDEDILDI = "medya reddedildi";

/** Bağ döngüsü (ELOOP) ya da dizin olmayan ara bileşen: sunucu hatası değil, reddedilen medya. */
function gercekYol(p: string): string {
  try {
    return gercekYolHam(p);
  } catch (e) {
    const kod = (e as NodeJS.ErrnoException).code;
    if (kod === "ELOOP" || kod === "ENOTDIR" || kod === "ENAMETOOLONG") throw new Reddedildi(REDDEDILDI);
    throw e;
  }
}

type Esleme = { altYol: string; tur: "video/mp4" | "image/jpeg" };

function kapakMi(anahtar: string): anahtar is KapakAnahtari {
  return /^(?:kapak|kapak-[1-6])$/.test(anahtar);
}

/** Anahtar → paket içi alt yol (iş ve inceleme paketi için ortak). `videoVar`: video/paylas anahtarları geçerli mi. */
function anahtarEsle(anahtar: string, ad: string, videoVar: boolean, taslakVar = false): Esleme {
  if (kapakMi(anahtar)) {
    if (!videoVar) throw new Bulunamadi("medya bulunamadı");
    const dosya = anahtar === "kapak" ? "kapak-1" : anahtar;
    return { altYol: path.join("kapak", `${dosya}.jpg`), tur: "image/jpeg" };
  }
  switch (anahtar) {
    case "taslak":
      if (!taslakVar) throw new Bulunamadi("medya bulunamadı");
      return { altYol: path.join("cikti", `${ad}-taslak.mp4`), tur: "video/mp4" };
    case "video":
    case "paylas":
      if (!videoVar) throw new Bulunamadi("medya bulunamadı");
      return { altYol: anahtar === "video" ? `${ad}.mp4` : `${ad}-paylas.mp4`, tur: "video/mp4" };
    case "kareler":
      return { altYol: path.join("kontrol", "kareler.jpg"), tur: "image/jpeg" };
    case "kanca":
      return { altYol: path.join("kontrol", "kanca-3sn.jpg"), tur: "image/jpeg" };
    default:
      throw new Bulunamadi("medya bulunamadı");
  }
}

/** Kök (gerçek yolu doğrulanmış) altında dosya yolu; üst dizinin gerçek yolu beklenen dizin değilse (ara bağ) reddedilir. */
function koktenYol(kok: string, kokGercek: string, { altYol, tur }: Esleme): { yol: string; tur: "video/mp4" | "image/jpeg" } {
  const yol = path.join(kok, altYol);
  const ustGercek = gercekYol(path.dirname(yol));
  const izinli = path.join(kokGercek, path.dirname(altYol));
  if (ustGercek !== izinli) throw new Reddedildi(REDDEDILDI);
  return { yol, tur };
}

/** İş kaydındaki paket yolu yalnız inceleme kökü altında çözülebilir. */
export function isPaketiKoku(k: Kokler, paket: string): string {
  const kok = gercekYol(paket);
  const inceleme = gercekYol(k.inceleme);
  if (!icinde(kok, inceleme) || kok === inceleme) throw new Reddedildi(REDDEDILDI);
  return kok;
}

export function medyaYolu(k: Kokler, ad: string, kayit: IsKaydi, anahtar: string): { yol: string; tur: "video/mp4" | "image/jpeg" } {
  const paketli = kapakMi(anahtar)
    ? kayit.asama === "bitti" && Boolean(kayit.paket)
    : kayit.durum === "bitti" && kayit.paket !== null;
  const e = anahtar === "son-kare"
    ? { altYol: SON_KARE_ALT_YOL, tur: "image/jpeg" as const }
    : anahtarEsle(anahtar, ad, paketli, true);

  let kok: string;
  let kokGercek: string;
  if (paketli && anahtar !== "taslak" && anahtar !== "son-kare") {
    kok = path.resolve(kayit.paket as string);
    kokGercek = isPaketiKoku(k, kok);
  } else {
    kok = isYolu(k, ad);
    kokGercek = gercekYol(kok);
    if (kokGercek !== path.join(gercekYol(k.isler), ad)) throw new Reddedildi(REDDEDILDI);
  }
  try {
    return koktenYol(kok, kokGercek, e);
  } catch (h) {
    if (anahtar === "taslak" && (h as NodeJS.ErrnoException).code === "ENOENT") throw new Bulunamadi("medya bulunamadı");
    throw h;
  }
}

/**
 * Uygulamanın işi olmayan `inceleme/<kimlik>/` paketinin medyası. Paket dizini `inceleme`nin doğrudan çocuğu olmalı
 * (kendisi bağ olamaz); gerisi iş paketiyle aynı kurallardır (üst dizin gerçek yolu, bağ ve sert bağ reddi: `medyaYaniti`).
 */
export function paketMedyaYolu(k: Kokler, kimlik: string, ad: string, anahtar: string): { yol: string; tur: "video/mp4" | "image/jpeg" } {
  const e = anahtarEsle(anahtar, ad, true);
  const kok = path.join(path.resolve(k.inceleme), kimlik);
  const kokGercek = gercekYol(kok);
  if (kokGercek !== path.join(gercekYol(k.inceleme), kimlik)) throw new Reddedildi(REDDEDILDI);
  return koktenYol(kok, kokGercek, e);
}

type Aralik = { bas: number; son: number } | "gecersiz" | "karsilanamaz";

function aralikCoz(range: string, boyut: number): Aralik {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (m === null) return "gecersiz"; // sözdizimi bozuk ya da çok aralık
  const [, a = "", b = ""] = m;
  if (a === "" && b === "") return "gecersiz";
  if (a === "") {
    const n = Number(b);
    if (n === 0 || boyut === 0) return "karsilanamaz";
    return { bas: Math.max(0, boyut - n), son: boyut - 1 };
  }
  const bas = Number(a);
  if (b !== "" && Number(b) < bas) return "gecersiz";
  if (bas >= boyut) return "karsilanamaz";
  return { bas, son: b === "" ? boyut - 1 : Math.min(Number(b), boyut - 1) };
}

function medyaAc(yol: string, sonKare: boolean): { fd: number; boyut: number } {
  for (let deneme = 0; ; deneme++) {
    let fd: number;
    try {
      fd = fs.openSync(yol, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new Bulunamadi("medya bulunamadı");
      throw new Reddedildi(REDDEDILDI);
    }
    try {
      const st = fs.fstatSync(fd);
      if (st.isFile() && st.nlink === 1) return { fd, boyut: st.size };
      // JPEG open ile fstat arasında atomik değiştiyse yeni inode'u bir kez aç.
      if (!sonKare || deneme !== 0 || !st.isFile() || st.nlink !== 0) throw new Reddedildi(REDDEDILDI);
    } catch (e) {
      fs.closeSync(fd);
      throw e;
    }
    fs.closeSync(fd);
  }
}

export function medyaYaniti(yol: string, tur: string, range: string | undefined, sonKare = false): Response {
  const { fd, boyut } = medyaAc(yol, sonKare);
  const baslik: Record<string, string> = { "Content-Type": tur, "Accept-Ranges": "bytes" };
  if (sonKare) baslik["Cache-Control"] = "no-store";
  const a = range === undefined ? "gecersiz" : aralikCoz(range, boyut);
  if (a === "karsilanamaz") {
    fs.closeSync(fd);
    return new Response(null, { status: 416, headers: { ...baslik, "Content-Range": `bytes */${boyut}` } });
  }
  if (boyut === 0) {
    fs.closeSync(fd);
    return new Response(null, { status: 200, headers: { ...baslik, "Content-Length": "0" } });
  }
  const { bas, son } = a === "gecersiz" ? { bas: 0, son: boyut - 1 } : a;
  const govde = Readable.toWeb(fs.createReadStream("", { fd, start: bas, end: son })) as unknown as ReadableStream<Uint8Array>;
  baslik["Content-Length"] = String(son - bas + 1);
  if (a !== "gecersiz") baslik["Content-Range"] = `bytes ${bas}-${son}/${boyut}`;
  return new Response(govde, { status: a === "gecersiz" ? 200 : 206, headers: baslik });
}

const LOGO_TURLERI = new Map([
  [".png", "image/png"], [".jpg", "image/jpeg"], [".jpeg", "image/jpeg"], [".svg", "image/svg+xml"],
]);

export function kanalLogoDosyasi(kok: string, logo: string | null): { yol: string; tur: string } | null {
  if (logo === null || !goreliYolGecerli(logo)) return null;
  const tur = LOGO_TURLERI.get(path.extname(logo).toLowerCase());
  if (tur === undefined) return null;
  const yol = path.join(kok, logo);
  try {
    if (!icinde(yol, kok) || fs.realpathSync.native(yol) !== yol) return null;
    const st = fs.lstatSync(yol);
    return st.isFile() && st.nlink === 1 ? { yol, tur } : null;
  } catch {
    return null;
  }
}

export function kanalLogoYaniti(kok: string, logo: string | null, range: string | undefined): Response {
  const dosya = kanalLogoDosyasi(kok, logo);
  if (dosya !== null) {
    try {
      return medyaYaniti(dosya.yol, dosya.tur, range);
    } catch {
      // Dosya denetimden sonra kaybolmuş veya değişmiş olabilir.
    }
  }
  throw new Bulunamadi("kanal logosu bulunamadı");
}
