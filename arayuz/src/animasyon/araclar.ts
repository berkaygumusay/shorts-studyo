import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { CARTESIA_ONBELLEK_KACAGI, CARTESIA_ONBELLEK_ORTAMI, cartesiaAnahtariOku } from "../cartesia-anahtari.js";
import { duzDosyaOku } from "../duz-dosya.js";
import { Reddedildi } from "../hatalar.js";
import { gercekYol } from "../yollar.js";
import type { Calistirici } from "../motor.js";

export function lemoStilleri(depo: string): string[] {
  const kok = path.join(depo, "animasyon/lemo-opuscar/styles");
  if (gercekYol(kok) !== kok) throw new Reddedildi("lemo stil dizini reddedildi");
  return fs.readdirSync(kok, { withFileTypes: true })
    .filter((girdi) => girdi.isDirectory() && /^[a-z0-9_-]+$/u.test(girdi.name)).map(({ name }) => name).sort();
}

export type AracOrtami = {
  depo: string;
  calistirici: Calistirici;
  ortam: Record<string, string>;
  cartesiaAnahtariOku?: () => Promise<string>;
  ucretliAracTestteKapali?: boolean;
};

const PYTHON = "animasyon/lemo-opuscar/.venv/bin/python";
type Betik = "yeni_bolum.py" | "factlint.py" | "stil_oner.py" | "stil_sec.py" | "tts_cartesia.py" | "karistir.sh" | "muzik_sec.py" | "pa/songsync.py" | "pa/voice_mux.sh" | "teslimcheck.py";
const Saniye = z.number().min(0.001).max((2 ** 31 - 1) / 1000);
const AracAyari = z.object({ animasyon: z.object({
  kafes_sure_sn: Saniye.catch(900),
  yapim_azami_sn: Saniye.catch(3600),
}).optional() });

export class AnimasyonAracHatasi extends Error {}

export async function animasyonAraci(b: AracOrtami, betik: Betik, argv: string[], sinyal: AbortSignal) {
  const dosya = path.join(b.depo, "animasyon/araclar", betik);
  if (betik === "karistir.sh" || betik === "pa/voice_mux.sh") return kafesliArac(b, "/bin/sh", [dosya, ...argv], b.depo, sinyal);
  if (betik === "pa/songsync.py") {
    const komut = ["-n", "15", "uv", "run", "--python", "3.12", "--with", "librosa", "--with", "numpy", "--with", "soundfile", "python"];
    return kafesliArac(b, "nice", [...komut, dosya, ...argv], b.depo, sinyal, "songsync.py");
  }
  const komut = path.join(b.depo, PYTHON);
  try {
    fs.accessSync(komut, fs.constants.X_OK);
    if (!fs.statSync(komut).isFile()) throw new Error("python dosyası yok");
  } catch {
    throw new AnimasyonAracHatasi(`animasyon Python çalıştırıcısı bulunamadı veya çalıştırılamıyor: ${PYTHON} (kurulum: ./install.sh)`);
  }
  const calis = (ekOrtam?: Record<string, string>) => kafesliArac(b, komut, [dosya, ...argv], b.depo, sinyal, betik, ekOrtam);
  if (betik !== "tts_cartesia.py" || argv[0] === "tahmin") return calis();
  if (argv[0] !== "voices" && argv[0] !== "say") {
    const onbellek = await calis(CARTESIA_ONBELLEK_ORTAMI);
    if (onbellek.kod !== CARTESIA_ONBELLEK_KACAGI) return onbellek;
  }
  if (b.ucretliAracTestteKapali) throw new AnimasyonAracHatasi("test kipinde gerçek Cartesia kapalı");
  sinyal.throwIfAborted();
  const anahtar = await (b.cartesiaAnahtariOku?.() ?? cartesiaAnahtariOku(undefined));
  return calis({ CARTESIA_API_KEY: anahtar });
}

type BuildArgumanlari = [] | ["check" | "cover" | "proxy" | "stil" | "temizle" | "zamanlama"] | ["kare", string, ...string[]];

export function bolumBuild(b: AracOrtami, ep: string, argv: BuildArgumanlari, sinyal: AbortSignal) {
  if (bolumBaytlari(ep, "build.sh") === null) throw new AnimasyonAracHatasi("build.sh dosyası okunamadı");
  return kafesliArac(b, "/bin/sh", [path.join(ep, "build.sh"), ...argv], ep, sinyal);
}

async function kafesliArac(b: AracOrtami, komut: string, argv: string[], cwd: string, sinyal: AbortSignal, betik = path.basename(argv[0]!), ekOrtam?: Record<string, string>) {
  sinyal.throwIfAborted();
  const ayar = AracAyari.safeParse(bolumJsonOku(b.depo, "ayar.json")).data?.animasyon;
  // Render'ın done satırı süreyi durdurmaz. Çalıştırıcı liderin ve stdio'nun kapanışını bekler.
  const sure = AbortSignal.timeout(Math.floor((ayar?.yapim_azami_sn ?? 3600) * 1000));
  const birlesik = AbortSignal.any([sinyal, sure]);
  try {
    const sonuc = await b.calistirici(komut, argv, {
      cwd, env: { ...b.ortam, ...ekOrtam, DENEME: "0", PYTHONDONTWRITEBYTECODE: "1", LEMO_KAFES: "1", LEMO_KAFES_SURE_SN: String(ayar?.kafes_sure_sn ?? 900) },
      sinyal: birlesik, iptaldeGrubuKapat: true,
    });
    birlesik.throwIfAborted();
    const anahtar = ekOrtam?.CARTESIA_API_KEY;
    if (!anahtar) return sonuc;
    return { kod: sonuc.kod, out: sonuc.out.split(anahtar).join("***"), err: sonuc.err.split(anahtar).join("***") };
  } catch (hata) {
    if (sure.aborted && birlesik.reason === sure.reason) throw new AnimasyonAracHatasi(`${betik} zaman aşımına uğradı`);
    sinyal.throwIfAborted();
    throw new AnimasyonAracHatasi(`${betik} çalıştırılamadı`, ekOrtam?.CARTESIA_API_KEY ? undefined : { cause: hata });
  }
}

export function aracIletisi(metin: string) {
  return metin.replace(/[\s\p{Cc}\p{Cf}]+/gu, " ").trim().slice(0, 300);
}

export function aracCiktisi(betik: Betik | "build.sh" | "build.sh check" | "build.sh kare" | "build.sh proxy" | "build.sh zamanlama", sonuc: Awaited<ReturnType<Calistirici>>): string {
  if (sonuc.kod === 0) return sonuc.out;
  const neden = aracIletisi([sonuc.err, sonuc.out].join(" "));
  throw new AnimasyonAracHatasi(`${betik} çıkış ${sonuc.kod}${neden ? `: ${neden}` : ""}`);
}

/** Bölüm kökünden başlayarak her üst bileşen gerçek dizin olmalı. */
export function bolumAltDizini(ep: string, alt: string, olustur = false): boolean {
  let ust = ep;
  if (!fs.lstatSync(ust, { throwIfNoEntry: false })?.isDirectory()) return false;
  for (const parca of alt === "." ? [] : alt.split("/")) {
    ust = path.join(ust, parca);
    const st = fs.lstatSync(ust, { throwIfNoEntry: false });
    if (st === undefined && olustur) fs.mkdirSync(ust);
    else if (st === undefined) return false;
    else if (!st.isDirectory()) return false;
  }
  return true;
}

export function bolumBaytlari(ep: string, alt: string, enFazla = 1024 * 1024): Buffer | null {
  if (!bolumAltDizini(ep, path.dirname(alt))) return null;
  const sonuc = duzDosyaOku(path.join(ep, alt), fs.lstatSync, enFazla);
  return sonuc.tur === "dosya" && !sonuc.kesik ? sonuc.bytes : null;
}

export function bolumJsonOku(ep: string, alt: string): unknown {
  const baytlar = bolumBaytlari(ep, alt);
  if (baytlar === null) return null;
  try {
    return JSON.parse(baytlar.toString("utf8"));
  } catch {
    return null;
  }
}

export function bolumDosyasiYaz(ep: string, alt: string, icerik: string | Buffer): void {
  if (!bolumAltDizini(ep, path.dirname(alt), true)) throw new Reddedildi("bölüm dosya yolu reddedildi");
  const yol = path.join(ep, alt);
  const gecici = `${yol}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(gecici, icerik, { flag: "wx" });
    fs.renameSync(gecici, yol);
  } finally {
    fs.rmSync(gecici, { force: true });
  }
}

export function bolumJsonYaz(ep: string, alt: string, veri: unknown): void {
  bolumDosyasiYaz(ep, alt, JSON.stringify(veri) + "\n");
}

export async function geciciBolum<T>(is: (dizin: string) => Promise<T>, ust = os.tmpdir()): Promise<T> {
  const dizin = fs.mkdtempSync(path.join(ust, ".bid-bolum-"));
  try {
    return await is(dizin);
  } finally {
    fs.rmSync(dizin, { force: true, recursive: true });
  }
}

/** build.sh dört üst dizinden araç köküne ulaşır. textcheck.mjs giriş dosyasını kendi gerçek yoluyla karşılaştırır. */
export function geciciOnizlemeBolumu<T>(depo: string, is: (dizin: string) => Promise<T>, yapimOut?: string): Promise<T> {
  return geciciBolum(async (kok) => {
    const gercekKok = fs.realpathSync(kok);
    const ep = path.join(gercekKok, "kanallar", "onizleme", "bolumler", "onizleme");
    fs.mkdirSync(ep, { recursive: true });
    const betikler = ["bekci.py", "bindirme_kur.py", "katman.py", "factlint.py", "izgaracheck.py", "ortak.py", "motioncheck.py", "stil_oner.py", "stil_sec.py", "textcheck.mjs"];
    if (yapimOut !== undefined) {
      betikler.push("teslimcheck.py");
      // Tam yapım bütün kapılarını çalıştırır. Stüdyo gerçek karışımı tam yapımdan sonra çalıştırır.
      bolumDosyasiYaz(gercekKok, "animasyon/araclar/karistir.sh", "#!/bin/sh\nexit 0\n");
    }
    for (const betik of betikler) {
      const alt = `animasyon/araclar/${betik}`;
      const baytlar = bolumBaytlari(depo, alt);
      if (baytlar === null) throw new AnimasyonAracHatasi(`önizleme aracı okunamadı: ${betik}`);
      bolumDosyasiYaz(gercekKok, alt, baytlar);
    }
    for (const alt of ["animasyon/sablon", "montaj/font", "animasyon/profiller"]) {
      fs.cpSync(path.join(depo, alt), path.join(gercekKok, alt), { recursive: true });
    }
    fs.symlinkSync(path.join(depo, "animasyon/lemo-opuscar"), path.join(gercekKok, "animasyon/lemo-opuscar"));
    return is(ep);
  }, yapimOut);
}
