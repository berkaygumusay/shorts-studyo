// Kanca (ilk cümle) kuralı: bin/oyun.py `oyun_bilgisi`, `ad_deseni`, `ilk_cumle_gecer`nin TS karşılığı.
// bin/kontrol.py render'dan sonra aynı kuralı ölçer ve düşürürse paket çıkmaz; burada AYNI kural ücretli adımlardan
// önce uygulanır. Python ile eşitlik test/kanca.test.ts'te vaka tablosuyla doğrulanır; kural değişirse ikisi birlikte değişir.
import type { Oyun } from "./tipler.js";

export type OyunHam = { ad: string; kisa_ad?: string | null; takma_adlar?: string[] | null; yayinci?: string | null };

const VARSAYILAN = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: "Rockstar Games" };
const GTA_KISA = new Set(["gta-6", "gta-vi", "gta6", "gtavi", "grand-theft-auto-vi", "grand-theft-auto-6"]);
// bin/oyun.py `_GTA_YAZIMLARI`: yalnız bu sabit yazımlar ham ad/kısa ad olarak takma ada eklenir.
const GTA_YAZIMLARI = ["Grand Theft Auto VI", "Grand Theft Auto 6", "GTA VI", "GTA 6"];
const KESME = "'’";
const SOZ = "[\\p{L}\\p{N}_]"; // Python `\w` (Unicode harf, rakam, alt çizgi)

/** Küçük harf, ASCII'ye indirgenmiş, [a-z0-9] dışı '-' (oyun.py `kisa`). */
export function kisa(metin: string): string {
  const ascii = metin.normalize("NFKD").replace(/[^\x00-\x7f]/g, "");
  const s = ascii.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (s === "") throw new Error(`kısa ad üretilemedi: ${JSON.stringify(metin)}`);
  return s;
}

/** oyun.py `oyun_bilgisi({"oyun": ham})`; ham yoksa varsayılan GTA 6. Boş ad `Error`. */
export type OyunBilgisi = { ad: string; kisa_ad: string; takma_adlar: string[]; yayinci: string | null };

/** oyun.py `varsayilan_mi`: ad GTA 6'nın kabul edilen yazımlarından biri. */
export function varsayilanMi(ad: string): boolean {
  try {
    return GTA_KISA.has(kisa(ad));
  } catch {
    return false;
  }
}

export function oyunBilgisi(ham: OyunHam | Oyun | null | undefined): OyunBilgisi {
  if (ham === null || ham === undefined) return { ...VARSAYILAN, takma_adlar: [...VARSAYILAN.takma_adlar] };
  const ad = (ham.ad ?? "").trim();
  if (ad === "") throw new Error("ayar.oyun.ad boş olamaz");
  if (GTA_KISA.has(kisa(ad))) {
    const takma = [...VARSAYILAN.takma_adlar];
    // oyun.py ile aynı: ham takma adlar olduğu gibi (yalnız mevcutlarda yoksa); ad/kısa ad yalnız bilinen GTA yazımıysa.
    const mevcut = [...takma];
    for (const t of ham.takma_adlar ?? []) if (!mevcut.includes(t)) takma.push(t);
    for (const t of [ad, (ham.kisa_ad ?? "").trim()]) {
      if (GTA_YAZIMLARI.includes(t) && !takma.includes(t) && t !== VARSAYILAN.ad && t !== VARSAYILAN.kisa_ad) takma.push(t);
    }
    return { ...VARSAYILAN, takma_adlar: takma, yayinci: ham.yayinci || VARSAYILAN.yayinci };
  }
  return {
    ad,
    kisa_ad: (ham.kisa_ad ?? "").trim() || ad,
    takma_adlar: [...(ham.takma_adlar ?? [])],
    yayinci: ham.yayinci || null,
  };
}

const SOZDIZIMI = /[\\^$.*+?()[\]{}|/]/;
function kacis(c: string): string {
  return SOZDIZIMI.test(c) ? `\\${c}` : c;
}

function adKalibi(ad: string): string {
  const parcalar = ad
    .split(/\s+/u)
    .filter((k) => k !== "")
    .map((k) => [...k].map((c) => (KESME.includes(c) ? `[${KESME}]` : kacis(c))).join(""));
  return parcalar.join("\\s?"); // sözcükler arası: hiç ya da TEK boşluk/satır sonu
}

/** ad, kisa_ad ve takma adları kabul eden desen; büyük/küçük harf duyarlı. */
export function adDeseni(oyun: { ad: string; kisa_ad?: string | null; takma_adlar?: string[] | null }): RegExp {
  const adlar = [oyun.ad, oyun.kisa_ad || oyun.ad, ...(oyun.takma_adlar ?? [])].map((x) => x.trim()).filter((x) => x !== "");
  const kaliplar = [...new Set(adlar)].map(adKalibi);
  return new RegExp(`(?<!${SOZ})(?:${kaliplar.join("|")})(?!${SOZ})`, "u");
}

/** (ad ilk cümlede geçiyor mu, ilk cümle). Ad içindeki noktalar cümleyi bölmez. */
export function ilkCumleGecer(metin: string, oyun: Parameters<typeof adDeseni>[0]): [boolean, string] {
  const duz = metin.trim();
  const desen = adDeseni(oyun);
  const global = new RegExp(desen.source, "gu");
  const aralik = [...duz.matchAll(global)].map((m) => [m.index, m.index + m[0].length] as const);
  let ilk = duz;
  for (const a of duz.matchAll(/(?<=[.!?])\s+/gu)) {
    if (!aralik.some(([b, s]) => b < a.index && a.index < s)) {
      ilk = duz.slice(0, a.index);
      break;
    }
  }
  return [desen.test(ilk), ilk];
}

/** 59 sn tavanı ve ~3,3 kelime/sn (59 × 3,3 ≈ 195): 190 kelimeyi aşan metin sığmaz. */
export const KELIME_AZAMI = 190;

export function kelimeSayisi(metin: string): number {
  return metin.split(/\s+/u).filter((x) => x !== "").length;
}

/** Metin kuralları sağlıyorsa null; sağlamıyorsa Türkçe, ne yapılacağını söyleyen ileti. */
export function metinSorunu(metin: string, ham: OyunHam | Oyun): string | null {
  const n = kelimeSayisi(metin);
  if (n > KELIME_AZAMI) {
    return `metin ${n} kelime; Shorts 59 sn'yi aşamaz (3,3 kelime/sn), en çok ${KELIME_AZAMI} kelime olmalı: metni ${n - KELIME_AZAMI} kelime kısalt`;
  }
  const oyun = oyunBilgisi(ham);
  const [gecer, ilk] = ilkCumleGecer(metin, oyun);
  if (!gecer) {
    const adlar = [...new Set([oyun.ad, oyun.kisa_ad, ...oyun.takma_adlar].filter((x) => x !== ""))].join(" / ");
    return `ilk cümle oyun adını içermiyor (kanca kuralı): "${ilk.slice(0, 120)}"; ilk cümleyi "There's a ..., in ${oyun.kisa_ad}, ..." kalıbında yaz ve şu adlardan birini aynen kullan: ${adlar}`;
  }
  return null;
}
