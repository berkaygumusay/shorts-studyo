// `GET /api/bakim` (docs/api-v3.md 4.13): disk kullanımı özeti. SALT OKUNUR, yalnız `lstat` (bağ izlenmez), eşzamansız fs
// (olay döngüsü kilitlenmez), eleman ve zaman sınırlı. Sınır aşılırsa sayım eksiktir: yanıta `eksik: true` eklenir
// (belgedeki örnekte yok; yalnız gerektiğinde bulunur).
import fs from "node:fs";
import path from "node:path";
import { araSil, kaynaklariSil } from "./motor.js";
import { VaryantKimligi, varyantIsAdi } from "./varyantlar.js";
import { adGecerli, isYolu, type Kokler } from "./yollar.js";

export type BakimKalemi = { anahtar: string; ad: string; boyut: number; adet: number; silinebilir: boolean; aciklama: string };
export type BakimIsi = { ad: string; boyut: number; kaynak_boyut: number; durum: string | null };
export type BakimYaniti = { disk_bos: number | null; toplam: number; kalemler: BakimKalemi[]; isler: BakimIsi[]; eksik?: true };

export function bakimDosyalariniSil(k: Kokler, ad: string, kaynak: boolean, ara: boolean): boolean {
  let tamam = true;
  for (const sil of [kaynak ? kaynaklariSil : null, ara ? araSil : null]) {
    try {
      sil?.(k, ad);
    } catch (h) {
      tamam = false;
      console.warn(`bakım temizliği tamamlanamadı (${ad}): ${h instanceof Error ? h.name : typeof h}`);
    }
  }
  return tamam;
}

export function yuklenmisIsDosyalariniSil(k: Kokler, ad: string): boolean {
  const dizin = isYolu(k, ad);
  if (!fs.lstatSync(dizin, { throwIfNoEntry: false })?.isDirectory()) return false;
  const kaynakVar = fs.lstatSync(path.join(dizin, "kaynak"), { throwIfNoEntry: false }) !== undefined;
  const ara = path.join(dizin, "ara");
  const araDurumu = (): number => {
    const bilgi = fs.lstatSync(ara, { throwIfNoEntry: false });
    return bilgi === undefined ? -1 : bilgi.isDirectory() ? fs.readdirSync(ara).length : 0;
  };
  const once = araDurumu();
  if (!kaynakVar && once === -1) return false;
  return bakimDosyalariniSil(k, ad, true, true) && (kaynakVar || araDurumu() !== once);
}

export type BakimSecenekleri = {
  /** Gezilecek en çok girdi (dosya + dizin); varsayılan 50 000. */
  azamiGirdi?: number;
  /** En çok yürüyüş süresi (ms); varsayılan 4000. */
  azamiMs?: number;
  /** İşin `durum` değeri (okunamıyorsa null). */
  durum: (ad: string) => string | null;
  bitti?: (ad: string) => boolean;
  /** Test için: boş disk (bayt). */
  diskBos?: (yol: string) => Promise<number | null>;
};

export const BAKIM_AZAMI_GIRDI = 50_000;
export const BAKIM_AZAMI_MS = 4000;
const PARTI = 64;
// "ara": işin `ara/` dizini (kur.py'nin miks ara dosyaları). `dokum` ve `kare` ajan girdisidir: dahil değil.
const ARA_DIZINLERI: ReadonlySet<string> = new Set(["ara"]);

type Say = { boyut: number; dosya: number; video: number };
const yeniSay = (): Say => ({ boyut: 0, dosya: 0, video: 0 });

class Yuruyus {
  girdi = 0;
  eksik = false;
  private readonly baslangic = performance.now();
  private readonly gorulen = new Set<string>();
  constructor(
    private readonly azamiGirdi: number,
    private readonly azamiMs: number,
  ) {}

  /** Bir girdi daha gezilebilir mi? Değilse yürüyüş eksik sayılır. */
  harca(): boolean {
    if (this.eksik) return false;
    if (this.girdi >= this.azamiGirdi || performance.now() - this.baslangic > this.azamiMs) {
      this.eksik = true;
      return false;
    }
    this.girdi++;
    return true;
  }

  /** Sert bağlı dosya aynı inode ile bir kez sayılır. */
  yeni(st: fs.Stats): boolean {
    if (st.nlink <= 1) return true;
    const a = `${st.dev}:${st.ino}`;
    if (this.gorulen.has(a)) return false;
    this.gorulen.add(a);
    return true;
  }

  /** `yol` (dizin ya da dosya) altındaki boyut ve dosya sayısı; bağlar izlenmez, kaybolan girdiler atlanır. */
  async say(yol: string): Promise<Say> {
    const s = yeniSay();
    const yigin: string[] = [yol];
    while (yigin.length > 0 && !this.eksik) {
      const dizin = yigin.pop()!;
      let adlar: string[];
      try {
        adlar = await fs.promises.readdir(dizin);
      } catch {
        continue; // dizin değil / kayboldu
      }
      for (let i = 0; i < adlar.length && !this.eksik; i += PARTI) {
        const parti = adlar.slice(i, i + PARTI).filter(() => this.harca());
        const kayitlar = await Promise.all(
          parti.map(async (a) => {
            const p = path.join(dizin, a);
            try {
              return { a, p, st: await fs.promises.lstat(p) };
            } catch {
              return null; // ajan sürerken dosya kaybolabilir
            }
          }),
        );
        for (const r of kayitlar) {
          if (r === null) continue;
          if (r.st.isDirectory()) yigin.push(r.p);
          else if (this.yeni(r.st)) {
            s.boyut += r.st.size;
            if (r.st.isFile()) {
              s.dosya++;
              if (!r.a.endsWith(".json")) s.video++;
            }
          }
        }
      }
    }
    return s;
  }
}

async function diskBosOlc(yol: string): Promise<number | null> {
  try {
    const s = await fs.promises.statfs(yol);
    return s.bavail * s.bsize;
  } catch {
    return null;
  }
}

async function altDizinler(yol: string): Promise<string[]> {
  try {
    return await fs.promises.readdir(yol);
  } catch {
    return [];
  }
}

async function dizinMi(yol: string): Promise<boolean> {
  try {
    return (await fs.promises.lstat(yol)).isDirectory(); // bağ olan iş/paket dizini izlenmez
  } catch {
    return false;
  }
}

async function isKaydiVar(dizin: string): Promise<boolean> {
  try {
    await fs.promises.lstat(path.join(dizin, "is.json"));
    return true;
  } catch (h) {
    return (h as NodeJS.ErrnoException).code !== "ENOENT";
  }
}

export async function bakimOlc(k: Kokler, s: BakimSecenekleri): Promise<BakimYaniti> {
  const y = new Yuruyus(s.azamiGirdi ?? BAKIM_AZAMI_GIRDI, s.azamiMs ?? BAKIM_AZAMI_MS);
  const isler: BakimIsi[] = [];
  let kaynakToplam = 0;
  let kaynakAdet = 0;
  let araToplam = 0;
  let araAdet = 0;
  let islerToplam = 0;
  let bitmisKaynak = 0;
  let bitmisAra = 0;

  const dizinler = new Map<string, boolean>();
  for (const ad of (await altDizinler(k.isler)).sort()) {
    if (!y.harca()) break;
    if (!adGecerli(ad)) continue;
    const dizin = path.join(k.isler, ad);
    if (!(await dizinMi(dizin))) continue;
    dizinler.set(ad, await isKaydiVar(dizin));
  }
  const varyantlar = new Map<string, string[]>();
  const varyantAdlari = new Set<string>();
  for (const [ad, kayitVar] of dizinler) {
    if (!kayitVar) continue;
    const bagli = VaryantKimligi.options.map((kimlik) => varyantIsAdi(ad, kimlik))
      .filter((aday) => dizinler.get(aday) === false && !varyantAdlari.has(aday));
    if (bagli.length === 0) continue;
    varyantlar.set(ad, bagli);
    for (const varyant of bagli) varyantAdlari.add(varyant);
  }

  for (const ad of dizinler.keys()) {
    if (y.eksik) break;
    if (varyantAdlari.has(ad)) continue;
    let boyut = 0;
    let kaynakBoyut = 0;
    const bitti = s.bitti?.(ad) ?? false;
    for (const dizinAdi of [ad, ...(varyantlar.get(ad) ?? [])]) {
      if (y.eksik) break;
      const dizin = path.join(k.isler, dizinAdi);
      if (!(await dizinMi(dizin))) continue;
      for (const alt of (await altDizinler(dizin)).sort()) {
        if (!y.harca()) break;
        let c = yeniSay();
        let kok = 0;
        try {
          const yol = path.join(dizin, alt);
          const st = await fs.promises.lstat(yol);
          if (st.isDirectory()) c = await y.say(yol); // bağ olan alt dizin izlenmez (lstat)
          else if (y.yeni(st)) kok = st.size;
        } catch {
          continue; // ajan sürerken kayboldu
        }
        boyut += c.boyut + kok;
        if (alt === "kaynak" && dizinAdi === ad) {
          kaynakBoyut += c.boyut + kok;
          kaynakAdet += c.video;
        } else if (ARA_DIZINLERI.has(alt) || (alt === "cikti" && dizinAdi !== ad)) {
          araToplam += c.boyut;
          araAdet += c.dosya;
          if (bitti) bitmisAra += c.boyut;
        }
      }
    }
    if (bitti) bitmisKaynak += kaynakBoyut;
    kaynakToplam += kaynakBoyut;
    islerToplam += boyut;
    isler.push({ ad, boyut, kaynak_boyut: kaynakBoyut, durum: s.durum(ad) });
  }

  let paketBoyut = 0;
  let paketAdet = 0;
  for (const ad of (await altDizinler(k.inceleme)).sort()) {
    if (y.eksik) break;
    if (ad.startsWith(".")) continue;
    const p = path.join(k.inceleme, ad);
    if (!(await dizinMi(p))) continue;
    paketAdet++;
    paketBoyut += (await y.say(p)).boyut;
  }

  isler.sort((a, b) => b.boyut - a.boyut || (a.ad < b.ad ? -1 : 1));
  const kalemler: BakimKalemi[] = [
    { anahtar: "kaynaklar", ad: "İndirilen kaynak videolar", boyut: kaynakToplam, adet: kaynakAdet, silinebilir: bitmisKaynak > 0, aciklama: "İşlerin kaynak klasörlerindeki videolar (isler içinde sayılır)" },
    { anahtar: "ara", ad: "Ara dosyalar", boyut: araToplam, adet: araAdet, silinebilir: bitmisAra > 0, aciklama: "Kurgu ara dosyaları (isler içinde sayılır)" },
    { anahtar: "onbellek", ad: "Önbellek", boyut: 0, adet: 0, silinebilir: false, aciklama: "Bu sürümde uygulamanın tuttuğu bir önbellek yok" },
    { anahtar: "paketler", ad: "İnceleme paketleri", boyut: paketBoyut, adet: paketAdet, silinebilir: false, aciklama: "Bitmiş videolar ve yayın metinleri" },
    { anahtar: "isler", ad: "İşler", boyut: islerToplam, adet: isler.length, silinebilir: false, aciklama: "Tüm iş klasörleri" },
  ];
  return {
    disk_bos: await (s.diskBos ?? diskBosOlc)(k.depo),
    toplam: islerToplam + paketBoyut, // + önbellek (0); kaynaklar ve ara isler'in alt kümesidir
    kalemler,
    isler,
    ...(y.eksik ? { eksik: true as const } : {}),
  };
}
