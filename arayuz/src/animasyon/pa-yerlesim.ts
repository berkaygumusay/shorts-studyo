import { ZamanCizelgesi } from "./pa-vurus.js";
import type { PaAnlatim, PaMetin } from "./pa-semalar.js";

export type { PaMetin } from "./pa-semalar.js";

export const PA_AZAMI_KELIME = 16;
export const PA_OKUMA_KURALI = { karakter_saniye: 12, ek_sn: 1 } as const;
const gereken = (text: string) => [...text].length / PA_OKUMA_KURALI.karakter_saniye + PA_OKUMA_KURALI.ek_sn;
export type PaSesSureleri = Record<string, { ses_sn: number; lead: number }>;

function gorunurSure(text: string, ses: PaSesSureleri[string] | undefined) {
  return Math.max(gereken(text), ses === undefined ? 0 : ses.ses_sn + 0.3);
}

export function taslakOku({ baslik, ekranlar, lines }: PaAnlatim): PaMetin {
  return { baslik, ekranlar: ekranlar.map((ekran, i) => ({
    ...ekran,
    cumleler: lines.filter(({ card }) => card === i + 1).map(({ id, text, facts, say, image }) => (
      { id, text, facts, ...(say === undefined ? {} : { say }), ...(image === undefined ? {} : { image }) }
    )),
  })) };
}

export function paYerlesim(harita: unknown, metin: PaMetin, sesler?: PaSesSureleri) {
  const aday = ZamanCizelgesi.safeParse(harita).data;
  const tl = aday?.downbeats.slice(0, aday.bars + 1).every((t, i) => t === aday.beats[4 * i]) ? aday : undefined;
  const son = tl === undefined ? 0 : Math.min(tl.dur, tl.vocal_in?.t ?? tl.dur);
  const toplam = metin.ekranlar.reduce((n, { olcu_sayisi }) => n + olcu_sayisi, 0);
  const uzunluklar = metin.ekranlar.map(({ cumleler }) => cumleler.reduce((n, { text }) => n + [...text].length, 0));
  const dortOlcu = metin.ekranlar.flatMap(({ olcu_sayisi }, i) => olcu_sayisi === 4 ? [i] : []);
  const kuralHatasi = dortOlcu.length > 1 || dortOlcu.some((i) => uzunluklar[i] !== Math.max(...uzunluklar));
  const yerlesim_hatasi = tl === undefined ? "Geçerli vuruş haritası gerekli."
    : (tl.downbeats[toplam] ?? Infinity) > son ? "Ekranlar sözsüz giriş segmentine sığmıyor."
    : kuralHatasi ? "Yalnız en uzun metinli ekran dört ölçü sürebilir." : null;
  const lines: PaAnlatim["lines"] = [];
  let olcu = 0;
  let oncekiSesSonu = -Infinity;
  const ekranlar = metin.ekranlar.map(({ bolum, olcu_sayisi, cumleler }, i) => {
    const olcuBas = olcu;
    olcu += olcu_sayisi;
    const bas = tl?.downbeats[olcuBas];
    const bitis = tl?.downbeats[olcu];
    const yerlesti = bas !== undefined && bitis !== undefined && bitis <= son;
    // Kesirli vuruş, iki gerçek vuruş zamanının ortasıdır (kayan tempo korunur).
    const yariVuruslar: { t: number; bar: number; beat: number }[] = [];
    if (yerlesti && tl !== undefined) {
      for (let bar = olcuBas; bar < olcu; bar++) {
        for (let beat = 1; beat <= 4; beat++) {
          const j = 4 * bar + beat - 1;
          const t = tl.beats[j]!;
          yariVuruslar.push({ t, bar: bar + 1, beat },
            { t: (t + tl.beats[j + 1]!) / 2, bar: bar + 1, beat: beat + 0.5 });
        }
      }
    }
    const ikinci = cumleler.length === 2 && yerlesti
      ? yariVuruslar.find(({ t }) => t - bas > gorunurSure(cumleler[0]!.text, sesler?.[cumleler[0]!.id])) : undefined;
    return {
      bolum, ekran: i + 1, olcu_bas: olcuBas + 1, olcu_sayisi,
      cumleler: cumleler.map((cumle, sira) => {
        const konum = sira === 0 ? yariVuruslar[0] : ikinci;
        const sure_sn = !yerlesti || konum === undefined ? 0 : (sira === 0 && ikinci ? ikinci.t : bitis) - konum.t;
        const gereken_sn = gereken(cumle.text);
        const kelime = cumle.text.trim().split(/\s+/u).length;
        const ses = sesler?.[cumle.id];
        const sesBas = konum !== undefined && ses !== undefined ? konum.t - ses.lead : null;
        const sigiyor = konum !== undefined && sure_sn >= gorunurSure(cumle.text, ses) && kelime <= PA_AZAMI_KELIME &&
          (sesler === undefined || (sesBas !== null && sesBas >= oncekiSesSonu));
        if (sigiyor && sesBas !== null && ses !== undefined) oncekiSesSonu = sesBas + ses.ses_sn;
        lines.push({
          ...cumle, card: i + 1, part: bolum, bar: konum?.bar ?? null, beat: konum?.beat ?? null,
          slot: "s1", role: bolum === "kapanis" ? "kapanis" : sira === 0 ? "cumle1" : "cumle2",
        });
        return { id: cumle.id, metin: cumle.text, kelime, sure_sn, gereken_sn, sigiyor, olgular: cumle.facts,
          ses_sn: ses?.ses_sn ?? null };
      }),
    };
  });
  const narration: PaAnlatim = {
    template: "pa-studyo-1", baslik: metin.baslik,
    ekranlar: metin.ekranlar.map(({ bolum, olcu_sayisi }) => ({ bolum, olcu_sayisi })), lines,
  };
  return { narration, ekranlar, yerlesim_hatasi };
}
