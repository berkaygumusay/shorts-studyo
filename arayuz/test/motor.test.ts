import * as surecler from "node:child_process";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Kokler } from "../src/yollar.js";
import { motorOrtami } from "../src/yollar.js";
import { KILIT_ILETISI } from "../src/butunluk.js";
import { GecersizGirdi, Kilitli, MotorHatasi } from "../src/hatalar.js";
import type { Oyun } from "../src/tipler.js";
import { araSil, gercekCalistirici, kaynaklariSil, Motor, MUTLAK_SINIRLAR_MS, SURE_SINIRLARI_MS, VARSAYILAN_SURE_MS, type Calistirici, type SurecKaydi, type Zamanci } from "../src/motor.js";
import { dosyaIcerigiBekle, kosulBekle } from "./yardimci/bekle.js";

vi.mock("node:child_process", { spy: true });

type Cagri = { komut: string; arg: string[]; cwd: string; env: Record<string, string> };
type Sonuc = { kod: number; out: string; err: string };

let k: Kokler;
let cagrilar: Cagri[];
let sonuclar: Sonuc[];
let islem: ((c: Cagri) => void) | null;

const sahte: Calistirici = async (komut, arg, s) => {
  const c = { komut, arg, cwd: s.cwd, env: s.env };
  cagrilar.push(c);
  islem?.(c);
  return sonuclar.shift() ?? { kod: 0, out: "", err: "" };
};

const oyun: Oyun = { ad: "Bigfoot Game", kisa_ad: "bigfoot", takma_adlar: ["bf", "sasquatch"], yayinci: "Acme" };

beforeEach(() => {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "motor-")));
  k = {
    depo: path.join(t, "depo"),
    isler: path.join(t, "isler"),
    kuyruk: path.join(t, "kuyruk"),
    inceleme: path.join(t, "inceleme"),
    kesif: path.join(t, "kesif"),
    islenen: path.join(t, "islenen.jsonl"),
  };
  for (const d of [k.depo, k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(d, { recursive: true });
  cagrilar = [];
  sonuclar = [];
  islem = null;
});

function motor(env: Record<string, string | undefined> = { HOME: "/h" }, satir?: ConstructorParameters<typeof Motor>[3]) {
  return new Motor(k, sahte, env, satir);
}

it("motor her çağrıda kilidi okur ve kilitliyken komutları, zamanlayıcıları ve rapor taşımayı engeller", async () => {
  let kilitli = false;
  let zamanlayiciSayisi = 0;
  const m = new Motor(k, sahte, {}, undefined, {
    kilitli: () => kilitli,
    zamanci: () => {
      zamanlayiciSayisi++;
      return () => {};
    },
  });
  await m.sik("is1");
  expect(cagrilar.map((c) => c.arg)).toEqual([["sik", "is1"]]);
  expect(zamanlayiciSayisi).toBe(2);
  cagrilar.length = 0;
  zamanlayiciSayisi = 0;
  kilitli = true;

  const dizin = path.join(k.isler, "is1");
  fs.mkdirSync(dizin);
  const rapor = path.join(dizin, "KONTROL.md");
  fs.writeFileSync(rapor, "eski rapor");
  const parca = "m-abcdefghij";
  const komutlar = {
    kimlik: () => m.kimlik("Bigfoot"),
    tara: () => m.tara(oyun, "gizem"),
    dogrula: () => m.dogrula(oyun, path.join(k.kuyruk, "tarama.jsonl"), {}),
    onayla: () => m.onayla("bigfoot--konu"),
    topla: () => m.topla("is1", "bigfoot--konu"),
    seslendir: () => m.seslendir("is1"),
    sik: () => m.sik("is1"),
    zaman: () => m.zaman("is1"),
    muzikGecici: () => m.muzikGecici("is1"),
    muzikListe: () => m.muzikListe(),
    muzikAl: () => m.muzikAl({ dosya: "parca.wav", ad: "Parça", sanatci: "Sanatçı", lisans: { tur: "CC0", kaynak: "arşiv", not: "" } }),
    muzikSil: () => m.muzikSil(parca),
    muzikSec: () => m.muzikSec("is1", parca),
    kur: () => m.kur("is1"),
    taslak: () => m.taslak("is1"),
    kontrol: () => m.kontrol("is1"),
    paket: () => m.paket("is1"),
  };
  for (const [ad, komut] of Object.entries(komutlar)) {
    await expect.soft(komut(), ad).rejects.toBeInstanceOf(Kilitli);
  }
  await expect(m.sik("is1")).rejects.toThrow(KILIT_ILETISI);
  expect(cagrilar).toHaveLength(0);
  expect(zamanlayiciSayisi).toBe(0);
  expect(fs.readFileSync(rapor, "utf8")).toBe("eski rapor");
  expect(fs.existsSync(path.join(dizin, "KONTROL.onceki.md"))).toBe(false);
});

describe("Motor argv ve ortam", () => {
  it("kimlik: konu yoksa bayraksız, varsa --konu; stdout JSON", async () => {
    sonuclar.push({ kod: 0, out: '{"oyun_slug":"bigfoot","varsayilan":false,"kuyruk_dizini":"/x"}\n', err: "" });
    const r = await motor().kimlik("Bigfoot");
    expect(r.oyun_slug).toBe("bigfoot");
    expect(cagrilar[0]!.komut).toBe(path.join(k.depo, "motor.sh"));
    expect(cagrilar[0]!.arg).toEqual(["kimlik", "--oyun=Bigfoot"]);
    expect(cagrilar[0]!.cwd).toBe(k.depo);
    sonuclar.push({ kod: 0, out: '{"oyun_slug":"b","varsayilan":true,"kuyruk_dizini":"/x","aday":"b--konu"}', err: "" });
    const r2 = await motor().kimlik("Bigfoot", "Konu X");
    expect(r2.aday).toBe("b--konu");
    expect(cagrilar[1]!.arg).toEqual(["kimlik", "--oyun=Bigfoot", "--konu=Konu X"]);
    sonuclar.push({ kod: 0, out: '{"oyun_slug":"b","varsayilan":true,"kuyruk_dizini":"/x"}', err: "" });
    await motor().kimlik("Bigfoot", "-50% secret");
    expect(cagrilar[2]!.arg).toEqual(["kimlik", "--oyun=Bigfoot", "--konu=-50% secret"]);
  });

  it("tara: argv, yayinci null iken bayrak yok, son '-> ' satırı", async () => {
    sonuclar.push({ kod: 0, out: "| a |\n\n-> /q/tarama-1.jsonl\n", err: "" });
    const yol = await motor().tara(oyun, "gizli");
    expect(yol).toBe("/q/tarama-1.jsonl");
    expect(cagrilar[0]!.arg).toEqual([
      "tara", "--oyun=Bigfoot Game", "--kisa-ad=bigfoot",
      "--takma=bf", "--takma=sasquatch", "--yayinci=Acme", "--tur=gizli",
    ]);
    sonuclar.push({ kod: 0, out: "-> /a\n-> /b\n", err: "" });
    await motor().tara({ ...oyun, yayinci: null, takma_adlar: [] }, "t");
    expect(cagrilar[1]!.arg).toEqual(["tara", "--oyun=Bigfoot Game", "--kisa-ad=bigfoot", "--tur=t"]);
  });

  it("tara: '-> ' satırı yoksa MotorHatasi", async () => {
    sonuclar.push({ kod: 0, out: "tablo\n", err: "" });
    await expect(motor().tara(oyun, "t")).rejects.toBeInstanceOf(MotorHatasi);
  });

  it("tara: sıfırdan farklı çıkış MotorHatasi (kod ve son satırlar)", async () => {
    sonuclar.push({ kod: 2, out: "", err: Array.from({ length: 30 }, (_, i) => `s${i}`).join("\n") });
    const e = await motor().tara(oyun, "t").catch((x) => x);
    expect(e).toBeInstanceOf(MotorHatasi);
    expect(e.kod).toBe(2);
    expect(e.sonSatirlar).toHaveLength(20);
    expect(e.sonSatirlar.at(-1)).toBe("s29");
  });

  it("onayla/topla/sik/zaman/muzikGecici/kur argv'leri", async () => {
    const m = motor();
    await m.onayla("bigfoot--konu-x");
    await m.topla("is1", "bigfoot--konu-x");
    await m.sik("is1");
    await m.zaman("is1");
    await m.muzikGecici("is1");
    await m.kur("is1");
    expect(cagrilar.map((c) => c.arg)).toEqual([
      ["onayla", "bigfoot--konu-x"],
      ["topla", "is1", "bigfoot--konu-x"],
      ["sik", "is1"],
      ["zaman", "is1"],
      ["muzik-gecici", "is1"],
      ["kur", "is1"],
    ]);
  });

  it("ortam: yalnız motorOrtami anahtarları; CARTESIA_API_KEY yalnız seslendir'de", async () => {
    const env = { HOME: "/h", CARTESIA_API_KEY: "gizli-anahtar", STUDYO_SIR_FD: "4", BASKA: "x" };
    const m = motor(env);
    await m.sik("is1");
    sonuclar.push({ kod: 75, out: "", err: "" });
    await m.seslendir("is1");
    expect(cagrilar[0]!.env).toEqual(motorOrtami(k, env));
    expect(cagrilar[0]!.env.CARTESIA_API_KEY).toBeUndefined();
    expect(cagrilar[0]!.env.BASKA).toBeUndefined();
    expect(cagrilar[0]!.env.STUDYO_SIR_FD).toBeUndefined();
    expect(cagrilar[1]!.arg).toEqual(["seslendir", "is1"]);
    expect(cagrilar[1]!.env).toEqual({ ...motorOrtami(k, env), STUDYO_CARTESIA_ONBELLEK: "1" });
    expect(cagrilar[2]!.env).toEqual({ ...motorOrtami(k, env), CARTESIA_API_KEY: "gizli-anahtar" });
    await motor({ HOME: "/h" }).seslendir("is1");
    expect(cagrilar[3]!.env.CARTESIA_API_KEY).toBeUndefined();
  });

  it("geçersiz iş adı / aday kimliği süreç başlatmadan GecersizGirdi", async () => {
    const m = motor();
    for (const f of [
      () => m.sik("../x"), () => m.zaman("A"), () => m.kur(""), () => m.kontrol("a/b"),
      () => m.paket("-x"), () => m.seslendir("x y"), () => m.muzikGecici("Ü"),
      () => m.topla("..", "ok"), () => m.topla("ok", "Büyük"), () => m.onayla("a;b"), () => m.onayla("--a"),
    ]) {
      await expect(f()).rejects.toBeInstanceOf(GecersizGirdi);
    }
    expect(cagrilar).toHaveLength(0);
  });

  it("maske: satir callback'i ve sonSatirlar sırları maskeler", async () => {
    const gelen: [string | null, string, string][] = [];
    const gizli = "sk-" + "a".repeat(24);
    const sarilmis: Calistirici = async (_komut, _arg, s) => {
      s.satir?.("out", `anahtar ${gizli} ve Bearer abc.def`);
      return { kod: 3, out: "", err: `hata Bearer tok123\n${gizli}` };
    };
    const m2 = new Motor(k, sarilmis, { HOME: "/h" }, (ad, akis, metin) => gelen.push([ad, akis, metin]));
    const e = await m2.sik("is1").catch((x) => x);
    expect(gelen).toEqual([["is1", "out", "anahtar sk-*** ve Bearer ***"]]);
    expect(e).toBeInstanceOf(MotorHatasi);
    expect(e.sonSatirlar.join("\n")).not.toContain(gizli);
    expect(e.sonSatirlar.join("\n")).not.toContain("tok123");
  });

  it("CARTESIA_API_KEY değeri satırlarda ve sonSatirlar'da maskelenir", async () => {
    const anahtar = "sk_car_" + "z9".repeat(10);
    const gelen: string[] = [];
    const sarilmis: Calistirici = async (_k, _a, s) => {
      s.satir?.("err", `x ${anahtar} y`);
      return { kod: 4, out: "", err: `kaçak ${anahtar}` };
    };
    const m = new Motor(k, sarilmis, { HOME: "/h", CARTESIA_API_KEY: anahtar }, (_a, _b, t) => gelen.push(t));
    const e = await m.seslendir("is1").catch((x) => x);
    expect(gelen.join()).not.toContain(anahtar);
    expect(e.sonSatirlar.join()).not.toContain(anahtar);
    expect(gelen[0]).toBe("x *** y");
  });

  it("sonSatirlar: stderr boşsa stdout'a düşer", async () => {
    sonuclar.push({ kod: 1, out: "bir\niki\n", err: "" });
    const e = await motor().sik("is1").catch((x) => x);
    expect(e.sonSatirlar).toEqual(["bir", "iki"]);
  });
});

describe("dogrula", () => {
  it("argv ve yalnız taramadaki kimlikleri döndürür", async () => {
    const kayit = (id: string) => ({
      id, ornek_baslik: "b", videolar: [], makine_puani: 1, kara_liste_isareti: [], oyun, tur: "t",
      durum: "hazir", ek_kaynak: [], bagimsiz_kaynak: 1, video_kaynak: 2, tiklanabilir: true,
    });
    const tarama = path.join(k.kuyruk, "tarama-1.jsonl");
    fs.writeFileSync(tarama, [{ id: "a" }, { id: "b" }].map((x) => JSON.stringify(x)).join("\n") + "\n");
    fs.writeFileSync(path.join(k.kuyruk, "dogrulama.json"), JSON.stringify({ a: kayit("a"), b: kayit("b"), eski: kayit("eski") }));
    const r = await motor().dogrula(oyun, tarama, { a: ["https://x", "https://y"], b: ["https://z"] });
    expect(r.map((x) => x.id).sort()).toEqual(["a", "b"]);
    expect(cagrilar[0]!.arg).toEqual([
      "dogrula", "--oyun=Bigfoot Game", `--tarama=${tarama}`,
      "--ek-kaynak", "a=https://x", "a=https://y", "b=https://z",
    ]);
  });

  it("ek kaynak yoksa bayrak yok", async () => {
    const tarama = path.join(k.kuyruk, "tarama-2.jsonl");
    fs.writeFileSync(tarama, "");
    fs.writeFileSync(path.join(k.kuyruk, "dogrulama.json"), "{}");
    expect(await motor().dogrula(oyun, tarama, {})).toEqual([]);
    expect(cagrilar[0]!.arg).toEqual(["dogrula", "--oyun=Bigfoot Game", `--tarama=${tarama}`]);
  });

  it("geçersiz ek kaynak anahtarı/değeri süreç başlatmadan GecersizGirdi", async () => {
    const tarama = path.join(k.kuyruk, "tarama-4.jsonl");
    fs.writeFileSync(tarama, "");
    const kotuler: Record<string, string[]>[] = [
      { "--onayla": ["https://x"] },
      { "a=b": ["https://x"] },
      { a: ["-x"] },
      { a: ["http://x"] },
      { a: ["https://x y"] },
    ];
    for (const ek of kotuler) {
      await expect(motor().dogrula(oyun, tarama, ek)).rejects.toBeInstanceOf(GecersizGirdi);
    }
    expect(cagrilar).toHaveLength(0);
  });

  it("bozuk tarama satırı, bozuk dogrulama.json ve şema uyumsuzluğu MotorHatasi", async () => {
    const tarama = path.join(k.kuyruk, "tarama-5.jsonl");
    fs.writeFileSync(tarama, "{bozuk\n");
    fs.writeFileSync(path.join(k.kuyruk, "dogrulama.json"), "{}");
    await expect(motor().dogrula(oyun, tarama, {})).rejects.toBeInstanceOf(MotorHatasi);
    fs.writeFileSync(tarama, '{"id":"a"}\n');
    fs.writeFileSync(path.join(k.kuyruk, "dogrulama.json"), "{bozuk");
    await expect(motor().dogrula(oyun, tarama, {})).rejects.toBeInstanceOf(MotorHatasi);
    fs.writeFileSync(path.join(k.kuyruk, "dogrulama.json"), '{"a":{"id":"a"}}');
    await expect(motor().dogrula(oyun, tarama, {})).rejects.toBeInstanceOf(MotorHatasi);
  });

  it("dogrulama.json yoksa MotorHatasi", async () => {
    const tarama = path.join(k.kuyruk, "tarama-3.jsonl");
    fs.writeFileSync(tarama, '{"id":"a"}\n');
    await expect(motor().dogrula(oyun, tarama, {})).rejects.toBeInstanceOf(MotorHatasi);
  });
});

describe("kontrol", () => {
  const rapor = () => path.join(k.isler, "is1", "KONTROL.md");
  beforeEach(() => fs.mkdirSync(path.join(k.isler, "is1"), { recursive: true }));

  it("çıkış 0 -> gecti", async () => {
    islem = () => fs.writeFileSync(rapor(), "# tamam");
    const r = await motor().kontrol("is1");
    expect(r).toEqual({ gecti: true, rapor: "# tamam" });
    expect(cagrilar[0]!.arg).toEqual(["kontrol", "is1"]);
  });

  it("çıkış 1 + yeni rapor -> gecti false; eski rapor KONTROL.onceki.md'ye taşınır", async () => {
    fs.writeFileSync(rapor(), "eski");
    sonuclar.push({ kod: 1, out: "", err: "" });
    islem = () => {
      expect(fs.existsSync(rapor())).toBe(false);
      fs.writeFileSync(rapor(), "# düştü");
    };
    expect(await motor().kontrol("is1")).toEqual({ gecti: false, rapor: "# düştü" });
    expect(fs.readFileSync(path.join(k.isler, "is1", "KONTROL.onceki.md"), "utf8")).toBe("eski");
  });

  it("çıkış 1, eski rapor vardı ama yenisi yazılmadı -> MotorHatasi", async () => {
    fs.writeFileSync(rapor(), "eski");
    sonuclar.push({ kod: 1, out: "", err: "Traceback" });
    await expect(motor().kontrol("is1")).rejects.toBeInstanceOf(MotorHatasi);
  });

  it("çıkış 1 + rapor yok -> MotorHatasi; başka kod -> MotorHatasi", async () => {
    sonuclar.push({ kod: 1, out: "", err: "" });
    await expect(motor().kontrol("is1")).rejects.toBeInstanceOf(MotorHatasi);
    islem = () => fs.writeFileSync(rapor(), "taze");
    sonuclar.push({ kod: 2, out: "", err: "" });
    await expect(motor().kontrol("is1")).rejects.toBeInstanceOf(MotorHatasi);
  });
});

describe("paket", () => {
  it("ilk satır paket dizini", async () => {
    const d = path.join(k.inceleme, "2026-01-01-is1");
    sonuclar.push({ kod: 0, out: `${d}\n# YAYIN\n`, err: "" });
    expect(await motor().paket("is1")).toBe(d);
  });

  it("k.inceleme dışında MotorHatasi", async () => {
    sonuclar.push({ kod: 0, out: "/etc\n", err: "" });
    await expect(motor().paket("is1")).rejects.toBeInstanceOf(MotorHatasi);
    sonuclar.push({ kod: 0, out: `${k.inceleme}/../x\n`, err: "" });
    await expect(motor().paket("is1")).rejects.toBeInstanceOf(MotorHatasi);
    sonuclar.push({ kod: 0, out: "\n", err: "" });
    await expect(motor().paket("is1")).rejects.toBeInstanceOf(MotorHatasi);
  });
});

describe("araSil", () => {
  it("yalnız ara/ altını siler; ara yoksa sorun çıkmaz; sembolik bağ izlenmez", () => {
    const j = path.join(k.isler, "is1");
    fs.mkdirSync(path.join(j, "ara", "alt"), { recursive: true });
    fs.writeFileSync(path.join(j, "ara", "alt", "x.wav"), "x");
    fs.writeFileSync(path.join(j, "metin.txt"), "kal");
    araSil(k, "is1");
    expect(fs.existsSync(path.join(j, "ara"))).toBe(false);
    expect(fs.readFileSync(path.join(j, "metin.txt"), "utf8")).toBe("kal");
    expect(() => araSil(k, "is1")).not.toThrow();
    const hedef = path.join(k.depo, "dokunma");
    fs.mkdirSync(hedef);
    fs.writeFileSync(path.join(hedef, "k.txt"), "kal");
    fs.symlinkSync(hedef, path.join(j, "ara"));
    expect(() => araSil(k, "is1")).toThrow(GecersizGirdi);
    expect(fs.readFileSync(path.join(hedef, "k.txt"), "utf8")).toBe("kal");
  });
});

describe("Motor: iptal sinyali, süre sınırı, süreç kaydı", () => {
  const iptalBekleyen: Calistirici = (komut, arg, s) =>
    new Promise((_coz, red) => {
      cagrilar.push({ komut, arg, cwd: s.cwd, env: s.env });
      const iptal = () => red(Object.assign(new Error("iptal"), { name: "AbortError" }));
      if (s.sinyal?.aborted) return iptal();
      s.sinyal?.addEventListener("abort", iptal, { once: true });
    });

  it("sik, zaman, muzikGecici, kontrol, paket ve seslendir/topla/kur iptal sinyalini alır; iptal AbortError kalır", async () => {
    fs.mkdirSync(path.join(k.isler, "is1"), { recursive: true });
    const m = new Motor(k, iptalBekleyen, { HOME: "/h" });
    const cagrilar2: [string, (a: AbortSignal) => Promise<unknown>][] = [
      ["sik", (a) => m.sik("is1", a)],
      ["zaman", (a) => m.zaman("is1", a)],
      ["muzik-gecici", (a) => m.muzikGecici("is1", a)],
      ["kontrol", (a) => m.kontrol("is1", a)],
      ["paket", (a) => m.paket("is1", a)],
      ["seslendir", (a) => m.seslendir("is1", a)],
      ["dogrula", (a) => m.dogrula(oyun, path.join(k.kuyruk, "tarama-x.jsonl"), {}, a)],
      ["topla", (a) => m.topla("is1", "a--b", a)],
      ["kur", (a) => m.kur("is1", a)],
    ];
    for (const [ad, f] of cagrilar2) {
      const ac = new AbortController();
      const p = f(ac.signal).catch((x: Error) => x);
      await kosulBekle(() => cagrilar.some((c) => c.arg[0] === ad));
      ac.abort();
      const h = (await p) as Error;
      expect(h, ad).toBeInstanceOf(Error);
      expect(h.name, ad).toBe("AbortError");
    }
  });

  it("süre sınırı aşılırsa süreç iptal edilir ve MotorHatasi 'süre sınırı' olur; kullanıcı iptali AbortError kalır", async () => {
    const m = new Motor(k, iptalBekleyen, { HOME: "/h" }, undefined, { sureSinirlari: { zaman: 30 } });
    const h = await m.zaman("is1").catch((x: unknown) => x);
    expect(h).toBeInstanceOf(MotorHatasi);
    expect((h as MotorHatasi).komut).toBe("zaman");
    expect((h as MotorHatasi).sonSatirlar.join(" ")).toContain("süre sınırı");
    const ac = new AbortController();
    const p = m.zaman("is1", ac.signal).catch((x: Error) => x);
    ac.abort();
    expect(((await p) as Error).name).toBe("AbortError");
  });

  it("süre sınırı tablosu: boşta sınırı topla/zaman 15 dk, kur ve diğerleri 10 dk; mutlak tavan topla 6 sa, kur 2 sa, tara 1 sa", () => {
    expect(SURE_SINIRLARI_MS.topla).toBe(15 * 60_000);
    expect(SURE_SINIRLARI_MS.kur).toBe(10 * 60_000);
    expect(SURE_SINIRLARI_MS.zaman).toBe(15 * 60_000);
    expect(VARSAYILAN_SURE_MS).toBe(10 * 60_000);
    for (const komut of ["tara", "dogrula", "seslendir", "sik", "muzik-gecici", "kontrol", "paket"]) expect(SURE_SINIRLARI_MS[komut]).toBe(10 * 60_000);
    expect(MUTLAK_SINIRLAR_MS).toEqual({ topla: 6 * 3_600_000, kur: 2 * 3_600_000, tara: 3_600_000 });
  });

  describe("boşta sınırı (enjekte zamanlayıcı)", () => {
    type Z = { ms: number; fn: () => void; iptal: boolean };
    function kur() {
      const zamanlar: Z[] = [];
      const zamanci: Zamanci = (fn, ms) => {
        const z = { ms, fn, iptal: false };
        zamanlar.push(z);
        return () => void (z.iptal = true);
      };
      let yaz: (m: string) => void = () => undefined;
      const calistirici: Calistirici = (_k, _a, s) =>
        new Promise((_coz, red) => {
          yaz = (m) => s.satir?.("out", m);
          s.sinyal?.addEventListener("abort", () => red(Object.assign(new Error("iptal"), { name: "AbortError" })), { once: true });
        });
      const m = new Motor(k, calistirici, { HOME: "/h" }, undefined, { sureSinirlari: { zaman: 1000 }, mutlakSinirlar: { zaman: 5000 }, zamanci });
      const aktif = (ms: number) => zamanlar.filter((z) => !z.iptal && z.ms === ms);
      return { m, zamanlar, aktif, yaz: (x: string) => yaz(x) };
    }

    it("her çıktı satırı boşta sayacını yeniler; sessizlikte 'çıktısız' MotorHatasi", async () => {
      const { m, zamanlar, aktif, yaz } = kur();
      const p = m.zaman("is1").catch((x: unknown) => x);
      await kosulBekle(() => zamanlar.length >= 2);
      const ilk = aktif(1000)[0]!;
      yaz("indiriliyor 10%");
      expect(ilk.iptal).toBe(true); // eski sayaç iptal
      expect(aktif(1000)).toHaveLength(1); // yenisi kuruldu
      expect(aktif(5000)).toHaveLength(1); // mutlak tavan yenilenmedi
      aktif(1000)[0]!.fn();
      const h = (await p) as MotorHatasi;
      expect(h).toBeInstanceOf(MotorHatasi);
      expect(h.sonSatirlar.join(" ")).toContain("1 sn çıktısız kaldı");
      expect(zamanlar.every((z) => z.iptal)).toBe(true); // bitince hepsi temizlenir
    });

    it("satır yazsa bile mutlak tavan aşılırsa öldürülür", async () => {
      const { m, zamanlar, aktif, yaz } = kur();
      const p = m.zaman("is1").catch((x: unknown) => x);
      await kosulBekle(() => zamanlar.length >= 2);
      yaz("hâlâ çalışıyor");
      aktif(5000)[0]!.fn();
      const h = (await p) as MotorHatasi;
      expect(h).toBeInstanceOf(MotorHatasi);
      expect(h.sonSatirlar.join(" ")).toContain("mutlak tavan 5 sn aşıldı");
    });
  });

  it("süreç kaydı: uzun komutta başlangıçta yazılır, bitince (hata dahil) silinir; kimlik ve onayla kayda girmez", async () => {
    const olaylar: string[] = [];
    const kayit: SurecKaydi = { basladi: (pid) => void olaylar.push(`basladi:${pid}`), bitti: () => void olaylar.push("bitti") };
    const m = new Motor(
      k,
      async (_komut, arg, s) => {
        s.basladi?.(4321);
        if (arg[0] === "kimlik") return { kod: 0, out: '{"oyun_slug":"b","varsayilan":true,"kuyruk_dizini":"/x"}', err: "" };
        return { kod: arg[0] === "kur" ? 2 : 0, out: "", err: "" };
      },
      { HOME: "/h" },
      undefined,
      { surecKaydi: kayit },
    );
    await m.kimlik("Bigfoot");
    await m.onayla("a--b");
    expect(olaylar).toEqual([]);
    await m.seslendir("is1"); // ücretli sentez genel motor kaydına girmez (açılış temizliği öldürmesin); ayrı "bekle" kaydına girer
    expect(olaylar).toEqual([]);
    const bekle: string[] = [];
    const m2 = new Motor(k, async (_k, _a, s) => (s.basladi?.(77), { kod: s.env.STUDYO_CARTESIA_ONBELLEK ? 75 : 0, out: "", err: "" }), { HOME: "/h", CARTESIA_API_KEY: "sahte" }, undefined, {
      surecKaydi: kayit,
      bekleKaydi: { basladi: (p) => void bekle.push(`basladi:${p}`), bitti: () => void bekle.push("bitti") },
    });
    await m2.seslendir("is1");
    await m2.zaman("is1");
    expect(bekle).toEqual(["basladi:77", "bitti"]); // yalnız seslendir
    expect(olaylar).toEqual(["basladi:77", "bitti"]);
    olaylar.length = 0;
    await m.zaman("is1");
    expect(olaylar).toEqual(["basladi:4321", "bitti"]);
    await expect(m.kur("is1")).rejects.toBeInstanceOf(MotorHatasi);
    expect(olaylar).toEqual(["basladi:4321", "bitti", "basladi:4321", "bitti"]);
  });

  it("gerçek çalıştırıcı: süreç başlar başlamaz pid bildirilir (pid = süreç grubu)", async () => {
    const pidler: number[] = [];
    const r = await gercekCalistirici("/bin/sh", ["-c", "exit 0"], { cwd: k.depo, env: { PATH: "/usr/bin:/bin" }, basladi: (p) => void pidler.push(p) });
    expect(r.kod).toBe(0);
    expect(pidler).toHaveLength(1);
    expect(pidler[0]).toBeGreaterThan(1);
  });

  it("süreç kaydı bitişi çağrının kendi pid'ini taşır; başlamayan süreç kaydı silemez", async () => {
    const biten: number[] = [];
    let ilkBitir: (() => void) | undefined;
    const m = new Motor(k, async (_komut, arg, s) => {
      if (arg[1] === "baslamadi") throw new Error("süreç başlatılamadı");
      if (arg[1] === "ilk") {
        s.basladi?.(4242);
        await new Promise<void>((coz) => { ilkBitir = coz; });
      } else {
        s.basladi?.(5151);
      }
      return { kod: 0, out: "", err: "" };
    }, {}, undefined, {
      surecKaydi: { basladi: () => {}, bitti: (pid: number) => void biten.push(pid) },
    });

    const ilk = m.zaman("ilk");
    await expect(m.zaman("baslamadi")).rejects.toThrow("süreç başlatılamadı");
    await m.zaman("ikinci");
    ilkBitir!();
    await ilk;

    expect(biten).toEqual([5151, 4242]);
  });
});

describe("kaynaklariSil", () => {
  it("yalnız kaynak/ altını siler", () => {
    const j = path.join(k.isler, "is1");
    fs.mkdirSync(path.join(j, "kaynak", "alt"), { recursive: true });
    fs.writeFileSync(path.join(j, "kaynak", "alt", "v.mp4"), "x");
    fs.writeFileSync(path.join(j, "metin.txt"), "kal");
    kaynaklariSil(k, "is1");
    expect(fs.existsSync(path.join(j, "kaynak"))).toBe(false);
    expect(fs.readFileSync(path.join(j, "metin.txt"), "utf8")).toBe("kal");
  });

  it("kaynak yoksa sorun çıkmaz; geçersiz ad fırlatır", () => {
    fs.mkdirSync(path.join(k.isler, "is1"), { recursive: true });
    expect(() => kaynaklariSil(k, "is1")).not.toThrow();
    expect(() => kaynaklariSil(k, "../x")).toThrow(GecersizGirdi);
  });

  it("kaynak başka yere sembolik bağsa fırlatır ve hedefe dokunmaz", () => {
    const j = path.join(k.isler, "is1");
    const hedef = path.join(k.depo, "onemli");
    fs.mkdirSync(j, { recursive: true });
    fs.mkdirSync(hedef);
    fs.writeFileSync(path.join(hedef, "d.txt"), "x");
    fs.symlinkSync(hedef, path.join(j, "kaynak"));
    expect(() => kaynaklariSil(k, "is1")).toThrow();
    expect(fs.existsSync(path.join(hedef, "d.txt"))).toBe(true);
  });
});

describe("gercekCalistirici", () => {
  it("satırları ve çıkış kodunu toplar", async () => {
    const satirlar: string[] = [];
    const r = await gercekCalistirici("/bin/sh", ["-c", "printf 'a\\nb'; echo e >&2; exit 3"], {
      cwd: k.depo, env: { PATH: "/usr/bin:/bin" }, satir: (akis, m) => satirlar.push(`${akis}:${m}`),
    });
    expect(r).toEqual({ kod: 3, out: "a\nb", err: "e\n" });
    expect(satirlar.sort()).toEqual(["err:e", "out:a", "out:b"]);
  });

  const ortam = { PATH: "/usr/bin:/bin" };
  // Bu testlerde başlatılan HER süreç grubu, test düşse ya da zaman aşsa bile sonunda SIGKILL edilir (sızıntı yok).
  const baslatilan = new Set<number>();
  const izle = (pid: number): void => {
    if (Number.isSafeInteger(pid) && pid > 1) baslatilan.add(pid);
  };
  afterEach(() => {
    for (const pid of baslatilan) {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        /* zaten yok */
      }
    }
    baslatilan.clear();
  });
  const sahteYol = (ad: string) => path.resolve(import.meta.dirname, "sahte-motor", ad);

  const ps = surecler.spawnSync("/bin/ps", ["-o", "comm=", "-p", String(process.pid)]);
  const psYasak = ["EPERM", "EACCES"].includes((ps.error as NodeJS.ErrnoException | undefined)?.code ?? "");
  const niceVar = fs.existsSync("/usr/bin/nice");

  it.skipIf(!niceVar)("normal kip boş PATH ile mutlak nice yolunu kullanır", async () => {
    const spawn = vi.mocked(surecler.spawn);
    spawn.mockClear();
    const s = { cwd: k.depo, env: { PATH: "" }, oncelik: "normal" as const };
    const r = await gercekCalistirici("/bin/sh", ["-c", "printf çalıştı"], s);
    expect(r).toMatchObject({ kod: 0, out: "çalıştı" });
    expect(spawn).toHaveBeenCalledWith("/usr/bin/nice", ["-n", "10", "/bin/sh", "-c", "printf çalıştı"],
      expect.objectContaining({ detached: true }));
  });

  it.skipIf(psYasak || !niceVar)("normal kip gerçek nice ile önceliği 10 yapar", async () => {
    const s = { cwd: k.depo, env: { PATH: "" }, oncelik: "normal" as const };
    const r = await gercekCalistirici("/bin/sh", ["-c", "/bin/ps -o ni= -p $$"], s);
    expect(r.kod).toBe(0);
    // nice göreli: test süreci zaten düşük öncelikle koşuyorsa (ör. `nice npm test`) 10 eklenir, en çok 20
    expect(Number(r.out.trim())).toBe(Math.min(20, os.getPriority() + 10));
  });

  it.skipIf(process.platform !== "darwin" || !niceVar || !fs.existsSync("/usr/sbin/taskpolicy"))(
    "sessiz kipte kaydedilen PID sleep olarak devam eder ve iptal gerçek grubu öldürür",
    async () => {
      const ac = new AbortController();
      let pgid = 0;
      let hazirPid: number | undefined;
      const s = {
        cwd: k.depo, env: { PATH: "" }, oncelik: "sessiz" as const, sinyal: ac.signal,
        basladi: (pid: number) => { pgid = pid; izle(pid); },
        satir: (akis: string, metin: string) => { if (akis === "out") hazirPid = Number(metin); },
      };
      const spawn = vi.mocked(surecler.spawn);
      spawn.mockClear();
      const arg = ["-c", '/bin/sleep 30 & printf "%s\\n" "$$"; exec /bin/sleep 30'];
      const p = gercekCalistirici("/bin/sh", arg, s);
      const sonuc = p.catch((hata: unknown) => hata);
      try {
        await Promise.race([
          kosulBekle(() => hazirPid !== undefined, 8000),
          p.then(({ kod, err }) => { throw new Error(`sleep erken çıktı (${kod}): ${err.trim()}`); }),
        ]);
        expect(hazirPid).toBe(pgid);
        expect(spawn).toHaveBeenCalledWith("/usr/sbin/taskpolicy",
          ["-c", "background", "/usr/bin/nice", "-n", "10", "/bin/sh", ...arg],
          expect.objectContaining({ detached: true }));
        // Kum havuzu ps'i engellerse macOS'ta yalnız kendi çocuğumuzun adını libproc ile oku.
        const procAdi = [
          "import ctypes, sys",
          "ad = ctypes.create_string_buffer(1024)",
          "n = ctypes.CDLL('libproc.dylib').proc_name(int(sys.argv[1]), ad, len(ad))",
          "print(ad.value.decode()) if n > 0 else sys.exit(1)",
        ].join("\n");
        await kosulBekle(() => {
          const durum = psYasak
            ? surecler.spawnSync("/usr/bin/python3", ["-B", "-c", procAdi, String(pgid)], { encoding: "utf8" })
            : surecler.spawnSync("/bin/ps", ["-o", "comm=", "-p", String(pgid)], { encoding: "utf8" });
          return durum.status === 0 && path.basename(durum.stdout.trim()) === "sleep";
        }, 1000);
        expect(() => process.kill(-pgid, 0)).not.toThrow();
        ac.abort();
        await expect(p).rejects.toMatchObject({ name: "AbortError" });
        await kosulBekle(() => {
          try {
            process.kill(-pgid, 0);
            return false;
          } catch (e) {
            const kod = (e as NodeJS.ErrnoException).code;
            if (kod === "EPERM") return false; // macOS, grupta yalnız zombi kaldığında
            expect(kod).toBe("ESRCH");
            return true;
          }
        }, 3000);
      } finally {
        ac.abort();
        await sonuc;
      }
    },
    15000,
  );

  it("sarmalayıcı eksikse komutu doğrudan çalıştırır ve yalnız bir uyarı verir", async () => {
    const eris = fs.accessSync;
    const erisim = vi.spyOn(fs, "accessSync").mockImplementation((...arg) => {
      if (arg[0] === "/usr/bin/nice" || arg[0] === "/usr/sbin/taskpolicy") {
        throw Object.assign(new Error("yok"), { code: "ENOENT" });
      }
      eris(...arg);
    });
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const oncelik of ["normal", "sessiz"] as const) {
        const s = { cwd: k.depo, env: { PATH: "" }, oncelik };
        const sonuc = await gercekCalistirici("/bin/sh", ["-c", "printf çalıştı"], s);
        expect(sonuc).toEqual({ kod: 0, out: "çalıştı", err: "" });
      }
      expect(uyari).toHaveBeenCalledTimes(1);
      expect(uyari).toHaveBeenCalledWith(expect.stringContaining("/usr/bin/nice"));
    } finally {
      erisim.mockRestore();
      uyari.mockRestore();
    }
  });

  it.each(["normal", "sessiz", undefined] as const)("%s kipinde çocuk ortamını ayarlar", async (oncelik) => {
    const env = { PATH: "/usr/bin:/bin" };
    await gercekCalistirici("/bin/sh", ["-c", "exit 0"], { cwd: k.depo, env, oncelik });
    const cocukOrtami = vi.mocked(surecler.spawn).mock.lastCall?.[2]?.env;
    expect(cocukOrtami).toEqual(oncelik === undefined ? env : { ...env, SHORTS_ONCELIK: oncelik });
    expect(env).toEqual({ PATH: "/usr/bin:/bin" });
    if (oncelik !== undefined) expect(cocukOrtami).not.toBe(env);
  });

  async function iptalDene(betik: string, sinirMs: number): Promise<void> {
    const pidDosyasi = path.join(k.depo, `${betik}.pid`);
    const ac = new AbortController();
    const p = gercekCalistirici(sahteYol(betik), [pidDosyasi], { cwd: k.depo, env: ortam, sinyal: ac.signal, basladi: izle });
    const e = p.catch((x) => x);
    const pid = Number((await dosyaIcerigiBekle(pidDosyasi, (y) => fs.readFileSync(y, "utf8"))).trim());
    izle(pid);
    expect(pid).toBeGreaterThan(1);
    ac.abort();
    const hata = await e;
    expect(hata).toBeInstanceOf(Error);
    expect(hata.name).toBe("AbortError");
    const t0 = Date.now();
    for (;;) {
      try {
        process.kill(-pid, 0);
      } catch (x) {
        const kod = (x as NodeJS.ErrnoException).code;
        // macOS: grupta yalnız zombi kaldığında kill(-pgid, 0) EPERM döner; hâlâ çıkıyor sayılır.
        if (kod === "ESRCH") return;
        expect(kod).toBe("EPERM");
      }
      if (Date.now() - t0 > sinirMs) throw new Error("süreç grubu hâlâ yaşıyor");
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  it("iptal: uyu.sh grubu 3 sn içinde yok olur", async () => {
    await iptalDene("uyu.sh", 3000);
  });

  it("iptal: SIGTERM'i yok sayan süreç SIGKILL ile 4 sn içinde yok olur", async () => {
    await iptalDene("inatci.sh", 4000);
  }, 10000);

  it("kafesli araç iptalinde lider erken kapansa da gruba SIGKILL için 5 sn tanır", async () => {
    const pid = 12345;
    const cocuk = Object.assign(new surecler.ChildProcess(), { pid, stdout: new PassThrough(), stderr: new PassThrough() });
    const spawn = vi.mocked(surecler.spawn).mockReturnValueOnce(cocuk);
    const kill = vi.spyOn(process, "kill").mockReturnValue(true);
    vi.useFakeTimers();
    try {
      const ac = new AbortController();
      const sonuc = gercekCalistirici("/bin/sh", ["build.sh", "check"], {
        cwd: k.depo, env: { LEMO_KAFES: "1" }, sinyal: ac.signal, iptaldeGrubuKapat: true,
      });
      const iptal = expect(sonuc).rejects.toMatchObject({ name: "AbortError" });
      ac.abort();
      expect(kill).toHaveBeenCalledWith(-pid, "SIGTERM");
      cocuk.emit("exit", null, "SIGTERM");
      cocuk.emit("close", null, "SIGTERM");
      vi.advanceTimersByTime(4999);
      expect(kill).not.toHaveBeenCalledWith(-pid, "SIGKILL");
      vi.advanceTimersByTime(1);
      await iptal;
      expect(kill).toHaveBeenCalledWith(-pid, "SIGKILL");
    } finally {
      vi.useRealTimers();
      kill.mockRestore();
      spawn.mockClear();
    }
  });

  it("iptal: borusunu açık tutan kaçak torun kuyruğu tıkamaz; çıkıştan en çok ~3 sn sonra AbortError", async () => {
    const pidDosyasi = path.join(k.depo, "torun-tutar.pid");
    const torunDosyasi = path.join(k.depo, "torun-tutar.torun.pid");
    const ac = new AbortController();
    const p = gercekCalistirici(process.execPath, [sahteYol("torun-tutar.mjs"), pidDosyasi, torunDosyasi], { cwd: k.depo, env: ortam, sinyal: ac.signal, basladi: izle });
    const e = p.catch((x) => x);
    try {
      await dosyaIcerigiBekle(pidDosyasi, (y) => fs.readFileSync(y, "utf8"));
      await dosyaIcerigiBekle(torunDosyasi, (y) => fs.readFileSync(y, "utf8"));
      const t0 = Date.now();
      ac.abort();
      const hata = await e;
      expect(hata).toBeInstanceOf(Error);
      expect(hata.name).toBe("AbortError");
      expect(Date.now() - t0).toBeLessThan(6000); // torun 12 sn yaşar: düzeltme olmadan close o zamana kadar gelmez
    } finally {
      try {
        process.kill(Number(fs.readFileSync(torunDosyasi, "utf8")), "SIGKILL");
      } catch {
        /* torun zaten yok */
      }
    }
  }, 20000);

  it("sinyalle ölen süreç 128 + sinyal numarası döner", async () => {
    const r = await gercekCalistirici("/bin/sh", ["-c", "kill -KILL $$"], { cwd: k.depo, env: ortam });
    expect(r.kod).toBe(137);
  });
});
