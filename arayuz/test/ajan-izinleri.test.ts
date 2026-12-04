import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AjanAsamasi } from "../src/ajan.js";
import { ajanOlayIletisi, aracKarari, ASAMA_ARACLARI, okunurYollar, RET_NEDENI, TUM_ARACLAR, webAdresiIzinli, type IzinBaglami } from "../src/ajan-izinleri.js";
import { ataylaGercekYol } from "../src/kum-havuzu.js";

let kok: string;
let is: string;
let c: string;
let ev: string;

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "izin-")));
  is = path.join(kok, "is");
  c = path.join(kok, "c");
  ev = path.join(kok, "ev");
  for (const d of ["is/dokum", "is/kare", "is/taslak", "is/zaman", "is/kontrol", "is/kaynak", "c", "ev/claude/projects"]) fs.mkdirSync(path.join(kok, d), { recursive: true });
  fs.writeFileSync(path.join(is, "is.json"), "{}");
  fs.writeFileSync(path.join(is, "kaynak", "A.mp4"), "x");
  fs.symlinkSync("/private/etc", path.join(is, "dokum", "bag"));
});
afterEach(() => fs.rmSync(kok, { recursive: true, force: true }));

function baglam(asama: AjanAsamasi, kontrolDahil = false): IzinBaglami {
  return { araclar: ASAMA_ARACLARI[asama], okunur: okunurYollar(asama, is, { kontrolDahil }).map(ataylaGercekYol), cwd: ataylaGercekYol(c) };
}
const ret = { izin: false, neden: RET_NEDENI };
const izin = { izin: true };

describe("ajan izinleri", () => {
  it("okunur_tablosu", () => {
    const j = (...p: string[]) => path.join(is, ...p);
    const metin = [j("is.json"), j("kaynaklar.json"), j("dokum"), j("kare")];
    const kurgu = [...metin, j("taslak"), j("zaman", "anlatim.json")];
    expect(okunurYollar("tur", is, { kontrolDahil: true })).toEqual([]);
    expect(okunurYollar("konu", is, { kontrolDahil: false })).toEqual([]);
    expect(okunurYollar("yayin_oner", is, { kontrolDahil: true })).toEqual([]);
    expect(okunurYollar("metin", null, { kontrolDahil: false })).toEqual([]);
    for (const a of ["metin", "metin_duzelt", "metin_denetle"] as const) expect(okunurYollar(a, is, { kontrolDahil: true })).toEqual(metin);
    expect(okunurYollar("kurgu", is, { kontrolDahil: true })).toEqual(kurgu);
    expect(okunurYollar("kurgu_duzelt", is, { kontrolDahil: false })).toEqual(kurgu);
    expect(okunurYollar("kurgu_duzelt", is, { kontrolDahil: true })).toEqual([...kurgu, j("kontrol")]);
    expect(okunurYollar("kurgu_bak", is, { kontrolDahil: false })).toEqual([...kurgu, j("kontrol")]);
  });

  it("araclar_tablosu", () => {
    const oku = ["Read", "Glob", "Grep"];
    const web = ["WebSearch", "WebFetch"];
    expect(ASAMA_ARACLARI).toEqual({
      tur: web, konu: web, metin: [...oku, ...web], metin_duzelt: [...oku, ...web], metin_denetle: [...oku, ...web],
      kurgu: oku, kurgu_duzelt: oku, kurgu_bak: oku, yayin_oner: [],
      bid_oner: web, bid_arastirma: web, bid_seri: [], bid_stil: [], bid_sahne: [], bid_metin: [],
      pa_arastirma: web, pa_stil: [], pa_metin: [], pa_sahne: [], pa_dogrula: web, pa_yayin: [],
    });
    expect(TUM_ARACLAR).toContain("Bash");
    for (const l of Object.values(ASAMA_ARACLARI)) for (const y of ["Bash", "Task", "Agent", "NotebookEdit", "Write", "Edit", "MultiEdit"]) expect(l).not.toContain(y);
  });

  it("BID web izni salt okunur, seri araçsızdır", async () => {
    const coz = async () => [{ address: "8.8.8.8", family: 4 }];
    for (const asama of ["bid_oner", "bid_arastirma", "bid_seri"] as const) {
      const b = baglam(asama);
      expect(b.okunur).toEqual([]);
      expect(aracKarari(b, "Read", { file_path: "x.txt" })).toEqual(ret);
      expect(aracKarari(b, "Write", { file_path: "x.txt" })).toEqual(ret);
      expect(aracKarari(b, "WebSearch", { query: "x" })).toEqual(asama === "bid_seri" ? ret : izin);
      expect(await aracKarari(b, "WebFetch", { url: "https://example.com" }, coz)).toEqual(asama === "bid_seri" ? ret : izin);
      for (const url of ["http://example.com", "https://127.0.0.1", "https://10.0.0.1"]) {
        expect(await aracKarari(b, "WebFetch", { url }, coz)).toEqual(ret);
      }
    }
  });

  it("PA araştırma ve doğrulama yalnız salt okunur web kullanır", async () => {
    const dns = vi.fn(async () => [{ address: "8.8.8.8", family: 4 }]);
    for (const asama of ["pa_arastirma", "pa_stil", "pa_metin", "pa_dogrula", "pa_sahne", "pa_yayin"] as const) {
      const b = baglam(asama, true);
      const web = asama === "pa_arastirma" || asama === "pa_dogrula" ? izin : ret;
      expect(b.okunur).toEqual([]);
      for (const arac of ["Read", "Glob", "Grep", "Bash", "Write", "Edit", "Agent"]) {
        expect(aracKarari(b, arac, { file_path: "x" })).toEqual(ret);
      }
      expect(aracKarari(b, "WebSearch", { query: "şarkı" })).toEqual(web);
      expect(await aracKarari(b, "WebFetch", { url: "https://example.com" }, dns)).toEqual(web);
      expect(await aracKarari(b, "WebFetch", { url: "https://example.com" },
        async () => [{ address: "127.0.0.1", family: 4 }])).toEqual(ret);
    }
    expect(dns).toHaveBeenCalledTimes(2);
  });

  it("read_izinli_ve_ret", () => {
    const b = baglam("metin");
    const r = (f: unknown) => aracKarari(b, "Read", { file_path: f });
    expect(r(path.join(is, "is.json"))).toEqual(izin);
    expect(r(path.join(is, "kaynak", "A.mp4"))).toEqual(ret);
    expect(r("/etc/passwd")).toEqual(ret);
    expect(r(path.join(is, "dokum", "..", "..", "x"))).toEqual(ret);
    expect(r(path.join(is, "dokum", "yok", "olmayan.txt"))).toEqual(izin);
    expect(r("x.txt")).toEqual(izin);
    expect(r("")).toEqual(ret);
  });

  it("bosluk_ve_tilde_ret", () => {
    const b = baglam("metin");
    const r = (f: string) => aracKarari(b, "Read", { file_path: f });
    expect(r(" /etc/passwd")).toEqual(ret);
    expect(r("~/claude/projects/x.jsonl")).toEqual(ret);
    expect(r("~")).toEqual(ret);
    expect(r("\t" + path.join(is, "is.json"))).toEqual(ret);
    expect(r(path.join(is, "is.json") + " ")).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a", path: " " + is })).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a", path: "~/" })).toEqual(ret);
    expect(aracKarari(b, "Glob", { pattern: "*", path: " /Users" })).toEqual(ret);
    expect(aracKarari(b, "Glob", { pattern: "*", path: "~" })).toEqual(ret);
    expect(aracKarari(b, "Glob", { pattern: " /etc/*" })).toEqual(ret);
    expect(aracKarari(b, "Glob", { pattern: "~/**" })).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a", glob: " /etc/*" })).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a", glob: "~/**" })).toEqual(ret);
  });

  it("bag_disari_ret", () => {
    expect(aracKarari(baglam("metin"), "Read", { file_path: path.join(is, "dokum", "bag", "hosts") })).toEqual(ret);
  });

  it("glob_mutlak_desen_ret", () => {
    const b = baglam("metin");
    expect(aracKarari(b, "Glob", { pattern: "/Users/**/*" })).toEqual(ret);
    expect(aracKarari(b, "Glob", { pattern: "../**" })).toEqual(ret);
    expect(aracKarari(b, "Glob", { pattern: "*.txt" })).toEqual(izin);
    expect(aracKarari(b, "Glob", { pattern: "*.txt", path: path.join(is, "dokum") })).toEqual(izin);
  });

  it("suslu_parantez_alternatifi_ret", () => {
    const b = baglam("metin");
    const dokum = path.join(is, "dokum");
    for (const d of ["{..,x}/*", "{../..,x}/*", "{/etc,x}/*", "{x,/etc}/*", "{a,b/../c}", "x/{ ..,y}", "{~,x}/*"]) {
      expect(aracKarari(b, "Glob", { pattern: d }), d).toEqual(ret);
      expect(aracKarari(b, "Grep", { pattern: "a", path: dokum, glob: d }), d).toEqual(ret);
    }
    expect(aracKarari(b, "Glob", { pattern: "*.{txt,json}" })).toEqual(izin);
    expect(aracKarari(b, "Grep", { pattern: "a", path: dokum, glob: "*.{txt,md}" })).toEqual(izin);
  });

  it("structured_output_izinli: tam ad, her aşamada; önek/regex yok", () => {
    for (const a of Object.keys(ASAMA_ARACLARI) as AjanAsamasi[]) {
      expect(aracKarari(baglam(a), "StructuredOutput", { x: 1 }), a).toEqual(izin);
    }
    const b = baglam("kurgu");
    for (const ad of ["StructuredOutputX", "structuredoutput", "XStructuredOutput", "Structured", ""]) expect(aracKarari(b, ad, { x: 1 }), ad).toEqual(ret);
    expect(TUM_ARACLAR).not.toContain("StructuredOutput");
    expect(TUM_ARACLAR).not.toContain("DeferredToolPlaceholder");
  });

  it("ajanOlayIletisi: yalnız sabit satırlar ve bilinen araç adı geçer", () => {
    expect(ajanOlayIletisi("ajan izin dışı bir yolu denedi")).toBe("ajan izin dışı bir yolu denedi");
    expect(ajanOlayIletisi("ajan aracı: Read")).toBe("ajan aracı: Read");
    expect(ajanOlayIletisi("ajan aracı: StructuredOutput")).toBe("ajan aracı: StructuredOutput");
    expect(ajanOlayIletisi("ajan aracı: ?")).toBe("ajan aracı: ?");
    for (const m of ["GIZLI", "ajan aracı: GIZLI", "sahte ajan çalıştı: metin", 5, undefined]) expect(ajanOlayIletisi(m)).toBe("ajan çalışıyor");
  });

  it("grep_glob_alani_ust_dizin_ret", () => {
    const b = baglam("metin");
    const dokum = path.join(is, "dokum");
    expect(aracKarari(b, "Grep", { pattern: "a", path: dokum, glob: "../../**" })).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a", path: dokum, glob: "/etc/*" })).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a" })).toEqual(izin);
  });

  it("is_dizini_kok_degil", () => {
    const b = baglam("metin");
    expect(aracKarari(b, "Grep", { pattern: "a", path: is })).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a", path: path.join(is, "dokum") })).toEqual(izin);
    expect(aracKarari(b, "Glob", { pattern: "*", path: is })).toEqual(ret);
  });

  it("yazma_hep_ret", () => {
    for (const a of ["kurgu", "kurgu_duzelt", "metin"] as const) {
      const b = baglam(a);
      expect(aracKarari(b, "Write", { file_path: path.join(is, "taslak", "kurgu.json"), content: "x" })).toEqual(ret);
      expect(aracKarari(b, "Edit", { file_path: path.join(is, "taslak", "paket.json") })).toEqual(ret);
      expect(aracKarari(b, "Write", { file_path: path.join(c, "x.txt"), content: "x" })).toEqual(ret);
      expect(aracKarari(b, "Bash", { command: "ls" })).toEqual(ret);
    }
  });

  it("yapilandirma_dizini_ret", () => {
    expect(aracKarari(baglam("kurgu"), "Read", { file_path: path.join(ev, "claude", "projects", "x.jsonl") })).toEqual(ret);
  });

  it("web_adresleri", async () => {
    const coz = vi.fn(async () => [{ address: "8.8.8.8", family: 4 }, { address: "2606:4700::1111", family: 6 }]);
    expect(await webAdresiIzinli("https://example.com/a", coz)).toBe(true);
    expect(coz).toHaveBeenCalledWith("example.com", { all: true });
    coz.mockClear();
    for (const u of [
      "http://example.com", "https://localhost", "https://127.0.0.1", "https://[::1]/", "https://2130706433/", "https://0x7f000001/",
      "https://foo.local/", "https://a.localhost/", "https://x.internal/", "https://localhost./", "file:///etc/passwd", "bozuk", "https://u:p@example.com/",
    ]) expect(await webAdresiIzinli(u, coz), u).toBe(false);
    expect(await aracKarari(baglam("tur"), "WebFetch", { url: "https://127.0.0.1" }, coz)).toEqual(ret);
    expect(aracKarari(baglam("tur"), "WebSearch", { query: "x" })).toEqual(izin);
    expect(await aracKarari(baglam("kurgu"), "WebFetch", { url: "https://example.com" }, coz)).toEqual(ret);
    expect(coz).not.toHaveBeenCalled();
    expect(await aracKarari(baglam("tur"), "WebFetch", { url: "https://example.com" }, coz)).toEqual(izin);
  });

  it.each([
    ["127.0.0.2", 4], ["10.0.0.1", 4], ["172.31.0.1", 4], ["192.168.0.1", 4], ["169.254.0.1", 4],
    ["100.64.0.1", 4], ["100.127.255.255", 4], ["224.0.0.1", 4], ["0.0.0.0", 4],
    ["::1", 6], ["fc00::1", 6], ["fd00::1", 6], ["fe80::1%en0", 6], ["ff02::1", 6], ["::", 6],
    ["::ffff:8.8.8.8", 6], ["0:0:0:0:0:ffff:808:808", 6],
  ])("genel DNS yanıtına karışan %s adresini reddeder", async (address, family) => {
    const coz = async () => [{ address: "8.8.8.8", family: 4 }, { address, family }];
    for (const [asama, araclar] of Object.entries(ASAMA_ARACLARI)) {
      if (araclar.includes("WebFetch")) {
        expect(await aracKarari(baglam(asama as AjanAsamasi), "WebFetch", { url: "https://example.com" }, coz), asama).toEqual(ret);
      }
    }
  });

  it("DNS hatası, boş yanıt ve iki saniyelik zaman aşımında reddeder", async () => {
    const adres = "https://example.com";
    expect(await webAdresiIzinli(adres, async () => { throw new Error("ENOTFOUND"); })).toBe(false);
    expect(await webAdresiIzinli(adres, async () => [])).toBe(false);
    vi.useFakeTimers();
    try {
      const sonuc = webAdresiIzinli(adres, () => new Promise(() => {}));
      const tamam = vi.fn();
      void Promise.resolve(sonuc).then(tamam);
      await vi.advanceTimersByTimeAsync(1999);
      expect(tamam).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(await sonuc).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("bilinmeyen_girdi", () => {
    const b = baglam("metin");
    for (const g of [null, 5, undefined, {}, { file_path: 3 }]) expect(aracKarari(b, "Read", g)).toEqual(ret);
    expect(aracKarari(b, "Glob", null)).toEqual(ret);
    expect(aracKarari(b, "Grep", { pattern: "a", path: 7 })).toEqual(ret);
  });
});
