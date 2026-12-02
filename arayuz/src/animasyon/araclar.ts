import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { duzDosyaOku } from "../duz-dosya.js";
import { Reddedildi } from "../hatalar.js";
import type { Calistirici } from "../motor.js";

export type AracOrtami = {
  depo: string;
  calistirici: Calistirici;
  ortam: Record<string, string>;
};

const PYTHON = "animasyon/lemo-opuscar/.venv/bin/python";
type Betik = "yeni_bolum.py" | "factlint.py" | "stil_oner.py" | "stil_sec.py" | "tts_cartesia.py";

export class AnimasyonAracHatasi extends Error {}

export async function animasyonAraci(b: AracOrtami, betik: Betik, argv: string[], sinyal: AbortSignal) {
  const komut = path.join(b.depo, PYTHON);
  try {
    fs.accessSync(komut, fs.constants.X_OK);
    if (!fs.statSync(komut).isFile()) throw new Error("python dosyası yok");
  } catch {
    throw new AnimasyonAracHatasi(`animasyon Python çalıştırıcısı bulunamadı veya çalıştırılamıyor: ${PYTHON}`);
  }
  sinyal.throwIfAborted();
  const sure = AbortSignal.timeout(120_000);
  try {
    return await b.calistirici(komut, [path.join(b.depo, "animasyon/araclar", betik), ...argv], {
      cwd: b.depo, env: { ...b.ortam, PYTHONDONTWRITEBYTECODE: "1" }, sinyal: AbortSignal.any([sinyal, sure]),
    });
  } catch {
    sinyal.throwIfAborted();
    throw new AnimasyonAracHatasi(sure.aborted ? `${betik} zaman aşımına uğradı` : `${betik} çalıştırılamadı`);
  }
}

export function aracCiktisi(betik: Betik, sonuc: Awaited<ReturnType<Calistirici>>): string {
  if (sonuc.kod === 0) return sonuc.out;
  const neden = [sonuc.err, sonuc.out].join(" ").replace(/[\s\p{Cc}\p{Cf}]+/gu, " ").trim().slice(0, 300);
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

export async function geciciBolum<T>(is: (dizin: string) => Promise<T>): Promise<T> {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), "bid-bolum-"));
  try {
    return await is(dizin);
  } finally {
    fs.rmSync(dizin, { force: true, recursive: true });
  }
}
