import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Bulunamadi, Cakisma } from "../hatalar.js";
import { ekJsonOku } from "../is-ekleri.js";
import type { Kanal } from "../kanallar.js";
import type { Olay } from "../tipler.js";

export type AnimasyonKanali = Extract<Kanal, { uretim_turu: "animasyon" }>;

const SINIF_ADLARI = new Map([
  ["film-dizi", "Film ve Dizi"], ["spor", "Spor"], ["oyun", "Oyun"], ["muzik-konser", "Müzik ve Konser"],
  ["siyaset", "Siyaset"], ["teknoloji", "Teknoloji"],
]);

export function siniflar(kanal: AnimasyonKanali) {
  return Object.entries(kanal.animasyon.siniflar ?? {}).map(([kimlik, sinif]) => ({
    kimlik, ad: SINIF_ADLARI.get(kimlik) ?? kimlik, program_adi: sinif.program_adi, acik: sinif.acik,
  }));
}

export function acikSinif(kanal: AnimasyonKanali, kimlik: string) {
  const sinif = kanal.animasyon.siniflar?.[kimlik];
  if (sinif === undefined || !Object.hasOwn(kanal.animasyon.siniflar ?? {}, kimlik)) throw new Bulunamadi("sınıf bulunamadı");
  if (sinif.acik !== true) throw new Cakisma("sınıf kapalı", "sinif_kapali");
  return { kimlik, program_adi: sinif.program_adi };
}

export function bolumlerKoku(kanallarKoku: string, kanal: AnimasyonKanali): string {
  let yol = kanallarKoku;
  for (const parca of [kanal.kimlik, "bolumler"]) {
    const kok = fs.lstatSync(yol, { throwIfNoEntry: false });
    if (!kok?.isDirectory()) throw new Bulunamadi("kanal çalışma alanı bulunamadı");
    yol = path.join(yol, parca);
  }
  const bolumler = fs.lstatSync(yol, { throwIfNoEntry: false });
  if (bolumler !== undefined && !bolumler.isDirectory()) throw new Bulunamadi("kanal çalışma alanı bulunamadı");
  return yol;
}

const BolumKunye = z.object({
  bolum: z.string(), kanal: z.string(), sinif: z.string(),
  olusturuldu: z.iso.datetime({ offset: true }),
  seri: z.string().optional(), karakter: z.string().optional(),
});

export function bolumOku(kanal: AnimasyonKanali, kok: string, bolum: string) {
  const dizin = path.join(kok, bolum);
  if (!fs.lstatSync(dizin, { throwIfNoEntry: false })?.isDirectory()) throw new Bulunamadi("bölüm bulunamadı");
  const kayit = BolumKunye.safeParse(ekJsonOku(path.join(dizin, "bolum.json"))).data;
  if (kayit?.bolum !== bolum || kayit.kanal !== kanal.kimlik) throw new Bulunamadi("bölüm bulunamadı");
  acikSinif(kanal, kayit.sinif);
  return kayit;
}

export function bolumOlaylari(kayit: z.infer<typeof BolumKunye>, sonra: number): Olay[] {
  return sonra < 1
    ? [{ sira: 1, zaman: new Date(kayit.olusturuldu).toISOString(), tur: "durum", ileti: "bölüm açıldı" }]
    : [];
}

export const bolumKanali = (kanal: AnimasyonKanali, bolum: string): string => `bolum:${kanal.kimlik}:${bolum}`;
