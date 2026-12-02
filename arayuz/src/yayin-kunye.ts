import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { CEKIMLER_AZAMI, donmusTabloOku, guvenliIsDizini, isJsonOku } from "./cekimler-oku.js";
import { sfxDosyasi } from "./dondur.js";
import { Cakisma } from "./hatalar.js";
import { EK_AZAMI } from "./is-ekleri.js";
import type { IsKaydi } from "./tipler.js";
import { duzDosyaSha } from "./yan-kosu.js";
import { gercekYol, type Kokler } from "./yollar.js";

const Satir = z.string().regex(/^[^\r\n]+$/).refine((s) => s.trim().length > 0);
const Klip = z.object({ kanal: Satir, etiket: Satir, url: z.url({ protocol: /^https?$/ }) });
const SesKunyesi = z.object({ ad: Satir, sanatci: Satir, lisans: z.object({ tur: Satir, kaynak: Satir }) });
const SesOzeti = { boyut: z.number().int().positive(), sha256: z.string().regex(/^[0-9a-f]{64}$/) };
const Muzik = z.discriminatedUnion("gecici", [
  z.object({ gecici: z.literal(true), ...SesOzeti }),
  SesKunyesi.extend({ gecici: z.literal(false), kimlik: z.string(), ...SesOzeti }),
]);
const Sfx = SesKunyesi.extend({ kimlik: z.string() });
const SfxYolu = /^ses\/sfx\/(m-[a-z0-9]{10})\.wav$/;

function sesSatiri(tur: "Müzik" | "SFX", ses: z.infer<typeof SesKunyesi>): string {
  return `- **${tur}:** ${ses.ad} — ${ses.sanatci} (lisans: ${ses.lisans.tur}, kaynak: ${ses.lisans.kaynak})`;
}

function muzikSatiri(dizin: string, secim: IsKaydi["muzik_secim"]): string[] {
  const muzikJson = path.join(dizin, "ses", "muzik.json");
  const yol = path.join(dizin, "ses", "muzik.wav");
  const bilgi = fs.lstatSync(yol, { throwIfNoEntry: false });
  if (!bilgi && !secim?.kimlik && !fs.lstatSync(muzikJson, { throwIfNoEntry: false })) return [];
  if (gercekYol(path.dirname(yol)) !== path.dirname(yol)) throw new Error("müzik dizini geçersiz");
  const muzik = Muzik.parse(isJsonOku(dizin, "ses/muzik.json", EK_AZAMI));
  if (bilgi?.size !== muzik.boyut || duzDosyaSha(yol) !== muzik.sha256) throw new Error("müzik özeti uyuşmuyor");
  if (muzik.gecici) return [];
  if (secim?.kimlik && secim.kimlik !== muzik.kimlik) throw new Error("müzik seçimi uyuşmuyor");
  return [sesSatiri("Müzik", muzik)];
}

function sfxSatirlari(k: Kokler, ad: string, dizin: string, kayit: IsKaydi): string[] {
  const dondurulmus = kayit.cekimler_sha !== null;
  const tablo = !dondurulmus
    ? z.object({ sfx: z.unknown().optional() }).safeParse(isJsonOku(dizin, "cekimler.json", CEKIMLER_AZAMI)).data
    : donmusTabloOku(k, ad, kayit);
  if (dondurulmus && !tablo) throw new Error("çekim tablosu doğrulanamadı");
  const kimlikler = new Set<string>();
  if (tablo) {
    const kullanilanlar = z.array(z.object({ dosya: z.string() })).parse(tablo.sfx ?? []);
    for (const { dosya } of kullanilanlar) {
      const kimlik = SfxYolu.exec(dosya)?.[1];
      if (kimlik) kimlikler.add(kimlik);
    }
  } else if (kayit.sfx_secim?.kimlik) {
    kimlikler.add(kayit.sfx_secim.kimlik);
  }
  return [...kimlikler].map((kimlik) => {
    if (sfxDosyasi(k, ad, kimlik) === null) throw new Error("SFX dosyası bulunamadı");
    const sfx = Sfx.parse(isJsonOku(dizin, `ses/sfx/${kimlik}.json`, EK_AZAMI));
    if (sfx.kimlik !== kimlik) throw new Error("SFX kimliği uyuşmuyor");
    return sesSatiri("SFX", sfx);
  });
}

/** YAYIN.md yokken bin/paket.py'nin kullandığı klip ve lisans künyesini kur. */
export function yayinKunyesiOlustur(k: Kokler, ad: string, kayit: IsKaydi) {
  try {
    const isDizini = guvenliIsDizini(k, ad);
    const dizin = path.join(gercekYol(k.isler), ad);
    if (isDizini === null || gercekYol(isDizini) !== dizin) throw new Error("iş dizini geçersiz");
    const klipler = Object.values(z.record(z.string(), Klip).parse(isJsonOku(dizin, "kaynaklar.json", CEKIMLER_AZAMI)));
    if (klipler.length === 0) throw new Error("klip bulunamadı");
    const yayinci = Satir.parse(kayit.oyun.yayinci || "the game's developer or publisher");
    const klipKunyesi = ["Clips:", ...klipler.map((s) => `- ${s.kanal} (${s.etiket}): ${s.url}`), "",
      `Not affiliated with ${yayinci}. Gameplay clips belong to their creators and are used in short excerpts with credit.`].join("\n");
    const sesKunyesi = [...muzikSatiri(dizin, kayit.muzik_secim), ...sfxSatirlari(k, ad, dizin, kayit)];
    return { klipKunyesi, sesKunyesi };
  } catch {
    throw new Cakisma("yayın künyesi kurulamadı", "kunye_yok");
  }
}
