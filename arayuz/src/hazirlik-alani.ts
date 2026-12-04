import { cocukBekle } from "./cocuk.js";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { hazirlikOlaylariniBirlestir, isOlayGunluguYolu, isSiliniyor, silinenIsAdi, SILINEN_ONEKI } from "./durum.js";
import { AltyapiHatasi } from "./hatalar.js";
import type { Olay } from "./tipler.js";
import { duzDosyaSha, jsonOku, jsonYaz } from "./yan-kosu.js";
import { adGecerli, AZAMI_DISK_GB, diskBosGbOku, gercekYol, icinde, type Kokler } from "./yollar.js";

const YAN_KOKLER = ["kuyruk", "inceleme", "kesif", "islenen"] as const;
const ALAN_DESENI = /^([a-z0-9][a-z0-9-]{0,63})-\d+-[a-zA-Z0-9]{6}$/u;
const ESKI_DESENI = /^\.tasinan-([a-z0-9][a-z0-9-]{0,63})-\d+$/u;
const GUNLUK_DESENI = /^\.tasima-([a-z0-9][a-z0-9-]{0,63})\.json$/u;
const GECICI_GUNLUK_DESENI = /^\.tasima-([a-z0-9][a-z0-9-]{0,63})\.json\.[a-f0-9-]{36}\.tmp$/u;
const TasimaGunlugu = z.strictObject({
  ad: z.string().refine(adGecerli),
  hazirlik: z.unknown(),
  eski: z.string(),
  zaman: z.number().int().nonnegative(),
});

export type HazirlikAlani = {
  yol: string;
  k: Kokler;
  koklerDegismedi: () => boolean;
  kaynakDegismedi: () => boolean;
};

export function hazirlikKoku(env: Record<string, string | undefined> = process.env): string {
  return path.resolve(env.SHORTS_HAZIRLIK || path.join(os.homedir(), "Library", "Caches", "shorts-studyo", "hazirlik"));
}

function apfsMi(yol: string): boolean {
  return process.platform === "darwin" && cocukBekle("/bin/df", ["-T", "apfs", yol], {}, ["ignore", "ignore", "ignore"]).status === 0;
}

function ayrikHazirlikYolu(k: Kokler, kok: string): string | null {
  const dizin = gercekYol(kok);
  if (Object.values(k).some((yol) => {
    const korunan = gercekYol(yol);
    return icinde(dizin, korunan) || icinde(korunan, dizin);
  })) return null;
  return dizin;
}

function hazirlikDizini(k: Kokler, kok: string): string | null {
  const dizin = ayrikHazirlikYolu(k, kok);
  if (dizin === null) return null;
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
    return [durum.ino, durum.ctimeMs, bag];
  }
  if (!durum.isDirectory() && !durum.isFile()) throw new Error("klonda özel dosya var");
  return [durum.dev, durum.ino, durum.size, durum.mtimeMs, durum.ctimeMs, durum.mode, durum.isDirectory()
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
      if (cocukBekle("/bin/cp", ["-c", "-R", path.resolve(kaynak), path.resolve(hedef)], {}, ["ignore", "ignore", "ignore"]).status === 0 &&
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

function isImzasi(yol: string, dev: number): string {
  const agac = dizinAgaci(yol, dev);
  const kayitSha = agac === null ? null : duzDosyaSha(path.join(yol, "is.json"));
  return createHash("sha256").update(JSON.stringify([kayitSha, agac])).digest("hex");
}

export function hazirlikAc(k: Kokler, ad: string, kok = hazirlikKoku()): HazirlikAlani | null {
  if (process.platform !== "darwin" || !adGecerli(ad)) return null;
  let yol: string | undefined;
  try {
    const dizin = hazirlikDizini(k, kok);
    if (dizin === null) return null;
    yol = fs.mkdtempSync(path.join(dizin, `${ad}-${Date.now()}-`));
    const klon = { ...k, isler: path.join(yol, "isler"), kuyruk: path.join(yol, "kuyruk"),
      inceleme: path.join(yol, "inceleme"), kesif: path.join(yol, "kesif"), islenen: path.join(yol, "islenen.jsonl") };
    fs.mkdirSync(klon.isler);
    const is = path.join(k.isler, ad);
    const isKlonu = path.join(klon.isler, ad);
    const dev = fs.statSync(k.isler).dev;
    const kaynakImzasi = isImzasi(is, dev);
    if (fs.lstatSync(is, { throwIfNoEntry: false }) === undefined) fs.mkdirSync(isKlonu);
    else if (!klonla(is, isKlonu)) throw new Error("iş klonlanamadı");
    // Klonun günlüğünde yalnız bu ön koşuda üretilen olaylar birikir.
    fs.rmSync(isOlayGunluguYolu(klon, ad), { force: true });
    for (const anahtar of YAN_KOKLER) {
      if (fs.lstatSync(k[anahtar], { throwIfNoEntry: false }) !== undefined && !klonla(k[anahtar], klon[anahtar])) {
        throw new Error("yan kök klonlanamadı");
      }
    }
    const imza = () => JSON.stringify(YAN_KOKLER.map((anahtar) => dizinAgaci(klon[anahtar])));
    const ozgun = imza();
    return {
      yol, k: klon,
      koklerDegismedi: () => {
        try {
          return imza() === ozgun;
        } catch {
          return false;
        }
      },
      kaynakDegismedi: () => isImzasi(is, dev) === kaynakImzasi,
    };
  } catch {
    if (yol !== undefined) hazirlikKapat(yol);
    return null;
  }
}

export function hazirlikKapat(yol: string): void {
  fs.rmSync(yol, { recursive: true, force: true });
}

export const tasimaGunluguYolu = (isler: string, ad: string): string => path.join(isler, `.tasima-${ad}.json`);

export function hazirligiTasi(k: Kokler, ad: string, alan: HazirlikAlani, tamamlandi?: (olaylar: Olay[]) => void): boolean {
  const asil = path.join(k.isler, ad);
  const hazirlik = path.join(alan.k.isler, ad);
  const gunluk = tasimaGunluguYolu(k.isler, ad);
  const zaman = Date.now();
  const eskiAd = `.tasinan-${ad}-${zaman}`;
  const eski = path.join(k.isler, eskiAd);
  let gunlukYazildi = false;
  let ayrildi = false;
  let olaylar: Olay[];
  try {
    const dev = fs.statSync(k.isler).dev;
    const kopya = fs.lstatSync(hazirlik);
    if (!kopya.isDirectory() || kopya.dev !== dev || fs.statSync(alan.yol).dev !== dev ||
        gercekYol(hazirlik) !== hazirlik || !alan.kaynakDegismedi() ||
        fs.lstatSync(gunluk, { throwIfNoEntry: false }) || fs.lstatSync(eski, { throwIfNoEntry: false })) return false;
    olaylar = hazirlikOlaylariniBirlestir(k, alan.k, ad);
    jsonYaz(gunluk, { ad, hazirlik, eski: path.join("isler", eskiAd), zaman });
    gunlukYazildi = true;
    if (fs.lstatSync(asil, { throwIfNoEntry: false }) !== undefined) {
      fs.renameSync(asil, eski);
      ayrildi = true;
    }
    fs.renameSync(hazirlik, asil);
  } catch {
    if (ayrildi) {
      try {
        fs.renameSync(eski, asil);
      } catch {
        throw new AltyapiHatasi(`iş taşıması geri alınamadı (${ad})`);
      }
    }
    if (gunlukYazildi) {
      try {
        fs.unlinkSync(gunluk);
      } catch {
        // Sonraki açılış dosyayı temizler.
      }
    }
    console.warn(`ön koşu taşınamadı (${ad})`);
    return false;
  }

  try {
    hazirlikKapat(eski);
    hazirlikKapat(alan.yol);
    fs.unlinkSync(gunluk);
  } catch {
    console.warn(`iş taşındı, taşıma artıkları açılışta temizlenecek (${ad})`);
  }
  tamamlandi?.(olaylar);
  return true;
}

function dizinGirdileri(yol: string): string[] {
  return fs.lstatSync(yol, { throwIfNoEntry: false })?.isDirectory() ? fs.readdirSync(yol) : [];
}

export function tasimaYedegiKaldiMi(isler: string, ad: string): boolean {
  return fs.lstatSync(tasimaGunluguYolu(isler, ad), { throwIfNoEntry: false }) !== undefined &&
    dizinGirdileri(isler).some((girdi) => ESKI_DESENI.exec(girdi)?.[1] === ad);
}

function hazirlikArtigi(hazirlik: unknown, kok: string | null, ad: string): string | null {
  if (typeof hazirlik !== "string") return null;
  const alan = path.dirname(path.dirname(hazirlik));
  try {
    if (path.dirname(alan) === kok && ALAN_DESENI.exec(path.basename(alan))?.[1] === ad &&
        hazirlik === path.join(alan, "isler", ad) && gercekYol(hazirlik) === hazirlik) return alan;
  } catch {
    // Çözülemeyen hazırlık yoluna dokunma.
  }
  return null;
}

function sonradanSilinmisDizin(isler: string, girdi: string, ad: string, tasimaZamani: number): boolean {
  if (silinenIsAdi(girdi) !== ad) return false;
  const zaman = girdi.slice(SILINEN_ONEKI.length + ad.length + 1);
  const milisaniye = /^\d+$/u.test(zaman) ? Number(zaman) : Date.parse(zaman);
  return Number.isSafeInteger(milisaniye) && milisaniye > tasimaZamani &&
    fs.lstatSync(path.join(isler, girdi), { throwIfNoEntry: false })?.isDirectory() === true;
}

export function tasimalariToparla(k: Kokler, kok: string, diskBosGb: () => number): void {
  const isler = gercekYol(k.isler);
  let hazirlikKoku: string | null = null;
  let alanlar: string[] = [];
  try {
    const dizin = ayrikHazirlikYolu(k, kok);
    if (dizin !== null) alanlar = dizinGirdileri(dizin).filter((ad) => ALAN_DESENI.test(ad));
    hazirlikKoku = dizin;
  } catch {
    console.warn("taşıma kurtarmasında hazırlık kökü okunamadı");
  }
  const girdiler = dizinGirdileri(isler);
  const gunlukler = girdiler.filter((ad) => GUNLUK_DESENI.test(ad));
  const eskiler = girdiler.filter((ad) => ESKI_DESENI.test(ad));
  const geciciler = girdiler.filter((ad) => GECICI_GUNLUK_DESENI.test(ad));
  if (gunlukler.length + eskiler.length + geciciler.length + alanlar.length === 0) return;

  let silinebilir = false;
  try {
    silinebilir = diskBosGb() >= AZAMI_DISK_GB;
  } catch {
    console.warn("taşıma kurtarmasında boş disk alanı okunamadı");
  }
  if (!silinebilir) console.warn(`taşıma artıkları ertelendi: disk boş alanı doğrulanamadı veya ${AZAMI_DISK_GB} GB altında`);

  const korunanAdlar = new Set<string>();
  const korunanHazirliklar = new Set<string>();
  for (const girdi of gunlukler) {
    const ad = GUNLUK_DESENI.exec(girdi)![1]!;
    const gunluk = path.join(isler, girdi);
    const asil = path.join(isler, ad);
    let dogrulandi = false;
    try {
      const veri = TasimaGunlugu.parse(jsonOku(gunluk, 16 * 1024));
      const eskiAd = `.tasinan-${ad}-${veri.zaman}`;
      const eski = path.join(isler, eskiAd);
      if (veri.ad !== ad || veri.eski !== path.join("isler", eskiAd)) throw new Error("geçersiz iş yedeği yolu");

      dogrulandi = true;
      const mevcut = fs.lstatSync(asil, { throwIfNoEntry: false });
      const yedek = fs.lstatSync(eski, { throwIfNoEntry: false });
      if ((mevcut && !mevcut.isDirectory()) || (yedek && !yedek.isDirectory())) {
        throw new Error("geçersiz iş dizini");
      }
      if (!mevcut && yedek) {
        const silinmis = isSiliniyor(isler, ad) || girdiler.some((g) => sonradanSilinmisDizin(isler, g, ad, veri.zaman));
        // Silme kurtarması kanıtı kaldırmadan önce eski kopyayı da temizle.
        if (silinmis) hazirlikKapat(eski);
        else fs.renameSync(eski, asil);
      }
      if (!silinebilir) continue;
      const alan = hazirlikArtigi(veri.hazirlik, hazirlikKoku, ad);
      if (alan === null) {
        korunanHazirliklar.add(ad);
      } else {
        const klon = fs.lstatSync(path.join(alan, "isler", ad), { throwIfNoEntry: false });
        if (klon && (!klon.isDirectory() || (mevcut && yedek))) throw new Error("iş taşımasının durumu belirsiz");
        hazirlikKapat(alan);
      }
      if (mevcut && yedek) hazirlikKapat(eski);
      fs.unlinkSync(gunluk);
    } catch {
      // Bozuk/çözülemeyen kayıtta işin tek kalan kopyası olabilecek artıklara dokunma.
      if (dogrulandi || !fs.lstatSync(asil, { throwIfNoEntry: false })?.isDirectory()) korunanAdlar.add(ad);
      console.warn(`iş taşıma günlüğü toparlanamadı (${ad})`);
    }
  }
  if (!silinebilir) return;

  const artiklariSil = (kok: string, adlar: string[], desen: RegExp): void => {
    for (const girdi of adlar) {
      if (korunanAdlar.has(desen.exec(girdi)![1]!)) continue;
      try {
        hazirlikKapat(path.join(kok, girdi));
      } catch {
        console.warn(`taşıma artığı silinemedi (${girdi})`);
      }
    }
  };
  artiklariSil(isler, eskiler, ESKI_DESENI);
  artiklariSil(isler, geciciler, GECICI_GUNLUK_DESENI);
  if (hazirlikKoku !== null) {
    artiklariSil(hazirlikKoku, alanlar.filter((g) => !korunanHazirliklar.has(ALAN_DESENI.exec(g)![1]!)), ALAN_DESENI);
  }
}
