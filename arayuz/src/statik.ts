// Derlenmiş istemcinin (arayuz/istemci/dist) salt okunur sunumu: yalnız index.html ve assets/ altındaki düz dosyalar.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { duzDosyaOku } from "./duz-dosya.js";
import { gercekYol } from "./yollar.js";

export const ISTEMCI_DIZINI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "istemci", "dist");

const DERLENMEMIS = "istemci derlenmemiş: önce derle — npm --prefix arayuz run istemci:derle";
const AD_DESENI = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/;
const TURLER: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

export function istemciDenetle(dizin: string): void {
  let st: fs.Stats | undefined;
  try {
    st = fs.lstatSync(path.join(dizin, "index.html"));
  } catch {
    st = undefined;
  }
  if (st === undefined || !st.isFile()) throw new Error(DERLENMEMIS);
}

const NOT_FOUND = (): Response => new Response("bulunamadı", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });

const DERLENMEMIS_SAYFA = `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><title>Arayüz</title></head>
<body><h1>İstemci derlenmemiş: önce derle</h1><p>npm --prefix arayuz run istemci:derle</p></body></html>
`;

export function statikYanit(dizin: string | undefined, goreli: "index.html" | `assets/${string}`): Response {
  const indeks = goreli === "index.html";
  let tur = "text/html; charset=utf-8";
  if (!indeks) {
    const ad = goreli.slice("assets/".length);
    const eslenen = TURLER[path.extname(ad)];
    if (!AD_DESENI.test(ad) || eslenen === undefined) return NOT_FOUND();
    tur = eslenen;
  }
  const yok = (): Response =>
    indeks ? new Response(DERLENMEMIS_SAYFA, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }) : NOT_FOUND();
  if (dizin === undefined) return yok();

  const yol = path.join(dizin, goreli);
  let ustGercek: string;
  try {
    const kokGercek = gercekYol(dizin);
    ustGercek = gercekYol(path.dirname(yol));
    const izinli = indeks ? kokGercek : path.join(kokGercek, "assets");
    if (ustGercek !== izinli) return NOT_FOUND();
  } catch {
    return NOT_FOUND();
  }
  const o = duzDosyaOku(yol);
  if (o.tur === "yok") return yok();
  if (o.tur === "baska") return NOT_FOUND();
  return new Response(new Uint8Array(o.bytes), { status: 200, headers: { "Content-Type": tur } });
}
