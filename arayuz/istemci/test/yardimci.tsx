import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { vi } from "vitest";
import { UygulamaSaglayici } from "../src/durum";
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
  onerror: ((e: Event) => void) | null = null;
  kapali = false;
  /** 0 bağlanıyor, 1 açık, 2 kapalı (gerçek EventSource gibi). */
  readyState = 0;
  private dinleyiciler = new Map<string, ((e: MessageEvent<string>) => void)[]>();
  constructor(public url: string) {
    SahteEventSource.son = this;
    SahteEventSource.tum.push(this);
  }
  addEventListener(tur: string, f: (e: MessageEvent<string>) => void): void {
    this.dinleyiciler.set(tur, [...(this.dinleyiciler.get(tur) ?? []), f]);
  }
  removeEventListener(tur: string, f: (e: MessageEvent<string>) => void): void {
    this.dinleyiciler.set(tur, (this.dinleyiciler.get(tur) ?? []).filter((x) => x !== f));
  }
  close(): void {
    this.kapali = true;
    this.readyState = 2;
  }
  ac(): void {
    if (this.kapali) return;
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  /** Sunucu gibi adlı olay (`event: olay`) gönderir; `onmessage`e düşmez. */
  olay(o: Olay): void {
    if (this.kapali) return;
    for (const f of this.dinleyiciler.get("olay") ?? []) f(new MessageEvent("olay", { data: JSON.stringify(o) }));
  }
  kopar(): void {
    if (this.kapali) return;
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

export function olayOrnegi(sira: number, p: Partial<Olay> = {}): Olay {
  return { sira, zaman: "2026-11-23T10:00:00.000Z", tur: "motor", ileti: `satır ${sira}`, ...p };
}

/** Öğeyi `UygulamaSaglayici` ile sarıp çizer; `guncelle` aynı ağaca yeni durum verir. */
export function ekranCiz(oge: ReactNode, s: { durum?: Partial<DurumYaniti>; hash?: string } = {}) {
  window.location.hash = s.hash ?? "";
  const sar = (d?: Partial<DurumYaniti>): ReactNode => (
    <UygulamaSaglayici durum={durumOrnegi(d)} yenile={() => {}}>
      {oge}
    </UygulamaSaglayici>
  );
  const sonuc = render(sar(s.durum));
  return { ...sonuc, guncelle: (d: Partial<DurumYaniti>) => sonuc.rerender(sar(d)) };
}
