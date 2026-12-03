import { z } from "zod";
import { AnimasyonAracHatasi } from "./araclar.js";

const Olcu = z.int().min(8).max(32);
export const GercekVurusGirdisi = z.strictObject({
  olcu: Olcu.optional(), baslangic: z.union([z.literal("auto"), z.number().min(0).max(900)]).optional(),
});
export const GeciciVurusGirdisi = z.strictObject({ gecici_bpm: z.number().min(40).max(220), olcu: Olcu });
export const PaVurusGirdisi = z.union([GercekVurusGirdisi, GeciciVurusGirdisi]);
export type PaVurusGirdisi = z.infer<typeof PaVurusGirdisi>;

const Zaman = z.number().nonnegative();
const ZamanDizisi = z.array(Zaman).min(2).refine((dizi) => dizi.every((t, i) => i === 0 || t > dizi[i - 1]!));
export const ZamanCizelgesi = z.object({
  provisional: z.boolean(), song_start: Zaman, bpm: z.number().positive(),
  meter: z.literal("4/4"), bar: z.number().positive(), beat: z.number().positive(), bars: Olcu, dur: z.number().positive(),
  beats: ZamanDizisi, downbeats: ZamanDizisi,
  vocal_in: z.object({ t: z.number(), bar: z.int(), beat: z.int().min(1).max(4) }).nullish(),
}).refine(({ beats, downbeats, bars, dur }) =>
  beats[0] === 0 && downbeats[bars] === dur && downbeats.every((t) => beats.includes(t)));

export const PaVurus = z.object({
  gecici: z.boolean(), bpm: z.number().positive().nullable(), tempo: z.enum(["sabit", "degisken"]),
  olcu_sayisi: Olcu, vokal_giris_sn: z.number().nullable(),
  segment: z.object({ bas_sn: Zaman, son_sn: Zaman, ad: z.literal("sözsüz giriş") }),
  vuruslar: z.array(z.object({ t: Zaman, olcu_basi: z.boolean() })).max(400),
});
export type PaVurus = z.infer<typeof PaVurus>;

export function geciciZamanCizelgesi({ gecici_bpm, olcu }: z.infer<typeof GeciciVurusGirdisi>): z.infer<typeof ZamanCizelgesi> {
  const beat = 60 / gecici_bpm;
  const beats = Array.from({ length: olcu * 4 + 1 }, (_, i) => Number((i * beat).toFixed(6)));
  const downbeats = beats.filter((_, i) => i % 4 === 0);
  return {
    provisional: true, song_start: 0, bpm: gecici_bpm, meter: "4/4", beat, bar: 4 * beat, bars: olcu,
    dur: downbeats[olcu]!, beats, downbeats, vocal_in: null,
  };
}

export function paVurusOku(ham: unknown): PaVurus {
  const tl = ZamanCizelgesi.safeParse(ham).data;
  if (tl === undefined) throw new AnimasyonAracHatasi("timeline.json geçersiz");

  const vokal = tl.vocal_in?.t ?? null;
  const son_sn = Math.max(0, Math.min(tl.dur, vokal ?? tl.dur));
  const segment = { bas_sn: 0, son_sn, ad: "sözsüz giriş" as const };
  const giris = tl.beats.filter((t) => t <= son_sn);
  const tempoVuruslari = giris.length >= 2 ? giris : tl.beats.filter((t) => t <= tl.dur);
  const araliklar = tempoVuruslari.slice(1).map((t, i) => t - tempoVuruslari[i]!).sort((a, b) => a - b);
  const medyan = (araliklar[Math.floor((araliklar.length - 1) / 2)]! + araliklar[Math.floor(araliklar.length / 2)]!) / 2;
  // Librosa'nın şarkı geneli BPM'i yerine, girişte medyandan %5'ten fazla ayrılan aralığı ölç.
  const degisken = !tl.provisional && araliklar.some((a) => Math.abs(a - medyan) > 0.05 * medyan);
  const olcuBaslari = new Set(tl.downbeats);
  const vuruslar = (tl.beats.length <= 400 ? tl.beats : giris.slice(0, 400))
    .map((t) => ({ t, olcu_basi: olcuBaslari.has(t) }));
  return {
    gecici: tl.provisional, bpm: degisken ? null : tl.provisional ? tl.bpm : Number((60 / medyan).toFixed(2)),
    tempo: degisken ? "degisken" : "sabit", olcu_sayisi: tl.bars, vokal_giris_sn: vokal, segment, vuruslar,
  };
}
