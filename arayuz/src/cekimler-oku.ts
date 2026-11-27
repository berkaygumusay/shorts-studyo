// `GET /api/is/:ad/cekimler` (docs/api-v3.md 4.4): sunucunun dondurduğu `cekimler.json`'un SALT OKUNUR görünümü.
// Yalnız kayıttaki `cekimler_sha` dosyanın sha-256'sıyla eşleşiyorsa `var:true` (ajanın sonradan değiştirdiği tablo gösterilmez).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ffprobeBoyut, type BoyutOlcer } from "./dondur.js";
import { duzDosyaOku } from "./duz-dosya.js";
import { gercekYol, icinde, isYolu, type Kokler } from "./yollar.js";

export type CekimlerYaniti = {
  var: boolean;
  sha: string | null;
  sure_sn: number | null;
  kaynaklar_var: boolean;
  kaynaklar: { harf: string; kanal: string | null; etiket: string | null; url: string | null }[];
  cekimler: {
    sira: number;
    bas: number | null;
    son: number | null;
    kaynak: string | null;
    kt: number | null;
    hiz: number;
    altyazi: boolean;
    katmanlar: string[];
    kadraj: unknown[];
    oneriler: CekimOnerisi[];
  }[];
};

export const CEKIMLER_AZAMI = 4 * 1024 * 1024;
const CEKIM_SAYISI_AZAMI = 500;
const KATMAN_SIRASI = ["panel", "pin", "ok"];
const ANALIZ_BAYT_AZAMI = 1024 * 1024;
const VARSAYILAN_KADRAJ = { x: 0.5, y: 0.5 }; // montaj/kur.py

export const bosCekimler = (): CekimlerYaniti => ({ var: false, sha: null, sure_sn: null, kaynaklar_var: false, kaynaklar: [], cekimler: [] });

const nesne = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const sayi = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const metin = (v: unknown): string | null => (typeof v === "string" ? v : null);
const ARALIK_EPS = 1e-9;
const kaynakZamani = z.number().nonnegative();
const kaynakPikseli = z.number().int().nonnegative();
const merkez = z.number().min(0).max(1);
const KotuSemasi = z.object({ tur: z.enum(["siyah", "donuk", "bulanik"]), bas: kaynakZamani, son: kaynakZamani });
const KatmanSemasi = z.object({ x0: kaynakPikseli, y0: kaynakPikseli, x1: kaynakPikseli, y1: kaynakPikseli });
const AnalizSemasi = z.object({
  surum: z.literal(1),
  kaynak: z.object({ w: z.number().int().positive(), h: z.number().int().positive(), sure: kaynakZamani }),
  kotu: z.array(KotuSemasi).refine((l) => l.every((a) => a.bas <= a.son)),
  katman: z.array(KatmanSemasi).refine((l) => l.every((a) => a.x0 < a.x1 && a.y0 < a.y1)),
  kadraj: z.array(z.object({ bas: kaynakZamani, son: kaynakZamani, x: merkez, y: merkez })).refine((l) => l.every((a) => a.bas <= a.son)),
});

type Kotu = z.infer<typeof KotuSemasi>;
type Katman = z.infer<typeof KatmanSemasi>;
type Boyut = { w: number; h: number };
type Aralik = { bas: number; son: number };
type KaynakAnalizi = Pick<z.infer<typeof AnalizSemasi>, "kotu" | "katman" | "kadraj"> & { boyut?: Boyut };
export type AnalizOkuyucu = (harf: string, olculenSure?: number | null) => KaynakAnalizi | null;
type AnalizUyarisi =
  | { tur: "kotu_goruntu"; aciklama: string; deger: Kotu }
  | { tur: "katman_kadraj"; aciklama: string; deger: Katman };
type CekimOnerisi = AnalizUyarisi | { tur: "kadraj"; aciklama: string; deger: { x: number; y: number } };

/** Kaynak adresinden YouTube video kimliği (yoksa null). */
export function videoKimligi(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const m = /[?&]v=([A-Za-z0-9_-]{11})(?:[&#]|$)/.exec(url) ?? /youtu\.be\/([A-Za-z0-9_-]{11})(?:[?&#/]|$)/.exec(url);
  return m?.[1] ?? null;
}

/** İş içindeki düz JSON dosyasını sınırlı oku; üst dizin bağları işten dışarı çıkamaz. */
export function isJsonOku(dizin: string, goreliYol: string, azami: number): unknown {
  try {
    const kok = fs.realpathSync.native(dizin);
    const yol = path.join(kok, goreliYol);
    const ust = fs.realpathSync.native(path.dirname(yol));
    if (!icinde(ust, kok)) return null;
    const ham = duzDosyaOku(path.join(ust, path.basename(yol)), undefined, azami);
    return ham.tur === "dosya" && !ham.kesik ? JSON.parse(ham.bytes.toString("utf8")) : null;
  } catch {
    return null;
  }
}

export function kaynakAnaliziOkuyucu(dizin: string | null, kaynaklar: Record<string, unknown>, boyutOlc?: BoyutOlcer): AnalizOkuyucu {
  const okunan = new Map<string, z.infer<typeof AnalizSemasi> | null>();
  const sureler = new Map<string, number | null>();
  return (harf, olculenSure) => {
    const kaynak = kaynaklar[harf];
    if (dizin === null || !nesne(kaynak)) return null;
    const id = videoKimligi(kaynak.url);
    if (id === null) return null;
    if (!okunan.has(id)) {
      const a = AnalizSemasi.safeParse(isJsonOku(dizin, `kare/${id}_analiz.json`, ANALIZ_BAYT_AZAMI));
      okunan.set(id, a.success ? a.data : null);
    }
    const analiz = okunan.get(id);
    if (analiz == null) return null;
    if (olculenSure === undefined && boyutOlc !== undefined) {
      if (!sureler.has(harf)) {
        let sure: number | null = null;
        const { dosya } = kaynak;
        try {
          if (typeof dosya === "string" && kaynakDosyasiVar(dizin, dosya)) sure = sayi(boyutOlc(path.resolve(dizin, dosya), dizin).sure);
        } catch {
          sure = null;
        }
        sureler.set(harf, sure);
      }
      olculenSure = sureler.get(harf);
    }
    const { kotu, katman, kadraj, kaynak: { w, h, sure } } = analiz;
    if (olculenSure != null && Math.abs(sure - olculenSure) > 0.5 + ARALIK_EPS) return null;
    return { kotu, katman, kadraj, boyut: { w, h } };
  };
}

function kaynakAraligi(c: { bas: number | null; son: number | null; kt: number | null; hiz: number }): Aralik | null {
  if (c.bas === null || c.son === null || c.kt === null || c.son <= c.bas || c.hiz <= 0) return null;
  return { bas: c.kt, son: c.kt + c.hiz * (c.son - c.bas) };
}

const kesisim = (a: Aralik, b: Aralik): number => Math.min(a.son, b.son) - Math.max(a.bas, b.bas);
const sn = (x: number): string => String(Math.round(x * 1000) / 1000).replace(".", ",");

export function analizUyarilari(
  aralik: Aralik,
  kadraj: unknown[],
  sira: number,
  harf: string,
  analiz: KaynakAnalizi,
  yedekBoyut?: Boyut,
): AnalizUyarisi[] {
  const uyari: AnalizUyarisi[] = [];
  const etiket = `cekimler[${sira}] kaynak ${harf}`;
  // Her tür için ilk somut örnek yeterli; bir kaynak bir çekime tekrar tekrar aynı öneriyi üretmez.
  const kotu = analiz.kotu.find((a) => kesisim(aralik, a) + ARALIK_EPS >= 0.3);
  if (kotu !== undefined) {
    uyari.push({
      tur: "kotu_goruntu",
      aciklama: `${etiket} ${sn(aralik.bas)}..${sn(aralik.son)} aralığı ${kotu.tur} görüntüyle kesişiyor (${sn(kotu.bas)}-${sn(kotu.son)} sn); başka an seç`,
      deger: kotu,
    });
  }
  const boyut = analiz.boyut ?? yedekBoyut;
  if (boyut === undefined) return uyari;
  const anahtarlar = kadraj.length > 0 ? kadraj : [VARSAYILAN_KADRAJ];
  const noktalar = anahtarlar.flatMap((k) => nesne(k) && typeof k.x === "number" && typeof k.y === "number" ? [{ x: k.x * boyut.w, y: k.y * boyut.h }] : []);
  const kutu = analiz.katman.find((a) => noktalar.some(({ x, y }) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1));
  if (kutu !== undefined) {
    uyari.push({ tur: "katman_kadraj", aciklama: `${etiket} kadraj merkezi kaynakta sabit bir yazı/logo bölgesinde (HUD/filigran olabilir)`, deger: kutu });
  }
  return uyari;
}

function hareketOnerisi(aralik: Aralik, kadraj: unknown[], sure: number, analiz: KaynakAnalizi): CekimOnerisi | null {
  const pencere = analiz.kadraj.find((p) => kesisim(aralik, p) > 0);
  if (pencere === undefined) return null;
  // Montaj önce t ya da u × çekim süresiyle sıralar; çekim başındaki x ilk anahtardandır.
  const zaman = (n: Record<string, unknown>) => sayi(n.t) ?? (sayi(n.u) ?? 0) * sure;
  const ilk = kadraj.filter(nesne).reduce<Record<string, unknown> | null>((once, k) => {
    return once === null || zaman(k) < zaman(once) ? k : once;
  }, null);
  const x = sayi(ilk?.x) ?? VARSAYILAN_KADRAJ.x;
  return Math.abs(pencere.x - x) + ARALIK_EPS < 0.15 ? null : { tur: "kadraj", aciklama: "hareket merkezine göre öneri", deger: { x: pencere.x, y: pencere.y } };
}

function katmanlar(c: Record<string, unknown>): string[] {
  const g = new Set<string>();
  if (Array.isArray(c.katman)) for (const e of c.katman) if (nesne(e) && typeof e.tur === "string") g.add(e.tur);
  const sonuc = [...KATMAN_SIRASI.filter((a) => g.delete(a)), ...g];
  if (Array.isArray(c.isaret) && c.isaret.length > 0) sonuc.push("isaret");
  if (nesne(c.kart)) sonuc.push("kart");
  const b = sayi(c.bulanik);
  if (b !== null && b > 0) sonuc.push("bulanik");
  return sonuc;
}

/** Bağ çözülür; sonuç iş dizininin gerçek yolu içinde kalan DÜZ dosya mı? (`kaynak/A.mp4` → `ham/<id>.mp4` göreli bağdır.) */
function kaynakDosyasiVar(dizin: string, dosya: unknown): boolean {
  if (typeof dosya !== "string" || dosya === "" || dosya.includes("\0")) return false;
  try {
    const kok = gercekYol(dizin);
    const hedef = path.resolve(dizin, dosya);
    if (!icinde(hedef, dizin)) return false;
    const gercek = fs.realpathSync.native(hedef);
    return icinde(gercek, kok) && fs.statSync(gercek).isFile();
  } catch {
    return false;
  }
}

/** İş dizininin gerçek yolu `k.isler`in gerçek yolu içindeyse dizin yolu, değilse null (iş dizini bağı dışarıyı gösteremez). */
export function guvenliIsDizini(k: Kokler, ad: string): string | null {
  try {
    const dizin = isYolu(k, ad);
    return icinde(gercekYol(dizin), gercekYol(k.isler)) ? dizin : null;
  } catch {
    return null;
  }
}

/** Ölçümler ve HTTP görünümü aynı SHA ve dosya denetiminden geçer. */
export function donmusTabloOku(k: Kokler, ad: string, kayit: { cekimler_sha?: string | null }) {
  const sha = kayit.cekimler_sha ?? null;
  if (sha === null) return null;
  try {
    const dizin = guvenliIsDizini(k, ad);
    if (dizin === null) return null;
    const o = duzDosyaOku(path.join(dizin, "cekimler.json"), undefined, CEKIMLER_AZAMI);
    if (o.tur !== "dosya" || o.kesik === true) return null;
    if (createHash("sha256").update(o.bytes).digest("hex") !== sha) return null;
    const ham: unknown = JSON.parse(o.bytes.toString("utf8"));
    if (!nesne(ham) || !Array.isArray(ham.cekimler) || !nesne(ham.kaynaklar)) return null;
    const cekimler: unknown[] = ham.cekimler.slice(0, CEKIM_SAYISI_AZAMI);
    if (!cekimler.every(nesne)) return null;
    return { dizin, sha, ayar: nesne(ham.ayar) ? ham.ayar : {}, kaynaklar: ham.kaynaklar, cekimler, sfx: ham.sfx };
  } catch {
    return null;
  }
}

export function tabloKaynaklariVar(tablo: ReturnType<typeof donmusTabloOku>): boolean {
  if (tablo === null) return false;
  const kullanilan = new Set(tablo.cekimler.map((c) => metin(c.kaynak)).filter((h) => h !== null));
  return kullanilan.size > 0 && [...kullanilan].every((h) => {
    const kaynak = tablo.kaynaklar[h];
    return nesne(kaynak) && kaynakDosyasiVar(tablo.dizin, kaynak.dosya);
  });
}

export function cekimlerOku(k: Kokler, ad: string, kayit: { cekimler_sha?: string | null }, boyutOlc: BoyutOlcer = ffprobeBoyut): CekimlerYaniti {
  const tablo = donmusTabloOku(k, ad, kayit);
  if (tablo === null) return bosCekimler();
  const { dizin, sha, kaynaklar: tanimli } = tablo;
  // Dondurulan künye de kaynaklar.json'dan gelir; öneri o tabloda kullanılan video kimliğine bağlı kalır.
  const analizOku = kaynakAnaliziOkuyucu(dizin, tanimli, boyutOlc);

  const kaynaklar = Object.entries(tanimli)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([harf, v]) => ({ harf, kanal: nesne(v) ? metin(v.kanal) : null, etiket: nesne(v) ? metin(v.etiket) : null, url: nesne(v) ? metin(v.url) : null }));

  const cekimler: CekimlerYaniti["cekimler"] = [];
  for (const [sira, c] of tablo.cekimler.entries()) {
    const kaynak = metin(c.kaynak);
    const cekim: CekimlerYaniti["cekimler"][number] = {
      sira,
      bas: sayi(c.bas),
      son: sayi(c.son),
      kaynak,
      kt: sayi(c.kt),
      hiz: sayi(c.hiz) ?? 1, // montaj/kur.py: hiz yoksa 1.0
      altyazi: typeof c.altyazi === "boolean" ? c.altyazi : true, // montaj varsayılanı: altyazı açık
      katmanlar: katmanlar(c),
      kadraj: Array.isArray(c.kadraj) ? c.kadraj : [],
      oneriler: [],
    };
    const aralik = kaynakAraligi(cekim);
    const analiz = aralik === null || kaynak === null ? null : analizOku(kaynak);
    if (aralik !== null && kaynak !== null && analiz !== null) {
      cekim.oneriler.push(...analizUyarilari(aralik, cekim.kadraj, sira, kaynak, analiz));
      const hareket = hareketOnerisi(aralik, cekim.kadraj, (aralik.son - aralik.bas) / cekim.hiz, analiz);
      if (hareket !== null) cekim.oneriler.push(hareket);
    }
    cekimler.push(cekim);
  }
  return { var: true, sha, sure_sn: sayi(tablo.ayar.sure), kaynaklar_var: tabloKaynaklariVar(tablo), kaynaklar, cekimler };
}
