import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { KapiIhlali, Kilitli, type Ihlal } from "./hatalar.js";
import { gercekYol, icinde, type Kokler } from "./yollar.js";

/** Gerçek mutlak yol -> imza (boyut + sha256 | boyut + mtime | bağ hedefi). */
export type Goruntu = Map<string, string>;

const BUYUK_DOSYA = 20 * 1024 * 1024;
const ATLANAN = new Set(["__pycache__", "node_modules", ".DS_Store"]);

const DEPO_GORELI = [
  "bin",
  "montaj",
  "istemler",
  ".agents",
  ".claude",
  "zamanlayici",
  "izin",
  "tests",
  "arayuz/src",
  "arayuz/test",
  "arayuz/package.json",
  "motor.sh",
  "ayar.json",
  "AGENTS.md",
  "CLAUDE.md",
  ".git/hooks",
  ".venv/pyvenv.cfg",
];

// Henüz olmayanlar da dahil: sonradan beliren yol "eklendi" ihlalidir.
function depoAdaylari(k: Kokler): string[] {
  return DEPO_GORELI.map((g) => path.join(k.depo, g));
}

/** Motorun kendisi: ajan buralara dokunamaz; dokunursa sunucu kilitlenir. Olmayan yol atlanır. */
export function depoKorunanlari(k: Kokler): string[] {
  return depoAdaylari(k).filter((p) => fs.existsSync(p));
}

/** Kök düzeyi: kuyruk, inceleme, keşif, işlenenler ve tüm işler. */
export function kokKorunanlari(k: Kokler): string[] {
  return [k.kuyruk, k.inceleme, k.kesif, k.islenen, k.isler];
}

// Son bileşen izlenmez (sembolik bağ ise kendi girdisi sayılır); üst dizinler gerçek yola çözülür.
function koklu(p: string): string {
  const mutlak = path.resolve(p);
  const ust = path.dirname(mutlak);
  return ust === mutlak ? mutlak : path.join(gercekYol(ust), path.basename(mutlak));
}

function yoksa(e: unknown): boolean {
  const kod = (e as NodeJS.ErrnoException).code;
  return kod === "ENOENT" || kod === "ENOTDIR";
}

function imzala(yol: string, dosyaOku: (yol: string) => Buffer): string | null {
  try {
    const st = fs.lstatSync(yol);
    if (st.isSymbolicLink()) return `l:${fs.readlinkSync(yol)}`;
    if (!st.isFile()) return null;
    if (st.size > BUYUK_DOSYA) return `b:${st.size}:${st.mtimeMs}`;
    const ozet = createHash("sha256").update(dosyaOku(yol)).digest("hex");
    return `f:${st.size}:${ozet}`;
  } catch (e) {
    if (yoksa(e)) return null; // yürüyüş sırasında silindi
    return "okunamadi"; // izin vb.: sessizce yok sayma
  }
}

function yuru(yol: string, g: Goruntu, dosyaOku: (yol: string) => Buffer): void {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(yol);
  } catch (e) {
    if (yoksa(e)) return;
    g.set(yol, "okunamadi");
    return;
  }
  if (!st.isDirectory()) {
    const imza = imzala(yol, dosyaOku);
    if (imza !== null) g.set(yol, imza);
    return;
  }
  let girdiler: fs.Dirent[];
  try {
    girdiler = fs.readdirSync(yol, { withFileTypes: true });
  } catch (e) {
    if (!yoksa(e)) g.set(yol, "okunamadi");
    return;
  }
  for (const girdi of girdiler) {
    if (ATLANAN.has(girdi.name)) continue;
    const alt = path.join(yol, girdi.name);
    if (girdi.isDirectory()) yuru(alt, g, dosyaOku);
    else {
      const imza = imzala(alt, dosyaOku);
      if (imza !== null) g.set(alt, imza);
    }
  }
}

/** Her dosya için boyut + sha256 (20 MB üstü: boyut + mtime, içerik okunmaz). Sembolik bağ izlenmez. */
export function anlikGoruntu(yollar: string[], dosyaOku: (yol: string) => Buffer = (p) => fs.readFileSync(p)): Goruntu {
  const g: Goruntu = new Map();
  for (const y of yollar) {
    const kok = koklu(y);
    if (ATLANAN.has(path.basename(kok))) continue;
    yuru(kok, g, dosyaOku);
  }
  return g;
}

/** `izinli` yollar ve altları sayılmaz. Sonuç yola göre sıralıdır. */
export function karsilastir(once: Goruntu, sonra: Goruntu, izinli: string[]): Ihlal[] {
  const izinKoklari = izinli.filter((i) => i !== "").map((i) => gercekYol(i));
  const izinliMi = (yol: string) => izinKoklari.some((i) => icinde(yol, i));
  const ihlaller: Ihlal[] = [];
  for (const [yol, imza] of once) {
    if (izinliMi(yol)) continue;
    const s = sonra.get(yol);
    if (s === undefined) ihlaller.push({ yol, tur: "silindi" });
    else if (s !== imza) ihlaller.push({ yol, tur: "degisti" });
  }
  for (const yol of sonra.keys()) {
    if (!once.has(yol) && !izinliMi(yol)) ihlaller.push({ yol, tur: "eklendi" });
  }
  return ihlaller.sort((a, b) => (a.yol < b.yol ? -1 : a.yol > b.yol ? 1 : 0));
}

export class Butunluk {
  /** Yalnız sunucu yeniden başlatılınca temizlenir; açma yöntemi yoktur. */
  kilitli = false;
  private calisiyor = false;

  constructor(private readonly k: Kokler) {}

  async korumali<T>(izinli: string[], is: () => Promise<T>): Promise<T> {
    if (this.kilitli) throw new Kilitli("depo bütünlüğü bozuldu; sunucuyu yeniden başlatın");
    if (this.calisiyor) throw new Error("bütünlük denetimi iç içe çağrıldı");
    this.calisiyor = true;
    try {
      const yollar = [...depoAdaylari(this.k), ...kokKorunanlari(this.k)];
      const once = anlikGoruntu(yollar);
      let deger!: T;
      let hata: unknown;
      let basarisiz = false;
      try {
        deger = await is();
      } catch (e) {
        hata = e;
        basarisiz = true;
      }
      let ihlaller: Ihlal[];
      try {
        ihlaller = karsilastir(once, anlikGoruntu(yollar), izinli);
      } catch (e) {
        this.kilitli = true; // doğrulanamayan bütünlük bozuk sayılır
        throw new Error(`bütünlük denetimi tamamlanamadı: ${(e as Error).message}`, { cause: e });
      }
      if (ihlaller.length > 0) {
        const depoKokleri = depoAdaylari(this.k).map((p) => koklu(p));
        const depoDuzeyi = ihlaller.some((i) => depoKokleri.some((d) => icinde(i.yol, d)));
        if (depoDuzeyi) this.kilitli = true;
        throw new KapiIhlali(ihlaller, depoDuzeyi);
      }
      if (basarisiz) throw hata;
      return deger;
    } finally {
      this.calisiyor = false;
    }
  }
}
