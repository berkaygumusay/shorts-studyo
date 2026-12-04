import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Bulunamadi, Cakisma } from "../hatalar.js";
import { ekJsonOku } from "../is-ekleri.js";
import type { Kanal } from "../kanallar.js";
import type { Olay } from "../tipler.js";

export type AnimasyonKanali = Extract<Kanal, { uretim_turu: "animasyon" }>;

export function akisTuru(kanal: AnimasyonKanali): "bid" | "pa" {
  if (kanal.animasyon.akis !== undefined) return kanal.animasyon.akis;
  if (kanal.animasyon.siniflar !== undefined) return "bid";
  throw new Bulunamadi("animasyon akışı bulunamadı");
}

export function slug(metin: string, yedek: string): string {
  return metin.toLowerCase().replace(/ı/g, "i").normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || yedek;
}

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

const TemelBolum = z.object({ bolum: z.string(), kanal: z.string(), olusturuldu: z.iso.datetime({ offset: true }) });
const BidBolum = TemelBolum.extend({
  sinif: z.string(),
  seri: z.string().optional(), karakter: z.string().optional(),
});
// Kapağa güvenilir bindirmeyle basılır: PA metinleri gibi denetim, biçim (bidi, sıfır genişlik) ve satır ayırıcı karakteri taşıyamaz.
const SarkiAdi = z.string().trim().min(1).max(100)
  .refine((s) => !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(s), "şarkı adı denetim veya biçim karakteri içeremez");
const SarkiYili = z.int().min(1900).refine((yil) => yil <= new Date().getFullYear());
export const PaBolumGirdisi = z.strictObject({ sarki_adi: SarkiAdi, sanatci: SarkiAdi, yil: SarkiYili });
const PaBolum = TemelBolum.strict().extend({
  profil: z.string().optional(),
  sarki: z.strictObject({ ad: SarkiAdi, sanatci: SarkiAdi, yil: SarkiYili }),
});

export function bolumOku(kanal: AnimasyonKanali, kok: string, bolum: string, akis: "bid"): z.infer<typeof BidBolum>;
export function bolumOku(kanal: AnimasyonKanali, kok: string, bolum: string, akis: "pa"): z.infer<typeof PaBolum>;
export function bolumOku(kanal: AnimasyonKanali, kok: string, bolum: string): z.infer<typeof BidBolum> | z.infer<typeof PaBolum>;
export function bolumOku(kanal: AnimasyonKanali, kok: string, bolum: string, akis = akisTuru(kanal)) {
  if (akis !== akisTuru(kanal)) throw new Cakisma("bu uç farklı bir animasyon akışı gerektirir", "uretim_turu");
  const dizin = path.join(kok, bolum);
  if (!fs.lstatSync(dizin, { throwIfNoEntry: false })?.isDirectory()) throw new Bulunamadi("bölüm bulunamadı");
  const kayit = (akis === "bid" ? BidBolum : PaBolum).safeParse(ekJsonOku(path.join(dizin, "bolum.json"))).data;
  if (kayit?.bolum !== bolum || kayit.kanal !== kanal.kimlik) throw new Bulunamadi("bölüm bulunamadı");
  if ("sinif" in kayit) acikSinif(kanal, kayit.sinif);
  return kayit;
}

export function bolumOlaylari(kayit: z.infer<typeof TemelBolum>, sonra: number): Olay[] {
  return sonra < 1
    ? [{ sira: 1, zaman: new Date(kayit.olusturuldu).toISOString(), tur: "durum", ileti: "bölüm açıldı" }]
    : [];
}

export const bolumKanali = (kanal: AnimasyonKanali, bolum: string): string => `bolum:${kanal.kimlik}:${bolum}`;
