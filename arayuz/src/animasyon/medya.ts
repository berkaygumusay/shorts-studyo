import fs from "node:fs";
import path from "node:path";
import { Bulunamadi, Reddedildi } from "../hatalar.js";
import { medyaYaniti } from "../medya.js";
import { type BolumPaketi } from "./paket.js";

const STIL = /^([a-z0-9-]{2,30})\.jpg$/;
const KARE = /^t_(\d{1,8}(?:\.\d{1,12})?)\.jpg$/;
const OCR_RET = /^(?:[1-9]|1[0-9]|20)$/u;
export const OCR_RET_YOLU = /^review\/ocr-ret\/([1-9]|1[0-9]|20)\.jpg$/u;

export function ocrRetAnahtari(alt: string): string {
  return `ocr-ret-${OCR_RET_YOLU.exec(alt)?.[1]}`;
}

const TESLIMLER = ["kapak", "youtube", "instagram", "final", "contact"] as const;

function altYol(anahtar: string, paket: BolumPaketi | null): string | null {
  switch (anahtar) {
    case "contact": return "review/contact.jpg";
    case "kapak": return paket?.kapak ?? null;
    case "youtube": return paket?.platformlar.youtube ?? null;
    case "instagram": return paket?.platformlar.instagram ?? null;
    case "final": return paket === null ? null : "publish/final.mp4";
  }
  if (anahtar.startsWith("stil-")) {
    const dosya = `${anahtar.slice(5)}.jpg`;
    if (dosya !== "karsilastirma.jpg" && STIL.test(dosya)) return `review/stil/${dosya}`;
  }
  if (anahtar.startsWith("kare-")) {
    const dosya = `t_${anahtar.slice(5)}.jpg`;
    if (KARE.test(dosya)) return `review/kare/${dosya}`;
  }
  if (anahtar.startsWith("ocr-ret-") && OCR_RET.test(anahtar.slice(8))) {
    return `review/ocr-ret/${anahtar.slice(8)}.jpg`;
  }
  return null;
}

export function duzBolumMedyasi(ep: string, alt: string) {
  let ust = ep;
  for (const parca of path.dirname(alt).split("/")) {
    ust = path.join(ust, parca);
    const st = fs.lstatSync(ust, { throwIfNoEntry: false });
    if (st === undefined) throw new Bulunamadi("medya bulunamadı");
    if (!st.isDirectory()) throw new Reddedildi("medya reddedildi");
  }
  const yol = path.join(ep, alt);
  const st = fs.lstatSync(yol, { throwIfNoEntry: false });
  if (st === undefined) throw new Bulunamadi("medya bulunamadı");
  if (!st.isFile() || st.nlink !== 1) throw new Reddedildi("medya reddedildi");
  return { yol, st };
}

export function bolumMedyaYaniti(ep: string, anahtar: string, range: string | undefined, paket: BolumPaketi | null): Response {
  const alt = altYol(anahtar, paket);
  if (alt === null) throw new Bulunamadi("medya bulunamadı");
  const { yol } = duzBolumMedyasi(ep, alt);
  if (anahtar === "contact" && paket === null) throw new Bulunamadi("medya bulunamadı");
  return medyaYaniti(yol, alt.endsWith(".mp4") ? "video/mp4" : "image/jpeg", range);
}

export function bolumMedyalari(ep: string, bolum: string, paket: BolumPaketi | null): Record<string, string> {
  const medya: Record<string, string> = {};
  const ekle = (anahtar: string) => {
    const alt = altYol(anahtar, paket);
    if (alt === null || (anahtar === "contact" && paket === null)) return;
    try {
      const { st } = duzBolumMedyasi(ep, alt);
      if (st.size > 0) medya[anahtar] = `/api/bolum/${bolum}/medya/${anahtar}`;
    } catch (hata) {
      if (!(hata instanceof Bulunamadi || hata instanceof Reddedildi)) throw hata;
    }
  };
  for (const [dizin, desen, onek] of [["review/stil", STIL, "stil-"], ["review/kare", KARE, "kare-"]] as const) {
    const review = fs.lstatSync(path.join(ep, "review"), { throwIfNoEntry: false });
    if (!review?.isDirectory() || !fs.lstatSync(path.join(ep, dizin), { throwIfNoEntry: false })?.isDirectory()) continue;
    for (const dosya of fs.readdirSync(path.join(ep, dizin))) {
      const kimlik = desen.exec(dosya)?.[1];
      if (kimlik !== undefined) ekle(onek + kimlik);
    }
  }
  for (const anahtar of TESLIMLER) ekle(anahtar);
  return medya;
}
