// Bütünlük kapısı: ajan çalışırken korunan yolları anlık görüntüyle karşılaştırır.
//
// Çağıranların uyması gereken iki varsayım:
//  (a) `korumali` sürerken korunan yollara sunucudan başka kimse yazmaz (sunucu her şeyi tek sıradan
//      yürütür). Bu yüzden sunucunun kendi canlı dosyaları `izinli` içinde verilmelidir; pratikte işin
//      `olaylar.jsonl` dosyası ve keşfin `<kimlik>.olaylar.jsonl` dosyası (ajan çalışırken sunucu bunlara
//      ekleme yapar).
//  (b) `is` yalnız ajan süreci tamamen çıktıktan sonra sonuçlanmalıdır; yoksa ajan denetimden sonra yazabilir.
//
// `izinli` yollar `is` çalışmadan ÖNCE bir kez çözülür (üst dizinler gerçek yola, son bileşen izlenmeden);
// ajan sembolik bağla "izinli alan"ı kendi seçemez. Dizin ağacı olarak izinli (düz dizge) yolun altında yalnız
// dizin ve nlink === 1 düz dosya meşrudur; sembolik bağ, sert bağlı dosya, FIFO, soket, aygıt ihlaldir.
// İzinli kök varsa ve dizin değilse ihlal depo düzeyidir ve kilitler. Tek dosya izni `{ dosya }` ile verilir
// (nlink === 1 düz dosya; başka bir şey iş düzeyi ihlal, sembolik bağ depo düzeyi).
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { KapiIhlali, Kilitli, type Ihlal } from "./hatalar.js";
import { EEL_KANAL_GORELI, EEL_TASIMA_BILDIRIMI, gercekYol, icinde, izinKoku, markaKoku, type Kokler } from "./yollar.js";

/** Düz dizge: dizin ağacı. `{ dosya }`: tek düz dosya (ör. sunucunun canlı olaylar.jsonl'ı). */
export type Izin = string | { dosya: string };

type CozulmusIzin = { yol: string; dosya: boolean };

function cozIzinler(izinli: Izin[]): CozulmusIzin[] {
  return izinli
    .map((i) => (typeof i === "string" ? { yol: i, dosya: false } : { yol: i.dosya, dosya: true }))
    .filter((i) => i.yol !== "")
    .map((i) => ({ yol: koklu(i.yol), dosya: i.dosya }));
}

type Imza = {
  tur: "f" | "d" | "l" | "o";
  /** Karşılaştırılan tam imza. */
  imza: string;
  nlink: number;
};

/** Gerçek mutlak yol -> imza. */
export type Goruntu = Map<string, Imza>;

const BUYUK_DOSYA = 20 * 1024 * 1024;
const ATLANAN = new Set([".DS_Store"]);
// Bu dizinlerin altında yalnız stat imzası alınır (çok dosya; içerik okunmaz).
const SADECE_STAT = new Set(["node_modules", "__pycache__", "site-packages"]);

const DEPO_GORELI = [
  "bin",
  "montaj",
  "istemler",
  ".agents",
  ".claude",
  "zamanlayici",
  "izin",
  "tests",
  "arayuz",
  "masaustu",
  "motor.sh",
  "ayar.json",
  "AGENTS.md",
  "CLAUDE.md",
  "install.sh",
  "ajan-kur.sh",
  ".git/hooks",
  ".git/config",
  ".venv",
];

// Henüz olmayanlar da dahil: sonradan beliren yol "eklendi" ihlalidir.
function depoAdaylari(k: Kokler): string[] {
  return [...new Set([
    ...DEPO_GORELI.map((g) => path.join(k.depo, g)),
    izinKoku({ depo: k.depo }), markaKoku({ depo: k.depo }), izinKoku(k), markaKoku(k), path.join(k.depo, EEL_TASIMA_BILDIRIMI),
  ])];
}

function claudeWorktrees(depo: string): string {
  return path.join(gercekYol(depo), ".claude", "worktrees");
}

// Depo listesi doğrudan anlikGoruntu'ye verildiğinde depo köküne özgü dışlama da kullanılır.
const depoListesiWorktrees = new WeakMap<string[], string>();

/** Motorun kendisi: ajan buralara dokunamaz; dokunursa sunucu kilitlenir. Olmayan yol atlanır. */
export function depoKorunanlari(k: Kokler): string[] {
  const yollar = [...depoAdaylari(k), ...kanalTanimYollari(path.join(gercekYol(k.depo), "kanallar"))]
    .filter((p) => fs.existsSync(p));
  depoListesiWorktrees.set(yollar, claudeWorktrees(k.depo));
  return yollar;
}

// Yalnız tanım dosyaları izlenir. Boş bir kanal dizininde sonradan beliren tanım da yakalanır.
function kanalTanimYollari(kok: string): string[] {
  if (!fs.lstatSync(kok, { throwIfNoEntry: false })?.isDirectory()) return [];
  return fs.readdirSync(kok, { withFileTypes: true }).filter((girdi) => girdi.isDirectory())
    .map(({ name }) => path.join(kok, name, "kanal.json"));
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

function statImzasi(st: fs.Stats): string {
  return `${st.size}:${st.mtimeMs}:${st.ctimeMs}:${st.ino}:${st.mode}:${st.nlink}`;
}

type Okuyucu = (yol: string) => Buffer;

function imzala(yol: string, dosyaOku: Okuyucu, sadeceStat: boolean): Imza | null {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(yol);
  } catch (e) {
    if (yoksa(e)) return null; // yürüyüş sırasında silindi
    return { tur: "o", imza: "okunamadi", nlink: 1 };
  }
  if (st.isDirectory()) {
    // Yalnız tür + mode: mtime/ctime/nlink/boyut çocuk değişince değişir, o çocukta raporlanır.
    return { tur: "d", imza: `d:${st.mode}`, nlink: st.nlink };
  }
  if (st.isSymbolicLink()) {
    let hedef = "?";
    try {
      hedef = fs.readlinkSync(yol);
    } catch {
      /* okunamayan bağ: hedef "?" */
    }
    return { tur: "l", imza: `l:${hedef}:${statImzasi(st)}`, nlink: st.nlink };
  }
  if (!st.isFile()) {
    const tur = st.isFIFO() ? "fifo" : st.isSocket() ? "soket" : st.isBlockDevice() ? "blok" : "karakter";
    return { tur: "o", imza: `o:${tur}:${statImzasi(st)}`, nlink: st.nlink };
  }
  if (sadeceStat || st.size > BUYUK_DOSYA) return { tur: "f", imza: `f:${statImzasi(st)}`, nlink: st.nlink };
  try {
    const ozet = createHash("sha256").update(dosyaOku(yol)).digest("hex");
    return { tur: "f", imza: `f:${statImzasi(st)}:${ozet}`, nlink: st.nlink };
  } catch (e) {
    if (yoksa(e)) return null;
    return { tur: "o", imza: "okunamadi", nlink: st.nlink };
  }
}

function worktreesYoluMu(yol: string, worktrees: string): boolean {
  return yol === worktrees || yol.startsWith(worktrees + path.sep);
}

function yuru(yol: string, g: Goruntu, dosyaOku: Okuyucu, sadeceStat: boolean, worktrees?: string): void {
  if (yol === worktrees) return;
  const imza = imzala(yol, dosyaOku, sadeceStat);
  if (imza === null) return;
  g.set(yol, imza);
  if (imza.tur !== "d") return;
  let girdiler: fs.Dirent[];
  try {
    girdiler = fs.readdirSync(yol, { withFileTypes: true });
  } catch (e) {
    if (!yoksa(e)) g.set(yol, { tur: "o", imza: "okunamadi", nlink: 1 });
    return;
  }
  for (const girdi of girdiler) {
    if (ATLANAN.has(girdi.name)) continue;
    yuru(path.join(yol, girdi.name), g, dosyaOku, sadeceStat || (girdi.isDirectory() && SADECE_STAT.has(girdi.name)), worktrees);
  }
}

/**
 * Her girdi için stat imzası (boyut, mtime, ctime, ino, mode, nlink); ≤ 20 MB ve node_modules /
 * __pycache__ / site-packages dışındaki dosyalarda ayrıca sha256. Sembolik bağ izlenmez.
 */
export function anlikGoruntu(yollar: string[], dosyaOku: Okuyucu = (p) => fs.readFileSync(p)): Goruntu {
  return yollariTara(yollar, dosyaOku, depoListesiWorktrees.get(yollar));
}

function yollariTara(yollar: string[], dosyaOku: Okuyucu, worktrees?: string): Goruntu {
  const g: Goruntu = new Map();
  for (const y of yollar) {
    const kok = koklu(y);
    if (ATLANAN.has(path.basename(kok))) continue;
    if (worktrees !== undefined && worktreesYoluMu(kok, worktrees)) continue;
    yuru(kok, g, dosyaOku, false, worktrees);
  }
  return g;
}

/**
 * Dizinin KENDİSİ: tür + mode + (sıralı) girdi adlarının özeti; içine inilmez. Dizine yeni bir ad eklenmesi/silinmesi
 * dizin girdisinin değişmesidir (mtime/ctime/nlink kullanılmaz: yazan olmasa da oynaklık yanlış alarm üretirdi).
 * `.DS_Store` adlara girmez (Finder kendiliğinden oluşturur). Olmayan dizin görüntüye girmez ("eklendi" olur).
 */
function dizinListesiEkle(g: Goruntu, yol: string, atlanan: ReadonlySet<string>, worktrees: string): void {
  if (ATLANAN.has(path.basename(yol))) return;
  let st: fs.Stats;
  try {
    st = fs.lstatSync(yol);
  } catch (e) {
    if (!yoksa(e)) g.set(yol, { tur: "o", imza: "okunamadi", nlink: 1 });
    return;
  }
  if (!st.isDirectory()) {
    const im = imzala(yol, (p) => fs.readFileSync(p), false);
    if (im !== null) g.set(yol, im);
    return;
  }
  let adlar: string[];
  const worktreesAdi = yol === path.dirname(worktrees) ? path.basename(worktrees) : undefined;
  try {
    adlar = fs.readdirSync(yol).filter((a) => a !== worktreesAdi && !atlanan.has(a)).sort();
  } catch (e) {
    if (!yoksa(e)) g.set(yol, { tur: "o", imza: "okunamadi", nlink: 1 });
    return;
  }
  const ozet = createHash("sha256").update(JSON.stringify(adlar)).digest("hex");
  g.set(yol, { tur: "d", imza: `d:${st.mode}:liste:${ozet}`, nlink: st.nlink });
}

// Depo kökü listesinde ayrıca atlananlar: pytest'in kendiliğinden açtığı önbellek (içinde kod yok).
const KOK_LISTESI_ATLANAN = new Set([...ATLANAN, ".pytest_cache"]);

/** Dizinin doğrudan altındaki dizin OLMAYAN girdiler (düz dosya, bağ): içerik imzasıyla; alt dizinlere inilmez. */
function ustDosyalariEkle(g: Goruntu, dizin: string, dosyaOku: Okuyucu): void {
  let girdiler: fs.Dirent[];
  try {
    girdiler = fs.readdirSync(dizin, { withFileTypes: true });
  } catch (e) {
    if (!yoksa(e)) g.set(dizin, { tur: "o", imza: "okunamadi", nlink: 1 });
    return;
  }
  for (const girdi of girdiler) {
    if (ATLANAN.has(girdi.name) || girdi.isDirectory()) continue;
    yuru(path.join(dizin, girdi.name), g, dosyaOku, false);
  }
}

type Sonuc = { ihlaller: Ihlal[]; kokBozuk: boolean };

function karsilastirCozulmus(once: Goruntu, sonra: Goruntu, izinler: CozulmusIzin[]): Sonuc {
  const eslesen = (yol: string) => izinler.filter((i) => (i.dosya ? yol === i.yol : icinde(yol, i.yol)));
  const ihlaller: Ihlal[] = [];
  let kokBozuk = false;
  // Boş dizin eklenmesi/silinmesi raporlanır; dolu dizin çocuklarından zaten raporlanır.
  const doluDizin = (g: Goruntu) => new Set([...g.keys()].map((y) => path.dirname(y)));
  const dolulukOnce = doluDizin(once);
  const dolulukSonra = doluDizin(sonra);

  for (const [yol, o] of once) {
    if (eslesen(yol).length > 0) continue;
    const s = sonra.get(yol);
    if (s === undefined) {
      if (o.tur !== "d" || !dolulukOnce.has(yol)) ihlaller.push({ yol, tur: "silindi" });
    } else if (s.imza !== o.imza) ihlaller.push({ yol, tur: "degisti" });
  }
  for (const [yol, s] of sonra) {
    const eslesenler = eslesen(yol);
    if (eslesenler.length === 0) {
      if (!once.has(yol) && (s.tur !== "d" || !dolulukSonra.has(yol))) ihlaller.push({ yol, tur: "eklendi" });
      continue;
    }
    // İzinli alanda yalnız dizin ve nlink === 1 düz dosya meşrudur (dosya izninde yalnız düz dosya).
    const meshru = eslesenler.some((i) => (i.dosya ? false : s.tur === "d") || (s.tur === "f" && s.nlink === 1 && (!i.dosya || yol === i.yol)));
    const kokMu = eslesenler.some((i) => i.yol === yol && !i.dosya);
    if (!meshru || (kokMu && s.tur !== "d")) ihlaller.push({ yol, tur: once.has(yol) ? "degisti" : "eklendi" });
  }
  // İzinli kökün kendisi: bağ ya da (dizin izninde) dizin olmayan varlık depo düzeyidir.
  for (const i of izinler) {
    const s = sonra.get(i.yol);
    if (s === undefined) continue;
    if (s.tur === "l" || (!i.dosya && s.tur !== "d")) kokBozuk = true;
  }
  return { ihlaller: ihlaller.sort((a, b) => (a.yol < b.yol ? -1 : a.yol > b.yol ? 1 : 0)), kokBozuk };
}

/** `izinli` yollar (bugünkü gerçek hâlleriyle) altında yalnız dizin ve tek bağlı düz dosya sayılmaz. Yola göre sıralı. */
export function karsilastir(once: Goruntu, sonra: Goruntu, izinli: Izin[]): Ihlal[] {
  return karsilastirCozulmus(once, sonra, cozIzinler(izinli)).ihlaller;
}

/** Kalıcı kilit işareti: `<isler>/.arayuz.kilitli`. `uygulamaKur` bu dosya varken başlamaz. */
export const KILIT_ISARETI_ADI = ".arayuz.kilitli";

/** Her kilit hatasının (HTTP 423, `Kilitli`) tek iletisi: işaret dosyasını incelemeyi söyler. */
export const KILIT_ILETISI = `sunucu kilitli: korunan dosyalar değişti; ${EEL_KANAL_GORELI}/isler/${KILIT_ISARETI_ADI} dosyasını incele, sil, sonra aç`;

/** Kilit nedeni ajanın eline geçmiş dosyadan gelebilir: denetim/biçim karakteri boşluk olur, boşluklar sıkışır, en çok 200 karakter. */
export function nedenTemizle(n: string): string {
  return n.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ").replace(/\s+/gu, " ").trim().slice(0, 200);
}

export type ButunlukSecenekleri = {
  kanallarKoku?: string;
  /**
   * Motorun çalıştırdığı araçların (bash, python3, uv, ffmpeg, ...) mutlak yolları: düz dosya olarak korunur
   * (stat imzası + ≤ 20 MB ise sha256). Değişimi depo düzeyi ihlaldir ve kilitler. Sembolik bağ ise bağın kendisi
   * (hedef metni dahil) korunur; hedefini de ayrıca vermek çağırana aittir.
   */
  ekKorunanlar?: string[];
  /**
   * Motorun PATH dizinleri: dizinin KENDİSİ (tür + mode + sıralı girdi adları) korunur, içine inilmez; PATH'te öne
   * yeni bir ikili yerleştirmek dizinin değişmesidir ve depo düzeyi ihlaldir.
   */
  yolDizinleri?: string[];
};

export class Butunluk {
  #kilitli = false;
  #isaretYazildi = false;
  #bekleyenNeden: string | null = null;
  #calisiyor = false;
  readonly #depoKokleri: string[];
  readonly #yollar: string[];
  readonly #isaretYolu: string;

  readonly #ekDosyalar: string[];
  readonly #dizinListeleri: string[];
  readonly #kanalDosyalari: string[];
  /** Depo kökünün gerçek yolu: kökün KENDİSİ (girdi adları) ve doğrudan altındaki dosyalar korunur. */
  readonly #depoGercek: string;
  readonly #worktrees: string;
  /** Her biri tam bu yolda bir ihlal olursa depo düzeyi sayılan yollar. */
  readonly #kilitYollari: Set<string>;
  readonly #kokYollari: Set<string>;

  constructor(k: Kokler, secenek: ButunlukSecenekleri = {}) {
    // Var olan kök sembolik bağ olamaz: altı yürünmez ve kapı sessizce açılırdı.
    for (const [ad, yol] of [
      ["isler", k.isler],
      ["kuyruk", k.kuyruk],
      ["inceleme", k.inceleme],
      ["kesif", k.kesif],
      ["islenen", k.islenen],
    ] as const) {
      let bag = false;
      try {
        bag = fs.lstatSync(yol).isSymbolicLink();
      } catch (e) {
        if (!yoksa(e)) throw e;
      }
      if (bag) throw new Error(`kök sembolik bağ olamaz: ${ad}`);
    }
    for (const yol of depoAdaylari(k)) {
      let bag = false;
      try {
        bag = fs.lstatSync(yol).isSymbolicLink();
      } catch (e) {
        if (!yoksa(e)) throw e;
      }
      if (bag) throw new Error(`korunan yol sembolik bağ olamaz: ${yol}`);
    }
    // Yollar bir kez çözülür; her çağrıda aynı sabit dizgeler kullanılır.
    this.#depoKokleri = depoAdaylari(k).map(koklu);
    this.#yollar = [...this.#depoKokleri, ...kokKorunanlari(k).map(koklu)];
    this.#isaretYolu = path.join(path.resolve(k.isler), KILIT_ISARETI_ADI);
    this.#depoGercek = koklu(k.depo);
    this.#worktrees = claudeWorktrees(k.depo);
    // worktrees bir bağ olsa da seçeneklerdeki yolları onun içinden çözme.
    const worktreesMutlak = path.resolve(k.depo, ".claude", "worktrees");
    const kapsananSecenek = (y: string): boolean => {
      const mutlak = path.resolve(y);
      return y !== "" && !worktreesYoluMu(mutlak, worktreesMutlak) && !worktreesYoluMu(mutlak, this.#worktrees);
    };
    this.#ekDosyalar = (secenek.ekKorunanlar ?? []).filter(kapsananSecenek).map(koklu).filter((y) => !worktreesYoluMu(y, this.#worktrees));
    // PATH dizininin gerçek yolu (son bileşen bağ olabilir; `koklu` son bileşeni izlemez).
    const yolDizinleri = (secenek.yolDizinleri ?? []).filter(kapsananSecenek).map(gercekYol).filter((y) => !worktreesYoluMu(y, this.#worktrees));
    const kanallarKoku = koklu(secenek.kanallarKoku ?? path.join(k.depo, "kanallar"));
    this.#kanalDosyalari = kanalTanimYollari(kanallarKoku);
    this.#dizinListeleri = [...yolDizinleri, this.#depoGercek, kanallarKoku];
    this.#kilitYollari = new Set([...this.#ekDosyalar, ...this.#kanalDosyalari, ...this.#dizinListeleri]);
    this.#kokYollari = new Set(kokKorunanlari(k).map(koklu));
  }

  /** Kapının karşılaştırdığı tam görüntü (testler ve ölçüm için). */
  anlikGoruntuAl(): Goruntu {
    const dosyaOku: Okuyucu = (p) => fs.readFileSync(p);
    const g = yollariTara([...this.#yollar, ...this.#ekDosyalar], dosyaOku, this.#worktrees);
    for (const yol of this.#kanalDosyalari) {
      // Üst dizinlerden biri bağa dönüşürse hedefe bakmadan ihlal kaydet.
      const imza = gercekYol(path.dirname(yol)) === path.dirname(yol)
        ? imzala(yol, dosyaOku, false)
        : { tur: "o" as const, imza: "bağlı kanal dizini", nlink: 1 };
      if (imza !== null) g.set(yol, imza);
    }
    ustDosyalariEkle(g, this.#depoGercek, dosyaOku);
    for (const d of this.#dizinListeleri) dizinListesiEkle(g, d, d === this.#depoGercek ? KOK_LISTESI_ATLANAN : ATLANAN, this.#worktrees);
    return g;
  }

  #depoDuzeyiMi(yol: string): boolean {
    if (this.#depoKokleri.some((d) => icinde(yol, d))) return true;
    if (this.#kilitYollari.has(yol)) return true;
    // Depo kökünün doğrudan altındaki dosya (ör. yeni pyproject.toml); kök kayıt dosyaları (islenen.jsonl) hariç.
    return path.dirname(yol) === this.#depoGercek && !this.#kokYollari.has(yol);
  }

  /**
   * Kilidi bellekte koyar ve kalıcı işareti (`{ neden, zaman }`) atomik yazar. Kapı çalışırken (anlık görüntüler
   * arasında) işaret yazılmaz: koruma altındaki `isler/` içinde belirip yanlış ihlal üretirdi; kapı bitince yazılır.
   * İşaret yazılamazsa bellek kilidi yine de kalır ve çağıranın fırlatacağı hata bozulmaz.
   */
  #kilitle(neden: string): void {
    this.#kilitli = true;
    this.#bekleyenNeden ??= neden;
    if (!this.#calisiyor) this.#isaretiYaz();
  }

  #isaretiYaz(): void {
    if (this.#isaretYazildi || this.#bekleyenNeden === null) return;
    const gecici = `${this.#isaretYolu}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.mkdirSync(path.dirname(this.#isaretYolu), { recursive: true });
      fs.writeFileSync(gecici, JSON.stringify({ neden: this.#bekleyenNeden, zaman: new Date().toISOString() }) + "\n", { flag: "wx" });
      fs.renameSync(gecici, this.#isaretYolu);
      this.#isaretYazildi = true;
    } catch {
      try {
        fs.rmSync(gecici, { force: true });
      } catch {
        /* geçici dosya zaten yok */
      }
    }
  }

  /** Kalıcı kilit: yeniden başlatmak temizlemez; önce `<isler>/.arayuz.kilitli` işaret dosyası elle silinmeli. Dışarıdan atanamaz. */
  get kilitli(): boolean {
    return this.#kilitli;
  }

  /** Kilitli değilse null; aksi halde temizlenmiş ilk neden. */
  get kilitNedeni(): string | null {
    if (!this.#kilitli) return null;
    return nedenTemizle(this.#bekleyenNeden ?? "") || "neden bilinmiyor";
  }

  /** Kalıcı kilit (depo düzeyi ihlalle aynı): bellekte ve `<isler>/.arayuz.kilitli` dosyasında; işaret elle silinmeden sunucu açılmaz. */
  kilitle(neden: string): void {
    if (neden.trim() === "") throw new Error("kilit nedeni boş olamaz");
    this.#kilitle(neden);
  }

  async korumali<T>(izinli: Izin[], is: () => Promise<T>, ekKorunanlar: string[] = []): Promise<T> {
    if (this.#kilitli) throw new Kilitli(KILIT_ILETISI);
    if (this.#calisiyor) throw new Error("bütünlük denetimi iç içe çağrıldı");
    this.#calisiyor = true;
    try {
      // İzinli yollar ajan çalışmadan önce sabitlenir.
      const izinKoklari = cozIzinler(izinli);
      const goruntu = () => {
        const sonuc = this.anlikGoruntuAl();
        for (const [yol, imza] of yollariTara(ekKorunanlar, fs.readFileSync, this.#worktrees)) sonuc.set(yol, imza);
        return sonuc;
      };
      const once = goruntu();
      let deger!: T;
      let hata: unknown;
      let basarisiz = false;
      try {
        deger = await is();
      } catch (e) {
        hata = e;
        basarisiz = true;
      }
      let sonuc: Sonuc;
      try {
        sonuc = karsilastirCozulmus(once, goruntu(), izinKoklari);
      } catch (e) {
        this.#kilitle("bütünlük denetimi tamamlanamadı"); // doğrulanamayan bütünlük bozuk sayılır
        throw new Error(`bütünlük denetimi tamamlanamadı: ${(e as Error).message}`, { cause: e });
      }
      if (sonuc.ihlaller.length > 0) {
        const depoDuzeyi = sonuc.kokBozuk || sonuc.ihlaller.some((i) => this.#depoDuzeyiMi(i.yol));
        if (depoDuzeyi) this.#kilitle(`ajan korunan depo dosyalarına dokundu: ${sonuc.ihlaller.slice(0, 3).map((i) => path.basename(i.yol)).join(", ")}`);
        throw new KapiIhlali(sonuc.ihlaller, depoDuzeyi);
      }
      if (basarisiz) throw hata;
      return deger;
    } finally {
      this.#calisiyor = false;
      if (this.#kilitli) this.#isaretiYaz();
    }
  }
}
