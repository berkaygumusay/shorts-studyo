import fs from "node:fs";
import path from "node:path";
import { Bulunamadi, Reddedildi } from "../hatalar.js";
import { medyaYaniti } from "../medya.js";
import { type BolumPaketi } from "./paket.js";
import { PA_ONIZLEME } from "./pa-teslim.js";

const STIL = /^([a-z0-9-]{2,30})\.jpg$/;
const KARE = /^t_(\d{1,8}(?:\.\d{1,12})?)\.jpg$/;
const TESLIMLER = ["kapak", "youtube", "instagram", "final", "contact"] as const;
export const VURUS_TIK_YOLU = "preview/beat_flash.wav";
const ESKI_TESLIMLER = new Map([
  ["final", "publish/final.mp4"], ["kapak", "publish/cover.jpg"], ["contact", "review/contact.jpg"],
]);
type MedyaProfili = "bid" | "pa" | "pa-paket" | "pa-eski";

function altYol(anahtar: string, paket: BolumPaketi | null, profil: MedyaProfili): string | null {
  if (profil === "pa-eski") return ESKI_TESLIMLER.get(anahtar) ?? null;
  if (profil === "pa" || profil === "pa-paket") {
    if (anahtar === "vurus-tik") return VURUS_TIK_YOLU;
    if (anahtar === "onizleme") return PA_ONIZLEME;
    if (!anahtar.startsWith("stil-")) return profil === "pa-paket" ? ESKI_TESLIMLER.get(anahtar) ?? null : null;
  }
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

export function bolumMedyaYaniti(
  ep: string, anahtar: string, range: string | undefined, paket: BolumPaketi | null, profil: MedyaProfili = "bid",
): Response {
  const alt = altYol(anahtar, paket, profil);
  if (alt === null) throw new Bulunamadi("medya bulunamadı");
  const { yol } = duzBolumMedyasi(ep, alt);
  if (profil === "bid" && anahtar === "contact" && paket === null) throw new Bulunamadi("medya bulunamadı");
  const tur = anahtar === "vurus-tik" ? "audio/wav" : alt.endsWith(".mp4") ? "video/mp4" : "image/jpeg";
  return medyaYaniti(yol, tur, range);
}

export function bolumMedyalari(
  ep: string, bolum: string, paket: BolumPaketi | null, profil: MedyaProfili = "bid",
): Record<string, string> {
  const medya: Record<string, string> = {};
  const ekle = (anahtar: string) => {
    const alt = altYol(anahtar, paket, profil);
    if (alt === null || (profil === "bid" && anahtar === "contact" && paket === null)) return;
    try {
      const { st } = duzBolumMedyasi(ep, alt);
      if (st.size > 0) medya[anahtar] = `/api/bolum/${bolum}/medya/${anahtar}`;
    } catch (hata) {
      if (!(hata instanceof Bulunamadi || hata instanceof Reddedildi)) throw hata;
    }
  };
  if (profil === "pa-eski") {
    for (const anahtar of ESKI_TESLIMLER.keys()) ekle(anahtar);
    return medya;
  }
  if (profil === "pa" || profil === "pa-paket") {
    ekle("vurus-tik");
    ekle("onizleme");
  }
  for (const [dizin, desen, onek] of [["review/stil", STIL, "stil-"], ["review/kare", KARE, "kare-"]] as const) {
    if ((profil === "pa" || profil === "pa-paket") && onek !== "stil-") continue;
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
