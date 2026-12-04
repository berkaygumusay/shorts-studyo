import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { serve } from "@hono/node-server";
import { z } from "zod";
import { ytDlpKaynagi } from "./adaylar.js";
import type { Ajan, AjanSinirlari } from "./ajan.js";
import { AnimasyonAkisi } from "./animasyon/akis.js";
import { cartesiaAnahtariOku } from "./cartesia-anahtari.js";
import { SirHatasi, sirAraciniAc, type SirDeposu } from "./sir-araci.js";
import { AjanModelleri } from "./ajan-modelleri.js";
import { yuklenmisIsDosyalariniSil } from "./bakim.js";
import { Butunluk, KILIT_ISARETI_ADI, kokKorunanlari, nedenTemizle } from "./butunluk.js";
import type { BoyutOlcer, SureOlcer } from "./dondur.js";
import { yaridaKalanlariIsaretle } from "./durum.js";
import { GercekAjan, artikAjaniTemizle, baslangicOku, komutMotorMu, kayitSil, kayitYaz, oksuzSeslendirBitsin, oksuzSeslendirVarMi } from "./gercek-ajan.js";
import { hazirlikKoku, onKosuUygun, tasimalariToparla } from "./hazirlik-alani.js";
import { IsAkisi, isKosusuVar } from "./is-akisi.js";
import { silmeleriToparla } from "./is-silme.js";
import { Marka } from "./marka.js";
import { KesifAkisi, type KesifAyari } from "./kesif-akisi.js";
import { SANDBOX_EXEC } from "./kum-havuzu.js";
import { gercekCalistirici, Motor, MOTOR_ONCELIK_ARACLARI, type Calistirici, type SurecKaydi } from "./motor.js";
import { Oncelik } from "./oncelik.js";
import { UretimAyari } from "./uretim-ayari.js";
import { Oturum } from "./oturum.js";
import { motorSatirlari } from "./motor-gunlugu.js";
import { muzikDegisimleriniToparla } from "./muzik-degisim.js";
import { cekimYenilemeleriniToparla } from "./cekim-yeniden.js";
import { muzikKoku, muzikKokunuHazirla } from "./muzik.js";
import { kaydetVeYayinla, OlayYayini, Rezervasyon, Sira, YAZ_ONEKI } from "./sira.js";
import { sunucuyuKur } from "./sunucu.js";
import { kanallariOku } from "./kanallar.js";
import { OyunSemasi } from "./tipler.js";
import { Todolar } from "./todolar.js";
import { diskBosGbOku, eelYerlesiminiDogrula, gercekYol, izinKoku, kokleriCoz, markaKoku, motorAraclariniCoz, motorOrtami, motorYolDizinleri, type Kokler } from "./yollar.js";
import { isYuklemesi, yuklemeKaydiYolu, yuklemeleriOku, yuklemeTemizligiAcik } from "./yukleme.js";
import { YoutubeYukleme } from "./youtube/yukle.js";

type Ortam = Record<string, string | undefined>;

export type UygulamaOrtami = {
  /** Ortam değişkenleri (süreçte `process.env`); başka hiçbir yerden okunmaz. */
  env: Ortam;
  /** Test için: motor ve yt-dlp süreç çalıştırıcısı (varsayılan gerçek). */
  calistirici?: Calistirici;
  /** Test için: ajan (varsayılan: gerçek ajan). Verilirse jeton/sandbox ön koşulu aranmaz; `main()` bunu hiçbir yoldan veremez. */
  ajan?: Ajan;
  /** Test için: boş disk (GB); varsayılan `statfsSync(isler)`. */
  diskBosGb?: () => number;
  /** Test için: oturum rastgelelik kaynağı (32 bayt hex). */
  rastgele?: () => string;
  /** Test için: SSE kalp atışı aralığı. */
  kalpAtisiMs?: number;
  /** Test için: anlatım süresi ölçer. */
  sureOlcer?: SureOlcer;
  /** Test için: kaynak video boyutu ölçer (kanıt kartı denetimi). */
  boyutOlcer?: BoyutOlcer;
  saat?: () => Date;
  /** Test için: OAuth dönüş dinleyicisinin zaman aşımı. */
  youtubeBaglamaMs?: number;
  /** Test için: gerçek ajan ön koşul bağımlılıkları (varsayılan: gerçek sistem). */
  onKosul?: OnKosulBagimliliklari;
  sirAraci?: SirDeposu;
  /** Test için: açılışta öksüz `seslendir` beklemesi (varsayılan: gerçek süreç kaydı). Ortam değişkeniyle açılamaz; `main()` veremez. */
  oksuz?: { varMi: () => boolean; bitsin: (sinyal: AbortSignal) => Promise<unknown> };
};

export type Uygulama = {
  app: ReturnType<typeof sunucuyuKur>;
  oturum: Oturum;
  k: Kokler;
  port: number;
  /** PATH'te bulunamayan (bu yüzden korunmayan) motor araçları; çağıran günlüğe yazar. */
  bulunamayanAraclar: string[];
  /** Başlangıçta yarıda işaretlenenlerin sayıları (ad/yol yok). */
  ozet: { isler: number; kesifler: number; okunamayan: number };
  sira: Sira;
  modeller: AjanModelleri;
  yayin: OlayYayini;
  butunluk: Butunluk;
  motor: Motor;
  kesif: KesifAkisi;
  is: IsAkisi;
  /** Tek örnek kilidini bırakır (kapanışta; birden çok çağrı zararsız). */
  birak: () => void;
  /**
   * Kapanış: bekleyen işleri düşürür, çalışanı iptal eder (motor süreç grupları öldürülür), kuyruğun boşalmasını en
   * çok 10 sn bekler ve tek örnek kilidini bırakır. Birden çok çağrı aynı sözü döner.
   */
  kapat: () => Promise<void>;
};

/** Ajan kapanışının en kötü durumundan (SIGTERM 2 sn + SIGKILL yoklaması 5 sn) uzun olmalı. */
export const KAPANIS_BEKLEME_MS = 10_000;

export const JETON_SERVISI = "shorts-studyo.sir.claude";

export function ajanEviYolu(ev: string): string {
  return path.join(ev, "Library", "Application Support", "shorts-studyo");
}

export function cliYoluCoz(depo: string, arch: string = process.arch): string {
  return path.join(depo, "arayuz", "node_modules", "@anthropic-ai", `claude-agent-sdk-darwin-${arch}`, "claude");
}

export async function varsayilanJetonOku(araci?: Pick<SirDeposu, "oku">): Promise<string | null> {
  if (araci === undefined) throw new SirHatasi("araci_yok");
  return araci.oku("claude");
}

export type OnKosulBagimliliklari = { platform: string; varMi: (p: string) => boolean; jetonOku: () => Promise<string | null> };
type AjanOnKosulu = { jeton: string; cliYolu: string };

/** Gerçek ajanın ön koşulları; ilk eksikte sabit iletili hata (jeton içermez). */
export function gercekOnKosullari(env: Ortam, k: Kokler, b: OnKosulBagimliliklari): Promise<AjanOnKosulu> {
  return Promise.resolve().then(async () => {
    if (env.ARAYUZ_TEST === "1" || process.env.ARAYUZ_TEST === "1") throw new Error("test kipinde gerçek ajan başlatılamaz");
    if (b.platform !== "darwin") throw new Error("gerçek ajan yalnız macOS'ta çalışır (sandbox-exec)");
    if (!b.varMi(SANDBOX_EXEC)) throw new Error("sandbox-exec bulunamadı");
    const cliYolu = cliYoluCoz(k.depo);
    if (!b.varMi(cliYolu)) throw new Error("Claude Code ikilisi bulunamadı; npm --prefix arayuz ci");
    let jeton: string | null;
    try {
      jeton = (await b.jetonOku())?.trim() ?? null;
    } catch (hata) {
      const kod = hata instanceof SirHatasi ? hata.kod : "anahtar_zinciri";
      if (kod === "araci_yok") throw new Error("Claude jetonu Anahtar Zinciri'nde yok: sır aracısı yok; Shorts Stüdyo uygulamasından aç");
      throw new Error("Claude jetonu Anahtar Zinciri'nde yok: erişilemedi (" + kod + ")");
    }
    if (!jeton || jeton.includes("\0")) throw new Error("Claude jetonu Anahtar Zinciri'nde yok (" + JETON_SERVISI + "); Shorts Stüdyo > Sırları taşı");
    return { jeton, cliYolu };
  });
}

export const AsamaSiniriSemasi = z.strictObject({
  azami_tur: z.number().int().min(1).max(200),
  sure_sn: z.number().int().min(10).max(3600),
  butce_usd: z.number().positive().max(20),
});

export const AjanAyariSemasi = z.strictObject({
  _aciklama: z.string().optional(),
  sinirlar: z.strictObject({
    tur: AsamaSiniriSemasi,
    konu: AsamaSiniriSemasi,
    metin: AsamaSiniriSemasi,
    metin_duzelt: AsamaSiniriSemasi,
    metin_denetle: AsamaSiniriSemasi,
    kurgu: AsamaSiniriSemasi,
    kurgu_duzelt: AsamaSiniriSemasi,
    kurgu_bak: AsamaSiniriSemasi,
    yayin_oner: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 120, butce_usd: 1 }),
    bid_oner: AsamaSiniriSemasi.default({ azami_tur: 20, sure_sn: 180, butce_usd: 2 }),
    bid_arastirma: AsamaSiniriSemasi.default({ azami_tur: 20, sure_sn: 180, butce_usd: 2 }),
    bid_seri: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 120, butce_usd: 1 }),
    bid_stil: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 120, butce_usd: 1 }),
    bid_sahne: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 180, butce_usd: 2 }),
    bid_metin: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 120, butce_usd: 1 }),
    pa_arastirma: AsamaSiniriSemasi.default({ azami_tur: 20, sure_sn: 180, butce_usd: 2 }),
    pa_stil: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 120, butce_usd: 1 }),
    pa_yayin: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 120, butce_usd: 1 }),
    pa_sahne: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 180, butce_usd: 2 }),
    pa_metin: AsamaSiniriSemasi.default({ azami_tur: 10, sure_sn: 120, butce_usd: 1 }),
    pa_dogrula: AsamaSiniriSemasi.default({ azami_tur: 20, sure_sn: 180, butce_usd: 2 }),
  }),
});

const AyarSemasi = z.object({
  turler: z.record(
    z.string(),
    z.object({
      ad: z.string(),
      aciklama: z.string(),
      sorgular: z.array(z.string()).optional(),
      gun: z.number().nullable().optional(),
      uretilebilir: z.boolean(),
      oyun: OyunSemasi.nullish(),
    }),
  ),
  kara_liste: z.record(z.string(), z.array(z.string())),
  ajan: AjanAyariSemasi.optional(),
});

function ayarOku(k: Kokler): KesifAyari & { ajan?: { sinirlar: AjanSinirlari } } {
  const yol = path.join(k.depo, "ayar.json");
  let ham: unknown;
  try {
    ham = JSON.parse(fs.readFileSync(yol, "utf8"));
  } catch {
    throw new Error("ayar.json okunamadı ya da geçerli JSON değil");
  }
  const s = AyarSemasi.safeParse(ham);
  if (!s.success) {
    if (s.error.issues.some((i) => i.path[0] === "ajan")) throw new Error("ayar.json biçimi geçersiz (ajan)");
    throw new Error("ayar.json biçimi geçersiz (turler/kara_liste)");
  }
  return s.data;
}

const KILIT_ADI = ".arayuz.kilit";

function canliMi(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

const KILIT_DENEME = 40;
const KILIT_BEKLEME_MS = 50;
const KIRICI_YASI_MS = 10_000;

function uyu(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Tek örnek kilidi: `isler/.arayuz.kilit` pid içerir. Dosya içerikle birlikte atomik oluşur (geçici dosya + `link`);
 * başka bir başlangıç yarım (boş) kilit görmez. Okunamayan/boş/ayrıştırılamayan içerik DOLU sayılır ve asla
 * otomatik silinmez. Yalnız ayrıştırılabilen ve ölü bir pid bayattır; bayat kilidi değiştirmek için önce aynı
 * biçimde atomik bir kırıcı dosya (`<kilit>.kir`) alınır (tek değiştirici), kırıcı elindeyken kilit yeniden okunur ve
 * hâlâ aynı ölü pid ise `rename` ile taze kilit üstüne yazılır; aksi halde dolu sayılır.
 * `ara` yalnız test içindir (kırıcı alındıktan sonra, yeniden okumadan önce çağrılır).
 * Dönen işlev kilidi bırakır.
 */
export function kilitAl(k: Kokler, ara?: () => void): () => void {
  fs.mkdirSync(k.isler, { recursive: true });
  const yol = path.join(k.isler, KILIT_ADI);
  const kir = `${yol}.kir`;
  const dolu = (pid: number | null): Error => new Error(`sunucu zaten çalışıyor${pid !== null ? ` (pid ${pid})` : ""}: ${yol}`);
  const gecici = (): string => {
    const g = `${yol}.${process.pid}.${randomBytes(4).toString("hex")}`;
    fs.writeFileSync(g, String(process.pid), { flag: "wx" });
    return g;
  };
  /** Dosyayı içerikle atomik oluşturur; var olduğunda false. */
  const olustur = (hedef: string): boolean => {
    const g = gecici();
    try {
      fs.linkSync(g, hedef);
      return true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") return false;
      throw e;
    } finally {
      fs.rmSync(g, { force: true });
    }
  };
  const oku = (f: string): { yok: boolean; pid: number | null } => {
    let icerik: string;
    try {
      icerik = fs.readFileSync(f, "utf8");
    } catch (e) {
      return { yok: (e as NodeJS.ErrnoException).code === "ENOENT", pid: null };
    }
    const d = icerik.trim();
    return { yok: false, pid: /^\d{1,10}$/.test(d) && Number(d) > 0 ? Number(d) : null };
  };
  const birakici = (): (() => void) => {
    let birakildi = false;
    return () => {
      if (birakildi) return;
      birakildi = true;
      try {
        if (fs.readFileSync(yol, "utf8").trim() === String(process.pid)) fs.unlinkSync(yol);
      } catch {
        /* zaten yok */
      }
    };
  };

  for (let deneme = 0; deneme < KILIT_DENEME; deneme++) {
    if (olustur(yol)) return birakici();
    const ilk = oku(yol);
    if (ilk.yok) {
      uyu(10); // sahibi arada bıraktı: baştan dene
      continue;
    }
    if (ilk.pid === null) throw dolu(null); // boş/okunamayan: koru
    if (canliMi(ilk.pid)) throw dolu(ilk.pid);

    // Bayat: tek değiştirici olmak için kırıcıyı al.
    if (!olustur(kir)) {
      const kb = oku(kir);
      if (kb.pid !== null && !canliMi(kb.pid)) {
        try {
          if (Date.now() - fs.statSync(kir).mtimeMs > KIRICI_YASI_MS && oku(kir).pid === kb.pid) fs.unlinkSync(kir);
        } catch {
          /* başkası temizledi */
        }
      }
      uyu(KILIT_BEKLEME_MS); // canlı ya da okunamayan kırıcı beklenir
      continue;
    }
    try {
      ara?.();
      const ikinci = oku(yol);
      if (ikinci.yok) continue; // arada bırakıldı: baştan dene (kırıcı finally'de silinir)
      if (ikinci.pid !== ilk.pid) throw dolu(ikinci.pid); // araya biri girdi ya da içerik bozuk: dolu
      const yeni = gecici();
      try {
        fs.renameSync(yeni, yol); // atomik: kilit hiçbir an boş/eksik görünmez
        return birakici();
      } catch (e) {
        fs.rmSync(yeni, { force: true });
        throw e;
      }
    } finally {
      fs.rmSync(kir, { force: true });
    }
  }
  throw new Error(`kilit değiştiriliyor; tekrar dene: ${yol}`);
}

/** Önceki çalışmada bütünlük kapısı kilitlendiyse (`<isler>/.arayuz.kilitli`) sunucu, işaret elle silinene kadar açılmaz. */
function kaliciKilitDenetle(k: Kokler): void {
  const yol = path.join(k.isler, KILIT_ISARETI_ADI);
  if (!fs.existsSync(yol)) return;
  let neden = "neden okunamadı";
  try {
    const j: unknown = JSON.parse(fs.readFileSync(yol, "utf8"));
    const n = typeof j === "object" && j !== null ? (j as { neden?: unknown }).neden : undefined;
    // Dosya ajanın eline geçmiş olabilir: denetim karakterleri atılır, uzunluk sınırlanır.
    if (typeof n === "string") neden = nedenTemizle(n) || neden;
  } catch {
    /* okunamayan işaret yine de başlamayı engeller */
  }
  throw new Error(`sunucu kilitliydi: ${neden} — ${yol} dosyasını incele, sil, sonra aç`);
}

function portCoz(env: Ortam): number {
  const ham = env.ARAYUZ_PORT;
  if (ham === undefined || ham === "") return 4317;
  const n = Number(ham);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error("ARAYUZ_PORT geçersiz");
  return n;
}

/** Dinlemek dışında her şeyi yapar: kökler, yarıda kalanlar, akışlar, uygulama. Hata fırlatır (çıkış `main`de). */
export function uygulamaKur(o: UygulamaOrtami & { ajan: Ajan }): Uygulama;
export function uygulamaKur(o: UygulamaOrtami & { ajan?: undefined }): Promise<Uygulama>;
export function uygulamaKur(o: UygulamaOrtami): Uygulama | Promise<Uygulama> {
  const env = o.env;
  // Sahte kip kaldırıldı: boş/gercek dışında dolu değer, sahte bir koşunun ücretsiz sanılmasın diye en başta reddedilir
  // (port, kök, ön koşul, kilit ve jeton okumasından önce). Eski senaryo değişkeni artık anlamsızdır ve okunmaz.
  const tur = env.ARAYUZ_AJAN ?? "";
  if (tur !== "" && tur !== "gercek") throw new Error("sahte ajan kipi kaldırıldı; ARAYUZ_AJAN ortam değişkenini kaldırın (yalnız gerçek ajan vardır ve Claude aboneliğinden harcar)");
  const port = portCoz(env);
  const k = kokleriCoz(env);
  eelYerlesiminiDogrula(k, env);
  // Ajan enjekte edilmediyse (üretimin tek yolu) gerçek ajan ön koşulları kilitten ÖNCE denetlenir: reddedilen başlangıç kilit bırakmaz.
  if (o.ajan !== undefined) return uygulamayiHazirla(o, k, port, null);
  return gercekOnKosullari(env, k, o.onKosul ?? {
    platform: process.platform, varMi: fs.existsSync, jetonOku: () => varsayilanJetonOku(o.sirAraci),
  }).then((onKosul) => uygulamayiHazirla(o, k, port, onKosul));
}

function uygulamayiHazirla(o: UygulamaOrtami, k: Required<Kokler>, port: number, onKosul: AjanOnKosulu | null): Uygulama {
  const env = o.env;
  const cartesiaOku = () => cartesiaAnahtariOku(o.sirAraci, env.CARTESIA_API_KEY);
  const ayar = ayarOku(k);
  if (o.ajan === undefined && ayar.ajan === undefined) throw new Error("ayar.json > ajan gerekli (gerçek ajan)");

  // Yarıda işaretleme diske yazar: önce tek örnek olduğumuz kesinleşmeli.
  const birak = kilitAl(k);
  try {
    // İlk denetim ile kilidin alınması arasında taşıma başlamış olabilir.
    eelYerlesiminiDogrula(k, env);
    kaliciKilitDenetle(k);
    // Artık süreç temizliği (çöken önceki sunucunun ajan/motor grupları): tek örnek kilidi alındıktan sonra, yarıda
    // işaretlemeden ÖNCE; işaretleme sürerken eski bir grup iş dizinlerine yazmaya devam edemez. Enjekte ajan ya da
    // çalıştırıcıda hiçbir şey yapılmaz (gerçek ev dizinine dokunulmaz).
    const motorSh = path.join(k.depo, "motor.sh");
    const gercekSurec = o.ajan === undefined && o.calistirici === undefined;
    if (o.ajan === undefined && onKosul !== null) artikAjaniTemizle({ ev: os.homedir(), isler: k.isler, cliYolu: onKosul.cliYolu });
    if (gercekSurec) {
      artikAjaniTemizle({ ev: os.homedir(), isler: k.isler, tur: "motor", komutDogru: (komut) => komutMotorMu(komut, motorSh) });
    }
    // Öksüz ücretli `seslendir` grubu (önceki sunucu çöktü, sentez sürüyor): açılışta öldürülmez. Bekleme açılış zaman
    // aşımından (masaüstü: 60 sn) uzun sürebilir; bu yüzden sıranın İLK işi olarak yapılır: sunucu hemen açılır, hiçbir
    // iş ya da ajan bekleme (ve yarıda işaretleme) bitmeden başlamaz.
    const oksuzSecenek = { ev: os.homedir(), isler: k.isler, komutDogru: (komut: string) => komutMotorMu(komut, motorSh) };
    const oksuzBekliyor = o.oksuz !== undefined ? o.oksuz.varMi() : gercekSurec && oksuzSeslendirVarMi(oksuzSecenek);
    if (o.oksuz === undefined && gercekSurec && !oksuzBekliyor) kayitSil(os.homedir(), k.isler, "bekle");
    const diskBosGb = o.diskBosGb ?? (() => diskBosGbOku(k));
    // Başlangıç temizliği, isler kökünün örnek kilidini paylaşan klonlarla sınırlı.
    const islerKimligi = createHash("sha256").update(gercekYol(k.isler)).digest("hex").slice(0, 24);
    const hazirlik = env.ARAYUZ_TEST === "1"
      ? hazirlikKoku({ SHORTS_HAZIRLIK: env.SHORTS_HAZIRLIK || `${k.isler}-hazirlik` })
      : path.join(hazirlikKoku({}), islerKimligi);
    const sira = new Sira({ onKosuAcik: () => uretimAyari.durum().paralel && onKosuUygun(k, diskBosGb, hazirlik) });
    const uretimAyari = new UretimAyari({ isler: k.isler, sira });
    tasimalariToparla(k, hazirlik, diskBosGb);
    silmeleriToparla(k, new Todolar(k.isler, sira, () => false));
    const ozet = { isler: 0, kesifler: 0, okunamayan: 0 };
    const baslangiciTamamla = (): void => {
      muzikDegisimleriniToparla(k);
      cekimYenilemeleriniToparla(k);
      const yarida = yaridaKalanlariIsaretle(k);
      ozet.isler = yarida.isler.length;
      ozet.kesifler = yarida.kesifler.length;
      ozet.okunamayan = yarida.okunamayan.length;
    };
    if (!oksuzBekliyor) baslangiciTamamla();

    const calistirici = o.calistirici ?? gercekCalistirici;
    // Motorun PATH'inde çalıştırdığı araçlar ve PATH dizinleri de korunur: ajan, motorun çalıştıracağı bir ikiliyi
    // değiştirir ya da PATH'te öne yeni bir ikili yerleştirirse sunucu kilitlenir.
    const araclar = motorAraclariniCoz(k, env);
    // Öncelik araçları PATH'ten bağımsızdır; varsa sembolik bağın hedefi de korunur.
    const aracYollari = [...araclar.yollar, ...MOTOR_ONCELIK_ARACLARI];
    for (const yol of MOTOR_ONCELIK_ARACLARI) {
      try {
        const gercek = fs.realpathSync.native(yol);
        if (gercek !== yol) aracYollari.push(gercek);
      } catch {
        /* Araç yoksa sabit yolun kendisi izlenir. */
      }
    }
    const yolDizinleri = motorYolDizinleri(k, env);
    const kanallar = kanallariOku(k.depo, env);
    const butunluk = new Butunluk(k, { ekKorunanlar: aracYollari, yolDizinleri, kanallarKoku: kanallar.kok });
    muzikKokunuHazirla(muzikKoku(k.depo, env), [k.depo, ...kokKorunanlari(k), ...yolDizinleri]);
    if (oksuzBekliyor) {
      // Sıranın ilk işi: bu bitmeden hiçbir iş ya da ajan çalışmaz. Süre (200 sn) dolarsa doğrulamalı öldürme.
      console.warn("öksüz seslendir grubu yaşıyor: bitmesi bekleniyor (en çok 200 sn); iş ve ajan bundan sonra başlar");
      void sira.ekle("baslangic:oksuz-seslendir", async (sinyal) => {
        try {
          if (!sinyal.aborted) await (o.oksuz !== undefined ? o.oksuz.bitsin(sinyal) : oksuzSeslendirBitsin({ ...oksuzSecenek, sinyal })); // kapanış beklemeden önce geldiyse bekleme atlanır, kayıt durur
        } catch (h) {
          console.warn(`öksüz seslendir beklemesi başarısız: ${(h as Error).message}`);
        } finally {
          baslangiciTamamla();
        }
      }).catch(() => undefined);
    }
    const rezervasyon = new Rezervasyon();
    const modeller = new AjanModelleri({ isler: k.isler, sira });
    const oncelik = new Oncelik({ isler: k.isler, sira });
    const oncelikliCalistirici: Calistirici = (komut, arg, s) => calistirici(komut, arg, { ...s, oncelik: oncelik.oku() });
    const marka = new Marka({ depo: k.depo, isler: k.isler, sira });
    let ajan: Ajan;
    if (o.ajan !== undefined) ajan = o.ajan;
    else {
      if (onKosul === null || ayar.ajan === undefined) throw new Error("ayar.json > ajan gerekli (gerçek ajan)");
      const ajanEvi = ajanEviYolu(os.homedir());
      ajan = new GercekAjan({
        cliYolu: onKosul.cliYolu,
        jeton: onKosul.jeton,
        ajanEvi,
        isler: k.isler,
        istemDizini: path.join(k.depo, "istemler", "sunucu"),
        sinirlar: ayar.ajan.sinirlar,
        modeller,
        kilitle: (n) => butunluk.kilitle(n),
        korunanKokler: [k.depo, ...kokKorunanlari(k), izinKoku(k), markaKoku(k), hazirlik],
      });
    }
    const yayin = new OlayYayini();
    // Gerçek motor süreçleri için (ajan ya da çalıştırıcı enjekte edilmişse hiçbir şey yapılmaz; gerçek ev dizinine dokunulmaz):
    // önceki sunucu çöktüyse sahipsiz motor grubunu öldür (pgid + başlangıç zamanı + komut doğrulaması), sonra her uzun komutun grubunu kaydet.
    let surecKaydi: SurecKaydi | undefined;
    let bekleKaydi: SurecKaydi | undefined;
    if (gercekSurec) {
      const ev = os.homedir();
      surecKaydi = {
        basladi: (pid) => {
          const baslangic = baslangicOku(pid);
          if (baslangic !== null) kayitYaz({ ev, isler: k.isler, pgid: pid, baslangic, tur: "motor" });
        },
        bitti: (pid) => kayitSil(ev, k.isler, "motor", pid),
      };
      bekleKaydi = {
        basladi: (pid) => {
          const baslangic = baslangicOku(pid);
          if (baslangic !== null) kayitYaz({ ev, isler: k.isler, pgid: pid, baslangic, tur: "bekle" });
        },
        bitti: (pid) => kayitSil(ev, k.isler, "bekle", pid),
      };
    }
    const motorKur = (kokler: Kokler): Motor => new Motor(
      kokler,
      o.calistirici ?? oncelikliCalistirici,
      env,
      motorSatirlari((ad, ileti) => void kaydetVeYayinla(kokler, yayin, ad, { tur: "motor", ileti })),
      { surecKaydi, bekleKaydi, kilitli: () => butunluk.kilitli, cartesiaAnahtariOku: cartesiaOku },
    );
    const motor = motorKur(k);
    const kesif = new KesifAkisi({
      k,
      motor,
      ajan,
      butunluk,
      sira,
      rezervasyon,
      yayin,
      kaynakUret: (taramaVideolari) => ytDlpKaynagi(calistirici, motorOrtami(k, env), taramaVideolari),
      ayar,
      // `is` aşağıda kurulur; çağrı anında hazırdır.
      kurbanlariIsaretle: (adlar) => is.kurbanlariIsaretle(adlar),
      ...(o.saat !== undefined ? { saat: o.saat } : {}),
    });
    const yuklemeYolu = () => yuklemeKaydiYolu(k, env);
    let kapanis: Promise<void> | null = null;
    let temizlikBekliyor = false;
    const yuklenenleriTemizle = (): void => {
      if (temizlikBekliyor || kapanis !== null) return;
      temizlikBekliyor = true;
      void sira.bosalt().then(() => {
        temizlikBekliyor = false;
        if (kapanis !== null || butunluk.kilitli || !yuklemeTemizligiAcik(k)) return;
        if (sira.calisan() !== null || sira.bekleyenler().length > 0) {
          yuklenenleriTemizle();
          return;
        }
        const kayitlar = yuklemeleriOku(yuklemeYolu());
        if (kayitlar.size === 0) return;
        return sira.ekle("bakim", async (sinyal) => {
          if (sinyal.aborted || kapanis !== null || butunluk.kilitli || !yuklemeTemizligiAcik(k)) return;
          if (sira.bekleyenler().length > 0) {
            yuklenenleriTemizle();
            return;
          }
          for (const ad of is.listele(false)) {
            if (sinyal.aborted || butunluk.kilitli) return;
            if (isKosusuVar(sira, ad)) continue;
            try {
              const kayit = is.oku(ad, false);
              if (kayit?.asama !== "bitti" || isYuklemesi(kayitlar, kayit) === null) continue;
              if (yuklenmisIsDosyalariniSil(k, ad)) {
                kaydetVeYayinla(k, yayin, ad, { tur: "motor", ileti: "yüklenmiş işin kaynakları temizlendi" });
              }
            } catch (h) {
              console.warn(`bakım temizliği tamamlanamadı (${ad}): ${h instanceof Error ? h.name : typeof h}`);
            }
          }
        });
      }).catch(() => undefined);
    };
    const is = new IsAkisi({
      k,
      motor,
      ajan,
      butunluk,
      sira,
      rezervasyon,
      yayin,
      diskBosGb,
      onKosu: { kok: hazirlik, motor: motorKur },
      isBitti: yuklenenleriTemizle,
      marka: () => marka.durum(),
      uretimAyari,
      kesifOku: (kimlik) => kesif.oku(kimlik),
      ...(o.saat !== undefined ? { saat: o.saat } : {}),
      ...(o.sureOlcer !== undefined ? { sureOlcer: o.sureOlcer } : {}),
      ...(o.boyutOlcer !== undefined ? { boyutOlcer: o.boyutOlcer } : {}),
    });
    const oturum = new Oturum(o.rastgele);
    const youtube = new YoutubeYukleme({ k, sira, yayin, yuklemeYolu, env, saat: o.saat, baglamaMs: o.youtubeBaglamaMs, sirAraci: o.sirAraci });
    const app = sunucuyuKur({
      k,
      kanallar,
      animasyon: new AnimasyonAkisi({
        ajan, butunluk, sira, yayin, depo: k.depo, kanallarKoku: kanallar.kok,
        calistirici: oncelikliCalistirici,
        ortam: { ...motorOrtami(k, env), MOTOR_MUZIK: muzikKoku(k.depo, env) },
        cartesiaAnahtariOku: cartesiaOku,
        ucretliAracTestteKapali: (env.ARAYUZ_TEST === "1" || process.env.ARAYUZ_TEST === "1") && o.calistirici === undefined,
      }),
      kesif,
      is,
      sira,
      modeller,
      oncelik,
      uretimAyari,
      marka,
      motor,
      yayin,
      oturum,
      port,
      diskBosGb,
      turler: ayar.turler,
      oyunResmiOnbellek: env.SHORTS_ONBELLEK,
      butunluk,
      yuklemeYolu,
      youtube,
      ...(o.kalpAtisiMs !== undefined ? { kalpAtisiMs: o.kalpAtisiMs } : {}),
    });
    yuklenenleriTemizle();
    const kapat = (): Promise<void> => {
      kapanis ??= (async () => {
        // Önce bekleyen iş koşuları (çalışan bitince sırada yeni iş başlamasın), sonra çalışan. Yazım girdileri
        // (bellekteki kayıtları diske boşaltır) düşürülmez: kabul edilmiş kayıtlar kaybolmasın.
        for (const etiket of new Set(sira.bekleyenler())) if (!etiket.startsWith(YAZ_ONEKI)) sira.iptal(etiket);
        for (const { etiket } of sira.calisanlar()) sira.iptal(etiket);
        let zamanlayici: NodeJS.Timeout | undefined;
        await Promise.race([
          Promise.all([sira.bosalt(), youtube.kapat()]),
          new Promise<void>((coz) => {
            zamanlayici = setTimeout(coz, KAPANIS_BEKLEME_MS);
          }),
        ]);
        clearTimeout(zamanlayici);
        birak();
      })();
      return kapanis;
    };
    return { app, oturum, k, port, ozet, bulunamayanAraclar: araclar.bulunamayan, sira, modeller, yayin, butunluk, motor, kesif, is, birak, kapat };
  } catch (e) {
    birak();
    throw e;
  }
}

export async function main(env: Ortam): Promise<void> {
  const sirAraci = sirAraciniAc(env);
  let u: Uygulama;
  try {
    u = await uygulamaKur({ env, sirAraci });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "başlatılamadı");
    process.exit(1);
  }
  if (u.bulunamayanAraclar.length > 0) console.warn(`korunmayan araçlar (PATH'te bulunamadı): ${u.bulunamayanAraclar.join(", ")}`);
  if (u.modeller.acilisUyarisi !== null) console.warn(u.modeller.acilisUyarisi);
  console.log(`açılış: ${u.ozet.isler} iş, ${u.ozet.kesifler} keşif yarıda işaretlendi; okunamayan kayıt: ${u.ozet.okunamayan}`);
  let sunucu: ReturnType<typeof serve> | undefined;
  let kapaniyor = false;
  const kapat = (kod: number): void => {
    if (kapaniyor) return; // tekrarlayan sinyaller (süreç grubu + üst süreç iletimi) kapanışı bölmez; ilk çıkış kodu geçerli
    kapaniyor = true;
    sunucu?.close(); // yeni istek kabul edilmez; sonra çalışan iş iptal edilir ve motor süreçleri durdurulur
    // Aracı en son kapanır: kapanış sırasında süren YouTube yüklemesi jeton okuyup yazabilmeli.
    void u.kapat().finally(() => {
      sirAraci?.kapat();
      process.exit(kod);
    });
  };
  // `on`, `once` değil: aynı sinyal birden çok yoldan gelir (süreç grubu + üst süreç iletimi); ikincisi varsayılan eylemle
  // süreci kapanışın ortasında öldürmemeli.
  process.on("SIGINT", () => kapat(0));
  process.on("SIGTERM", () => kapat(0));
  sunucu = serve({ fetch: u.app.fetch, hostname: "127.0.0.1", port: u.port }, () => {
    // Belirteç yalnız burada, bir kez yazılır; çerez değeri hiçbir yere yazılmaz.
    console.log(`http://127.0.0.1:${u.port}/?b=${u.oturum.tekKullanimlik}`);
  });
  sunucu.on("error", (e: NodeJS.ErrnoException) => {
    console.error(e.code === "EADDRINUSE" ? `port ${u.port} kullanımda; ARAYUZ_PORT ile başka bir port seçin` : "sunucu dinlemeye başlayamadı");
    kapat(1);
  });
}
