import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { duzDosyaOku } from "./duz-dosya.js";
import { Reddedildi } from "./hatalar.js";

export function duzDosyaSha(yol: string): string | null {
  const mevcut = fs.lstatSync(yol, { throwIfNoEntry: false });
  if (mevcut === undefined) return null;
  if (!mevcut.isFile() || mevcut.nlink !== 1) throw new Reddedildi("yan koşu dosyası reddedildi");
  const fd = fs.openSync(yol, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const bilgi = fs.fstatSync(fd);
    if (!bilgi.isFile() || bilgi.nlink !== 1) throw new Reddedildi("yan koşu dosyası reddedildi");
    const sha = createHash("sha256");
    const parca = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      const n = fs.readSync(fd, parca);
      if (n === 0) return sha.digest("hex");
      sha.update(parca.subarray(0, n));
    }
  } finally {
    fs.closeSync(fd);
  }
}

export function yanKosuDizininiDenetle(dizin: string): void {
  const bilgi = fs.lstatSync(dizin, { throwIfNoEntry: false });
  if (bilgi !== undefined && !bilgi.isDirectory()) throw new Reddedildi("yan koşu dizini reddedildi");
}

export const KONTROL_DOSYALARI = ["KONTROL.md", "KONTROL.onceki.md", "kontrol/kareler.jpg", "kontrol/kanca-3sn.jpg", "kontrol/kare-0.2.png"];

type Yedek = { yol: string; kopya: string; sha: string | null };

export function dosyalariYedekle(dizin: string, yedek: string, dosyalar: string[]): Yedek[] {
  return dosyalar.map((alt, i) => {
    const yol = path.join(dizin, alt);
    const sha = duzDosyaSha(yol);
    const kopya = path.join(yedek, String(i));
    if (sha !== null) {
      fs.copyFileSync(yol, kopya, fs.constants.COPYFILE_EXCL);
      if (duzDosyaSha(kopya) !== sha) throw new Error("yan koşu yedeği doğrulanamadı");
    }
    return { yol, kopya, sha };
  });
}

export function geriYukle(dizin: string, yedekler: Yedek[]): string[] {
  const hatalar: string[] = [];
  for (const { yol, kopya, sha } of yedekler) {
    try {
      if (sha === null) fs.rmSync(yol, { force: true });
      else {
        if (duzDosyaSha(kopya) !== sha) throw new Error("yan koşu yedeği bozuldu");
        // Yedek doğrulanmış haliyle kalır. Geri yükleme de kesilirse yeniden denenebilir.
        const gecici = kopya + ".geri";
        try {
          fs.rmSync(gecici, { force: true });
          duzDosyayiKopyala(kopya, gecici);
          if (duzDosyaSha(gecici) !== sha) throw new Error("yan koşu yedeği kopyalanamadı");
          fs.renameSync(gecici, yol);
        } finally {
          fs.rmSync(gecici, { force: true });
        }
      }
      if (duzDosyaSha(yol) !== sha) throw new Error("geri yüklenen dosya doğrulanamadı");
    } catch {
      hatalar.push(path.relative(dizin, yol));
    }
  }
  return hatalar;
}

export function jsonYaz(yol: string, veri: unknown): void {
  metinYaz(yol, JSON.stringify(veri) + "\n");
}

export function metinYaz(yol: string, metin: string | Buffer): void {
  const gecici = `${yol}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(gecici, metin, { flag: "wx" });
    fs.renameSync(gecici, yol);
  } finally {
    fs.rmSync(gecici, { force: true });
  }
}

export function paketiDegistir(
  paket: string, ara: string, yeni: string, ad: string, kaydet: () => void,
  asamaDegisti?: (asama: "eski_ayrildi" | "yeni_yerinde") => void,
  kancalariKoru = false,
): void {
  if (path.dirname(yeni) !== ara || !fs.lstatSync(yeni).isDirectory() ||
      duzDosyaSha(path.join(yeni, `${ad}.mp4`)) === null) throw new Reddedildi("yeni paket reddedildi");
  yanKosuDizininiDenetle(paket);
  const kancalar = path.join(paket, "kancalar");
  const yeniKancalar = path.join(yeni, "kancalar");
  yanKosuDizininiDenetle(kancalar);
  yanKosuDizininiDenetle(yeniKancalar);
  if (kancalariKoru) {
    if (fs.existsSync(kancalar)) fs.cpSync(kancalar, yeniKancalar, { recursive: true, force: false, verbatimSymlinks: true });
  } else {
    fs.rmSync(yeniKancalar, { recursive: true, force: true });
  }
  const eski = path.join(ara, "eski");
  fs.renameSync(paket, eski);
  try {
    asamaDegisti?.("eski_ayrildi");
    fs.renameSync(yeni, paket);
    asamaDegisti?.("yeni_yerinde");
    kaydet();
  } catch (h) {
    if (fs.existsSync(paket)) fs.renameSync(paket, yeni);
    fs.renameSync(eski, paket);
    throw h;
  }
}

export function paketGeriAl(ad: string, paket: string, paketAra: string, eskiSha: string): void {
  yanKosuDizininiDenetle(paketAra);
  const eski = path.join(paketAra, "eski");
  yanKosuDizininiDenetle(eski);
  if (fs.existsSync(eski)) {
    if (duzDosyaSha(path.join(eski, `${ad}.mp4`)) !== eskiSha) throw new Error("eski paket videosu doğrulanamadı");
    if (fs.existsSync(paket)) fs.renameSync(paket, path.join(paketAra, "geri-alinan"));
    fs.renameSync(eski, paket);
  }
  if (duzDosyaSha(path.join(paket, `${ad}.mp4`)) !== eskiSha) throw new Error("geri yüklenen paket videosu doğrulanamadı");
}

export function jsonOku(yol: string, sinir: number): unknown {
  const ham = duzDosyaOku(yol, undefined, sinir);
  if (ham.tur === "yok") return undefined;
  if (ham.tur !== "dosya" || ham.kesik) throw new Reddedildi(`${path.basename(yol)} dosyası reddedildi`);
  try {
    return JSON.parse(ham.bytes.toString("utf8")) as unknown;
  } catch {
    throw new Reddedildi(`${path.basename(yol)} okunamadı`);
  }
}

export function duzDosyayiKopyala(kaynak: string, hedef: string): void {
  const bilgi = fs.lstatSync(kaynak, { throwIfNoEntry: false });
  if (!bilgi?.isFile() || bilgi.nlink !== 1) throw new Reddedildi(`${path.basename(kaynak)} dosyası reddedildi`);
  fs.copyFileSync(kaynak, hedef, fs.constants.COPYFILE_EXCL);
}
