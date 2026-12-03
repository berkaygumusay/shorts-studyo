import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { initSync, parse } from "es-module-lexer";
import { z } from "zod";
import { Reddedildi } from "../hatalar.js";
import { gercekYol } from "../yollar.js";
import { bolumAltDizini, bolumDosyasiYaz, bolumJsonYaz } from "./araclar.js";

export const SahneCiktisi = z.strictObject({
  sahne_js: z.string(),
  kapak_js: z.string(),
  notlar: z.array(z.string()),
});

const DOSYALAR = [
  { alan: "sahne_js", ad: "sahne.js", disAktarim: "drawScene" },
  { alan: "kapak_js", ad: "kapak.js", disAktarim: "drawCover" },
] as const;
const KAPAK_PARAMETRELERI = /^\s*\(\s*[\w$]+\s*,\s*\{\s*profile\s*,\s*palette\s*,\s*style\s*,?\s*\}\s*,?\s*\)/u;
const YASAKLAR = [
  "eval", "Function(", "new Function", "import(", "require(", "http://", "https://",
  "WebAssembly", "Worker", "SharedWorker", "SharedArrayBuffer", "fetch(", "XMLHttpRequest",
  "WebSocket", "EventSource", "sendBeacon", "importScripts", "document.cookie", "localStorage",
  "indexedDB", "location", "window.open", "postMessage",
];
const SEMASIZ_URL = /\/\/(?:[\p{L}\p{N}_-]|\[[\da-fA-F:.]+\])/u;
const IMPORT_EXPORT = /\bimport(?:\s|\()|\bexport\s*(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?)\s*from\b/u;

export class SahneKoduHatasi extends Error {}

export function sahneKoduDogrula(girdi: unknown) {
  const cikti = SahneCiktisi.parse(girdi);
  initSync();
  for (const { alan, ad, disAktarim } of DOSYALAR) {
    const kod = cikti[alan];
    if (Buffer.byteLength(kod) > 200 * 1024) throw new SahneKoduHatasi(`${ad}: 200 KB sınırı aşıldı`);
    const yasak = YASAKLAR.find((desen) => kod.includes(desen)) ??
      (/\bFunction\b/u.test(kod) ? "Function" : undefined) ??
      (SEMASIZ_URL.test(kod) ? "// URL" : undefined) ??
      IMPORT_EXPORT.exec(kod)?.[0];
    if (yasak !== undefined) throw new SahneKoduHatasi(`${ad}: yasak desen ${yasak.slice(0, 60).trim()}`);

    // Modül bildirilerini metinden çözümle. Bölüm kodu burada çalıştırılmaz.
    let bildirimler: ReturnType<typeof parse>;
    try {
      bildirimler = parse(kod, ad);
    } catch {
      throw new SahneKoduHatasi(`${ad}: modül bildirimleri okunamadı`);
    }
    const [icAktarimlar, disAktarimlar] = bildirimler;
    if (icAktarimlar.length) throw new SahneKoduHatasi(`${ad}: izin dışı import veya yeniden dışa aktarım`);
    const bildirim = disAktarimlar.find(({ n }) => n === disAktarim);
    if (!bildirim) throw new SahneKoduHatasi(`${ad}: ${disAktarim} dışa aktarılmalı`);
    if (disAktarim === "drawCover" && !KAPAK_PARAMETRELERI.test(kod.slice(bildirim.e))) {
      throw new SahneKoduHatasi(`${ad}: drawCover(g, { profile, palette, style }) imzası gerekli`);
    }
  }
  return cikti;
}

export function sahneKoduYaz(ep: string, girdi: unknown): void {
  const cikti = sahneKoduDogrula(girdi);
  const kok = gercekYol(ep);
  if (!bolumAltDizini(ep, "src") || gercekYol(path.join(ep, "src")) !== path.join(kok, "src")) {
    throw new Reddedildi("sahne kodu için src yolu reddedildi");
  }
  for (const alt of [".ajan-kodu", ...DOSYALAR.map(({ ad }) => `src/${ad}`)]) {
    const yol = path.join(ep, alt);
    const st = fs.lstatSync(yol, { throwIfNoEntry: false });
    if ((st !== undefined && (!st.isFile() || st.nlink !== 1)) || gercekYol(yol) !== path.join(kok, alt)) {
      throw new Reddedildi(`sahne kodu dosya yolu reddedildi: ${alt}`);
    }
  }
  bolumJsonYaz(ep, ".ajan-kodu", {
    zaman: new Date().toISOString(),
    sha256: Object.fromEntries(DOSYALAR.map(({ alan, ad }) => [ad, createHash("sha256").update(cikti[alan]).digest("hex")])),
  });
  for (const { alan, ad } of DOSYALAR) bolumDosyasiYaz(ep, `src/${ad}`, cikti[alan]);
}
