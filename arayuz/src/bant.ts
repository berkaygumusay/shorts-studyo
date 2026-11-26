// Üst başlık bandının ("<KONU> IN <KISA AD>?") genişlik ölçümü: montaj/kur.py `UstBaslik` + `metin_rgba`nın
// Pillow olmadan, MUHAFAZAKÂR karşılığı (gerçek ölçümden küçük çıkmaz). Render'dan önce sığmayan bandı yakalamak içindir.

/** Montserrat Black (montaj/font/Montserrat.ttf, "Black" varyasyonu), 36 px, karakter başına ilerleme (Pillow getlength). */
const ILERLEME_36: Readonly<Record<string, number>> = {
  A: 29, B: 28, C: 27, D: 30, E: 24, F: 23, G: 28, H: 29, I: 13, J: 21, K: 28, L: 22, M: 34, N: 29, O: 31, P: 27, Q: 31,
  R: 27, S: 24, T: 24, U: 28, V: 28, W: 43, X: 27, Y: 26, Z: 25,
  "0": 25, "1": 15, "2": 22, "3": 22, "4": 26, "5": 22, "6": 24, "7": 23, "8": 24, "9": 24,
  " ": 11, ".": 11, ",": 11, "'": 9, "’": 11, "-": 14, ":": 11, "!": 11, "?": 22, "&": 28, "/": 16, "(": 14, ")": 14,
  "+": 22, "#": 27, $: 24, "%": 33, '"': 18, "…": 33, "–": 18, "—": 36,
};
const EN_GENIS_36 = Math.max(...Object.values(ILERLEME_36));

/** kur.py varsayılanları (ayar.json > stil.ust_baslik yoksa). */
export const BANT_VARSAYILAN = { boyut: 84, kontur: 8, azami_genislik: 1000 } as const;
export type BantStili = { boyut: number; kontur: number; azami_genislik: number };

/** Yazı küçülürken ulaşılan en küçük boy: boyut'tan 4'er düşer, 40'ın altına inen ilk değerde durur (kur.py döngüsü). */
export function enKucukBoy(boyut: number): number {
  let b = Math.trunc(boyut);
  while (b >= 40) b -= 4;
  return b;
}

/** Bandın üst sınır genişliği (px) en küçük boyda; kur.py `arr.shape[1]` değerinden küçük olmaz. */
export function bantGenisligi(metin: string, stil: BantStili): number {
  const boy = enKucukBoy(stil.boyut);
  const duz = metin.split(/\s+/u).filter((x) => x !== "").join(" "); // kur.py kelimeleri split() ile birleştirir
  let toplam = 0;
  for (const c of duz) toplam += ILERLEME_36[c] ?? EN_GENIS_36; // bilinmeyen karakter en geniş sayılır
  const olcek = boy === 36 ? 1 : (boy / 36) * 1.04; // tablo 36 px'te tam; başka boyda tırnak payı
  const pad = Math.trunc(stil.kontur) + 18;
  return Math.ceil(toplam * olcek + 2 * pad);
}

/** oyun.py `ust_baslik`: "<KONU> IN <KISA AD>?" (konu ve kısa ad büyük harfe çevrilir). */
export function ustBaslik(konu: string, kisaAd: string): string {
  return `${konu.toUpperCase()} IN ${kisaAd.toUpperCase()}?`;
}

/** kur.py: ayar.oyun'suz GTA 6 işinde bant yalnız tuval genişliğini (1080) aşınca durur. */
export const TUVAL_GENISLIGI = 1080;

/**
 * Bant sığıyorsa null; sığmıyorsa ajana ne yapacağını söyleyen ileti. `sinir` verilmezse `azami_genislik`
 * (varsayılan oyun dışındaki işler); GTA 6 işinde çağıran `TUVAL_GENISLIGI` verir (kur.py ile aynı).
 */
export function bantSorunu(konu: string, kisaAd: string, stil: BantStili, sinir: number = stil.azami_genislik): string | null {
  const bant = ustBaslik(konu, kisaAd);
  const genislik = bantGenisligi(bant, stil);
  if (genislik <= sinir) return null;
  return `ayar.konu çok uzun: "${bant}" bandı yaklaşık ${genislik} px, en çok ${sinir} px sığar; konuyu kısalt (örnek: "UFO", "GHOST TRAIN")`;
}
