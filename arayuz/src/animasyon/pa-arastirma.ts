import { createHash } from "node:crypto";
import { bagimsizKaynakSayisi, kaynakAlani } from "./kaynaklar.js";
import type { PaAnlatim, PaDogrulama, PaOlgular } from "./pa-semalar.js";

export const OLGULAR = "research/facts.json";
export const DOGRULAMA = "research/factcheck.json";

const TUR = { song_content: "sarki_icerigi", history: "tarihce", interpretation: "yorum" } as const;
export const olguEkranaUygun = (olgu: PaOlgular[number]) => olgu.kind === "song_content" || bagimsizKaynakSayisi(olgu.sources) >= 2;
export const sha256 = (metin: string) => createHash("sha256").update(metin, "utf8").digest("hex");

export function dogrulamaGirdisi(olgular: PaOlgular, anlatim: PaAnlatim) {
  const cumleler = anlatim.lines.map(({ id, part, text, say, facts }) => (
    { id, bolum: part, text, ...(say === undefined ? {} : { say }), facts }));
  return { cumleler, olgular };
}

export function dogrulamaOzeti(girdi: ReturnType<typeof dogrulamaGirdisi>, sonuc: PaDogrulama) {
  return sha256(JSON.stringify(["tum-olgular", girdi, sonuc]));
}

export function dogrulamaSonuclari(kayitlar: PaDogrulama["olgular"], cumle = false) {
  return new Map(kayitlar.map(({ id, durum, oneri }) => [
    id, { durum, ...(oneri === undefined ? {} : { oneri, ...(cumle ? { oneri_sha256: sha256(oneri) } : {}) }) },
  ]));
}

export function olguYaniti(olgular: PaOlgular, dogrulamalar: PaDogrulama["olgular"]) {
  const sonuclar = dogrulamaSonuclari(dogrulamalar);
  return olgular.map(({ id, claim, kind, sources }) => ({
    id, metin: claim, tur: TUR[kind],
    kaynaklar: sources.map((url) => ({ url, alan: kaynakAlani(url) })),
    bagimsiz_kaynak: bagimsizKaynakSayisi(sources),
    dogrulama: sonuclar.get(id) ?? { durum: "bekliyor" as const },
  }));
}

export function dogrulanmayanCumleler(anlatim: PaAnlatim, olgular: PaOlgular, dogrulama: PaDogrulama | null): string[] {
  const olguSonuclari = new Map(dogrulama?.olgular.map(({ id, durum }) => [id, durum]));
  const cumleSonuclari = new Map(dogrulama?.cumleler.map(({ id, durum }) => [id, durum]));
  const olguKayitlari = new Map(olgular.map((olgu) => [olgu.id, olgu]));
  return anlatim.lines.filter(({ id, facts }) => facts.length === 0 || cumleSonuclari.get(id) !== "gecti"
    || facts.some((kimlik) => {
      const olgu = olguKayitlari.get(kimlik);
      return olgu === undefined || !olguEkranaUygun(olgu) || olguSonuclari.get(kimlik) !== "gecti";
    })).map(({ id }) => id);
}
