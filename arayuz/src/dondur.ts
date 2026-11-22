// Onaylı metni, çekim tablosunu ve yayın metnini sunucuda dondurur.
// Ajan yalnız <iş>/taslak/ altına yazar; gerçek cekimler.json ve paket.json buradan, izin listesiyle kurulur.
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { KapiIhlali, Reddedildi, type Ihlal } from "./hatalar.js";
import type { MetinCiktisi } from "./semalar.js";
import type { IsKaydi } from "./tipler.js";
import { isYolu, type Kokler } from "./yollar.js";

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
] as const;

const CEKIM_ANAHTAR_KUMESI: ReadonlySet<string> = new Set(CEKIM_ANAHTARLARI);

export type SureOlcer = (wavYolu: string) => number;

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
  });
  const d = Number.parseFloat(String(r.stdout ?? "").trim());
  if (r.status !== 0 || !Number.isFinite(d) || d <= 0) {
    throw new Reddedildi(`anlatım süresi ölçülemedi: ${path.basename(wav)}`);
  }
  return d;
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
  ["z", sayiAlan(0.5, 4)],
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

const CEKIM_ALAN_SEMALARI = new Map<string, Alan>([
  ["kadraj", diziAlan(20, kadrajGirdisi)],
  ["katman", diziAlan(10, katmanGirdisi)],
  ["isaret", diziAlan(10, isaretGirdisi)],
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
  ["hiz", [0.25, 4]],
  ["gama", [0.2, 5]],
  ["parlaklik", [0.2, 3]],
  ["bulanik", [0, 60]],
  ["karart", [0, 1]],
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
  if (birlestirSade(yerine) !== dizi.slice(0, -1).map(birlestirSade).join("")) {
    throw new Reddedildi(`${ad}: yerine geçen metin dizilimin birleşimine eşit olmalı: ${JSON.stringify(dizi)}`);
  }
  return dizi;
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

function ayariSusle(ham: unknown): Record<string, unknown> {
  if (ham === undefined) return {};
  if (!duzObje(ham)) throw new Reddedildi("taslak.ayar nesne olmalı");
  const o: Record<string, unknown> = {};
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
  const alt = Object.hasOwn(ham, "altyazi") ? ham.altyazi : undefined;
  if (alt !== undefined) {
    if (!duzObje(alt)) throw new Reddedildi("ayar.altyazi nesne olmalı");
    const bir0 = Object.hasOwn(alt, "birlestir") ? alt.birlestir : undefined;
    if (bir0 !== undefined && !Array.isArray(bir0)) throw new Reddedildi("ayar.altyazi.birlestir dizi olmalı");
    const kurallar = (bir0 ?? []) as unknown[];
    if (kurallar.length > 20) throw new Reddedildi("ayar.altyazi.birlestir en çok 20 kural alır");
    o.altyazi = { birlestir: kurallar.map(birlestirKurali) };
  }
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
  if (b === null) throw new Reddedildi("kaynaklar.json yok");
  let v: unknown;
  try {
    v = JSON.parse(b.toString("utf8"));
  } catch {
    throw new Reddedildi("kaynaklar.json okunamadı");
  }
  if (!duzObje(v) || Object.keys(v).length === 0) throw new Reddedildi("kaynaklar.json boş ya da nesne değil");
  return v;
}

export function cekimleriKur(k: Kokler, is: string, kayit: IsKaydi, taslak: unknown, sureOlc: SureOlcer = ffprobeSure): string {
  const dizin = isYolu(k, is);
  if (!duzObje(taslak)) throw new Reddedildi("kurgu taslağı nesne olmalı");
  if (!Array.isArray(taslak.cekimler) || taslak.cekimler.length === 0) throw new Reddedildi("kurgu taslağında çekim yok");

  if (taslak.cekimler.length > EN_FAZLA_CEKIM) {
    throw new Reddedildi(`çekim sayısı ${taslak.cekimler.length}, en çok ${EN_FAZLA_CEKIM} olabilir`);
  }
  const kaynaklar = kaynaklariOku(dizin);
  const harfler = new Set(Object.keys(kaynaklar));
  const cekimler = taslak.cekimler.map((c, i) => cekimiSusle(c, i, harfler));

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
  const ayar: Record<string, unknown> = {
    cikti: `cikti/${is}.mp4`,
    sure,
    ...(susulu.konu !== undefined ? { konu: susulu.konu } : {}),
    kelimeler: "zaman/anlatim.json",
    anlatim: "ses/anlatim.wav",
    altyazi: susulu.altyazi ?? { birlestir: [] },
    kunye: { y: 392 },
    ...(susulu.sayac !== undefined ? { sayac: susulu.sayac } : {}),
    ...(susulu.flas !== undefined ? { flas: susulu.flas } : {}),
    muzik: { dosya: "ses/muzik.wav", ...((susulu.muzik as Record<string, unknown> | undefined) ?? {}) },
    ...(kayit.oyun.ad !== VARSAYILAN_OYUN_AD ? { oyun: kayit.oyun } : {}),
    kaynak_ses_db: null,
  };

  const icerik = jsonMetni({ ayar, cekimler, kaynaklar });
  atomikYaz(path.join(dizin, "cekimler.json"), icerik, true);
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

function metinKontrol(ham: string, ad: string, yenisatir: boolean, zwj = false): void {
  const v = zwj ? ham.replaceAll("\u200D", "") : ham; // ZWJ emoji dizilerinde meşru
  if (v.includes("```")) throw new Reddedildi(`paket ${ad}: üç ters tırnak içeremez`);
  if (yenisatir ? YASAK_YENISATIRSIZ.test(v) : YASAK_KARAKTER.test(v)) {
    throw new Reddedildi(`paket ${ad}: ${yenisatir ? "satır sonu dışında " : ""}kontrol/biçim karakteri içeremez`);
  }
}

const PaketSemasi = z.object({
  basliklar: z.array(z.string().min(1).max(100)).length(3),
  aciklama: z.string().min(1).max(4000),
  sabit_yorum: z.string().min(1).max(1000),
  hashtag: z.array(z.string().regex(/^#[\p{L}\p{N}_]{1,50}$/u)).max(15),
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
