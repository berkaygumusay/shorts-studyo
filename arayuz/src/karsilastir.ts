import { CEKIMLER_AZAMI, donmusTabloOku, guvenliIsDizini, isJsonOku, videoKimligi } from "./cekimler-oku.js";
import type { IsKaydi } from "./tipler.js";
import type { Kokler } from "./yollar.js";

type Aralik = [bas: number, son: number];
type KaynakAraliklari = Map<string, Aralik[]>;

const nesne = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const sayi = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function cekimAraliklari(cekimler: unknown, kaynaklar: unknown): KaynakAraliklari | null {
  if (!Array.isArray(cekimler) || cekimler.length === 0 || !nesne(kaynaklar)) return null;
  const araliklar: KaynakAraliklari = new Map();
  for (const cekim of cekimler) {
    if (!nesne(cekim)) return null;
    const { bas, son, kt, kaynak, hiz = 1 } = cekim;
    if (!sayi(bas) || !sayi(son) || !sayi(kt) || !sayi(hiz) || typeof kaynak !== "string") return null;
    const kaynakSonu = kt + (son - bas) * hiz;
    if (bas < 0 || son <= bas || hiz <= 0 || kt < 0 || !sayi(kaynakSonu) || kaynakSonu <= kt) return null;
    const bilgi = kaynaklar[kaynak];
    const kimlik = nesne(bilgi) ? videoKimligi(bilgi.url) : null;
    if (kimlik === null) return null;
    const mevcut = araliklar.get(kimlik);
    if (mevcut) mevcut.push([kt, kaynakSonu]);
    else araliklar.set(kimlik, [[kt, kaynakSonu]]);
  }
  return araliklar;
}

export function kaynakAraliklari(
  k: Kokler,
  ad: string,
  tablo?: ReturnType<typeof donmusTabloOku>,
): KaynakAraliklari | null {
  if (tablo === null) return null;
  const dizin = tablo?.dizin ?? guvenliIsDizini(k, ad);
  if (dizin === null) return null;
  if (tablo !== undefined && Object.keys(tablo.kaynaklar).length > 0) {
    return cekimAraliklari(tablo.cekimler, tablo.kaynaklar);
  }
  const kaynaklar = isJsonOku(dizin, "kaynaklar.json", CEKIMLER_AZAMI);
  if (tablo !== undefined) return cekimAraliklari(tablo.cekimler, kaynaklar);
  const ham = isJsonOku(dizin, "cekimler.json", CEKIMLER_AZAMI);
  return nesne(ham) ? cekimAraliklari(ham.cekimler, kaynaklar) : null;
}

function birlestir(araliklar: readonly Aralik[]): Aralik[] {
  const birlesik: Aralik[] = [];
  for (const [bas, son] of [...araliklar].sort((a, b) => a[0] - b[0])) {
    const onceki = birlesik.at(-1);
    if (onceki && bas <= onceki[1]) onceki[1] = Math.max(onceki[1], son);
    else birlesik.push([bas, son]);
  }
  return birlesik;
}

/** İlk işin birleştirilmiş kaynak süresinin ikinci işte de kullanılan payı. */
function yonluOrtusme(a: ReadonlyMap<string, readonly Aralik[]>, b: ReadonlyMap<string, readonly Aralik[]>): number {
  let toplam = 0;
  let ortak = 0;
  for (const [kimlik, araliklar] of a) {
    const diger = birlestir(b.get(kimlik) ?? []);
    let i = 0;
    for (const [bas, son] of birlestir(araliklar)) {
      toplam += son - bas;
      for (; i < diger.length; i++) {
        const [digerBas, digerSon] = diger[i]!;
        if (digerBas >= son) break;
        ortak += Math.max(0, Math.min(son, digerSon) - Math.max(bas, digerBas));
        if (digerSon > son) break;
      }
    }
  }
  return toplam > 0 ? Math.min(1, ortak / toplam) : 0;
}

/** İki işin kaynak aralıklarının iki yöndeki en yüksek ortak payı. */
export function ortusme(a: ReadonlyMap<string, readonly Aralik[]>, b: ReadonlyMap<string, readonly Aralik[]>): number {
  return Math.max(yonluOrtusme(a, b), yonluOrtusme(b, a));
}

export function kardesler(grup: string, adlar: readonly string[], oku: (ad: string) => IsKaydi | null) {
  const isler: { ad: string; kayit: IsKaydi; sira: number }[] = [];
  for (const ad of adlar) {
    try {
      const kayit = oku(ad);
      if (kayit?.kardes?.grup === grup) isler.push({ ad, kayit, sira: kayit.kardes.sira });
    } catch {
      // Bozuk kayıt öteki kardeşlerin okunmasını engellemez.
    }
  }
  return isler.sort((a, b) => a.sira - b.sira);
}
