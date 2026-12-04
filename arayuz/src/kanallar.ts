import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { PaketHashtag } from "./dondur.js";
import { ekJsonOku } from "./is-ekleri.js";
import { adGecerli, gercekYol, goreliYolGecerli, icinde, type Kokler } from "./yollar.js";
import { KanalKimligi as YoutubeKanalKimligi } from "./youtube/api.js";

const KanalKimligi = z.string().refine(adGecerli);
const Dolu = z.string().min(1);
const KesitKokleri = z.looseObject({ isler: Dolu, inceleme: Dolu, kuyruk: Dolu, kesif: Dolu, islenen: Dolu });
const TemelKanal = z.looseObject({
  kimlik: KanalKimligi, ad: Dolu, kullanici_adi: Dolu.nullable(),
  platformlar: z.array(z.enum(["youtube-shorts", "instagram-reels"])),
  dil: Dolu, diller: z.array(Dolu),
  ses: z.looseObject({ cartesia_ses: z.string().trim().nullish() }).optional(),
  marka: z.looseObject({
    logo: z.string().nullable(), logo_yazisi: z.string().trim().min(1).optional(),
    renkler: z.record(z.string(), z.string().regex(/^#[\da-f]{6}$/i)),
  }),
  yayin: z.looseObject({
    youtube_kanal_kimligi: YoutubeKanalKimligi.nullable(),
    sabit_hashtag: z.array(z.unknown()), kategori: z.string(), cocuklara_ozel: z.boolean(),
  }),
  kesit: z.looseObject({ kokler: KesitKokleri }).optional(),
  animasyon: z.looseObject({
    motor: Dolu, araclar: Dolu, profil: Dolu,
    akis: z.enum(["bid", "pa"]).optional(),
    siniflar: z.record(z.string(), z.looseObject({ program_adi: Dolu, acik: z.boolean() })).optional(),
  }).refine((a) => a.akis !== undefined || a.siniflar !== undefined).optional(),
});
const KanalSemasi = z.discriminatedUnion("uretim_turu", [
  TemelKanal.extend({ uretim_turu: z.literal("kesit"), kesit: TemelKanal.shape.kesit.unwrap() }),
  TemelKanal.extend({ uretim_turu: z.literal("animasyon"), animasyon: TemelKanal.shape.animasyon.unwrap() }),
]);
export type Kanal = z.infer<typeof KanalSemasi> & { yayin: { sabit_hashtag: string[] } };
export type KesitKanali = Extract<Kanal, { uretim_turu: "kesit" }>;
type Ortam = Record<string, string | undefined>;
export type KanalEnvanteri = { kok: string; kanallar: Kanal[]; varsayilanKanal: Kanal | null };

const Taslak = z.looseObject({
  uretim_turu: z.literal("animasyon"),
  animasyon_profili: Dolu,
  animasyon: z.looseObject({}).optional(),
  marka: z.looseObject({ logo: z.string().nullable().optional() }).optional(),
  yayin: z.looseObject({}).optional(),
});
const Ayar = z.object({ varsayilan_kanal: z.unknown().optional() });

function semayaEsle(ham: unknown): unknown {
  const taslak = Taslak.safeParse(ham).data;
  if (taslak === undefined) return ham;
  const { marka, yayin } = taslak;
  const logo = marka?.logo;
  return {
    ...taslak,
    kullanici_adi: taslak.kullanici_adi === "bilinmiyor" ? null : taslak.kullanici_adi,
    marka: {
      ...marka, logo: logo ?? null,
      renkler: marka?.renkler ?? taslak.marka_paleti ?? taslak.marka_renkleri ?? {},
    },
    yayin: { youtube_kanal_kimligi: null, sabit_hashtag: [], kategori: "", cocuklara_ozel: false, ...yayin },
    animasyon: {
      motor: taslak.motor, araclar: taslak.araclar, profil: taslak.animasyon_profili,
      siniflar: taslak.siniflar, akis: taslak.akis, ...taslak.animasyon,
    },
  };
}

export function kanalKokleri(kanal: Pick<KesitKanali, "kesit">, depo: string): Kokler {
  const kok = gercekYol(depo);
  const coz = (goreli: string): string => {
    if (!goreliYolGecerli(goreli)) throw new Error("geçersiz kesit kökü");
    const mutlak = path.join(kok, goreli);
    if (!icinde(gercekYol(mutlak), kok)) throw new Error("kesit kökü depo dışında");
    // realpath, hedefi henüz olmayan bir sembolik bağı çözemeyebilir.
    let ust = kok;
    for (const parca of goreli.split("/")) {
      ust = path.join(ust, parca);
      const st = fs.lstatSync(ust, { throwIfNoEntry: false });
      if (st === undefined) break;
      if (st.isSymbolicLink()) throw new Error("kesit kökü sembolik bağ içeriyor");
      if (ust !== mutlak && !st.isDirectory()) throw new Error("geçersiz kesit kökü");
    }
    return mutlak;
  };
  const { isler, inceleme, kuyruk, kesif, islenen } = kanal.kesit.kokler;
  return { depo: kok, isler: coz(isler), inceleme: coz(inceleme), kuyruk: coz(kuyruk), kesif: coz(kesif), islenen: coz(islenen) };
}

export function kanallariOku(depo: string, env: Ortam = process.env): KanalEnvanteri {
  let kok = path.resolve(env.ARAYUZ_TEST === "1" && env.MOTOR_KANALLAR ? env.MOTOR_KANALLAR : path.join(depo, "kanallar"));
  const kanallar: Kanal[] = [];
  let dizinler: fs.Dirent[] = [];
  try {
    kok = gercekYol(kok);
    dizinler = fs.readdirSync(kok, { withFileTypes: true });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") console.warn("kanal dizini okunamadı");
  }
  for (const dizin of dizinler.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
    if (!dizin.isDirectory()) continue;
    const dosya = path.join(kok, dizin.name, "kanal.json");
    try {
      if (fs.lstatSync(dosya, { throwIfNoEntry: false }) === undefined) continue;
      const kanal = KanalSemasi.parse(semayaEsle(ekJsonOku(dosya)));
      if (kanal.kimlik !== dizin.name) throw new Error("kanal kimliği dizin adıyla eşleşmiyor");
      if (kanal.uretim_turu === "kesit") kanalKokleri(kanal, depo);
      if (kanal.marka.logo !== null && !/^\.(?:png|jpe?g|svg)$/i.test(path.extname(kanal.marka.logo))) {
        console.warn(`geçersiz kanal logosu atlandı: ${dizin.name}`);
        kanal.marka.logo = null;
      }
      const sabit_hashtag = kanal.yayin.sabit_hashtag.filter((etiket): etiket is string => PaketHashtag.safeParse(etiket).success);
      if (sabit_hashtag.length !== kanal.yayin.sabit_hashtag.length) console.warn(`geçersiz kanal hashtag öğesi atlandı: ${dizin.name}`);
      if (sabit_hashtag.length > 15) {
        console.warn(`kanal hashtag listesi 15 öğeyle sınırlandı: ${dizin.name}`);
        sabit_hashtag.length = 15;
      }
      kanallar.push({ ...kanal, yayin: { ...kanal.yayin, sabit_hashtag } });
    } catch {
      console.warn(`geçersiz kanal tanımı atlandı: ${dizin.name}`);
    }
  }
  const ayar = Ayar.safeParse(ekJsonOku(path.join(depo, "ayar.json"), 1024 * 1024)).data;
  const ayarliKanal = kanallar.find((k) => k.kimlik === ayar?.varsayilan_kanal);
  if (ayar?.varsayilan_kanal !== undefined && ayarliKanal === undefined) console.warn("varsayılan kanal bulunamadı; ilk kesit kanalı kullanılacak");
  const varsayilanKanal = ayarliKanal ?? kanallar.find((k) => k.uretim_turu === "kesit") ?? null;
  return { kok, kanallar, varsayilanKanal };
}

// EEL varlıklarının taşınması ayrı bir adım. O zamana kadar logo için kanal kökü depodur.
const EEL_DEPO_KOKUNU_KULLANAN_KANAL = "easter-egg-lab";

export function kanalLogoKoku(kanal: Kanal, gercekDepo: string, kanallarKoku: string): string {
  return kanal.kimlik === EEL_DEPO_KOKUNU_KULLANAN_KANAL ? gercekDepo : path.join(kanallarKoku, kanal.kimlik);
}
