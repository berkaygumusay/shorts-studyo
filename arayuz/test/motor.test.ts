import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Kokler } from "../src/yollar.js";
import { motorOrtami } from "../src/yollar.js";
import { GecersizGirdi, MotorHatasi } from "../src/hatalar.js";
import type { Oyun } from "../src/tipler.js";
import { gercekCalistirici, kaynaklariSil, Motor, type Calistirici } from "../src/motor.js";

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
    const env = { HOME: "/h", CARTESIA_API_KEY: "gizli-anahtar", BASKA: "x" };
    const m = motor(env);
    await m.sik("is1");
    await m.seslendir("is1");
    expect(cagrilar[0]!.env).toEqual(motorOrtami(k, env));
    expect(cagrilar[0]!.env.CARTESIA_API_KEY).toBeUndefined();
    expect(cagrilar[0]!.env.BASKA).toBeUndefined();
    expect(cagrilar[1]!.arg).toEqual(["seslendir", "is1"]);
    expect(cagrilar[1]!.env).toEqual({ ...motorOrtami(k, env), CARTESIA_API_KEY: "gizli-anahtar" });
    await motor({ HOME: "/h" }).seslendir("is1");
    expect(cagrilar[2]!.env.CARTESIA_API_KEY).toBeUndefined();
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
  const sahteYol = (ad: string) => path.resolve(import.meta.dirname, "sahte-motor", ad);

  async function iptalDene(betik: string, sinirMs: number): Promise<void> {
    const pidDosyasi = path.join(k.depo, `${betik}.pid`);
    const ac = new AbortController();
    const p = gercekCalistirici(sahteYol(betik), [pidDosyasi], { cwd: k.depo, env: ortam, sinyal: ac.signal });
    const e = p.catch((x) => x);
    for (let i = 0; i < 50 && !fs.existsSync(pidDosyasi); i++) await new Promise((r) => setTimeout(r, 50));
    const pid = Number(fs.readFileSync(pidDosyasi, "utf8").trim());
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

  it("iptal: borusunu açık tutan kaçak torun kuyruğu tıkamaz; çıkıştan en çok ~3 sn sonra AbortError", async () => {
    const pidDosyasi = path.join(k.depo, "torun-tutar.pid");
    const torunDosyasi = path.join(k.depo, "torun-tutar.torun.pid");
    const ac = new AbortController();
    const p = gercekCalistirici(process.execPath, [sahteYol("torun-tutar.mjs"), pidDosyasi, torunDosyasi], { cwd: k.depo, env: ortam, sinyal: ac.signal });
    const e = p.catch((x) => x);
    try {
      for (let i = 0; i < 100 && !(fs.existsSync(pidDosyasi) && fs.existsSync(torunDosyasi)); i++) await new Promise((r) => setTimeout(r, 50));
      expect(fs.existsSync(torunDosyasi)).toBe(true);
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
