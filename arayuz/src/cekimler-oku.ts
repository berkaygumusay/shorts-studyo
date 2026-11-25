// `GET /api/is/:ad/cekimler` (docs/api-v3.md 4.4): sunucunun dondurduğu `cekimler.json`'un SALT OKUNUR görünümü.
// Yalnız kayıttaki `cekimler_sha` dosyanın sha-256'sıyla eşleşiyorsa `var:true` (ajanın sonradan değiştirdiği tablo gösterilmez).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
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
    oneriler: never[];
  }[];
};

export const CEKIMLER_AZAMI = 4 * 1024 * 1024;
const CEKIM_SAYISI_AZAMI = 500;
const KATMAN_SIRASI = ["panel", "pin", "ok"];

export const bosCekimler = (): CekimlerYaniti => ({ var: false, sha: null, sure_sn: null, kaynaklar_var: false, kaynaklar: [], cekimler: [] });

const nesne = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const sayi = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const metin = (v: unknown): string | null => (typeof v === "string" ? v : null);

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

export function cekimlerOku(k: Kokler, ad: string, kayit: { cekimler_sha?: string | null }): CekimlerYaniti {
  const sha = kayit.cekimler_sha ?? null;
  if (sha === null) return bosCekimler();
  try {
    const dizin = guvenliIsDizini(k, ad);
    if (dizin === null) return bosCekimler();
    const o = duzDosyaOku(path.join(dizin, "cekimler.json"), undefined, CEKIMLER_AZAMI);
    if (o.tur !== "dosya" || o.kesik === true) return bosCekimler();
    if (createHash("sha256").update(o.bytes).digest("hex") !== sha) return bosCekimler();
    const ham: unknown = JSON.parse(o.bytes.toString("utf8"));
    if (!nesne(ham) || !Array.isArray(ham.cekimler) || !nesne(ham.kaynaklar)) return bosCekimler();
    const tanimli = ham.kaynaklar;

    const kaynaklar = Object.entries(tanimli)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([harf, v]) => ({ harf, kanal: nesne(v) ? metin(v.kanal) : null, etiket: nesne(v) ? metin(v.etiket) : null, url: nesne(v) ? metin(v.url) : null }));

    const cekimler: CekimlerYaniti["cekimler"] = [];
    const kullanilan = new Set<string>();
    for (const [sira, c] of ham.cekimler.slice(0, CEKIM_SAYISI_AZAMI).entries()) {
      if (!nesne(c)) return bosCekimler();
      const kaynak = metin(c.kaynak);
      if (kaynak !== null) kullanilan.add(kaynak);
      cekimler.push({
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
      });
    }
    const kaynakVar =
      kullanilan.size > 0 &&
      [...kullanilan].every((h) => {
        const t = tanimli[h];
        return nesne(t) && kaynakDosyasiVar(dizin, t.dosya);
      });
    return { var: true, sha, sure_sn: nesne(ham.ayar) ? sayi(ham.ayar.sure) : null, kaynaklar_var: kaynakVar, kaynaklar, cekimler };
  } catch {
    return bosCekimler();
  }
}
