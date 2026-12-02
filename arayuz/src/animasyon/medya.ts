import fs from "node:fs";
import path from "node:path";
import { Bulunamadi, Reddedildi } from "../hatalar.js";
import { medyaYaniti } from "../medya.js";
import { bolumAltDizini } from "./araclar.js";

const STIL = /^([a-z0-9-]{2,30})\.jpg$/;
const KARE = /^t_(\d{1,8}(?:\.\d{1,12})?)\.jpg$/;

function altYol(anahtar: string): string | null {
  if (anahtar === "contact") return "review/contact.jpg";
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

export function bolumMedyaYaniti(ep: string, anahtar: string, range: string | undefined): Response {
  const alt = altYol(anahtar);
  if (alt === null) throw new Bulunamadi("medya bulunamadı");
  if (!bolumAltDizini(ep, path.dirname(alt))) {
    if (fs.lstatSync(path.join(ep, "review"), { throwIfNoEntry: false }) !== undefined) {
      const review = path.join(ep, "review");
      const altDizin = path.dirname(alt).split("/")[1];
      if (!fs.lstatSync(review).isDirectory() || (altDizin !== undefined &&
        fs.lstatSync(path.join(review, altDizin), { throwIfNoEntry: false }) !== undefined)) {
        throw new Reddedildi("medya reddedildi");
      }
    }
    throw new Bulunamadi("medya bulunamadı");
  }
  return medyaYaniti(path.join(ep, alt), "image/jpeg", range);
}

export function bolumMedyalari(ep: string, bolum: string): Record<string, string> {
  const medya: Record<string, string> = {};
  const ekle = (anahtar: string) => {
    const alt = altYol(anahtar);
    if (alt === null || !bolumAltDizini(ep, path.dirname(alt))) return;
    const st = fs.lstatSync(path.join(ep, alt), { throwIfNoEntry: false });
    if (st?.isFile() && st.nlink === 1) medya[anahtar] = `/api/bolum/${bolum}/medya/${anahtar}`;
  };
  for (const [dizin, desen, onek] of [["review/stil", STIL, "stil-"], ["review/kare", KARE, "kare-"]] as const) {
    if (!bolumAltDizini(ep, dizin)) continue;
    for (const dosya of fs.readdirSync(path.join(ep, dizin))) {
      const kimlik = desen.exec(dosya)?.[1];
      if (kimlik !== undefined) ekle(onek + kimlik);
    }
  }
  ekle("contact");
  return medya;
}
