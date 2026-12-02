import type { FileHandle } from "node:fs/promises";
import { setTimeout as bekle } from "node:timers/promises";
import { z } from "zod";
import { youtubeTestKipi } from "./anahtar-zinciri.js";
import { googleHatasi, YoutubeHatasi, yumusat } from "./hata.js";

const ADRESLER = {
  GOOGLE_YETKI_URL: "https://accounts.google.com/o/oauth2/v2/auth",
  GOOGLE_JETON_URL: "https://oauth2.googleapis.com/token",
  GOOGLE_IPTAL_URL: "https://oauth2.googleapis.com/revoke",
  YOUTUBE_API_URL: "https://www.googleapis.com/youtube/v3",
  YOUTUBE_YUKLEME_URL: "https://www.googleapis.com/upload/youtube/v3",
} as const;

const DEVAM_DENEMELERI = 3;
const ISTEK_MS = 30_000;
const VIDEO_MS = 10 * 60_000;

export type GoogleIstek = RequestInit & { duplex?: "half" };
export type YetkiliIstek = (url: URL, girdi: () => GoogleIstek) => Promise<Response>;
export const KanalKimligi = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const KanalListesi = z.object({
  items: z.array(z.object({
    id: KanalKimligi,
    snippet: z.object({ title: z.string(), customUrl: z.string().optional() }),
  })),
});
const Video = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{11}$/) });

export type YoutubeKanal = { kanal_kimligi: string; baslik: string; etiket: string };
export type VideoAyari = { kategori: string; cocuklara_ozel: boolean; dil: string };

export class Google {
  private readonly sirlar = new Set<string>();

  constructor(private readonly env: NodeJS.ProcessEnv) {}

  adres(anahtar: keyof typeof ADRESLER): URL {
    try {
      const ham = this.env[anahtar] || (youtubeTestKipi(this.env) ? "" : ADRESLER[anahtar]);
      const url = new URL(ham);
      this.adresiDogrula(url);
      return url;
    } catch {
      throw new YoutubeHatasi("ag_hatasi");
    }
  }

  sirEkle(...degerler: (string | undefined)[]): void {
    for (const deger of degerler) if (deger) this.sirlar.add(deger);
  }

  sirSil(deger: string): void {
    this.sirlar.delete(deger);
  }

  guvenliMetin(metin: string): string | null {
    return yumusat(metin, this.sirlar);
  }

  hata(yanit: Response): Promise<YoutubeHatasi> {
    return googleHatasi(yanit, this.sirlar);
  }

  async istek(url: URL, girdi: GoogleIstek): Promise<Response> {
    this.adresiDogrula(url);
    const zamanAsimi = AbortSignal.timeout(girdi.duplex ? VIDEO_MS : ISTEK_MS);
    try {
      return await fetch(url, {
        ...girdi,
        redirect: "manual",
        signal: girdi.signal ? AbortSignal.any([girdi.signal, zamanAsimi]) : zamanAsimi,
      });
    } catch {
      throw new YoutubeHatasi("ag_hatasi");
    }
  }

  private adresiDogrula(url: URL): void {
    const yerel = url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "[::1]";
    if ((youtubeTestKipi(this.env) && !yerel) || (url.protocol !== "https:" && !(yerel && url.protocol === "http:")) ||
        url.username || url.password || url.hash) throw new YoutubeHatasi("ag_hatasi");
  }
}

function altUc(taban: URL, yol: string, sorgu: Record<string, string>): URL {
  const url = new URL(taban);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/${yol}`;
  for (const [ad, deger] of Object.entries(sorgu)) url.searchParams.set(ad, deger);
  return url;
}

export class YoutubeApi {
  constructor(private readonly google: Google) {}

  async kanal(erisim: string, sinyal: AbortSignal): Promise<YoutubeKanal> {
    const url = altUc(this.google.adres("YOUTUBE_API_URL"), "channels", { part: "snippet", mine: "true" });
    const yanit = await this.google.istek(url, { headers: { Authorization: `Bearer ${erisim}` }, signal: sinyal });
    if (!yanit.ok) throw await this.google.hata(yanit);
    const kanallar = KanalListesi.safeParse(await yanit.json().catch(() => null)).data?.items;
    const item = kanallar?.length === 1 ? kanallar[0] : undefined;
    if (item === undefined || this.google.guvenliMetin(item.id) === null) throw new YoutubeHatasi("yetki_gerekli");
    const etiket = item.snippet.customUrl?.trim() ?? "";
    if (!/^@[A-Za-z0-9._-]{1,100}$/.test(etiket) || this.google.guvenliMetin(etiket) === null) {
      throw new YoutubeHatasi("youtube_reddetti", "YouTube kanalı için geçerli bir @etiket alınamadı.");
    }
    const baslik = this.google.guvenliMetin(item.snippet.title) ?? "YouTube kanalı";
    return { kanal_kimligi: item.id, baslik, etiket };
  }

  async videoYukle(g: {
    dosya: FileHandle;
    boyut: number;
    baslik: string;
    aciklama: string;
    etiketler: string[];
    ayar: VideoAyari;
    istek: YetkiliIstek;
    ilerleme: (yuzde: number) => void;
    gonderildi: () => void;
    sinyal: AbortSignal;
    baslatildi?: () => void;
  }): Promise<string> {
    const { boyut, ayar } = g;
    const url = altUc(this.google.adres("YOUTUBE_YUKLEME_URL"), "videos", { uploadType: "resumable", part: "snippet,status" });
    const metaVeri = JSON.stringify({
      snippet: {
        title: g.baslik,
        description: g.aciklama,
        tags: g.etiketler,
        categoryId: ayar.kategori,
        defaultLanguage: ayar.dil,
        defaultAudioLanguage: ayar.dil,
      },
      status: { privacyStatus: "private", selfDeclaredMadeForKids: ayar.cocuklara_ozel, embeddable: true },
    });
    g.sinyal.throwIfAborted();
    g.baslatildi?.();
    const baslangic = await g.istek(url, () => ({
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Upload-Content-Length": String(boyut), "X-Upload-Content-Type": "video/mp4" },
      body: metaVeri,
    }));
    if (!baslangic.ok) throw await this.google.hata(baslangic);
    const konum = baslangic.headers.get("location");
    await baslangic.body?.cancel();
    const oturum = devamAdresi(url, konum);
    this.google.sirEkle(oturum.href, oturum.searchParams.get("upload_id") ?? undefined);

    let bas = 0;
    let sorgula = false;
    let deneme = 0;
    for (;;) {
      g.sinyal.throwIfAborted();
      let yanit: Response | undefined;
      try {
        yanit = await g.istek(oturum, (): GoogleIstek => {
          if (sorgula) return {
            method: "PUT", headers: { "Content-Length": "0", "Content-Range": `bytes */${boyut}` },
          };
          g.ilerleme(Math.floor(bas * 100 / boyut));
          return {
            method: "PUT",
            headers: { "Content-Type": "video/mp4", "Content-Length": String(boyut - bas), "Content-Range": `bytes ${bas}-${boyut - 1}/${boyut}` },
            body: baytlariOku(g.dosya, boyut, bas, g.ilerleme, g.gonderildi, g.sinyal) as unknown as BodyInit,
            duplex: "half",
          };
        });
      } catch (hata) {
        if (!(hata instanceof YoutubeHatasi) || hata.kod !== "ag_hatasi") throw hata;
      }

      if (yanit?.ok) {
        g.gonderildi();
        const veri = Video.safeParse(await yanit.json().catch(() => null)).data;
        if (veri !== undefined && this.google.guvenliMetin(veri.id) !== null) return veri.id;
      } else if (yanit?.status === 308 && sorgula) {
        try {
          bas = sonrakiBayt(yanit.headers.get("range"), boyut);
        } finally {
          await yanit.body?.cancel();
        }
        if (bas < boyut) {
          sorgula = false;
          continue;
        }
        g.gonderildi();
      } else if (yanit !== undefined && yanit.status !== 308 && yanit.status < 500) {
        throw await this.google.hata(yanit);
      } else {
        await yanit?.body?.cancel();
      }
      if (deneme >= DEVAM_DENEMELERI) throw new YoutubeHatasi("ag_hatasi");
      await bekle(250 * 2 ** deneme++, undefined, { signal: g.sinyal });
      sorgula = true;
    }
  }

  async kapakYetkisi(kimlik: string, istek: YetkiliIstek): Promise<boolean> {
    const url = altUc(this.google.adres("YOUTUBE_API_URL"), "channels", { part: "status", mine: "true" });
    const yanit = await istek(url, () => ({}));
    if (!yanit.ok) throw await this.google.hata(yanit);
    const govde = await yanit.json().catch(() => null);
    // Data API telefon doğrulamasını doğrudan vermez. Uzun yükleme yetkisi doğrulama gerektirir.
    return Array.isArray(govde?.items) && govde.items.some((item: { id?: string; status?: { longUploadsStatus?: string } } | null) =>
      item?.id === kimlik && item.status?.longUploadsStatus === "allowed");
  }

  async islemeyiBekle(video: string, istek: YetkiliIstek, sinyal: AbortSignal): Promise<void> {
    const url = altUc(this.google.adres("YOUTUBE_API_URL"), "videos", { part: "processingDetails", id: video });
    for (let deneme = 0; deneme < 12; deneme++) {
      if (deneme > 0) await bekle(5000, undefined, { signal: sinyal });
      const yanit = await istek(url, () => ({}));
      if (!yanit.ok) throw await this.google.hata(yanit);
      const govde = await yanit.json().catch(() => null);
      const durum = govde?.items?.[0]?.processingDetails?.processingStatus;
      if (durum === "succeeded") return;
      if (durum === "failed" || durum === "terminated") break;
    }
    throw new YoutubeHatasi("ag_hatasi");
  }

  async kapakYukle(video: string, jpeg: Uint8Array<ArrayBuffer>, istek: YetkiliIstek): Promise<void> {
    const url = altUc(this.google.adres("YOUTUBE_YUKLEME_URL"), "thumbnails/set", { videoId: video, uploadType: "media" });
    const yanit = await istek(url, () => ({ method: "POST", headers: { "Content-Type": "image/jpeg" }, body: jpeg }));
    if (!yanit.ok) throw await this.google.hata(yanit);
    await yanit.body?.cancel();
  }
}

function devamAdresi(baslangic: URL, konum: string | null): URL {
  if (!konum) throw new YoutubeHatasi("ag_hatasi");
  try {
    const adres = new URL(konum, baslangic);
    if (adres.origin === baslangic.origin && !adres.username && !adres.password && !adres.hash) return adres;
  } catch {
    /* Google konumu hata gövdesine taşınmaz. */
  }
  throw new YoutubeHatasi("ag_hatasi");
}

function sonrakiBayt(aralik: string | null, boyut: number): number {
  if (aralik === null) return 0;
  const sonuc = /^bytes=0-(\d+)$/.exec(aralik);
  const sonraki = Number(sonuc?.[1]) + 1;
  if (!Number.isSafeInteger(sonraki) || sonraki < 1 || sonraki > boyut) throw new YoutubeHatasi("ag_hatasi");
  return sonraki;
}

/** Konumlu okumalar, kesintide aynı açık dosyadan doğrulanan bayta dönülmesini sağlar. */
async function* baytlariOku(
  dosya: FileHandle, boyut: number, bas: number, ilerleme: (yuzde: number) => void, gonderildi: () => void, sinyal: AbortSignal,
): AsyncGenerator<Buffer> {
  let konum = bas;
  while (konum < boyut) {
    sinyal.throwIfAborted();
    const blok = Buffer.allocUnsafe(Math.min(256 * 1024, boyut - konum));
    const { bytesRead } = await dosya.read(blok, 0, blok.length, konum);
    if (bytesRead === 0) throw new YoutubeHatasi("ag_hatasi");
    yield blok.subarray(0, bytesRead);
    konum += bytesRead;
    if (konum < boyut) ilerleme(Math.floor(konum * 100 / boyut));
  }
  gonderildi();
}
