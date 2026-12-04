import { z } from "zod";

const HATALAR = {
  istemci_yok: { durum: 409, ileti: "YouTube masaüstü istemcisini ekleyin." },
  yetki_gerekli: { durum: 409, ileti: "YouTube kanalını yeniden bağlayın." },
  kota_doldu: { durum: 409, ileti: "YouTube API kotası doldu. Kota Pasifik saatiyle gece yarısında yenilenir." },
  yukleme_siniri: { durum: 409, ileti: "Kanalın YouTube yükleme sınırı doldu." },
  youtube_reddetti: { durum: 400, ileti: "YouTube isteği reddetti." },
  ag_hatasi: { durum: 503, ileti: "YouTube isteği tamamlanamadı." },
  sir_araci_yok: { durum: 503, ileti: "Sır aracısı yok; Shorts Stüdyo uygulamasından aç." },
  anahtar_zinciri: { durum: 500, ileti: "Anahtar Zinciri'ndeki YouTube bilgilerine erişilemedi." },
  kayit_yazilamadi: { durum: 500, ileti: "YouTube yükleme kaydı yazılamadı." },
} as const;

export type YoutubeHataKodu = keyof typeof HATALAR;
export type YoutubeHataGovdesi = { kod: YoutubeHataKodu; ileti: string };

export class YoutubeHatasi extends Error {
  readonly durum: number;

  constructor(readonly kod: YoutubeHataKodu, ileti: string = HATALAR[kod].ileti) {
    super(ileti);
    this.name = "YoutubeHatasi";
    this.durum = HATALAR[kod].durum;
  }

  govde(): YoutubeHataGovdesi {
    return { kod: this.kod, ileti: this.message };
  }
}

export function youtubeHatasi(hata: unknown): YoutubeHatasi {
  return hata instanceof YoutubeHatasi ? hata : new YoutubeHatasi("ag_hatasi");
}

/** Uzak metin yalnız kısa, düz ve bilinen OAuth değerleri içermiyorsa görünür olabilir. */
export function yumusat(metin: string, sirlar: Iterable<string>): string | null {
  if (/[\p{C}]/u.test(metin) || /\b(?:Bearer|ya29\.|AIza|GOCSPX-|access_token|refresh_token|client_secret|code_verifier)\b|[\w/+.-]{32,}/i.test(metin)) return null;
  const kucuk = metin.toLowerCase();
  for (const sir of sirlar) {
    if (sir === "") continue;
    const bicimler = [sir, encodeURIComponent(sir), Buffer.from(sir).toString("base64"), Buffer.from(sir).toString("base64url")];
    if (bicimler.some((bicim) => kucuk.includes(bicim.toLowerCase()))) return null;
  }
  return metin.trim().slice(0, 240) || null;
}

const GoogleHata = z.object({
  error: z.object({
    message: z.string().optional(),
    errors: z.array(z.object({ reason: z.string().optional() })).optional(),
  }),
});

export async function googleHatasi(yanit: Response, sirlar: Iterable<string>): Promise<YoutubeHatasi> {
  const govde = GoogleHata.safeParse(await yanit.json().catch(() => null)).data?.error;
  const neden = govde?.errors?.[0]?.reason;
  if (neden === "quotaExceeded") return new YoutubeHatasi("kota_doldu");
  if (neden === "uploadLimitExceeded") return new YoutubeHatasi("yukleme_siniri");
  if (yanit.status === 401) return new YoutubeHatasi("yetki_gerekli");
  if (yanit.status >= 400 && yanit.status < 500) {
    return new YoutubeHatasi("youtube_reddetti", yumusat(govde?.message ?? "", sirlar) ?? undefined);
  }
  return new YoutubeHatasi("ag_hatasi");
}
