import { vi } from "vitest";
import type { Kesif, IsKaydi, Olay } from "../src/tipler";
import type { DurumYaniti, IsYaniti } from "../src/tipler";

export type SahteYanit = { durum: number; govde: unknown };
export type SahteCagri = { yol: string; yontem: string; istek: Request; govde: unknown };

/** `fetch`'i yol -> yanıt tablosuna bağlar; çağrıları kaydeder. Tabloda olmayan yol 404 döner. */
export function sahteFetch(yollar: Record<string, (istek: Request) => SahteYanit>): { cagrilar: SahteCagri[] } {
  const cagrilar: SahteCagri[] = [];
  vi.stubGlobal("fetch", async (girdi: RequestInfo | URL, init?: RequestInit) => {
    const istek = new Request(new URL(String(girdi instanceof Request ? girdi.url : girdi), "http://127.0.0.1/"), init);
    const yol = new URL(istek.url).pathname;
    let govde: unknown;
    const metin = await istek.clone().text();
    if (metin !== "") govde = JSON.parse(metin);
    cagrilar.push({ yol, yontem: istek.method, istek, govde });
    const isleyici = yollar[yol];
    const y = isleyici ? isleyici(istek) : { durum: 404, govde: { hata: "yok" } };
    return new Response(JSON.stringify(y.govde), { status: y.durum, headers: { "Content-Type": "application/json" } });
  });
  return { cagrilar };
}

/** jsdom'da EventSource yok: elle sürülen sahte. En son kurulan örnek `SahteEventSource.son`. */
export class SahteEventSource {
  static son: SahteEventSource | null = null;
  static tum: SahteEventSource[] = [];
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent<string>) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  kapali = false;
  constructor(public url: string) {
    SahteEventSource.son = this;
    SahteEventSource.tum.push(this);
  }
  close(): void {
    this.kapali = true;
  }
  ac(): void {
    this.onopen?.(new Event("open"));
  }
  olay(o: Olay): void {
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(o) }));
  }
  kopar(): void {
    this.onerror?.(new Event("error"));
  }
  static kur(): void {
    SahteEventSource.son = null;
    SahteEventSource.tum = [];
    vi.stubGlobal("EventSource", SahteEventSource);
  }
}

export function kesifOrnegi(p: Partial<Kesif> = {}): Kesif {
  return {
    kimlik: "k1",
    girdi: "gta 6",
    durum: "konu_bekliyor",
    oyun: { ad: "Grand Theft Auto VI", kisa_ad: "GTA 6", takma_adlar: [], yayinci: "Rockstar Games" },
    belirsiz: [],
    turler: [],
    secilen_tur: null,
    konular: [],
    reddedilen: [],
    oturum: null,
    hata: null,
    olusturma: "2026-11-23T10:00:00.000Z",
    ...p,
  };
}

export function isOrnegi(p: Partial<IsKaydi> = {}): IsKaydi {
  return {
    aday: "a1",
    oyun: { ad: "Grand Theft Auto VI", kisa_ad: "GTA 6", takma_adlar: [], yayinci: "Rockstar Games" },
    tur: "easter-egg",
    baslik: "Örnek konu",
    kesif: "k1",
    asama: "hazirlik",
    durum: "calisiyor",
    adimlar: {
      onay: "bitti",
      topla: "suruyor",
      metin: "bekliyor",
      seslendir: "bekliyor",
      sik: "bekliyor",
      zaman: "bekliyor",
      muzik: "bekliyor",
      kurgu: "bekliyor",
      kur: "bekliyor",
      kontrol: "bekliyor",
      paket: "bekliyor",
      temizlik: "bekliyor",
    },
    onayli_metin_sha: null,
    cekimler_sha: null,
    metin_uyarilari: [],
    geri_donus_nedeni: null,
    kare_uyarilari: [],
    oturum: null,
    kontrol_turu: 0,
    hata: null,
    olusturma: "2026-11-23T10:00:00.000Z",
    guncelleme: "2026-11-23T10:00:00.000Z",
    paket: null,
    ...p,
  };
}

export function durumOrnegi(p: Partial<DurumYaniti> = {}): DurumYaniti {
  return {
    kesifler: [],
    isler: [],
    sira: { calisan: null, bekleyenler: [] },
    disk_bos_gb: 50,
    ajan: "sahte",
    kilitli: false,
    kilit_nedeni: null,
    ...p,
  };
}

export function isYanitiOrnegi(p: Partial<IsYaniti> = {}): IsYaniti {
  return {
    kayit: isOrnegi(),
    taslak: null,
    onayli_metin: null,
    kontrol_raporu: null,
    ekran_yazilari: [],
    yayin: null,
    ...p,
  };
}
