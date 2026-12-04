import { fstatSync } from "node:fs";
import { Socket } from "node:net";
import type { Duplex } from "node:stream";
import { z } from "zod";

const SATIR_SINIRI = 64 * 1024;
const DEGER_SINIRI = 16 * 1024;
const ZAMAN_ASIMI_MS = 60_000;
const KIMLIK = /^[A-Za-z0-9_-]{1,64}$/;
const KANAL_SIRRI = /^youtube:kanal:[A-Za-z0-9_-]{1,64}$/;
const HataKodu = z.enum(["yok", "izinsiz", "erisim_reddedildi", "gecersiz", "anahtar_zinciri"]);
type SirKodu = z.infer<typeof HataKodu> | "araci_yok" | "araci_zaman_asimi";
type Islem = "oku" | "yaz" | "sil";

export class SirHatasi extends Error {
  constructor(readonly kod: SirKodu) {
    super(kod);
    this.name = "SirHatasi";
  }
}

export interface SirDeposu {
  oku(sir: string): Promise<string | null>;
  yaz(sir: string, deger: string): Promise<void>;
  sil(sir: string): Promise<void>;
}

const Deger = z.string().refine((deger) => Buffer.byteLength(deger) <= DEGER_SINIRI && Buffer.from(deger).toString("utf8") === deger);
const Yanit = z.union([
  z.strictObject({ v: z.literal(1), kimlik: z.string().regex(KIMLIK), tamam: z.literal(true), deger: Deger.optional() }),
  z.strictObject({ v: z.literal(1), kimlik: z.string().regex(KIMLIK), tamam: z.literal(false), hata: HataKodu }),
  z.strictObject({ v: z.literal(1), kimlik: z.null(), tamam: z.literal(false), hata: z.literal("gecersiz") }),
]);

type Istek = {
  kimlik: string;
  islem: Islem;
  satir: string;
  coz: (deger: string | null) => void;
  reddet: (hata: SirHatasi) => void;
};

export class SirAraci implements SirDeposu {
  private readonly kuyruk: Istek[] = [];
  private readonly cerceve = Buffer.alloc(SATIR_SINIRI);
  private readonly utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  private kullanilan = 0;
  private sira = 0n;
  private bekleyen?: { istek: Istek; zaman: ReturnType<typeof setTimeout> };
  private kapali = false;

  constructor(private readonly akis: Duplex) {
    akis.on("data", (baytlar: Buffer) => this.veriAl(baytlar));
    for (const olay of ["error", "end", "close"]) akis.on(olay, () => this.kapat());
  }

  oku(sir: string): Promise<string | null> {
    return this.istek("oku", sir);
  }

  async yaz(sir: string, deger: string): Promise<void> {
    await this.istek("yaz", sir, deger);
  }

  async sil(sir: string): Promise<void> {
    await this.istek("sil", sir);
  }

  kapat(): void {
    if (this.kapali) return;
    this.kapali = true;
    this.cerceve.fill(0);
    this.bitir(null, new SirHatasi("araci_yok"));
    for (const istek of this.kuyruk.splice(0)) istek.reddet(new SirHatasi("araci_yok"));
    this.akis.destroy();
  }

  private async istek(islem: Islem, sir: string, deger?: string): Promise<string | null> {
    const youtube = sir === "youtube:istemci" || KANAL_SIRRI.test(sir);
    if (!youtube && !(islem === "oku" && (sir === "claude" || sir === "cartesia"))) throw new SirHatasi("izinsiz");
    if (islem === "yaz" && !Deger.safeParse(deger).success) throw new SirHatasi("gecersiz");
    const kimlik = `r-${++this.sira}`;
    const json = JSON.stringify({ v: 1, kimlik, islem, sir, deger });
    if (Buffer.byteLength(json) > SATIR_SINIRI) throw new SirHatasi("gecersiz");
    if (this.kapali) throw new SirHatasi("araci_yok");
    return new Promise((coz, reddet) => {
      this.kuyruk.push({ kimlik, islem, satir: json + "\n", coz, reddet });
      this.gonder();
    });
  }

  private gonder(): void {
    if (this.kapali || this.bekleyen !== undefined) return;
    const istek = this.kuyruk.shift();
    if (istek === undefined) return;
    const zaman = setTimeout(() => this.bitir(null, new SirHatasi("araci_zaman_asimi")), ZAMAN_ASIMI_MS);
    this.bekleyen = { istek, zaman };
    try {
      this.akis.write(istek.satir, "utf8", (hata) => { if (hata) this.kapat(); });
    } catch {
      this.kapat();
    }
  }

  private bitir(deger: string | null, hata?: SirHatasi): void {
    const bekleyen = this.bekleyen;
    if (bekleyen === undefined) return;
    this.bekleyen = undefined;
    clearTimeout(bekleyen.zaman);
    if (hata === undefined) bekleyen.istek.coz(deger);
    else bekleyen.istek.reddet(hata);
    this.gonder();
  }

  private veriAl(baytlar: Buffer): void {
    let bas = 0;
    while (!this.kapali && bas < baytlar.length) {
      const satirSonu = baytlar.indexOf(0x0a, bas);
      const son = satirSonu === -1 ? baytlar.length : satirSonu;
      if (this.kullanilan + son - bas > SATIR_SINIRI) return this.kapat();
      baytlar.copy(this.cerceve, this.kullanilan, bas, son);
      this.kullanilan += son - bas;
      if (satirSonu === -1) return;
      const satir = this.cerceve.subarray(0, this.kullanilan);
      this.kullanilan = 0;
      this.yanitAl(satir);
      bas = son + 1;
    }
  }

  private yanitAl(satir: Buffer): void {
    let ham: unknown;
    try {
      ham = JSON.parse(this.utf8.decode(satir));
    } catch {
      this.kapat();
      return;
    } finally {
      satir.fill(0);
    }
    const yanit = Yanit.safeParse(ham).data;
    if (yanit === undefined) return this.kapat();
    const istek = this.bekleyen?.istek;
    // Sözleşme v1: kimliksiz `gecersiz` o an bekleyen isteğe yazılır. Zaman aşımına uğramış bir isteğin geç gelen
    // kimliksiz yanıtı sonraki isteği düşürebilir; uygulama kimliği okunamayan satırı yalnız bozuk çerçevede üretir.
    if (yanit.kimlik === null) {
      console.warn("sır aracısı: geçersiz çerçeve (gecersiz)");
      return this.bitir(null, new SirHatasi("gecersiz"));
    }
    if (istek?.kimlik !== yanit.kimlik) return;
    if (yanit.tamam) {
      if ((istek.islem === "oku") !== (yanit.deger !== undefined)) return this.kapat();
      return this.bitir(yanit.deger ?? null);
    }
    if (yanit.hata === "yok" && (istek.islem === "oku" || istek.islem === "sil")) return this.bitir(null);
    this.bitir(null, new SirHatasi(yanit.hata));
  }
}

export function sirAraciniAc(env: NodeJS.ProcessEnv): SirAraci | undefined {
  if (env.ARAYUZ_TEST === "1" || process.env.ARAYUZ_TEST === "1" || env.STUDYO_SIR_FD !== "4") return undefined;
  try {
    if (fstatSync(4).isSocket()) return new SirAraci(new Socket({ fd: 4 }));
    console.warn("sır aracısı: fd 4 soket değil; aracısız açılıyor");
  } catch {
    console.warn("sır aracısı: fd 4 açılamadı; aracısız açılıyor");
  }
  return undefined;
}
