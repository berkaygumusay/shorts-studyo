// `GET /api/is/:ad/kontrol` ve `GET /api/paket/:kimlik/kontrol` (docs/api-v3.md 4.3): `bin/kontrol.py`'nin yazdığı KONTROL.md'nin
// yapısal, SALT OKUNUR ayrıştırması. Hücre metinleri güvenilmez ajan/ölçüm çıktısıdır: yorumlanmaz, uydurulmaz.
import { duzDosyaOku } from "./duz-dosya.js";

export type KontrolYaniti = {
  var: boolean;
  video: string | null;
  gecti: boolean | null;
  maddeler: { madde: string; sonuc: string; ayrinti: string }[];
  liste: { no: string; soru: string; cevap: string }[];
  dusen: string[];
  uyari: string[];
};

/** Gerçek rapor ~5 KB'tır; bundan büyük dosya yarım ayrıştırılmaz (var:false). */
export const KONTROL_AZAMI = 256 * 1024;
const SATIR_AZAMI = 400;

export const bos = (): KontrolYaniti => ({ var: false, video: null, gecti: null, maddeler: [], liste: [], dusen: [], uyari: [] });

const SONUCLAR: ReadonlySet<string> = new Set(["EVET", "HAYIR", "UYARI", "BİLGİ", "—", "?"]);
/** Tek satır bundan uzunsa rapor ayrıştırılmaz (düşman girdi; gerçek satırlar < 1 KB). Düzenli ifade yok: doğrusal zamanlı. */
export const SATIR_BAYT_AZAMI = 8 * 1024;

/** `| a | b |` biçiminde bir tablo satırının ham hücreleri (kenar `|`ler atılır); tablo satırı değilse null. */
function hucreler(satir: string): string[] | null {
  const t = satir.trim();
  if (t.length < 2 || !t.startsWith("|") || !t.endsWith("|")) return null;
  return t.slice(1, -1).split("|");
}

function hucreEsit(h: string[] | null, beklenen: string[]): boolean {
  return h !== null && h.length === beklenen.length && h.every((x, i) => x.trim() === beklenen[i]);
}

/** Ayraç satırı: tam 3 hücre, her biri `---` (isteğe bağlı `:`). */
export function ayiracMi(satir: string): boolean {
  const h = hucreler(satir);
  return h !== null && h.length === 3 && h.every((x) => /^:?-{3,}:?$/.test(x.trim()));
}

/**
 * Madde tablosu satırı. Sonuç hücresi bilinen kümedense ilk ayrım orada yapılır (madde adında ya da ayrıntıda kaçışsız `|`
 * olabilir); değilse tam 3 hücre gerekir. Çözülemezse null.
 */
export function maddeSatiri(satir: string): { madde: string; sonuc: string; ayrinti: string } | null {
  const h = hucreler(satir);
  if (h === null) return null;
  let i = 1;
  while (i < h.length && !SONUCLAR.has(h[i]!.trim())) i++;
  if (i < h.length) {
    const madde = h.slice(0, i).join("|").trim();
    if (madde === "") return null;
    return { madde, sonuc: h[i]!.trim(), ayrinti: h.slice(i + 1).join("|").trim() };
  }
  if (h.length !== 3) return null;
  const [madde, sonuc, ayrinti] = h.map((x) => x.trim()) as [string, string, string];
  return madde === "" || sonuc === "" ? null : { madde, sonuc, ayrinti };
}

/** Soru sabit metindir; cevap `|` taşıyabilir. */
function listeSatiri(satir: string): { no: string; soru: string; cevap: string } | null {
  const h = hucreler(satir);
  if (h === null || h.length < 3) return null;
  return { no: h[0]!.trim(), soru: h[1]!.trim(), cevap: h.slice(2).join("|").trim() };
}

/** Başlıktan sonraki ayraç satırından boş satıra (ya da `|` ile başlamayan satıra) kadar olan satırlar; tablo yoksa null. */
function tablo(satirlar: string[], baslik: string[]): string[] | null {
  const i = satirlar.findIndex((s) => hucreEsit(hucreler(s), baslik));
  if (i < 0 || !ayiracMi(satirlar[i + 1] ?? "")) return null;
  const sat: string[] = [];
  for (let j = i + 2; j < satirlar.length && (satirlar[j] ?? "").startsWith("|"); j++) sat.push(satirlar[j]!);
  return sat;
}

/** Çözülemeyen biçim → `var:false` (tahmin yok). */
export function kontrolAyristir(metin: string): KontrolYaniti {
  const satirlar = metin.split(/\r?\n/);
  if (satirlar.some((x) => x.length > SATIR_BAYT_AZAMI)) return bos();
  const maddeSatirlari = tablo(satirlar, ["Madde", "Sonuç", "Ayrıntı"]);
  if (maddeSatirlari === null || maddeSatirlari.length === 0 || maddeSatirlari.length > SATIR_AZAMI) return bos();
  const maddeler: KontrolYaniti["maddeler"] = [];
  for (const s of maddeSatirlari) {
    const m = maddeSatiri(s);
    if (m === null) return bos();
    maddeler.push(m);
  }
  const liste: KontrolYaniti["liste"] = [];
  const listeSatirlari = tablo(satirlar, ["#", "Soru", "Cevap"]);
  if (listeSatirlari !== null) {
    if (listeSatirlari.length > SATIR_AZAMI) return bos();
    for (const s of listeSatirlari) {
      const m = listeSatiri(s);
      if (m === null) return bos();
      liste.push(m);
    }
  }
  const baslik = /^# KONTROL — (.+)$/.exec((satirlar.find((s) => s.startsWith("# ")) ?? "").trimEnd());
  return {
    var: true,
    video: baslik === null ? null : baslik[1]!,
    gecti: !maddeler.some((e) => e.sonuc === "HAYIR"),
    maddeler,
    liste,
    dusen: maddeler.filter((e) => e.sonuc === "HAYIR").map((e) => e.madde),
    uyari: maddeler.filter((e) => e.sonuc === "UYARI").map((e) => e.madde),
  };
}

/** Düz tek bağlı dosya (bağ/FIFO/dizin reddedilir), boyut sınırlı; yok/okunamaz/büyük/çözülemez → `var:false`. */
export function kontrolDosyasiOku(yol: string): KontrolYaniti {
  try {
    const o = duzDosyaOku(yol, undefined, KONTROL_AZAMI);
    if (o.tur !== "dosya" || o.kesik === true) return bos();
    return kontrolAyristir(o.bytes.toString("utf8"));
  } catch {
    return bos();
  }
}
