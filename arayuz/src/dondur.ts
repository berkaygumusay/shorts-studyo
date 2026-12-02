// Onaylı metni, çekim tablosunu ve yayın metnini sunucuda dondurur.
// Ajan yalnız <iş>/taslak/ altına yazar; gerçek cekimler.json ve paket.json buradan, izin listesiyle kurulur.
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { bantSorunu, BANT_VARSAYILAN, TUVAL_GENISLIGI, type BantStili } from "./bant.js";
import { analizUyarilari, CEKIMLER_AZAMI, donmusTabloOku, guvenliIsDizini, kaynakAnaliziOkuyucu, type AnalizOkuyucu } from "./cekimler-oku.js";
import { duzDosyaOku } from "./duz-dosya.js";
import { isListele, isOku } from "./durum.js";
import { oyunBilgisi } from "./kanca.js";
import { AltyapiHatasi, KapiIhlali, Reddedildi, type Ihlal } from "./hatalar.js";
import { cekimAraliklari, kardesler, kaynakAraliklari, ortusme } from "./karsilastir.js";
import { etkinSfx, type MarkaDurumu } from "./marka.js";
import type { MetinCiktisi } from "./semalar.js";
import { MuzikDuzeySemasi, SFX_KIMLIK_DESENI, type IsKaydi, type MuzikDuzeyi } from "./tipler.js";
import { gercekYol, isYolu, type Kokler } from "./yollar.js";

const EN_FAZLA_CEKIM = 60;
// Kontrol (Cc), biçim (Cf: bidi, sıfır genişlik) ve satır/paragraf ayırıcıları.
const YASAK_KARAKTER = /[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u;
const SURE_TOLERANSI = 0.05;
const BITISIKLIK_TOLERANSI = 0.001;
const VARSAYILAN_OYUN_AD = "GTA 6"; // motorun oyun_bilgisi'si her GTA yazımını tam bu ada çevirir

const CEKIM_ANAHTARLARI = [
  "bas",
  "son",
  "kaynak",
  "kt",
  "hiz",
  "kadraj",
  "parlaklik",
  "gama",
  "bulanik",
  "karart",
  "altyazi",
  "isaret",
  "katman",
  "kart",
  "vurus",
  "altyazi_y",
] as const;

const CEKIM_ANAHTAR_KUMESI: ReadonlySet<string> = new Set(CEKIM_ANAHTARLARI);

export type SureOlcer = (wavYolu: string) => number;
/**
 * Kaynak videonun ilk görüntü akışının piksel boyutu (montaj/kur.py `KesitOkur._boyut` ile aynı ölçüm) ve süresi (sn).
 * `sure` yoksa/null ise süre denetimi atlanır. Ölçülemezse `AltyapiHatasi` fırlatır (ajanın hatası değildir).
 */
export type KaynakOlcusu = { w: number; h: number; sure?: number | null };
export type BoyutOlcer = (videoYolu: string, isDizini?: string) => KaynakOlcusu;

const OLCUM_ZAMAN_ASIMI_MS = 5_000;
const KAYNAK_SURE_PAYI = 0.05;
const KAYNAK_KT_PAYI = 0.1; // kt, kaynağın sonundan en az bu kadar önce olmalı
const ORNEK_AZAMI = 6;
// bin/kontrol.py ile AYNI sabitler (kontrol gevşemez; burada yalnız daha erken yakalanır)
const CEKIM_AZAMI_SN = 4.0;
const CEKIM_EPS = 1e-6;
const KAYNAK_PAY_AZAMI = 0.55;
const SERI_VARSAYILAN_SN = 4.0;
const BULANIK_KART = 15;

// ---------------------------------------------------------------- yardımcılar

function sha256(b: string | Buffer): string {
  return createHash("sha256").update(b).digest("hex");
}

function atomikYaz(yol: string, icerik: string, salt = false): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  const gecici = path.join(path.dirname(yol), `.${path.basename(yol)}.${randomBytes(6).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(gecici, icerik, "utf8");
    if (salt) fs.chmodSync(gecici, 0o444);
    fs.renameSync(gecici, yol);
  } catch (e) {
    fs.rmSync(gecici, { force: true });
    throw e;
  }
}

function jsonMetni(v: unknown): string {
  return JSON.stringify(v, null, 1) + "\n";
}

function baytOku(yol: string): Buffer | null {
  try {
    return fs.readFileSync(yol);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

function duzObje(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function sonlu(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function metniNormallestir(metin: string): string {
  return metin.replace(/\r\n?/g, "\n").trim() + "\n";
}

// ---------------------------------------------------------------- metin

function tabloHucresi(v: string | number | null): string {
  if (v === null) return "-";
  return String(v).replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");
}

export function metniDondur(k: Kokler, is: string, metin: string, iddialar: MetinCiktisi["iddialar"]): string {
  const dizin = isYolu(k, is);
  const duzgun = metniNormallestir(metin);
  if (duzgun.trim() === "") throw new Reddedildi("onaylanacak metin boş");
  const sha = sha256(Buffer.from(duzgun, "utf8"));

  const satirlar = iddialar.map(
    (i) => `| ${tabloHucresi(i.iddia)} | ${tabloHucresi(i.kaynak)} | ${tabloHucresi(i.zaman)} | ${tabloHucresi(i.durum)} |`,
  );
  const md = [
    "# Onaylı metin",
    "",
    duzgun.trimEnd(),
    "",
    "## İddia ve kanıt",
    "",
    "| iddia | kaynak | zaman | durum |",
    "| --- | --- | --- | --- |",
    ...satirlar,
    "",
  ].join("\n");

  atomikYaz(path.join(dizin, "onay", "metin.txt"), duzgun, true);
  atomikYaz(path.join(dizin, "metin.txt"), duzgun, true);
  atomikYaz(path.join(dizin, "metin.md"), md);
  return sha;
}

export function onayliMetniDogrula(k: Kokler, is: string, sha: string): void {
  const dizin = isYolu(k, is);
  const onay = baytOku(path.join(dizin, "onay", "metin.txt"));
  const metin = baytOku(path.join(dizin, "metin.txt"));
  const onaySaglam = onay !== null && sha256(onay) === sha;
  const metinSaglam = metin !== null && sha256(metin) === sha;
  if (onaySaglam && metinSaglam) return;

  const ihlaller: Ihlal[] = [];
  if (!metinSaglam) ihlaller.push({ yol: `${is}/metin.txt`, tur: metin === null ? "silindi" : "degisti" });
  if (!onaySaglam) ihlaller.push({ yol: `${is}/onay/metin.txt`, tur: onay === null ? "silindi" : "degisti" });
  if (onaySaglam && onay !== null) atomikYaz(path.join(dizin, "metin.txt"), onay.toString("utf8"), true);
  throw new KapiIhlali(ihlaller, false, "onaylı metin değiştirilmiş");
}

// ---------------------------------------------------------------- çekimler

export const ffprobeSure: SureOlcer = (wav) => {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", wav], {
    shell: false,
    encoding: "utf8",
    timeout: OLCUM_ZAMAN_ASIMI_MS,
  });
  const d = Number.parseFloat(String(r.stdout ?? "").trim());
  if (r.status !== 0 || !Number.isFinite(d) || d <= 0) {
    throw new AltyapiHatasi(`ses süresi ölçülemedi (ffprobe): ${path.basename(wav)}`);
  }
  return d;
};

/** İş dizinindeki kaynak yolu: gerçek yol iş dizininin içinde kalmalı ve düz dosya olmalı (bağ çözülür); aksi `AltyapiHatasi`. */
function kaynakYoluDenetle(video: string, isDizini: string): string {
  const ad = path.basename(video);
  let gercek: string;
  let kok: string;
  try {
    gercek = fs.realpathSync(video);
    kok = fs.realpathSync(isDizini);
  } catch {
    throw new AltyapiHatasi(`kaynak dosyası bulunamadı: ${ad} (motor sorunu)`);
  }
  if (gercek !== kok && !gercek.startsWith(kok + path.sep)) throw new AltyapiHatasi(`kaynak yolu iş dizininin dışında: ${ad} (motor sorunu)`);
  if (!fs.statSync(gercek).isFile()) throw new AltyapiHatasi(`kaynak düz dosya değil: ${ad} (motor sorunu)`);
  return gercek;
}

// Aynı sunucu ömründe aynı dosya (gerçek yol + mtime ns + boyut) bir kez ölçülür; başarısız ölçüm önbelleğe girmez.
const boyutOnbellegi = new Map<string, KaynakOlcusu>();

/** Yalnız testler için. */
export function boyutOnbelleginiTemizle(): void {
  boyutOnbellegi.clear();
}

function sureSayi(v: unknown): number | null {
  const d = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  return Number.isFinite(d) && d > 0 ? d : null;
}

export const ffprobeBoyut: BoyutOlcer = (video, isDizini) => {
  const yol = isDizini !== undefined ? kaynakYoluDenetle(video, isDizini) : video;
  let anahtar: string | null = null;
  try {
    const st = fs.statSync(yol, { bigint: true });
    anahtar = `${fs.realpathSync(yol)}\0${st.mtimeNs}\0${st.size}`;
    const onceki = boyutOnbellegi.get(anahtar);
    if (onceki !== undefined) return { ...onceki };
  } catch {
    anahtar = null;
  }
  const r = spawnSync(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration:stream_tags=rotate:stream_side_data=rotation:format=duration", "-of", "json", yol],
    { shell: false, encoding: "utf8", timeout: OLCUM_ZAMAN_ASIMI_MS },
  );
  let w = Number.NaN;
  let h = Number.NaN;
  let sure: number | null = null;
  try {
    const j = JSON.parse(String(r.stdout ?? "")) as {
      streams?: { width?: unknown; height?: unknown; duration?: unknown; tags?: { rotate?: unknown }; side_data_list?: { rotation?: unknown }[] }[];
      format?: { duration?: unknown };
    };
    const st = j.streams?.[0];
    w = Number(st?.width);
    h = Number(st?.height);
    // montaj/kur.py kaynak_bilgi ile aynı: 90/270° döndürülmüş kaynakta ffmpeg kareyi döndürülmüş boyutta verir; w/h yer değiştirir.
    for (const v of [st?.tags?.rotate, ...(st?.side_data_list ?? []).map((x) => x.rotation)]) {
      const d = v === undefined || v === null ? Number.NaN : Number(v);
      if (Number.isFinite(d) && Math.abs(Math.round(d)) % 180 === 90) {
        [w, h] = [h, w];
        break;
      }
    }
    // Görüntü akışının süresi esas (ses akışı daha uzun olabilir); akış süresi yoksa kap (format) süresi.
    sure = sureSayi(st?.duration) ?? sureSayi(j.format?.duration);
  } catch {
    /* aşağıda altyapı hatası */
  }
  if (r.status !== 0 || !Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new AltyapiHatasi(`kaynak boyutu ölçülemedi (ffprobe): ${path.basename(video)}`);
  }
  const sonuc = { w, h, sure };
  if (anahtar !== null) boyutOnbellegi.set(anahtar, sonuc);
  return { ...sonuc };
};

const SAYI_ASGARI = 0;
const SAYI_AZAMI = Number.MAX_SAFE_INTEGER;

function sayiAlan(alt: number, ust: number): Alan {
  return (v, ad) => aralikIste(v, ad, alt, ust);
}

function metinAlan(azami: number, zwj = false): Alan {
  return (v, ad) => {
    if (typeof v !== "string" || v.length > azami) throw new Reddedildi(`${ad} en çok ${azami} karakterlik metin olmalı`);
    if (YASAK_KARAKTER.test(zwj ? v.replaceAll("\u200D", "") : v)) throw new Reddedildi(`${ad} kontrol/biçim karakteri içeremez`);
    return v;
  };
}

function secenekAlan(...degerler: string[]): Alan {
  const kume = new Set(degerler);
  return (v, ad) => {
    if (typeof v !== "string" || !kume.has(v)) throw new Reddedildi(`${ad} şunlardan biri olmalı: ${degerler.join(", ")}`);
    return v;
  };
}

const RENK_ADLARI = ["vurgu", "beyaz", "gri", "kirmizi", "siyah", "sari"] as const;
const renkAlan: Alan = (v, ad) => {
  if (Array.isArray(v)) {
    if (v.length !== 3) throw new Reddedildi(`${ad} 3 tamsayılı RGB olmalı`);
    return v.map((c, i) => {
      if (!Number.isInteger(c) || (c as number) < 0 || (c as number) > 255) throw new Reddedildi(`${ad}[${i}] 0-255 tamsayı olmalı`);
      return c as number;
    });
  }
  return secenekAlan(...RENK_ADLARI)(v, ad);
};

function diziAlan(azami: number, oge: (e: unknown, ad: string) => unknown): Alan {
  return (v, ad) => {
    if (!Array.isArray(v)) throw new Reddedildi(`${ad} dizi olmalı`);
    if (v.length > azami) throw new Reddedildi(`${ad} en çok ${azami} girdi alır`);
    return v.map((e, i) => oge(e, `${ad}[${i}]`));
  };
}

const KADRAJ_ALANLARI = new Map<string, Alan>([
  ["u", sayiAlan(SAYI_ASGARI, SAYI_AZAMI)],
  ["t", sayiAlan(SAYI_ASGARI, SAYI_AZAMI)],
  ["x", sayiAlan(-1, 2)],
  ["y", sayiAlan(-1, 2)],
  ["z", (v, ad) => Math.max(1, aralikIste(v, ad, -1000, 4))], // kur.py z'yi 1'e kırpar: <1 ret değil 1'e kırpılır
  ["egri", secenekAlan("io", "o", "i")],
]);

function kadrajGirdisi(e: unknown, ad: string): unknown {
  if (duzObje(e) && Object.hasOwn(e, "u") && Object.hasOwn(e, "t")) throw new Reddedildi(`${ad}: u ve t birlikte verilemez`);
  return girdiSusle(e, ad, KADRAJ_ALANLARI, ["x", "y", "z"]);
}

const SATIR_METNI = metinAlan(60);
function satirGirdisi(e: unknown, ad: string): unknown {
  if (!Array.isArray(e) || e.length !== 3) throw new Reddedildi(`${ad} [metin, boyut, renk] olmalı`);
  return [SATIR_METNI(e[0], `${ad}[0]`), aralikIste(e[1], `${ad}[1]`, 10, 200), renkAlan(e[2], `${ad}[2]`)];
}

const ZAMAN = sayiAlan(SAYI_ASGARI, SAYI_AZAMI);
const KAYNAK_KOORD = sayiAlan(-8192, 16384);
const EKRAN_KOORD = sayiAlan(-2000, 4000);
const IKON = secenekAlan("pin", "film", "kupa");

const KATMAN_TURLERI = new Map<string, { alanlar: ReadonlyMap<string, Alan>; zorunlu: readonly string[] }>([
  [
    "panel",
    {
      alanlar: new Map<string, Alan>([
        ["tur", secenekAlan("panel")],
        ["bas", ZAMAN],
        ["son", ZAMAN],
        ["satirlar", (v, ad) => {
          const d = diziAlan(6, satirGirdisi)(v, ad) as unknown[];
          if (d.length === 0) throw new Reddedildi(`${ad} boş olamaz`);
          return d;
        }],
        ["ikon", IKON],
        ["min_genislik", sayiAlan(0, 1000)],
        ["vurgu", renkAlan],
        ["orta_x", EKRAN_KOORD],
        ["orta_y", EKRAN_KOORD],
      ]),
      zorunlu: ["tur", "satirlar"],
    },
  ],
  [
    "pin",
    {
      alanlar: new Map<string, Alan>([
        ["tur", secenekAlan("pin")],
        ["bas", ZAMAN],
        ["son", ZAMAN],
        ["sx", KAYNAK_KOORD],
        ["sy", KAYNAK_KOORD],
        ["r", sayiAlan(1, 300)],
        ["renk", renkAlan],
      ]),
      zorunlu: ["tur", "sx", "sy"],
    },
  ],
  [
    "ok",
    {
      alanlar: new Map<string, Alan>([
        ["tur", secenekAlan("ok")],
        ["bas", ZAMAN],
        ["son", ZAMAN],
        ["sx", KAYNAK_KOORD],
        ["sy", KAYNAK_KOORD],
        ["dx", sayiAlan(-3000, 3000)],
        ["dy", sayiAlan(-3000, 3000)],
        ["bosluk", sayiAlan(0, 1000)],
        ["renk", renkAlan],
      ]),
      zorunlu: ["tur", "sx", "sy"],
    },
  ],
]);

function katmanGirdisi(e: unknown, ad: string): unknown {
  if (!duzObje(e) || !Object.hasOwn(e, "tur") || typeof e.tur !== "string" || !KATMAN_TURLERI.has(e.tur)) {
    throw new Reddedildi(`${ad}.tur şunlardan biri olmalı: ${[...KATMAN_TURLERI.keys()].join(", ")}`);
  }
  const t = KATMAN_TURLERI.get(e.tur)!;
  return girdiSusle(e, ad, t.alanlar, t.zorunlu);
}

const ISARET_ALANLARI = new Map<string, Alan>([
  ["sx", KAYNAK_KOORD],
  ["sy", KAYNAK_KOORD],
  ["r", sayiAlan(1, 1000)],
  ["bas", ZAMAN],
  ["son", ZAMAN],
  ["kalinlik", sayiAlan(1, 60)],
  ["oran", sayiAlan(0.1, 4)],
]);
const isaretGirdisi: Alan = (e, ad) => girdiSusle(e, ad, ISARET_ALANLARI, ["sx", "sy", "r"]);

// Kanıt kartı (montaj/kur.py kart_ciz): kaynak karenin [x0,x1)×[y0,y1) bölgesi `genislik` px'e büyütülüp bindirilir.
// Bölgenin kaynak boyutuna sığdığı cekimleriKur'da gerçek ölçümle denetlenir (boş dilim render'ı çökertir).
const KART_ASGARI_PX = 8;
const KART_VARSAYILAN_GENISLIK = 980;
const KART_AZAMI_YUKSEKLIK = 1920;
const KART_ASGARI_YUKSEKLIK = 16; // pop girişinde ×0,8 küçülür; 0 px'e inen boyut cv2.resize'ı çökertir
const KART_KOORD: Alan = (v, ad) => {
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 16384) throw new Reddedildi(`${ad} 0-16384 tamsayı (kaynak pikseli) olmalı`);
  return v;
};
const KART_ALANLARI = new Map<string, Alan>([
  ["x0", KART_KOORD],
  ["y0", KART_KOORD],
  ["x1", KART_KOORD],
  ["y1", KART_KOORD],
  ["bas", ZAMAN],
  ["pop", sayiAlan(0.05, 2)],
  ["karart", sayiAlan(0, 1)],
  ["genislik", sayiAlan(100, 1080)],
  ["orta_y", sayiAlan(0, 1920)],
]);
const kartGirdisi: Alan = (e, ad) => {
  const k = girdiSusle(e, ad, KART_ALANLARI, ["x0", "y0", "x1", "y1"]);
  const [x0, y0, x1, y1] = [k.x0, k.y0, k.x1, k.y1] as number[];
  if (x1! - x0! < KART_ASGARI_PX || y1! - y0! < KART_ASGARI_PX) {
    throw new Reddedildi(`${ad}: bölge en az ${KART_ASGARI_PX}×${KART_ASGARI_PX} px olmalı (x0 < x1, y0 < y1)`);
  }
  const gen = (k.genislik as number | undefined) ?? KART_VARSAYILAN_GENISLIK;
  const yukseklik = ((y1! - y0!) * gen) / (x1! - x0!);
  if (yukseklik > KART_AZAMI_YUKSEKLIK) {
    throw new Reddedildi(`${ad}: büyütülmüş kart ${Math.round(yukseklik)} px yüksek olur, en çok ${KART_AZAMI_YUKSEKLIK}; bölgeyi genişlet ya da genislik'i küçült`);
  }
  if (yukseklik < KART_ASGARI_YUKSEKLIK) {
    throw new Reddedildi(`${ad}: büyütülmüş kart ${yukseklik.toFixed(1)} px yüksek olur, en az ${KART_ASGARI_YUKSEKLIK}; bölgeyi yükselt ya da genislik'i büyüt`);
  }
  return k;
};

const CEKIM_ALAN_SEMALARI = new Map<string, Alan>([
  ["kadraj", diziAlan(20, kadrajGirdisi)],
  ["katman", diziAlan(10, katmanGirdisi)],
  ["isaret", diziAlan(10, isaretGirdisi)],
  ["kart", kartGirdisi],
]);

function sayiIste(v: unknown, ad: string): number {
  if (!sonlu(v)) throw new Reddedildi(`${ad} sonlu bir sayı olmalı`);
  return v;
}

function aralikIste(v: unknown, ad: string, alt: number, ust: number): number {
  const n = sayiIste(v, ad);
  if (n < alt || n > ust) throw new Reddedildi(`${ad} [${alt}, ${ust}] aralığında olmalı: ${n}`);
  return n;
}

const CEKIM_ARALIKLARI: ReadonlyMap<string, [number, number]> = new Map([
  ["hiz", [0.02, 4]], // 0,02 ≈ dondurulmuş kare (kur.py setpts=PTS/hiz; 0 sıfıra böler)
  ["gama", [0.2, 5]],
  ["parlaklik", [0.2, 3]],
  ["bulanik", [0, 60]],
  ["karart", [0, 1]],
  ["vurus", [0, 0.5]], // kesimdeki fazladan yakınlık oranı (kur.py varsayılanı 0,05; 0 kapatır)
  ["altyazi_y", [500, 1800]], // altyazının ekrandaki dikey merkezi (px / 1920); üst bant ve alt kenar dışı
]);

function cekimiSusle(ham: unknown, sira: number, kaynakHarfleri: Set<string>): Record<string, unknown> {
  const konum = `cekimler[${sira}]`;
  if (!duzObje(ham)) throw new Reddedildi(`${konum} nesne olmalı`);
  for (const a of Object.keys(ham)) {
    if (!CEKIM_ANAHTAR_KUMESI.has(a)) {
      throw new Reddedildi(`${konum} izinli olmayan anahtar taşıyor: ${a}`);
    }
  }
  sayiIste(ham.bas, `${konum}.bas`);
  sayiIste(ham.son, `${konum}.son`);
  aralikIste(ham.kt, `${konum}.kt`, 0, Number.MAX_SAFE_INTEGER);
  if (typeof ham.kaynak !== "string" || !kaynakHarfleri.has(ham.kaynak)) {
    throw new Reddedildi(`${konum}.kaynak kaynaklar.json'da yok: ${JSON.stringify(ham.kaynak)}`);
  }
  for (const [a, [alt, ust]] of CEKIM_ARALIKLARI) {
    if (Object.hasOwn(ham, a)) aralikIste(ham[a], `${konum}.${a}`, alt, ust);
  }
  if (Object.hasOwn(ham, "altyazi") && typeof ham.altyazi !== "boolean") throw new Reddedildi(`${konum}.altyazi true/false olmalı`);
  const c: Record<string, unknown> = {};
  for (const a of CEKIM_ANAHTARLARI) {
    if (!Object.hasOwn(ham, a)) continue;
    const sema = CEKIM_ALAN_SEMALARI.get(a);
    c[a] = sema ? sema(ham[a], `${konum}.${a}`) : ham[a];
  }
  return c;
}

const BIRLESTIR_AZAMI = 20;
const BIRLESTIR_SADE = /[\s.,'’-]/gu;
function birlestirSade(s: string): string {
  return s.toLowerCase().replace(BIRLESTIR_SADE, "");
}

function birlestirKurali(ham: unknown, sira: number): string[] {
  const ad = `ayar.altyazi.birlestir[${sira}]`;
  if (!Array.isArray(ham) || ham.length < 3) throw new Reddedildi(`${ad}: en az 3 elemanlı dizi olmalı (dizilim..., yerine)`);
  for (const e of ham) {
    if (typeof e !== "string" || e.trim() === "" || e.length > 30) {
      throw new Reddedildi(`${ad}: her eleman boş olmayan, en çok 30 karakterlik metin olmalı`);
    }
  }
  const dizi = ham as string[];
  const yerine = dizi[dizi.length - 1]!;
  const yerineKelime = yerine.split(/\s+/u).filter((x) => x !== "").length;
  if (yerineKelime > 3) {
    throw new Reddedildi(`${ad}: yerine geçen metin en çok 3 kelime olabilir (altyazı parçası ≤ 3 kelime, kontrol kural 7): ${JSON.stringify(yerine)} ${yerineKelime} kelime`);
  }
  if (birlestirSade(yerine) !== dizi.slice(0, -1).map(birlestirSade).join("")) {
    throw new Reddedildi(`${ad}: yerine geçen metin dizilimin birleşimine eşit olmalı: ${JSON.stringify(dizi)}`);
  }
  return dizi;
}

export function oyunBirlestirKurallari(oyun: { ad: string; kisa_ad: string; takma_adlar?: readonly string[] }): string[][] {
  const kurallar: string[][] = [];
  for (const ad of new Set([oyun.ad, oyun.kisa_ad, ...(oyun.takma_adlar ?? [])])) {
    const kelimeler = ad.trim().split(/\s+/u);
    if (kelimeler.length < 2 || kelimeler.length > 3) continue;
    try {
      kurallar.push(birlestirKurali([...kelimeler, ad], kurallar.length));
    } catch (hata) {
      if (!(hata instanceof Reddedildi)) throw hata;
    }
  }
  return kurallar;
}

function altyaziSusle(ham: unknown): { birlestir: string[][] } | undefined {
  if (ham === undefined) return undefined;
  if (!duzObje(ham)) throw new Reddedildi("ayar.altyazi nesne olmalı");
  const birlestir = Object.hasOwn(ham, "birlestir") ? ham.birlestir : undefined;
  if (birlestir !== undefined && !Array.isArray(birlestir)) throw new Reddedildi("ayar.altyazi.birlestir dizi olmalı");
  const kurallar = birlestir ?? [];
  if (kurallar.length > BIRLESTIR_AZAMI) throw new Reddedildi(`ayar.altyazi.birlestir en çok ${BIRLESTIR_AZAMI} kural alır`);
  return { birlestir: kurallar.map(birlestirKurali) };
}

function altyaziKurallariniBirlestir(ajan: string[][], oyun: IsKaydi["oyun"]): string[][] {
  if (ajan.length === BIRLESTIR_AZAMI) return ajan;
  const varOlanlar = new Set(ajan.map((kural) => JSON.stringify(kural)));
  const otomatik = oyunBirlestirKurallari(oyun).filter((kural) => !varOlanlar.has(JSON.stringify(kural)));
  return [...ajan, ...otomatik.slice(0, BIRLESTIR_AZAMI - ajan.length)];
}

type Alan = (v: unknown, ad: string) => unknown;

function girdiSusle(ham: unknown, ad: string, anahtarlar: ReadonlyMap<string, Alan>, zorunlu: readonly string[] = ["t"]): Record<string, unknown> {
  if (!duzObje(ham)) throw new Reddedildi(`${ad} düz nesne olmalı`);
  for (const a of Object.keys(ham)) {
    if (!anahtarlar.has(a)) throw new Reddedildi(`${ad} izinli olmayan anahtar taşıyor: ${a}`);
  }
  for (const z of zorunlu) if (!Object.hasOwn(ham, z)) throw new Reddedildi(`${ad}.${z} zorunlu`);
  const o: Record<string, unknown> = {};
  for (const [a, f] of anahtarlar) {
    if (Object.hasOwn(ham, a)) o[a] = f(ham[a], `${ad}.${a}`);
  }
  return o;
}

function dizi10(ham: unknown, ad: string): unknown[] {
  if (!Array.isArray(ham)) throw new Reddedildi(`${ad} dizi olmalı`);
  if (ham.length > 10) throw new Reddedildi(`${ad} en çok 10 girdi alır`);
  return ham;
}

type SusuluAyar = Record<string, unknown> & { altyazi?: { birlestir: string[][] } };

function ayariSusle(ham: unknown): SusuluAyar {
  if (ham === undefined) return {};
  if (!duzObje(ham)) throw new Reddedildi("taslak.ayar nesne olmalı");
  const o: SusuluAyar = {};
  if (Object.hasOwn(ham, "konu")) {
    const kn = ham.konu;
    if (typeof kn !== "string" || kn.trim() === "" || kn.length > 40 || YASAK_KARAKTER.test(kn)) {
      throw new Reddedildi("ayar.konu boş olmayan, en çok 40 karakterlik, kontrol karakteri içermeyen metin olmalı");
    }
    o.konu = kn;
  }
  if (Object.hasOwn(ham, "sayac")) {
    o.sayac = dizi10(ham.sayac, "ayar.sayac").map((e, i) =>
      girdiSusle(
        e,
        `ayar.sayac[${i}]`,
        new Map<string, (v: unknown, a: string) => unknown>([
          ["t", (v: unknown, a: string) => aralikIste(v, a, 0, Number.MAX_SAFE_INTEGER)],
          [
            "metin",
            (v: unknown, a: string) => {
              if (v === null) return null;
              if (typeof v !== "string" || v.length > 20) throw new Reddedildi(`${a} en çok 20 karakterlik metin ya da null olmalı`);
              if (YASAK_KARAKTER.test(v)) throw new Reddedildi(`${a} kontrol/biçim karakteri içeremez`);
              return v;
            },
          ],
        ]),
      ),
    );
  }
  if (Object.hasOwn(ham, "flas")) {
    const bir = (v: unknown, a: string) => aralikIste(v, a, 0, 1);
    o.flas = dizi10(ham.flas, "ayar.flas").map((e, i) =>
      girdiSusle(
        e,
        `ayar.flas[${i}]`,
        new Map<string, (v: unknown, a: string) => unknown>([
          ["t", (v: unknown, a: string) => aralikIste(v, a, 0, Number.MAX_SAFE_INTEGER)],
          ["sure_once", bir],
          ["sure_sonra", bir],
          ["guc", bir],
        ]),
      ),
    );
  }
  const altyazi = altyaziSusle(Object.hasOwn(ham, "altyazi") ? ham.altyazi : undefined);
  if (altyazi !== undefined) o.altyazi = altyazi;
  const muzik = Object.hasOwn(ham, "muzik") ? ham.muzik : undefined;
  if (muzik !== undefined) {
    if (!duzObje(muzik)) throw new Reddedildi("ayar.muzik nesne olmalı");
    const m: Record<string, unknown> = {};
    const araliklar = new Map<string, [number, number]>([
      ["ofset", [0, 600]],
      ["db", [-30, -6]],
      ["konusmada_kis_db", [-15, 0]],
    ]);
    for (const [a, [lo, hi]] of araliklar) if (Object.hasOwn(muzik, a)) m[a] = aralikIste(muzik[a], `ayar.muzik.${a}`, lo, hi);
    o.muzik = m;
  }
  return o;
}

function kaynaklariOku(dizin: string): Record<string, unknown> {
  const b = baytOku(path.join(dizin, "kaynaklar.json"));
  if (b === null) throw new AltyapiHatasi("kaynaklar.json yok (motor sorunu; iş sürdürülünce yeniden denenir)");
  let v: unknown;
  try {
    v = JSON.parse(b.toString("utf8"));
  } catch {
    throw new AltyapiHatasi("kaynaklar.json okunamadı (motor sorunu; iş sürdürülünce yeniden denenir)");
  }
  if (!duzObje(v) || Object.keys(v).length === 0) throw new AltyapiHatasi("kaynaklar.json boş ya da nesne değil (motor sorunu)");
  return v;
}

/** Kaynak başına bir kez ölçer (kart ve kural denetimleri aynı önbelleği kullanır). */
function olcucuKur(dizin: string, kaynaklar: Record<string, unknown>, boyutOlc: BoyutOlcer): (harf: string) => KaynakOlcusu {
  const onbellek = new Map<string, KaynakOlcusu>();
  return (harf) => {
    let b = onbellek.get(harf);
    if (b === undefined) {
      const kay = kaynaklar[harf];
      const dosya = duzObje(kay) ? kay.dosya : undefined;
      if (typeof dosya !== "string" || dosya === "") throw new AltyapiHatasi(`kaynaklar.json ${harf}.dosya yok (motor sorunu)`);
      b = boyutOlc(path.resolve(dizin, dosya), dizin);
      onbellek.set(harf, b);
    }
    return b;
  };
}

function kartlariOlc(cekimler: Record<string, unknown>[], olc: (harf: string) => KaynakOlcusu): void {
  cekimler.forEach((c, i) => {
    if (c.kart === undefined) return;
    const harf = c.kaynak as string;
    const b = olc(harf);
    const k = c.kart as Record<string, number>;
    if (k.x1! > b.w || k.y1! > b.h) {
      throw new Reddedildi(`cekimler[${i}].kart bölgesi kaynak ${harf} boyutunu (${b.w}×${b.h}) aşıyor: x1=${k.x1}, y1=${k.y1}`);
    }
  });
}

type AyarYolu = { stil: BantStili; seriAzami: number };

/** Deponun ayar.json'undan yalnız kontrolle ortak değerleri okur; dosya yoksa montajın varsayılanları. */
function ayarOku(depo: string): AyarYolu {
  const sonuc: AyarYolu = { stil: { ...BANT_VARSAYILAN }, seriAzami: SERI_VARSAYILAN_SN };
  const b = baytOku(path.join(depo, "ayar.json"));
  if (b === null) return sonuc;
  let v: unknown;
  try {
    v = JSON.parse(b.toString("utf8"));
  } catch {
    throw new AltyapiHatasi("ayar.json okunamadı (motor sorunu)");
  }
  if (!duzObje(v)) return sonuc;
  const kurgu = v.kurgu;
  if (duzObje(kurgu) && sonlu(kurgu.tek_kaynak_seri_azami_sn)) sonuc.seriAzami = kurgu.tek_kaynak_seri_azami_sn;
  const stil = duzObje(v.stil) && duzObje(v.stil.ust_baslik) ? v.stil.ust_baslik : null;
  if (stil !== null) {
    for (const a of ["boyut", "kontur", "azami_genislik"] as const) {
      if (sonlu(stil[a])) sonuc.stil[a] = stil[a];
    }
  }
  return sonuc;
}

/** Aynı türden çok sorun: ilk `ORNEK_AZAMI` örnek, kalan sayısı "ve N tane daha". */
function ornekle(liste: string[]): string[] {
  if (liste.length <= ORNEK_AZAMI) return liste;
  return [...liste.slice(0, ORNEK_AZAMI), `ve ${liste.length - ORNEK_AZAMI} tane daha benzer sorun`];
}

const sn = (x: number) => String(Math.round(x * 100) / 100).replace(".", ",");

/**
 * bin/kontrol.py'nin render sonrası ölçtüğü kurallar, AYNI formüllerle (bitişiklik ve süre çekmesi SONRASI değerler).
 * Yalnız erken yakalar; kontrol gevşemez. İletiler ajana ne yapacağını söyler; hepsi bir arada döner.
 */
function kuralSorunlari(cekimler: Record<string, unknown>[], sure: number, seriAzami: number): string[] {
  const sorunlar: string[] = [];
  const bas = (c: Record<string, unknown>) => c.bas as number;
  const son = (c: Record<string, unknown>) => c.son as number;
  const bulanik = (c: Record<string, unknown>) => (c.bulanik === undefined ? 0 : (c.bulanik as number));

  const uzun = cekimler
    .map((c, i) => ({ i, d: son(c) - bas(c) }))
    .filter((x) => x.d > CEKIM_AZAMI_SN + CEKIM_EPS);
  if (uzun.length > 0) {
    const sonIndis = cekimler.length - 1;
    const ayrinti = uzun
      .map((x) => `cekimler[${x.i}] ${sn(x.d)} sn${x.i === sonIndis ? ` (son çekim anlatım süresine ${sn(sure)} sn'ye çekilince)` : ""}`);
    const gosterilen = ornekle(ayrinti).join(", ");
    sorunlar.push(`çekim 4,0 sn'yi aşamaz, en çok 3,9 sn yaz: ${gosterilen}; uzun çekimi böl, araya başka kaynak ya da bulanik≥15 kart koy`);
  }

  const pay = new Map<string, number>();
  for (const c of cekimler) pay.set(c.kaynak as string, (pay.get(c.kaynak as string) ?? 0) + son(c) - bas(c));
  const toplam = [...pay.values()].reduce((a, b) => a + b, 0);
  if (pay.size < 2) sorunlar.push("en az 2 kaynak kullan (şu an yalnız " + [...pay.keys()].join(", ") + ")");
  const enBuyuk = [...pay.entries()].reduce((a, b) => (b[1] > a[1] ? b : a));
  if (enBuyuk[1] / toplam > KAYNAK_PAY_AZAMI) {
    sorunlar.push(`kaynak ${enBuyuk[0]} süreyi %${Math.round((enBuyuk[1] / toplam) * 100)} kaplıyor, en çok %55; ${enBuyuk[0]} çekimlerinin bir kısmını başka kaynakla değiştir`);
  }

  let seri = 0;
  let seriBas = 0;
  let onceki: string | null = null;
  let en: { sure: number; kaynak: string; bas: number } = { sure: 0, kaynak: "", bas: 0 };
  for (const c of cekimler) {
    if (bulanik(c) >= BULANIK_KART) {
      onceki = null;
      seri = 0;
      continue;
    }
    if (c.kaynak === onceki) seri += son(c) - bas(c);
    else {
      seri = son(c) - bas(c);
      seriBas = bas(c);
    }
    onceki = c.kaynak as string;
    if (seri > en.sure) en = { sure: seri, kaynak: onceki, bas: seriBas };
  }
  if (en.sure > seriAzami + CEKIM_EPS) {
    sorunlar.push(
      `kaynak ${en.kaynak} art arda ${sn(en.sure)} sn (${sn(en.bas)}. sn'den), en çok ${sn(seriAzami)} sn: araya başka kaynak koy ya da bulanik≥15 analiz kartı ekle`,
    );
  }
  return sorunlar;
}

/** Ön kapı uyarısı: ret değil; `kare_uyarilari`na (zaman, neden) olarak düşer. */
export type KapiUyarisi = { zaman: number; neden: string };

/**
 * kur.py/kontrol.py'de karşılığı OLMAYAN denetimler uyarıdır (ret değil): kaynak sonunu aşma (kur.py kendisi UYARI verir),
 * kaynak dışı sx/sy, kaynağın son 0,1 sn'si. Karşılığı olan hiçbir kural burada değildir.
 */
function kaynakUyarilari(cekimler: Record<string, unknown>[], olc: (harf: string) => KaynakOlcusu, analizOku: AnalizOkuyucu): KapiUyarisi[] {
  const sureSorunlari: KapiUyarisi[] = [];
  const koordSorunlari: KapiUyarisi[] = [];
  const analizSorunlari: KapiUyarisi[] = [];
  cekimler.forEach((c, i) => {
    const harf = c.kaynak as string;
    const o = olc(harf);
    const hiz = c.hiz === undefined ? 1 : (c.hiz as number);
    const kt = c.kt as number;
    const dur = (c.son as number) - (c.bas as number);
    const zaman = c.bas as number;
    const bitis = kt + hiz * dur;
    if (typeof o.sure === "number") {
      const enCok = Math.max(0, Math.min(o.sure - hiz * dur, o.sure - KAYNAK_KT_PAYI));
      if (bitis > o.sure + KAYNAK_SURE_PAYI) {
        sureSorunlari.push({
          zaman,
          neden: `cekimler[${i}] kaynak ${harf} yalnız ${sn(o.sure)} sn: kt ${sn(kt)} + hiz ${sn(hiz)} × ${sn(dur)} sn = ${sn(bitis)} sn kaynağı aşıyor; kt'yi en çok ${sn(enCok)} yap ya da çekimi kısalt`,
        });
      } else if (kt > o.sure - KAYNAK_KT_PAYI) {
        sureSorunlari.push({ zaman, neden: `cekimler[${i}] kaynak ${harf} yalnız ${sn(o.sure)} sn: kt ${sn(kt)} kaynağın sonuna ${sn(KAYNAK_KT_PAYI)} sn'den yakın; kt'yi en çok ${sn(enCok)} yap` });
      }
    }
    const dis = (ad: string, sx: unknown, sy: unknown) => {
      if (sonlu(sx) && sonlu(sy) && (sx < 0 || sx > o.w || sy < 0 || sy > o.h)) {
        koordSorunlari.push({ zaman, neden: `cekimler[${i}].${ad} (${sx}, ${sy}) kaynak ${harf} boyutunun (${o.w}×${o.h}) dışında; koordinatı 0–${o.w} × 0–${o.h} içine al` });
      }
    };
    for (const [j, m] of ((c.isaret as Record<string, unknown>[] | undefined) ?? []).entries()) dis(`isaret[${j}]`, m.sx, m.sy);
    for (const [j, m] of ((c.katman as Record<string, unknown>[] | undefined) ?? []).entries()) {
      if (m.tur === "pin" || m.tur === "ok") dis(`katman[${j}]`, m.sx, m.sy);
    }
    const analiz = analizOku(harf);
    if (analiz !== null) {
      const kadraj = Array.isArray(c.kadraj) ? c.kadraj : [];
      for (const u of analizUyarilari({ bas: kt, son: bitis }, kadraj, i, harf, analiz, o)) analizSorunlari.push({ zaman, neden: u.aciklama });
    }
  });
  const kisalt = (l: KapiUyarisi[]): KapiUyarisi[] => (l.length <= ORNEK_AZAMI ? l : [...l.slice(0, ORNEK_AZAMI), { zaman: l[ORNEK_AZAMI]!.zaman, neden: `ve ${l.length - ORNEK_AZAMI} tane daha benzer sorun` }]);
  return [...kisalt(sureSorunlari), ...kisalt(koordSorunlari), ...analizSorunlari];
}

/** Müzik ofseti müziğin süresini aşarsa montaj döngüler/keser: ret değil uyarı (kontrol.py'de karşılığı yok). */
function muzikUyarisi(dizin: string, sure: number, ofset: number, sureOlc: SureOlcer): string | null {
  const wav = path.join(dizin, "ses", "muzik.wav");
  if (!fs.existsSync(wav)) return null; // müzik dosyası yok: bugünkü davranış
  // Dosya varsa HER ZAMAN ölçülür (muzik.json `gecici` işaretine güvenilmez); ölçülemezse AltyapiHatasi.
  const muzikSure = sureOlc(wav);
  if (ofset <= 0) return null; // ofset 0: müzik kısaysa montaj döngüler/keser; red yok (bugünkü davranış)
  if (ofset + sure > muzikSure + SURE_TOLERANSI) {
    return `ayar.muzik.ofset ${sn(ofset)} fazla: müzik ${sn(muzikSure)} sn, anlatım ${sn(sure)} sn; ofset en çok ${sn(Math.max(0, muzikSure - sure))} olabilir (ya da ofset verme)`;
  }
  return null;
}

function muzikAyariniBirlestir(taban: unknown, secim: IsKaydi["muzik_secim"]): Record<string, unknown> {
  return {
    ...(duzObje(taban) ? taban : {}),
    ...(secim?.db === undefined ? {} : { db: secim.db }),
    ...(secim?.ofset === undefined ? {} : { ofset: secim.ofset }),
  };
}

/** Diğer alanları koruyarak doğrulanmış tablonun yeni karışımını hazırlar. */
export function cekimMuziginiHazirla(k: Kokler, ad: string, kayit: IsKaydi, sureOlc: SureOlcer = ffprobeSure, yalnizVerilen = false) {
  const dizin = isYolu(k, ad);
  const yol = path.join(dizin, "cekimler.json");
  const dosya = duzDosyaOku(yol, undefined, CEKIMLER_AZAMI);
  if (dosya.tur !== "dosya" || dosya.kesik || sha256(dosya.bytes) !== kayit.cekimler_sha) {
    throw new KapiIhlali([{ yol: `${ad}/cekimler.json`, tur: "degisti" }], false, "çekim tablosu değişmiş");
  }
  const tablo: unknown = JSON.parse(dosya.bytes.toString("utf8"));
  if (!duzObje(tablo) || !duzObje(tablo.ayar) || !sonlu(tablo.ayar.sure)) throw new AltyapiHatasi("çekim tablosunun ayarı geçersiz");
  const ayar = tablo.ayar;
  const { db, ofset, ...diger } = duzObje(ayar.muzik) ? ayar.muzik : {};
  const taban = kayit.muzik_tablo?.taban ?? MuzikDuzeySemasi.parse({ db, ofset });
  const duzey = muzikAyariniBirlestir(yalnizVerilen ? { db, ofset } : taban, kayit.muzik_secim);
  const uyari = yalnizVerilen ? null : muzikUyarisi(dizin, tablo.ayar.sure, sonlu(duzey.ofset) ? duzey.ofset : 0, sureOlc);
  if (db === duzey.db && ofset === duzey.ofset) return { uyari, degisiklik: null };
  const muzik = yalnizVerilen ? { ...diger, ...duzey } : { dosya: "ses/muzik.wav", ...diger, ...duzey };
  const icerik = jsonMetni({ ...tablo, ayar: { ...ayar, muzik } });
  const sha = sha256(icerik);
  return { uyari, degisiklik: { sha, taban, yaz: () => atomikYaz(yol, icerik, true) } };
}

export function sfxDosyasi(k: Kokler, is: string, kimlik: string): string | null {
  if (!SFX_KIMLIK_DESENI.test(kimlik)) return null;
  const dosya = `ses/sfx/${kimlik}.wav`;
  const yol = path.join(isYolu(k, is), dosya);
  const ust = path.dirname(yol);
  if (gercekYol(ust) !== path.join(gercekYol(k.isler), is, "ses", "sfx") ||
      !fs.lstatSync(ust, { throwIfNoEntry: false })?.isDirectory()) return null;
  const bilgi = fs.lstatSync(yol, { throwIfNoEntry: false });
  return bilgi?.isFile() && bilgi.nlink === 1 ? dosya : null;
}

function kardesOrtusmesiniDenetle(k: Kokler, ad: string, grup: string, cekimler: unknown, kaynaklar: unknown): void {
  const araliklar = cekimAraliklari(cekimler, kaynaklar);
  if (araliklar === null) return;
  const digerleri = kardesler(grup, isListele(k), (diger) =>
    diger !== ad && guvenliIsDizini(k, diger) !== null ? isOku(k, diger) : null,
  );
  for (const diger of digerleri) {
    const tablo = diger.kayit.kurcalandi ? null : donmusTabloOku(k, diger.ad, diger.kayit);
    const aralik = kaynakAraliklari(k, diger.ad, tablo);
    if (aralik === null) throw new Reddedildi(`kardeş ${diger.ad} tablosu okunamadı; örtüşme ölçülemedi`);
    const oran = ortusme(araliklar, aralik);
    if (oran > 0.5) {
      throw new Reddedildi(`kaynak aralığı ${diger.ad} ile %${Math.round(100 * oran)} örtüşüyor (sınır %50): aynı görüntüyü tekrar kullanma, başka kaynak ya da başka anlar seç`);
    }
  }
}

export function cekimleriKur(
  k: Kokler,
  is: string,
  kayit: IsKaydi,
  taslak: unknown,
  sureOlc: SureOlcer = ffprobeSure,
  boyutOlc: BoyutOlcer = ffprobeBoyut,
  uyari?: (u: KapiUyarisi) => void,
  analizOku?: AnalizOkuyucu,
  secenek?: {
    marka?: MarkaDurumu;
    muzikTabani?: (duzey: MuzikDuzeyi) => void;
    /** Yalnız SHA denetiminden geçmiş bir tablodan türetilen sunucu ayarı. */
    donmus?: { ayar: Record<string, unknown>; sfx?: unknown };
  },
): string {
  const dizin = isYolu(k, is);
  if (!duzObje(taslak)) throw new Reddedildi("kurgu taslağı nesne olmalı");
  if (!Array.isArray(taslak.cekimler) || taslak.cekimler.length === 0) throw new Reddedildi("kurgu taslağında çekim yok");

  if (taslak.cekimler.length > EN_FAZLA_CEKIM) {
    throw new Reddedildi(`çekim sayısı ${taslak.cekimler.length}, en çok ${EN_FAZLA_CEKIM} olabilir`);
  }
  const kaynaklar = kaynaklariOku(dizin);
  // bin/kontrol.py künye kuralı: her kaynakta ekran etiketi ve URL (motor yazar; eksikse render düşer, ajan suçlu değil).
  const eksik = Object.entries(kaynaklar)
    .filter(([, v]) => !duzObje(v) || typeof v.etiket !== "string" || v.etiket === "" || typeof v.url !== "string" || v.url === "")
    .map(([h]) => h);
  if (eksik.length > 0) throw new AltyapiHatasi(`kaynaklar.json: ${eksik.join(", ")} kaynağında etiket ya da url boş (motor sorunu)`);
  const harfler = new Set(Object.keys(kaynaklar));
  const cekimler = taslak.cekimler.map((c, i) => cekimiSusle(c, i, harfler));
  const olc = olcucuKur(dizin, kaynaklar, boyutOlc);
  kartlariOlc(cekimler, olc);

  let onceki = 0;
  cekimler.forEach((c, i) => {
    const bas = c.bas as number;
    const son = c.son as number;
    if (Math.abs(bas - onceki) > BITISIKLIK_TOLERANSI) {
      throw new Reddedildi(`cekimler[${i}] bitişik değil: bas=${bas}, önceki son=${onceki}`);
    }
    c.bas = onceki; // montaj 1e-6'dan büyük boşlukta çıkar: bas tam önceki son olur
    if (!(son > onceki)) throw new Reddedildi(`cekimler[${i}] son (${son}) bas'tan (${onceki}) büyük olmalı`);
    onceki = son;
  });

  const sure = sureOlc(path.join(dizin, "ses", "anlatim.wav"));
  if (Math.abs(onceki - sure) > SURE_TOLERANSI) {
    throw new Reddedildi(`son çekim ${onceki} sn'de bitiyor, anlatım ${sure} sn`);
  }
  const sonCekim = cekimler[cekimler.length - 1]!;
  sonCekim.son = sure;
  if (!(sure > (sonCekim.bas as number))) {
    throw new Reddedildi(`son çekim süreye çekilince boşalıyor: bas=${sonCekim.bas}, sure=${sure}`);
  }

  const susulu = ayariSusle(taslak.ayar);

  // Kural denetimleri (bin/kontrol.py ile aynı formüller): ücretli render'dan önce, ajana düzeltme yönüyle.
  const ayarYolu = ayarOku(k.depo);
  const sorunlar: string[] = [];
  // Bantta ölçülen ad, montajın kullandığı kısa ad (oyun.py oyun_bilgisi); sınır kur.py ile aynı: ayar.oyun'suz
  // (varsayılan GTA 6) işte tuval genişliği, ayar.oyun'lu işte azami_genislik.
  const kisaAd = oyunBilgisi(kayit.oyun).kisa_ad;
  const oyunYaz = kayit.oyun.ad !== VARSAYILAN_OYUN_AD;
  if (susulu.konu === undefined) {
    sorunlar.push(`ayar.konu zorunlu: üst başlık bandı konusu, 1–40 karakter (örnek "UFO"); bant "<KONU> IN ${kisaAd.toUpperCase()}?" olur`);
  } else {
    const b = bantSorunu(susulu.konu as string, kisaAd, ayarYolu.stil, oyunYaz ? ayarYolu.stil.azami_genislik : TUVAL_GENISLIGI);
    if (b !== null) sorunlar.push(b);
  }
  sorunlar.push(...kuralSorunlari(cekimler, sure, ayarYolu.seriAzami));
  const uyarilar = kaynakUyarilari(cekimler, olc, analizOku ?? kaynakAnaliziOkuyucu(guvenliIsDizini(k, is), kaynaklar));
  const donmus = secenek?.donmus;
  const muzik = muzikAyariniBirlestir(susulu.muzik, donmus ? undefined : kayit.muzik_secim);
  const mz = muzikUyarisi(dizin, sure, sonlu(muzik.ofset) ? muzik.ofset : 0, sureOlc);
  if (mz !== null) uyarilar.push({ zaman: 0, neden: mz });
  if (sorunlar.length > 0) throw new Reddedildi(sorunlar.join(" | "));
  const cikti = `cikti/${is}.mp4`;
  const ayniCikti = donmus?.ayar.cikti === cikti;
  if (kayit.kardes && (!donmus || ayniCikti)) {
    kardesOrtusmesiniDenetle(k, is, kayit.kardes.grup, cekimler, kaynaklar);
  }
  for (const u of uyarilar) uyari?.(u); // yalnız kabul edilen taslağın uyarıları
  const stil = kayit.stil ?? secenek?.marka?.stil;
  const vurgu = secenek?.marka?.vurgu?.slice(1).match(/../g)?.map((c) => Number.parseInt(c, 16));
  // Tek çekim yenilenirken SHA denetimli ayar bütünüyle aynı kalmalı; varyant ayrı bir çıktıdır.
  const donmusAltyazi = donmus?.ayar.altyazi;
  const altyazi = ayniCikti ? donmusAltyazi : {
    ...(duzObje(donmusAltyazi) ? donmusAltyazi : {}),
    birlestir: altyaziKurallariniBirlestir(
      (donmus ? altyaziSusle(donmusAltyazi) : susulu.altyazi)?.birlestir ?? [],
      kayit.oyun,
    ),
  };
  const ayar: Record<string, unknown> = {
    cikti,
    sure,
    ...(susulu.konu !== undefined ? { konu: susulu.konu } : {}),
    kelimeler: "zaman/anlatim.json",
    anlatim: "ses/anlatim.wav",
    altyazi,
    kunye: { y: 392 },
    ...(susulu.sayac !== undefined ? { sayac: susulu.sayac } : {}),
    ...(susulu.flas !== undefined ? { flas: susulu.flas } : {}),
    muzik: { dosya: "ses/muzik.wav", ...muzik },
    ...(stil == null ? {} : { stil_hazir: stil }),
    ...(vurgu === undefined ? {} : { stil: { renkler: { vurgu } } }),
    ...(oyunYaz ? { oyun: kayit.oyun } : {}),
    kaynak_ses_db: null,
  };

  const { kimlik, db } = etkinSfx(kayit.sfx_secim, secenek?.marka);
  const dosya = kimlik === null ? null : sfxDosyasi(k, is, kimlik);
  // Taslağın SFX alanı kullanılmaz. Yalnız işin kopyalanmış seçimi, sunucunun hesapladığı saatlere yerleşir.
  const sfx = [];
  if (dosya !== null && !donmus) {
    let oncekiSinir = -Infinity;
    for (const cekim of cekimler.slice(1)) {
      const t = cekim.bas as number;
      if (t - oncekiSinir < 1.5) continue;
      sfx.push({ t, dosya, db, kirp_sure_sn: 0.6, fade_cikis_sn: 0.1 });
      oncekiSinir = t;
      if (sfx.length === 24) break;
    }
  }
  const sfxSonuc = donmus ? donmus.sfx : sfx.length > 0 ? sfx : undefined;
  const ayarSonuc = donmus ? { ...donmus.ayar, cikti, sure, ...(ayniCikti ? {} : { altyazi }) } : ayar;
  const icerik = jsonMetni({ ayar: ayarSonuc, cekimler, kaynaklar, ...(sfxSonuc === undefined ? {} : { sfx: sfxSonuc }) });
  atomikYaz(path.join(dizin, "cekimler.json"), icerik, true);
  secenek?.muzikTabani?.(MuzikDuzeySemasi.parse(susulu.muzik ?? {}));
  return sha256(Buffer.from(icerik, "utf8"));
}

export function cekimleriDogrula(k: Kokler, is: string, sha: string): void {
  const dizin = isYolu(k, is);
  const ihlaller: Ihlal[] = [];
  const b = baytOku(path.join(dizin, "cekimler.json"));
  if (b === null) ihlaller.push({ yol: `${is}/cekimler.json`, tur: "silindi" });
  else if (sha256(b) !== sha) ihlaller.push({ yol: `${is}/cekimler.json`, tur: "degisti" });
  if (fs.existsSync(path.join(dizin, "kanca"))) ihlaller.push({ yol: `${is}/kanca`, tur: "eklendi" });
  if (ihlaller.length > 0) throw new KapiIhlali(ihlaller, false, "çekim tablosu ya da kanca/ onaydan sonra değişmiş");
}

// ---------------------------------------------------------------- paket

const YASAK_YENISATIRSIZ = /(?![\n])[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u;

export function metinKontrol(ham: string, ad: string, yenisatir: boolean, zwj = false): void {
  const v = zwj ? ham.replaceAll("\u200D", "") : ham; // ZWJ emoji dizilerinde meşru
  if (v.includes("```")) throw new Reddedildi(`paket ${ad}: üç ters tırnak içeremez`);
  if (yenisatir ? YASAK_YENISATIRSIZ.test(v) : YASAK_KARAKTER.test(v)) {
    throw new Reddedildi(`paket ${ad}: ${yenisatir ? "satır sonu dışında " : ""}kontrol/biçim karakteri içeremez`);
  }
}

export const PaketHashtag = z.string().regex(/^#[\p{L}\p{N}_]{1,50}$/u);

const PaketSemasi = z.object({
  basliklar: z.array(z.string().min(1).max(100)).length(3),
  aciklama: z.string().min(1).max(4000),
  sabit_yorum: z.string().min(1).max(1000),
  hashtag: z.array(PaketHashtag).max(15),
  notlar: z.array(z.string().max(300)).max(10).optional(),
});

export function paketiKur(k: Kokler, is: string, taslak: unknown): void {
  const dizin = isYolu(k, is);
  const s = PaketSemasi.safeParse(taslak);
  if (!s.success) {
    const ayrinti = s.error.issues.map((i) => `${i.path.join(".") || "(kök)"}: ${i.message}`).join("; ");
    throw new Reddedildi(`paket taslağı geçersiz: ${ayrinti}`);
  }
  const p = s.data;
  p.basliklar.forEach((v, i) => metinKontrol(v, `basliklar[${i}]`, false, true));
  metinKontrol(p.aciklama, "aciklama", true, true);
  metinKontrol(p.sabit_yorum, "sabit_yorum", true, true);
  p.hashtag.forEach((v, i) => metinKontrol(v, `hashtag[${i}]`, false));
  (p.notlar ?? []).forEach((v, i) => metinKontrol(v, `notlar[${i}]`, false));
  const cikti = {
    basliklar: p.basliklar,
    aciklama: p.aciklama,
    sabit_yorum: p.sabit_yorum,
    hashtag: p.hashtag,
    ...(p.notlar !== undefined ? { notlar: p.notlar } : {}),
  };
  atomikYaz(path.join(dizin, "paket.json"), jsonMetni(cikti), true);
}
