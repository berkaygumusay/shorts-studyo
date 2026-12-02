// `GET /api/is/:ad` salt okunur ekleri: kontrol raporu, ekran yazıları, yayın metni. Hiçbir okuma hata fırlatmaz.
import { createHash } from "node:crypto";
import path from "node:path";
import { z } from "zod";
import { duzDosyaOku } from "./duz-dosya.js";
import type { IsEkleri, IsKaydi, Yayin } from "./tipler.js";
import { seciliBasliklar, yayinSecimiOku, type YayinSecimi } from "./yayin-verisi.js";
import { isYolu, type Kokler } from "./yollar.js";

export const EK_AZAMI = 64 * 1024;

const YayinSemasi = z.object({ basliklar: z.array(z.string()), aciklama: z.string(), sabit_yorum: z.string() });

export function kes(s: string): string {
  const b = Buffer.from(s, "utf8");
  return b.length <= EK_AZAMI ? s : b.subarray(0, EK_AZAMI).toString("utf8").replace(/�+$/, "");
}

export function duzOku(yol: string, enFazla?: number): Buffer | null {
  try {
    const o = duzDosyaOku(yol, undefined, enFazla);
    return o.tur === "dosya" ? o.bytes : null;
  } catch {
    return null;
  }
}

/** Sınırı aşan dosyanın kısmi içeriği kullanılmaz. */
export function duzOkuSinirli(yol: string, enFazla: number): Buffer | null {
  try {
    const o = duzDosyaOku(yol, undefined, enFazla);
    return o.tur === "dosya" && o.kesik !== true ? o.bytes : null;
  } catch {
    return null;
  }
}

export function ekJsonOku(yol: string, enFazla = EK_AZAMI): unknown {
  const b = duzOkuSinirli(yol, enFazla);
  if (b === null) return null;
  try {
    return JSON.parse(b.toString("utf8"));
  } catch {
    return null;
  }
}

function ekranYazilari(dizin: string, sha: string | null): string[] {
  if (sha === null) return [];
  const b = duzOku(path.join(dizin, "cekimler.json"));
  if (b === null || createHash("sha256").update(b).digest("hex") !== sha) return [];
  const liste: string[] = [];
  try {
    const ham = JSON.parse(b.toString("utf8")) as { ayar?: { sayac?: unknown }; cekimler?: unknown };
    const metinler: string[] = [];
    if (Array.isArray(ham.cekimler)) {
      for (const c of ham.cekimler as { katman?: unknown }[]) {
        if (c === null || typeof c !== "object" || !Array.isArray(c.katman)) continue;
        for (const kt of c.katman as { tur?: unknown; satirlar?: unknown }[]) {
          if (kt === null || typeof kt !== "object" || kt.tur !== "panel" || !Array.isArray(kt.satirlar)) continue;
          for (const s of kt.satirlar) if (Array.isArray(s) && typeof s[0] === "string") metinler.push(s[0]);
        }
      }
    }
    if (Array.isArray(ham.ayar?.sayac)) {
      for (const s of ham.ayar.sayac as { metin?: unknown }[]) if (s !== null && typeof s === "object" && typeof s.metin === "string") metinler.push(s.metin);
    }
    let toplam = 0;
    for (const m of metinler) {
      toplam += m.length;
      if (toplam > EK_AZAMI) break;
      liste.push(m);
    }
  } catch {
    return [];
  }
  return liste;
}

function yayinOku(dizin: string, bekleyen?: YayinSecimi): Yayin | null {
  const b = duzOku(path.join(dizin, "paket.json"));
  if (b === null) return null;
  try {
    const s = YayinSemasi.safeParse(JSON.parse(b.toString("utf8")));
    if (!s.success) return null;
    const { basliklar, aciklama, sabit_yorum } = s.data;
    const secim = bekleyen ?? yayinSecimiOku(dizin);
    return {
      basliklar: (secim ? seciliBasliklar(basliklar, secim.baslik) : basliklar).map(kes),
      aciklama: kes(secim?.aciklama ?? aciklama),
      sabit_yorum: kes(sabit_yorum),
    };
  } catch {
    return null;
  }
}

export function isEkleriOku(k: Kokler, ad: string, kayit: IsKaydi, bekleyen?: YayinSecimi): IsEkleri {
  try {
    const dizin = isYolu(k, ad);
    let rapor: string | null = null;
    const kt = kayit.adimlar?.kontrol;
    if (kt === "bitti" || kt === "hata") {
      const b = duzOku(path.join(dizin, "KONTROL.md"));
      if (b !== null) rapor = kes(b.toString("utf8"));
    }
    return { kontrol_raporu: rapor, ekran_yazilari: ekranYazilari(dizin, kayit.cekimler_sha ?? null), yayin: yayinOku(dizin, bekleyen) };
  } catch {
    return { kontrol_raporu: null, ekran_yazilari: [], yayin: null };
  }
}
