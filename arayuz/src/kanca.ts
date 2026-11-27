// Kanca (ilk cümle) kuralı: bin/oyun.py `oyun_bilgisi`, `ad_deseni`, `ilk_cumle_gecer`nin TS karşılığı.
// bin/kontrol.py render'dan sonra aynı kuralı ölçer ve düşürürse paket çıkmaz; burada AYNI kural ücretli adımlardan
// önce uygulanır. Python ile eşitlik test/kanca.test.ts'te vaka tablosuyla doğrulanır; kural değişirse ikisi birlikte değişir.
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Oyun } from "./tipler.js";

export type OyunHam = { ad: string; kisa_ad?: string | null; takma_adlar?: string[] | null; yayinci?: string | null };

const VARSAYILAN = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: "Rockstar Games" };
// resmi tam ad: kullanıcı kararı (26 Kas, ana oturum)
const RESMI_AD_GTA = "Grand Theft Auto VI";
const GTA_KISA = new Set(["gta-6", "gta-vi", "gta6", "gtavi", "grand-theft-auto-vi", "grand-theft-auto-6"]);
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
    // oyun.py (e0e0d6b) ile aynı: yalnız ham takma adlar eklenir; ham ad/kısa ad ("Grand Theft Auto VI") takma ad OLMAZ.
    const takma = [...VARSAYILAN.takma_adlar];
    const mevcut = [...takma];
    for (const t of ham.takma_adlar ?? []) if (!mevcut.includes(t)) takma.push(t);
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

function resmiAd(oyun: { ad: string }): string {
  return GTA_KISA.has(kisa(oyun.ad)) ? RESMI_AD_GTA : oyun.ad;
}

/** ad, kisa_ad, takma adlar ve resmi adı kabul eden desen; büyük/küçük harf duyarlı. */
export function adDeseni(oyun: { ad: string; kisa_ad?: string | null; takma_adlar?: string[] | null }): RegExp {
  const adlar = [oyun.ad, oyun.kisa_ad || oyun.ad, ...(oyun.takma_adlar ?? []), resmiAd(oyun)]
    .map((x) => x.trim()).filter((x) => x !== "");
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

export function kancayiAyir(metin: string, oyun: OyunHam | Oyun): { kanca: string; govde: string } {
  const [, kanca] = ilkCumleGecer(metin, oyunBilgisi(oyun));
  return { kanca, govde: metin.trim().slice(kanca.length).trimStart() };
}

/** Anlatım tavanı (sn) ve varsayılan hedef hız (kelime/sn; ayar.json > seslendir.hedef_wps ile aynı). */
export const ANLATIM_TAVANI_SN = 59;
export const HEDEF_WPS_VARSAYILAN = 3.5;
/** 59 sn × hedef_wps (3,5 → 206,5) aşağı yuvarlanır: bu kelimeyi aşan metin sığmaz. */
export const KELIME_AZAMI = Math.floor(ANLATIM_TAVANI_SN * HEDEF_WPS_VARSAYILAN);

/** Deponun ayar.json > seslendir.hedef_wps değerinden kelime tavanı; okunamazsa varsayılan. */
export function kelimeAzamiOku(depo: string): number {
  try {
    const wps = (JSON.parse(readFileSync(path.join(depo, "ayar.json"), "utf8")) as { seslendir?: { hedef_wps?: unknown } }).seslendir?.hedef_wps;
    if (typeof wps === "number" && Number.isFinite(wps) && wps > 0) return Math.floor(ANLATIM_TAVANI_SN * wps);
  } catch {
    /* ayar yok ya da bozuk: varsayılan */
  }
  return KELIME_AZAMI;
}

export function kelimeSayisi(metin: string): number {
  return metin.split(/\s+/u).filter((x) => x !== "").length;
}

/** Metin kuralları sağlıyorsa null; sağlamıyorsa Türkçe, ne yapılacağını söyleyen ileti. */
export function metinSorunu(metin: string, ham: OyunHam | Oyun, azami: number = KELIME_AZAMI): string | null {
  const n = kelimeSayisi(metin);
  if (n > azami) {
    return `metin ${n} kelime; Shorts 59 sn'yi aşamaz (hedef hız × 59 sn), en çok ${azami} kelime olmalı: metni ${n - azami} kelime kısalt`;
  }
  const oyun = oyunBilgisi(ham);
  const [gecer, ilk] = ilkCumleGecer(metin, oyun);
  if (!gecer) {
    const adlar = [...new Set([oyun.ad, oyun.kisa_ad, ...oyun.takma_adlar].filter((x) => x !== ""))].join(" / ");
    return `ilk cümle oyun adını içermiyor (kanca kuralı): "${ilk.slice(0, 120)}"; ilk cümleyi "There's a ..., in ${oyun.kisa_ad}, ..." kalıbında yaz ve şu adlardan birini aynen kullan: ${adlar}`;
  }
  return null;
}
