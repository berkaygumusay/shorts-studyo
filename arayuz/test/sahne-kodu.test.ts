import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sahneKoduDogrula, sahneKoduYaz } from "../src/animasyon/sahne-kodu.js";

const sablon = new URL("../../animasyon/sablon/src/", import.meta.url);
const kod = {
  sahne_js: fs.readFileSync(new URL("sahne.js", sablon), "utf8"),
  kapak_js: fs.readFileSync(new URL("kapak.js", sablon), "utf8"),
  notlar: [],
};

let kok: string;
let ep: string;
beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "bid-kod-")));
  ep = path.join(kok, "bolum");
  fs.mkdirSync(path.join(ep, "src"), { recursive: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(kok, { force: true, recursive: true });
});

it.each([
  "eval", "Function(", "new Function", "import(", "import './yazi.js';", "export { x } from './yazi.js';",
  "require(", "http://example.org", "https://example.org", "//example.org/a", "//localhost:8000/a", "//intranet",
  "WebAssembly", "Worker", "SharedWorker", "SharedArrayBuffer", "fetch(", "XMLHttpRequest",
  "WebSocket", "EventSource", "sendBeacon", "importScripts", "document.cookie", "localStorage",
  "indexedDB", "location", "window.open", "postMessage",
])("yorum ve dizgi içindeki yasak deseni reddeder: %s", (desen) => {
  expect(() => sahneKoduDogrula({ ...kod, sahne_js: kod.sahne_js + "\n/* " + desen + " */" })).toThrow(/sahne\.js/);
  expect(() => sahneKoduDogrula({ ...kod, kapak_js: kod.kapak_js + "\nconst p = " + JSON.stringify(desen) + ";" })).toThrow(/kapak\.js/);
});

it("başlıksız kapak imzasını kabul eder, eski imzayı ve içe aktarımı reddeder", () => {
  const kapak_js = "export function drawCover(g, { profile, palette, style }) {}";
  expect(() => sahneKoduDogrula({ ...kod, kapak_js })).not.toThrow();
  expect(() => sahneKoduDogrula({ ...kod, kapak_js: "export function drawCover(g, title, profile) {}" })).toThrow(/drawCover/);
  expect(() => sahneKoduDogrula({ ...kod, kapak_js: "import { sigdir } from './metin.js';\n" + kapak_js })).toThrow(/import/);
  expect(() => sahneKoduDogrula({ ...kod, kapak_js: kapak_js + "\nimport\n'./metin.js';" })).toThrow(/import/);
});

it("200 KiB sınırını UTF-8 baytlarıyla uygular", () => {
  const kalan = 200 * 1024 - Buffer.byteLength(kod.sahne_js) - 4;
  const sinirda = kod.sahne_js + "/*" + "ğ".repeat(Math.floor(kalan / 2)) + " ".repeat(kalan % 2) + "*/";
  expect(() => sahneKoduDogrula({ ...kod, sahne_js: sinirda })).not.toThrow();
  expect(() => sahneKoduDogrula({ ...kod, sahne_js: sinirda + "ğ" })).toThrow(/200/);
});

it("eksik dışa aktarımları ve yorumdaki sahte dışa aktarımı reddeder", () => {
  expect(() => sahneKoduDogrula({ ...kod, sahne_js: kod.sahne_js.replace("export function", "function") })).toThrow(/drawScene/);
  expect(() => sahneKoduDogrula({ ...kod, kapak_js: "/* export function drawCover() {} */" })).toThrow(/drawCover/);
});

it("işareti kodlardan önce atomik yazar ve yalnız iki kod dosyasını değiştirir", () => {
  const plan = path.join(ep, "src/plan.mjs");
  const metin = path.join(ep, "src/metin.js");
  fs.writeFileSync(plan, "plan");
  fs.writeFileSync(metin, "metin");
  const isaret = path.join(ep, ".ajan-kodu");
  const ozetler = Object.fromEntries(["sahne", "kapak"].map((ad) => [
    `${ad}.js`, createHash("sha256").update(ad === "sahne" ? kod.sahne_js : kod.kapak_js).digest("hex"),
  ]));
  const rename = fs.renameSync;
  const siralama = vi.spyOn(fs, "renameSync").mockImplementation((kaynak, hedef) => {
    expect(path.dirname(String(kaynak))).toBe(path.dirname(String(hedef)));
    if (hedef !== isaret) {
      expect(JSON.parse(fs.readFileSync(isaret, "utf8"))).toMatchObject({ zaman: expect.any(String), sha256: ozetler });
    }
    rename(kaynak, hedef);
  });
  sahneKoduYaz(ep, kod);
  expect(siralama.mock.calls.map(([, hedef]) => path.basename(String(hedef)))).toEqual([".ajan-kodu", "sahne.js", "kapak.js"]);
  expect(fs.readdirSync(path.join(ep, "src")).sort()).toEqual(["kapak.js", "metin.js", "plan.mjs", "sahne.js"]);
  expect(fs.readFileSync(plan, "utf8")).toBe("plan");
  expect(fs.readFileSync(metin, "utf8")).toBe("metin");
  expect(fs.readFileSync(path.join(ep, "src/sahne.js"), "utf8")).toBe(kod.sahne_js);
  expect(fs.readFileSync(path.join(ep, "src/kapak.js"), "utf8")).toBe(kod.kapak_js);
});

it.each(["../plan.mjs", "plan.mjs", "metin.js"])("fazladan çıktı yolu yazılamaz: %s", (ad) => {
  expect(() => sahneKoduYaz(ep, { ...kod, [ad]: "değişti" })).toThrow();
  expect(fs.readdirSync(ep)).toEqual(["src"]);
  expect(fs.readdirSync(path.join(ep, "src"))).toEqual([]);
});

it.each(["src", "src/kapak.js", ".ajan-kodu"])("bağ olan yolu reddeder: %s", (hedef) => {
  const dis = path.join(kok, "dis");
  if (hedef === "src") {
    fs.rmdirSync(path.join(ep, "src"));
    fs.mkdirSync(dis);
  } else {
    fs.writeFileSync(dis, "korunmalı");
  }
  fs.symlinkSync(dis, path.join(ep, hedef));
  expect(() => sahneKoduYaz(ep, kod)).toThrow(/yol/);
  expect(fs.lstatSync(path.join(ep, hedef)).isSymbolicLink()).toBe(true);
  if (hedef === "src") expect(fs.readdirSync(dis)).toEqual([]);
  else expect(fs.readFileSync(dis, "utf8")).toBe("korunmalı");
  expect(fs.existsSync(path.join(ep, "src/sahne.js"))).toBe(false);
});

it("kod taşıması kesilirse işareti saklar ve tekrar yazılabilir", () => {
  const gercek = fs.renameSync;
  const rename = vi.spyOn(fs, "renameSync");
  rename.mockImplementation((kaynak, hedef) => {
    if (String(hedef).endsWith("kapak.js")) throw new Error("kod taşınamadı");
    gercek(kaynak, hedef);
  });
  expect(() => sahneKoduYaz(ep, kod)).toThrow("kod taşınamadı");
  expect(fs.existsSync(path.join(ep, ".ajan-kodu"))).toBe(true);
  rename.mockRestore();
  sahneKoduYaz(ep, kod);
  expect(fs.readdirSync(path.join(ep, "src")).sort()).toEqual(["kapak.js", "sahne.js"]);
});
