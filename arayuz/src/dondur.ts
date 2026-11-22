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

export type SureOlcer = (wavYolu: string) => number;

// ---------------------------------------------------------------- yardımcılar

function sha256(b: string | Buffer): string {
  return createHash("sha256").update(b).digest("hex");
}

function atomikYaz(yol: string, icerik: string): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  const gecici = path.join(path.dirname(yol), `.${path.basename(yol)}.${randomBytes(6).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(gecici, icerik, "utf8");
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

  atomikYaz(path.join(dizin, "onay", "metin.txt"), duzgun);
  atomikYaz(path.join(dizin, "metin.txt"), duzgun);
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
  if (onaySaglam && onay !== null) atomikYaz(path.join(dizin, "metin.txt"), onay.toString("utf8"));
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

// Yol gibi görünen string: mutlak, `..` parçalı, şema://, ya da ayırıcıdan sonra dosya uzantısı.
function yolBenzeri(s: string): boolean {
  if (/^[\\/]/.test(s) || /^[A-Za-z]:[\\/]/.test(s) || /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(s)) return true;
  if (s.split(/[\\/]/).includes("..")) return true;
  return /[\\/][^\s\\/]+\.[A-Za-z0-9]{1,5}(?![A-Za-z0-9])/.test(s) || /[\\/][^\\/]*\.[A-Za-z0-9]{2,5}$/.test(s);
}

function yolArama(v: unknown, konum: string): void {
  if (typeof v === "string") {
    if (yolBenzeri(v)) throw new Reddedildi(`${konum} içinde dosya yolu yasak: ${JSON.stringify(v)}`);
  } else if (Array.isArray(v)) {
    v.forEach((x, i) => yolArama(x, `${konum}[${i}]`));
  } else if (duzObje(v)) {
    for (const [a, d] of Object.entries(v)) {
      if (a === "dosya") throw new Reddedildi(`${konum} içinde 'dosya' anahtarı yasak`);
      yolArama(d, `${konum}.${a}`);
    }
  }
}

function sayiIste(v: unknown, ad: string): number {
  if (!sonlu(v)) throw new Reddedildi(`${ad} sonlu bir sayı olmalı`);
  return v;
}

function secenekSayi(o: Record<string, unknown>, a: string, konum: string): void {
  if (a in o) sayiIste(o[a], `${konum}.${a}`);
}

function cekimiSusle(ham: unknown, sira: number, kaynakHarfleri: Set<string>): Record<string, unknown> {
  const konum = `cekimler[${sira}]`;
  if (!duzObje(ham)) throw new Reddedildi(`${konum} nesne olmalı`);
  for (const a of Object.keys(ham)) {
    if (!(CEKIM_ANAHTARLARI as readonly string[]).includes(a)) {
      throw new Reddedildi(`${konum} izinli olmayan anahtar taşıyor: ${a}`);
    }
  }
  sayiIste(ham.bas, `${konum}.bas`);
  sayiIste(ham.son, `${konum}.son`);
  sayiIste(ham.kt, `${konum}.kt`);
  if (typeof ham.kaynak !== "string" || !kaynakHarfleri.has(ham.kaynak)) {
    throw new Reddedildi(`${konum}.kaynak kaynaklar.json'da yok: ${JSON.stringify(ham.kaynak)}`);
  }
  for (const a of ["hiz", "parlaklik", "gama", "bulanik", "karart"]) secenekSayi(ham, a, konum);
  if ("altyazi" in ham && typeof ham.altyazi !== "boolean") throw new Reddedildi(`${konum}.altyazi true/false olmalı`);
  if ("kadraj" in ham && !Array.isArray(ham.kadraj)) throw new Reddedildi(`${konum}.kadraj dizi olmalı`);
  for (const a of ["isaret", "katman"]) {
    if (!(a in ham)) continue;
    if (!Array.isArray(ham[a])) throw new Reddedildi(`${konum}.${a} dizi olmalı`);
    yolArama(ham[a], `${konum}.${a}`);
  }
  const c: Record<string, unknown> = {};
  for (const a of CEKIM_ANAHTARLARI) if (a in ham) c[a] = structuredClone(ham[a]);
  return c;
}

function ayariSusle(ham: unknown): Record<string, unknown> {
  if (ham === undefined) return {};
  if (!duzObje(ham)) throw new Reddedildi("taslak.ayar nesne olmalı");
  const o: Record<string, unknown> = {};
  if ("konu" in ham) {
    if (typeof ham.konu !== "string") throw new Reddedildi("ayar.konu metin olmalı");
    o.konu = ham.konu;
  }
  for (const a of ["sayac", "flas"]) {
    if (!(a in ham)) continue;
    if (!Array.isArray(ham[a])) throw new Reddedildi(`ayar.${a} dizi olmalı`);
    o[a] = structuredClone(ham[a]);
  }
  const alt = ham.altyazi;
  if (alt !== undefined) {
    if (!duzObje(alt)) throw new Reddedildi("ayar.altyazi nesne olmalı");
    if (alt.birlestir !== undefined && !Array.isArray(alt.birlestir)) throw new Reddedildi("ayar.altyazi.birlestir dizi olmalı");
    o.altyazi = { birlestir: structuredClone(alt.birlestir ?? []) };
  }
  const kunye = ham.kunye;
  if (kunye !== undefined) {
    if (!duzObje(kunye)) throw new Reddedildi("ayar.kunye nesne olmalı");
    o.kunye = { y: kunye.y === undefined ? 392 : sayiIste(kunye.y, "ayar.kunye.y") };
  }
  const muzik = ham.muzik;
  if (muzik !== undefined) {
    if (!duzObje(muzik)) throw new Reddedildi("ayar.muzik nesne olmalı");
    const m: Record<string, unknown> = {};
    for (const a of ["ofset", "db", "konusmada_kis_db"]) if (a in muzik) m[a] = sayiIste(muzik[a], `ayar.muzik.${a}`);
    o.muzik = m;
  }
  const ub = ham.ust_baslik;
  if (ub !== undefined) {
    if (!duzObje(ub)) throw new Reddedildi("ayar.ust_baslik nesne olmalı");
    o.ust_baslik = "y" in ub ? { y: sayiIste(ub.y, "ayar.ust_baslik.y") } : {};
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
    if (!(son > bas)) throw new Reddedildi(`cekimler[${i}] son (${son}) bas'tan (${bas}) büyük olmalı`);
    onceki = son;
  });

  const sure = sureOlc(path.join(dizin, "ses", "anlatim.wav"));
  if (Math.abs(onceki - sure) > SURE_TOLERANSI) {
    throw new Reddedildi(`son çekim ${onceki} sn'de bitiyor, anlatım ${sure} sn`);
  }
  cekimler[cekimler.length - 1]!.son = sure;

  const susulu = ayariSusle(taslak.ayar);
  const ayar: Record<string, unknown> = {
    cikti: `cikti/${is}.mp4`,
    sure,
    ...(susulu.konu !== undefined ? { konu: susulu.konu } : {}),
    kelimeler: "zaman/anlatim.json",
    anlatim: "ses/anlatim.wav",
    altyazi: susulu.altyazi ?? { birlestir: [] },
    kunye: susulu.kunye ?? { y: 392 },
    ...(susulu.sayac !== undefined ? { sayac: susulu.sayac } : {}),
    ...(susulu.flas !== undefined ? { flas: susulu.flas } : {}),
    muzik: { dosya: "ses/muzik.wav", ...((susulu.muzik as Record<string, unknown> | undefined) ?? {}) },
    ...(susulu.ust_baslik !== undefined ? { ust_baslik: susulu.ust_baslik } : {}),
    ...(kayit.oyun.ad !== VARSAYILAN_OYUN_AD ? { oyun: kayit.oyun } : {}),
    kaynak_ses_db: null,
  };

  const icerik = jsonMetni({ ayar, cekimler, kaynaklar });
  atomikYaz(path.join(dizin, "cekimler.json"), icerik);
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

const PaketSemasi = z.object({
  basliklar: z.array(z.string().min(1).max(100)).length(3),
  aciklama: z.string(),
  sabit_yorum: z.string(),
  hashtag: z.array(z.string()),
  notlar: z.array(z.string()).optional(),
});

export function paketiKur(k: Kokler, is: string, taslak: unknown): void {
  const dizin = isYolu(k, is);
  const s = PaketSemasi.safeParse(taslak);
  if (!s.success) {
    const ayrinti = s.error.issues.map((i) => `${i.path.join(".") || "(kök)"}: ${i.message}`).join("; ");
    throw new Reddedildi(`paket taslağı geçersiz: ${ayrinti}`);
  }
  const p = s.data;
  const cikti = {
    basliklar: p.basliklar,
    aciklama: p.aciklama,
    sabit_yorum: p.sabit_yorum,
    hashtag: p.hashtag,
    ...(p.notlar !== undefined ? { notlar: p.notlar } : {}),
  };
  atomikYaz(path.join(dizin, "paket.json"), jsonMetni(cikti));
}
