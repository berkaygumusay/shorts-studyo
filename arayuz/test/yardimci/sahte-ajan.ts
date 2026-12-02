import { mkdir, writeFile } from "node:fs/promises";
import { existsSync, lstatSync, readFileSync, readlinkSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { z } from "zod";
import type { Ajan, AjanAsamasi, AjanIstegi, AjanSonucu } from "../../src/ajan.js";
import { AjanCiktiHatasi } from "../../src/hatalar.js";
import { gercekDepoIcinde, gercekYol } from "../../src/yollar.js";

export type SahteAdim = {
  cikti: unknown;
  dosyalar?: Record<string, string>;
  gecikmeMs?: number;
  hata?: string;
};

export type Senaryo = Partial<Record<AjanAsamasi, SahteAdim | SahteAdim[]>>;

const ASAMALAR: AjanAsamasi[] = ["tur", "konu", "metin", "metin_duzelt", "metin_denetle", "kurgu", "kurgu_duzelt", "kurgu_bak", "yayin_oner"];

function iptalHatasi(): Error {
  const h = new Error("istek iptal edildi");
  h.name = "AbortError";
  return h;
}

function bekle(ms: number, sinyal: AbortSignal): Promise<void> {
  return new Promise((coz, red) => {
    if (sinyal.aborted) return red(iptalHatasi());
    const sayac = setTimeout(() => {
      sinyal.removeEventListener("abort", iptal);
      coz();
    }, ms);
    const iptal = () => {
      clearTimeout(sayac);
      red(iptalHatasi());
    };
    sinyal.addEventListener("abort", iptal, { once: true });
  });
}

// Hedefin son bileşeni (sallanan olsa bile) sembolik bağsa bağ zincirini izleyip her halkayı döndürür;
// writeFile bağı izlediği için denetim de aynı yolları görmeli.
function baglariIzle(hedef: string): string[] {
  const yollar = [hedef];
  let mevcut = hedef;
  for (let n = 0; n < 40; n++) {
    let bag: string;
    try {
      if (!lstatSync(mevcut).isSymbolicLink()) break;
      bag = readlinkSync(mevcut);
    } catch {
      break;
    }
    mevcut = resolve(gercekYol(dirname(mevcut)), bag);
    yollar.push(mevcut);
  }
  return yollar;
}

/**
 * Kayıtlı çıktıları yeniden oynatan ajan. YALNIZ TEST KODU: ürün kodu (`src/`) bunu içe aktarmaz; sahte kip kaldırıldı.
 * Testler ve duman sunucusu onu `uygulamaKur({ ajan })` ile enjekte eder.
 */
export class SahteAjan implements Ajan {
  cagrilar: { asama: AjanAsamasi; girdi: unknown; oturum: string | null }[] = [];
  private readonly sira = new Map<AjanAsamasi, number>();

  constructor(private readonly senaryo: Senaryo) {}

  async calistir<T>(i: AjanIstegi<T>): Promise<AjanSonucu<T>> {
    if (i.sinyal.aborted) throw iptalHatasi();
    const kayit = this.senaryo[i.asama];
    let adim: SahteAdim | undefined;
    if (Array.isArray(kayit)) {
      const n = this.sira.get(i.asama) ?? 0;
      adim = kayit[n];
      if (adim === undefined) throw new Error(`sahte ajan: ${i.asama} aşaması için senaryo adımı kalmadı`);
      this.sira.set(i.asama, n + 1);
    } else {
      adim = kayit;
      if (adim === undefined) throw new Error(`sahte ajan: ${i.asama} aşaması için senaryo yok`);
    }
    this.cagrilar.push({ asama: i.asama, girdi: i.girdi, oturum: i.oturum });
    i.olay(`sahte ajan çalıştı: ${i.asama}`);
    if (adim.gecikmeMs) await bekle(adim.gecikmeMs, i.sinyal);
    if (adim.hata !== undefined) throw new Error(adim.hata);
    // Yazılabilir yol yok; her yazım kapıda ihlaldir (kapı testleri kötü niyetli yazmayı böyle taklit eder).
    // calismaDizini dışına yazmak da bilerek serbest (kötü davranış testleri bunu ister); tek sınır:
    // ARAYUZ_TEST=1 iken gerçek depoya hiçbir şey yazılmaz. Önce hepsi denetlenir, sonra yazılır.
    const hedefler = Object.entries(adim.dosyalar ?? {}).map(([yol, icerik]) => ({
      // Denetlenen normalleştirilmiş yol, yazılan yolla birebir aynıdır ("a/link/../f" kayması olmaz).
      hedef: resolve(isAbsolute(yol) ? yol : join(i.calismaDizini, yol)),
      icerik,
    }));
    if (process.env.ARAYUZ_TEST === "1") {
      for (const { hedef } of hedefler) {
        if (baglariIzle(hedef).some(gercekDepoIcinde)) throw new Error(`sahte ajan test kipinde gerçek depoya yazamaz: ${hedef}`);
      }
    }
    for (const { hedef, icerik } of hedefler) {
      await mkdir(dirname(hedef), { recursive: true });
      await writeFile(hedef, icerik);
    }
    const sonuc = i.sema.safeParse(adim.cikti);
    if (!sonuc.success) {
      const ayrinti = sonuc.error.issues.map((s) => `${s.path.join(".") || "(kök)"}: ${s.message}`).join("; ");
      throw new AjanCiktiHatasi(i.asama, ayrinti);
    }
    return { cikti: sonuc.data, oturum: i.oturum ?? `sahte-${i.asama}` };
  }
}

const AdimSemasi = z.object({
  cikti: z.unknown(),
  dosyalar: z.record(z.string(), z.string()).optional(),
  gecikmeMs: z.number().optional(),
  hata: z.string().optional(),
});

/** `<dizin>/<aşama>.json` dosyalarından senaryo okur (her dosya bir adım ya da adım dizisi). */
export function senaryoyuYukle(mutlakDizin: string): Senaryo {
  if (!isAbsolute(mutlakDizin)) throw new Error(`senaryo dizini mutlak olmalı: ${mutlakDizin}`);
  const senaryo: Senaryo = {};
  for (const asama of ASAMALAR) {
    const yol = join(mutlakDizin, `${asama}.json`);
    if (!existsSync(yol)) continue;
    const ham = JSON.parse(readFileSync(yol, "utf8")) as unknown;
    senaryo[asama] = Array.isArray(ham) ? ham.map((a) => AdimSemasi.parse(a) as SahteAdim) : (AdimSemasi.parse(ham) as SahteAdim);
  }
  return senaryo;
}
