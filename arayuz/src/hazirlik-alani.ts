import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { adGecerli, AZAMI_DISK_GB, diskBosGbOku, gercekYol, icinde, type Kokler } from "./yollar.js";

const YAN_KOKLER = ["kuyruk", "inceleme", "kesif", "islenen"] as const;

export function hazirlikKoku(env: Record<string, string | undefined> = process.env): string {
  return path.resolve(env.SHORTS_HAZIRLIK || path.join(os.homedir(), "Library", "Caches", "shorts-studyo", "hazirlik"));
}

function apfsMi(yol: string): boolean {
  return process.platform === "darwin" && spawnSync("/bin/df", ["-T", "apfs", yol], { stdio: "ignore" }).status === 0;
}

function hazirlikDizini(k: Kokler, kok: string): string | null {
  const dizin = gercekYol(kok);
  if (Object.values(k).some((yol) => {
    const korunan = gercekYol(yol);
    return icinde(dizin, korunan) || icinde(korunan, dizin);
  })) return null;
  fs.mkdirSync(dizin, { recursive: true, mode: 0o700 });
  const durum = fs.statSync(dizin);
  return durum.isDirectory() && durum.dev === fs.statSync(k.isler).dev && apfsMi(dizin) ? dizin : null;
}

export function onKosuUygun(k: Kokler, diskBosGb = () => diskBosGbOku(k), kok = hazirlikKoku()): boolean {
  if (process.platform !== "darwin") return false;
  try {
    return diskBosGb() >= AZAMI_DISK_GB && hazirlikDizini(k, kok) !== null;
  } catch {
    return false;
  }
}

function dizinAgaci(yol: string, dev?: number, kok = yol): unknown {
  const durum = fs.lstatSync(yol, { throwIfNoEntry: false });
  if (durum === undefined) return null;
  if (dev !== undefined && durum.dev !== dev) throw new Error("klon farklı birime geçiyor");
  if (durum.isSymbolicLink()) {
    const bag = fs.readlinkSync(yol);
    const hedef = path.resolve(path.dirname(yol), bag);
    if (yol === kok || path.isAbsolute(bag) || !icinde(hedef, kok) || !icinde(gercekYol(hedef), gercekYol(kok))) {
      throw new Error("bağ klon dışına çıkıyor");
    }
    return [durum.size, durum.mtimeMs, bag];
  }
  if (!durum.isDirectory() && !durum.isFile()) throw new Error("klonda özel dosya var");
  return [durum.size, durum.mtimeMs, durum.isDirectory()
    ? fs.readdirSync(yol).sort().map((ad) => [ad, dizinAgaci(path.join(yol, ad), dev, kok)])
    : null];
}

export function klonla(kaynak: string, hedef: string): boolean {
  try {
    if (fs.lstatSync(hedef, { throwIfNoEntry: false }) !== undefined) return false;
    const ust = path.dirname(path.resolve(hedef));
    const dev = fs.statSync(ust).dev;
    if (!apfsMi(ust) || dizinAgaci(kaynak, dev) === null) return false;
    try {
      if (spawnSync("/bin/cp", ["-c", "-R", path.resolve(kaynak), path.resolve(hedef)], { stdio: "ignore" }).status === 0 &&
          dizinAgaci(hedef, dev) !== null) return true;
    } catch {
      hazirlikKapat(hedef);
      return false;
    }
    hazirlikKapat(hedef);
  } catch {
    return false;
  }
  return false;
}

export function hazirlikAc(k: Kokler, ad: string, kok = hazirlikKoku()): { yol: string; k: Kokler; koklerDegismedi: () => boolean } | null {
  if (process.platform !== "darwin" || !adGecerli(ad)) return null;
  let yol: string | undefined;
  try {
    const dizin = hazirlikDizini(k, kok);
    if (dizin === null) return null;
    yol = fs.mkdtempSync(path.join(dizin, `${ad}-${Date.now()}-`));
    const klon = { depo: k.depo, isler: path.join(yol, "isler"), kuyruk: path.join(yol, "kuyruk"),
      inceleme: path.join(yol, "inceleme"), kesif: path.join(yol, "kesif"), islenen: path.join(yol, "islenen.jsonl") };
    fs.mkdirSync(klon.isler);
    const is = path.join(k.isler, ad);
    const isKlonu = path.join(klon.isler, ad);
    if (fs.lstatSync(is, { throwIfNoEntry: false }) === undefined) fs.mkdirSync(isKlonu);
    else if (!klonla(is, isKlonu)) throw new Error("iş klonlanamadı");
    for (const anahtar of YAN_KOKLER) {
      if (fs.lstatSync(k[anahtar], { throwIfNoEntry: false }) !== undefined && !klonla(k[anahtar], klon[anahtar])) {
        throw new Error("yan kök klonlanamadı");
      }
    }
    const imza = () => JSON.stringify(YAN_KOKLER.map((anahtar) => dizinAgaci(klon[anahtar])));
    const ozgun = imza();
    return { yol, k: klon, koklerDegismedi: () => {
      try {
        return imza() === ozgun;
      } catch {
        return false;
      }
    } };
  } catch {
    if (yol !== undefined) hazirlikKapat(yol);
    return null;
  }
}

export function hazirlikKapat(yol: string): void {
  fs.rmSync(yol, { recursive: true, force: true });
}
