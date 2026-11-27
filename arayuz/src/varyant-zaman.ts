import { z } from "zod";
import { Reddedildi } from "./hatalar.js";

const ZamanSemasi = z.object({
  duration: z.number().positive(),
  words: z.array(z.object({ word: z.string(), start: z.number().nonnegative(), end: z.number().nonnegative() })).min(1).max(1024),
});
type AnlatimZamanlari = z.infer<typeof ZamanSemasi>;
type Kelime = AnlatimZamanlari["words"][number];
type Nokta = { eski: number; yeni: number };

const sade = (s: string) => s.toLowerCase().replace(/\p{P}/gu, "").trim();
const sozcukler = (s: string) => s.split(/\s+/u).map(sade).filter(Boolean);

// Metindeki sırayı koruyan en uzun eşleşme, eksik veya fazladan döküm kelimelerini atlar.
function kelimeleriEsle(metin: string[], kelimeler: Kelime[]): Map<number, Kelime> {
  const sozler = kelimeler.map((k) => sade(k.word));
  const tablo = Array.from({ length: metin.length + 1 }, () => new Uint16Array(sozler.length + 1));
  for (let i = metin.length - 1; i >= 0; i--) {
    for (let j = sozler.length - 1; j >= 0; j--) {
      tablo[i]![j] = metin[i] === sozler[j]
        ? 1 + tablo[i + 1]![j + 1]!
        : Math.max(tablo[i + 1]![j]!, tablo[i]![j + 1]!);
    }
  }
  const sonuc = new Map<number, Kelime>();
  let i = 0;
  let j = 0;
  while (i < metin.length && j < sozler.length) {
    if (metin[i] === sozler[j]) sonuc.set(i++, kelimeler[j++]!);
    else if (tablo[i + 1]![j]! > tablo[i]![j + 1]!) i++;
    else j++;
  }
  return sonuc;
}

export function anlatimZamanlariniDogrula(ham: unknown): AnlatimZamanlari {
  const sonuc = ZamanSemasi.safeParse(ham);
  if (!sonuc.success) throw new Reddedildi("anlatım kelime zamanları okunamadı");
  const { words } = sonuc.data;
  if (words.some((k, i) => k.end < k.start || k.start < (words[i - 1]?.start ?? 0))) {
    throw new Reddedildi("anlatım kelime zamanlarının sırası geçersiz");
  }
  return sonuc.data;
}

function zamanlariHazirla({ duration, words }: AnlatimZamanlari, kanca: string, govde: string[]) {
  const kancaSozleri = sozcukler(kanca);
  const eslesen = kelimeleriEsle([...kancaSozleri, ...govde], words);
  const govdeZamanlari = govde.map((_, i) => eslesen.get(i + kancaSozleri.length));
  const sonKanca = [...eslesen].filter(([i]) => i < kancaSozleri.length).at(-1)?.[1];
  const ilkGovde = govdeZamanlari.find((k) => k !== undefined);
  const kancaSonu = govde.length === 0 ? duration : Math.min(sonKanca?.end ?? ilkGovde?.start ?? duration, ilkGovde?.start ?? duration, duration);
  return { duration, kancaSonu, govdeZamanlari };
}

export function zamanEsle(eskiHam: AnlatimZamanlari, yeniHam: AnlatimZamanlari, eskiKanca: string, yeniKanca: string, govdeMetni: string): (t: number) => number {
  const govde = sozcukler(govdeMetni);
  const eski = zamanlariHazirla(eskiHam, eskiKanca, govde);
  const yeni = zamanlariHazirla(yeniHam, yeniKanca, govde);
  const noktalar: Nokta[] = [{ eski: 0, yeni: 0 }];
  const ekle = (a: number, b: number) => {
    const son = noktalar.at(-1)!;
    if (a > son.eski && b > son.yeni && a < eski.duration && b < yeni.duration) noktalar.push({ eski: a, yeni: b });
  };
  ekle(eski.kancaSonu, yeni.kancaSonu);
  for (const [i, a] of eski.govdeZamanlari.entries()) {
    const b = yeni.govdeZamanlari[i];
    if (a && b) {
      ekle(a.start, b.start);
      ekle(a.end, b.end);
    }
  }
  noktalar.push({ eski: eski.duration, yeni: yeni.duration });
  return (t) => {
    if (t <= 0) return 0;
    const i = noktalar.findIndex((n) => n.eski >= t);
    if (i < 0) return yeni.duration + (t - eski.duration);
    const { eski: a, yeni: b } = noktalar[i - 1]!;
    const son = noktalar[i]!;
    return b + (t - a) / (son.eski - a) * (son.yeni - b);
  };
}

const nesne = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

export function zamanAlanlariniEsle(satir: Record<string, unknown>, alanlar: readonly string[], esle: (t: number) => number) {
  const sonuc = { ...satir };
  for (const alan of alanlar) {
    const t = satir[alan];
    if (typeof t === "number") sonuc[alan] = esle(t);
  }
  return sonuc;
}

export function zamanDizisiniEsle(dizi: unknown, alanlar: readonly string[], esle: (t: number) => number): unknown {
  return Array.isArray(dizi) ? dizi.map((satir) => nesne(satir) ? zamanAlanlariniEsle(satir, alanlar, esle) : satir) : dizi;
}
