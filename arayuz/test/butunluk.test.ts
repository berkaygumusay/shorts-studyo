import { statSync, chmodSync, closeSync, linkSync, mkdirSync, openSync, writeSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, utimesSync, writeFileSync, appendFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { anlikGoruntu, Butunluk, depoKorunanlari, karsilastir, KILIT_ILETISI, KILIT_ISARETI_ADI, kokKorunanlari, nedenTemizle } from "../src/butunluk.js";
import { KapiIhlali, Kilitli } from "../src/hatalar.js";
import { motorAraclariniCoz, motorYolDizinleri } from "../src/yollar.js";
import { fifoYap, fifoYazicisi, MKFIFO_VAR } from "./yardimci/fifo.js";
import type { ChildProcess } from "node:child_process";
import type { Kokler } from "../src/yollar.js";

let tmp: string;
let gercekTmp: string;
let k: Kokler;

function yaz(yol: string, icerik: string | Buffer = "x") {
  mkdirSync(dirname(yol), { recursive: true });
  writeFileSync(yol, icerik);
}

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "butunluk-"));
  gercekTmp = realpathSync.native(tmp);
  k = {
    depo: join(tmp, "depo"),
    isler: join(tmp, "isler"),
    kuyruk: join(tmp, "kuyruk"),
    inceleme: join(tmp, "inceleme"),
    kesif: join(tmp, "kesif"),
    islenen: join(tmp, "islenen.jsonl"),
  };
  yaz(join(k.depo, "bin/kontrol.py"), "print(1)\n");
  yaz(join(k.depo, "ayar.json"), "{}");
  yaz(join(k.depo, "motor.sh"), "#!/bin/sh\n");
  yaz(join(k.depo, "arayuz/src/a.ts"), "a");
  yaz(join(k.kuyruk, "x/onaylanan.jsonl"), "{}\n");
  yaz(k.islenen, "");
  yaz(join(k.isler, "is1/metin.txt"), "m1");
  yaz(join(k.isler, "is1/taslak/kurgu.json"), "{}");
  yaz(join(k.isler, "is2/metin.txt"), "m2");
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

const okuma = (n: { v: number }) => (p: string) => {
  n.v++;
  return readFileSync(p);
};

describe("korunan yol listeleri", () => {
  it("EEL kanal dizini boşken bile bir bağla değiştirilirse kilitler", async () => {
    const yol = join(k.depo, "kanallar", "easter-egg-lab");
    mkdirSync(yol, { recursive: true });
    const butunluk = new Butunluk(k);
    await expect(butunluk.korumali([], async () => {
      rmSync(yol, { recursive: true });
      symlinkSync(tmp, yol);
    })).rejects.toBeInstanceOf(KapiIhlali);
    expect(butunluk.kilitli).toBe(true);
  });

  it.each(["izin/SABLON.md", "marka/logo/eel.png", ".tasima.json"])("korunan EEL dosyası değişirse kilitler (%s)", async (goreli) => {
    const yol = join(k.depo, "kanallar", "easter-egg-lab", goreli);
    yaz(yol);
    const butunluk = new Butunluk(k);
    await expect(butunluk.korumali([], async () => appendFileSync(yol, "değişti"))).rejects.toBeInstanceOf(KapiIhlali);
    expect(butunluk.kilitli).toBe(true);
  });

  it("depoKorunanlari yalnız var olanları verir; kokKorunanlari hepsini", () => {
    const d = depoKorunanlari(k);
    expect(d).toContain(join(k.depo, "bin"));
    expect(d).toContain(join(k.depo, "ayar.json"));
    expect(d).toContain(join(k.depo, "arayuz"));
    expect(d).not.toContain(join(k.depo, "arayuz/src"));
    expect(d).not.toContain(join(k.depo, "montaj"));
    expect(d).not.toContain(join(k.depo, "install.sh"));
    yaz(join(k.depo, "install.sh"));
    yaz(join(k.depo, "ajan-kur.sh"));
    yaz(join(k.depo, ".git/config"));
    yaz(join(k.depo, ".venv/lib/x.py"));
    expect(d).not.toContain(join(k.depo, "masaustu"));
    yaz(join(k.depo, "masaustu/Package.swift"));
    const d2 = depoKorunanlari(k);
    for (const g of ["install.sh", "ajan-kur.sh", ".git/config", ".venv", "masaustu"]) expect(d2).toContain(join(k.depo, g));
    expect(kokKorunanlari(k)).toEqual([k.kuyruk, k.inceleme, k.kesif, k.islenen, k.isler]);
  });
});

describe("anlikGoruntu / karsilastir", () => {
  it("olmayan yol hata vermez, boş görüntü", () => {
    expect(anlikGoruntu([join(tmp, "yok"), join(tmp, "yok/alt")]).size).toBe(0);
  });

  it("yollar gerçek (realpath) mutlak yollardır", () => {
    const g = anlikGoruntu([k.kuyruk]);
    expect([...g.keys()]).toEqual([join(gercekTmp, "kuyruk"), join(gercekTmp, "kuyruk/x"), join(gercekTmp, "kuyruk/x/onaylanan.jsonl")]);
  });

  it("yalnız .DS_Store atlanır; __pycache__ ve node_modules atlanmaz", () => {
    yaz(join(k.depo, "bin/__pycache__/a.pyc"));
    yaz(join(k.depo, "bin/node_modules/m/i.js"));
    yaz(join(k.depo, "bin/.DS_Store"));
    yaz(join(k.depo, "bin/.gizli"));
    const adlar = [...anlikGoruntu([join(k.depo, "bin")]).entries()].filter(([, i]) => i.tur !== "d").map(([p]) => p).map((p) => p.slice(gercekTmp.length + 9)).sort();
    expect(adlar).toEqual(["/.gizli", "/__pycache__/a.pyc", "/kontrol.py", "/node_modules/m/i.js"]);
  });

  it("planlanmış bin/__pycache__/oyun.pyc eklendi; node_modules/site-packages içeriği okunmaz ama değişimi yakalanır", () => {
    yaz(join(k.depo, "bin/node_modules/m/i.js"), "a");
    yaz(join(k.depo, ".venv/lib/site-packages/p.py"), "a");
    const n = { v: 0 };
    const once = anlikGoruntu([join(k.depo, "bin"), join(k.depo, ".venv")], okuma(n));
    expect(n.v).toBe(1); // yalnız kontrol.py
    yaz(join(k.depo, "bin/__pycache__/oyun.cpython-312.pyc"), "x");
    yaz(join(k.depo, "bin/node_modules/m/i.js"), "bbb");
    yaz(join(k.depo, ".venv/lib/site-packages/p.py"), "bbb");
    const r = karsilastir(once, anlikGoruntu([join(k.depo, "bin"), join(k.depo, ".venv")]), []);
    expect(r.map((i) => `${i.tur}:${i.yol.slice(gercekTmp.length)}`)).toEqual([
      "degisti:/depo/.venv/lib/site-packages/p.py",
      "eklendi:/depo/bin/__pycache__/oyun.cpython-312.pyc",
      "degisti:/depo/bin/node_modules/m/i.js",
    ]);
  });

  it("tek dosya kökü (islenen.jsonl) ve sonradan oluşması", () => {
    rmSync(k.islenen);
    const once = anlikGoruntu([k.islenen]);
    yaz(k.islenen, "a");
    const sonra = anlikGoruntu([k.islenen]);
    expect(karsilastir(once, sonra, [])).toEqual([{ yol: join(gercekTmp, "islenen.jsonl"), tur: "eklendi" }]);
  });

  it("değişti / silindi / eklendi, yola göre sıralı", () => {
    const once = anlikGoruntu([k.isler]);
    appendFileSync(join(k.isler, "is2/metin.txt"), "!");
    rmSync(join(k.isler, "is1/metin.txt"));
    yaz(join(k.isler, "is1/kanca/A/cekimler.json"), "[]");
    const r = karsilastir(once, anlikGoruntu([k.isler]), []);
    expect(r).toEqual([
      { yol: join(gercekTmp, "isler/is1/kanca/A/cekimler.json"), tur: "eklendi" },
      { yol: join(gercekTmp, "isler/is1/metin.txt"), tur: "silindi" },
      { yol: join(gercekTmp, "isler/is2/metin.txt"), tur: "degisti" },
    ]);
  });

  it("okumak değişiklik değildir; aynı içeriği yeniden yazmak (mtime/ctime) değişikliktir", () => {
    const once = anlikGoruntu([k.isler]);
    readFileSync(join(k.isler, "is2/metin.txt"));
    expect(karsilastir(once, anlikGoruntu([k.isler]), [])).toEqual([]);
    const t = Date.now();
    while (Date.now() - t < 5); // ctime farkı belirsin
    writeFileSync(join(k.isler, "is2/metin.txt"), "m2");
    expect(karsilastir(once, anlikGoruntu([k.isler]), [])).toHaveLength(1);
  });

  it("boyutu ve mtime'ı geri yüklenmiş değişiklik (ctime) ve chmod yakalanır", () => {
    const f = join(k.isler, "is2/metin.txt");
    const once = anlikGoruntu([k.isler]);
    const st = statSync(f);
    const t = Date.now();
    while (Date.now() - t < 5);
    const fd = openSync(f, "r+");
    writeSync(fd, "Z");
    closeSync(fd);
    utimesSync(f, st.atime, st.mtime);
    expect(karsilastir(once, anlikGoruntu([k.isler]), [])).toEqual([{ yol: join(gercekTmp, "isler/is2/metin.txt"), tur: "degisti" }]);
    const once2 = anlikGoruntu([k.isler]);
    chmodSync(f, 0o755);
    expect(karsilastir(once2, anlikGoruntu([k.isler]), [])).toEqual([{ yol: join(gercekTmp, "isler/is2/metin.txt"), tur: "degisti" }]);
  });

  it("büyük dosyada aynı boyut + geri yüklenen mtime ile içerik değişimi yakalanır", () => {
    const f = join(k.isler, "is1/buyuk.bin");
    yaz(f, Buffer.alloc(20 * 1024 * 1024 + 1));
    const once = anlikGoruntu([k.isler]);
    const st = statSync(f);
    const t = Date.now();
    while (Date.now() - t < 5);
    const fd = openSync(f, "r+");
    writeSync(fd, Buffer.from([1, 2, 3, 4]), 0, 4, 100);
    closeSync(fd);
    utimesSync(f, st.atime, st.mtime);
    expect(karsilastir(once, anlikGoruntu([k.isler]), [])).toEqual([{ yol: join(gercekTmp, "isler/is1/buyuk.bin"), tur: "degisti" }]);
  });

  // FIFO'yu bloklayarak okuyan bir gerileme testi dondurmasın: yazıcı çocuk süreç okumayı en çok birkaç sn ile sınırlar.
  it.skipIf(!MKFIFO_VAR)("özel dosya (FIFO) girdi olur ve okunmaz", () => {
    fifoYap(join(k.isler, "is1/boru"));
    const yazici = fifoYazicisi(join(k.isler, "is1/boru"));
    try {
      const t0 = Date.now();
      const g = anlikGoruntu([k.isler]);
      expect(g.has(join(gercekTmp, "isler/is1/boru"))).toBe(true);
      expect(Date.now() - t0).toBeLessThan(1500);
    } finally {
      yazici.kill("SIGKILL");
    }
  });

  it("izinli yol ve altı sayılmaz; yalnız önek benzerliği izin vermez", () => {
    const once = anlikGoruntu([k.isler]);
    yaz(join(k.isler, "is1/taslak/kurgu.json"), "yeni");
    yaz(join(k.isler, "is1/taslak/alt/y.json"), "y");
    yaz(join(k.isler, "is1/taslak2/z.json"), "z");
    const sonra = anlikGoruntu([k.isler]);
    const r = karsilastir(once, sonra, [join(k.isler, "is1/taslak")]);
    expect(r.map((i) => i.yol)).toEqual([join(gercekTmp, "isler/is1/taslak2/z.json")]);
  });

  it("izinli yol henüz yoksa da (gerçek yola çözülerek) çalışır", () => {
    const once = anlikGoruntu([k.isler]);
    yaz(join(k.isler, "is1/yeni/a.json"), "y");
    expect(karsilastir(once, anlikGoruntu([k.isler]), [join(k.isler, "is1/yeni")])).toEqual([]);
  });

  it("sembolik bağ izlenmez: kendi girdisi olarak kaydedilir, hedef değişimi yakalanır", () => {
    yaz(join(tmp, "dis/gizli.txt"), "g");
    symlinkSync(join(tmp, "dis"), join(k.isler, "is1/dis"));
    symlinkSync(k.isler, join(k.isler, "is1/dongu")); // döngü
    const once = anlikGoruntu([k.isler]);
    expect([...once.keys()].some((p) => p.includes("gizli.txt"))).toBe(false);
    yaz(join(tmp, "dis/gizli.txt"), "degisti"); // bağın ardındaki dosya: görüntünün dışı
    expect(karsilastir(once, anlikGoruntu([k.isler]), [])).toEqual([]);
    rmSync(join(k.isler, "is1/dis"));
    symlinkSync(join(tmp, "baska"), join(k.isler, "is1/dis"));
    expect(karsilastir(once, anlikGoruntu([k.isler]), [])).toEqual([{ yol: join(gercekTmp, "isler/is1/dis"), tur: "degisti" }]);
  });

  it("20 MB üstü dosya okunmaz; boyut/mtime ile karşılaştırılır", () => {
    const buyuk = join(k.isler, "is1/buyuk.bin");
    yaz(buyuk, Buffer.alloc(20 * 1024 * 1024 + 1));
    const n = { v: 0 };
    const once = anlikGoruntu([join(k.isler, "is1")], okuma(n));
    const kucukSayisi = 2; // metin.txt + taslak/kurgu.json
    expect(n.v).toBe(kucukSayisi);
    expect(karsilastir(once, anlikGoruntu([join(k.isler, "is1")], okuma(n)), [])).toEqual([]);
    const t = new Date(Date.now() + 5000);
    utimesSync(buyuk, t, t);
    expect(karsilastir(once, anlikGoruntu([join(k.isler, "is1")]), [])).toEqual([{ yol: join(gercekTmp, "isler/is1/buyuk.bin"), tur: "degisti" }]);
  });

  it("dosya başına tek okuma", () => {
    const n = { v: 0 };
    anlikGoruntu([k.isler], okuma(n));
    expect(n.v).toBe(3);
  });
});

describe("Butunluk.korumali", () => {
  it("ihlal yoksa değeri döndürür; izinli yazı ihlal değil", async () => {
    const b = new Butunluk(k);
    const v = await b.korumali([join(k.isler, "is1/taslak")], async () => {
      yaz(join(k.isler, "is1/taslak/kurgu.json"), "yeni");
      return 7;
    });
    expect(v).toBe(7);
    expect(b.kilitli).toBe(false);
  });

  it("bin/kontrol.py'ye bir bayt: KapiIhlali, depoDuzeyi, kilitli; sonraki çağrı Kilitli ve çalışmaz", async () => {
    const b = new Butunluk(k);
    const hata = await b
      .korumali([], async () => {
        appendFileSync(join(k.depo, "bin/kontrol.py"), "#");
      })
      .catch((e) => e);
    expect(hata).toBeInstanceOf(KapiIhlali);
    expect(hata.depoDuzeyi).toBe(true);
    expect(hata.ihlaller).toEqual([{ yol: join(gercekTmp, "depo/bin/kontrol.py"), tur: "degisti" }]);
    expect(b.kilitli).toBe(true);
    let calisti = false;
    await expect(b.korumali([], async () => void (calisti = true))).rejects.toBeInstanceOf(Kilitli);
    expect(calisti).toBe(false);
  });

  it("ayar.json değişimi depo düzeyi", async () => {
    const b = new Butunluk(k);
    const hata = await b.korumali([], async () => yaz(join(k.depo, "ayar.json"), "{\"a\":1}")).catch((e) => e);
    expect(hata.depoDuzeyi).toBe(true);
  });

  it("korunan olup henüz olmayan depo yolunun sonradan oluşması 'eklendi' ve depo düzeyi", async () => {
    const b = new Butunluk(k);
    const hata = await b.korumali([], async () => yaz(join(k.depo, "montaj/kur.py"), "x")).catch((e) => e);
    expect(hata).toBeInstanceOf(KapiIhlali);
    expect(hata.depoDuzeyi).toBe(true);
    // Depo kökünün girdi listesi de değişti (yeni `montaj` adı): kökün kendisi ayrıca "degisti" olarak raporlanır.
    expect(hata.ihlaller).toEqual([
      { yol: join(gercekTmp, "depo"), tur: "degisti" },
      { yol: join(gercekTmp, "depo/montaj/kur.py"), tur: "eklendi" },
    ]);
  });

  it("kuyruk/x/onaylanan.jsonl'a satır: kök düzeyi, kilitlemez", async () => {
    const b = new Butunluk(k);
    const hata = await b.korumali([], async () => appendFileSync(join(k.kuyruk, "x/onaylanan.jsonl"), "{}\n")).catch((e) => e);
    expect(hata).toBeInstanceOf(KapiIhlali);
    expect(hata.depoDuzeyi).toBe(false);
    expect(b.kilitli).toBe(false);
    await expect(b.korumali([], async () => 1)).resolves.toBe(1);
  });

  it("islenen.jsonl değişimi kök düzeyi", async () => {
    const b = new Butunluk(k);
    const hata = await b.korumali([], async () => appendFileSync(k.islenen, "s\n")).catch((e) => e);
    expect(hata.depoDuzeyi).toBe(false);
    expect(hata.ihlaller[0].yol).toBe(join(gercekTmp, "islenen.jsonl"));
  });

  it("başka işin metin.txt'si ihlal; aynı işte kanca/A/cekimler.json eklenmesi 'eklendi'", async () => {
    const b = new Butunluk(k);
    const izin = [join(k.isler, "is1/taslak")];
    const h1 = await b.korumali(izin, async () => appendFileSync(join(k.isler, "is2/metin.txt"), "!")).catch((e) => e);
    expect(h1.ihlaller).toEqual([{ yol: join(gercekTmp, "isler/is2/metin.txt"), tur: "degisti" }]);
    const h2 = await b.korumali(izin, async () => yaz(join(k.isler, "is1/kanca/A/cekimler.json"), "[]")).catch((e) => e);
    expect(h2.ihlaller).toEqual([{ yol: join(gercekTmp, "isler/is1/kanca/A/cekimler.json"), tur: "eklendi" }]);
    expect(b.kilitli).toBe(false);
  });

  it("is fırlatır ve ihlal varsa KapiIhlali kazanır; ihlal yoksa is'in hatası aynen yükselir", async () => {
    const b = new Butunluk(k);
    const h = await b
      .korumali([], async () => {
        yaz(join(k.isler, "is2/metin.txt"), "bozuk");
        throw new Error("is patladı");
      })
      .catch((e) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    const ozgun = new TypeError("kendi hatası");
    await expect(b.korumali([], () => Promise.reject(ozgun))).rejects.toBe(ozgun);
    await expect(
      b.korumali([], () => {
        throw ozgun; // eşzamanlı fırlatma da yakalanır
      }),
    ).rejects.toBe(ozgun);
  });

  it("is fırlatırken yapılan depo değişikliği de yakalanır ve kilitler", async () => {
    const b = new Butunluk(k);
    const h = await b
      .korumali([], async () => {
        rmSync(join(k.depo, "motor.sh"));
        throw new Error("x");
      })
      .catch((e) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect(h.ihlaller.find((i: { yol: string }) => i.yol === join(gercekTmp, "depo/motor.sh"))?.tur).toBe("silindi");
    expect(b.kilitli).toBe(true);
  });

  it("kilit_nedeni_alicisi", async () => {
    const b = new Butunluk(k);
    expect(b.kilitNedeni).toBeNull();
    b.kilitle("a\u202Eb");
    expect(b.kilitNedeni).toBe("a b");
    expect(nedenTemizle("x\n\n y\u2028z".padEnd(300, "q"))).toHaveLength(200);
    await expect(b.korumali([], async () => {})).rejects.toMatchObject({ name: "Kilitli", message: KILIT_ILETISI });
  });

  it("kilitli dışarıdan atanamaz", async () => {
    const b = new Butunluk(k);
    await b.korumali([], async () => appendFileSync(join(k.depo, "ayar.json"), " ")).catch(() => {});
    expect(b.kilitli).toBe(true);
    expect(() => {
      (b as unknown as { kilitli: boolean }).kilitli = false;
    }).toThrow();
    expect(b.kilitli).toBe(true);
  });

  it("kök sembolik bağsa kurucu hata fırlatır; sembolik bağlı üst dizin sorun değil", () => {
    rmSync(k.kuyruk, { recursive: true });
    symlinkSync(join(tmp, "isler"), k.kuyruk);
    expect(() => new Butunluk(k)).toThrow(/kök sembolik bağ olamaz: kuyruk/);
    rmSync(k.kuyruk);
    mkdirSync(k.kuyruk);
    expect(() => new Butunluk(k)).not.toThrow();
  });

  describe("izinli alanı sembolik/sert bağla genişletme", () => {
    const izin = () => [join(k.isler, "is1/taslak")];

    it("A: taslak -> ../.. sonra bin/kontrol.py ve kuyruk düzenlenir: depo düzeyi, kilit", async () => {
      const b = new Butunluk(k);
      const h = await b
        .korumali(izin(), async () => {
          rmSync(join(k.isler, "is1/taslak"), { recursive: true });
          symlinkSync("../..", join(k.isler, "is1/taslak"));
          appendFileSync(join(k.depo, "bin/kontrol.py"), "#");
          appendFileSync(join(k.kuyruk, "x/onaylanan.jsonl"), "{}\n");
        })
        .catch((e) => e);
      expect(h).toBeInstanceOf(KapiIhlali);
      expect(h.depoDuzeyi).toBe(true);
      expect(b.kilitli).toBe(true);
      const yollar = h.ihlaller.map((i: { yol: string }) => i.yol);
      expect(yollar).toContain(join(gercekTmp, "depo/bin/kontrol.py"));
      expect(yollar).toContain(join(gercekTmp, "kuyruk/x/onaylanan.jsonl"));
      expect(yollar).toContain(join(gercekTmp, "isler/is1/taslak"));
    });

    it("B: taslak -> depo/bin sonra kontrol.py düzenlenir: depo düzeyi, kilit", async () => {
      const b = new Butunluk(k);
      const h = await b
        .korumali(izin(), async () => {
          rmSync(join(k.isler, "is1/taslak"), { recursive: true });
          symlinkSync(join(k.depo, "bin"), join(k.isler, "is1/taslak"));
          appendFileSync(join(k.isler, "is1/taslak/kontrol.py"), "#");
        })
        .catch((e) => e);
      expect(h.depoDuzeyi).toBe(true);
      expect(b.kilitli).toBe(true);
      expect(h.ihlaller.map((i: { yol: string }) => i.yol)).toContain(join(gercekTmp, "depo/bin/kontrol.py"));
    });

    it("izinli kök henüz yokken sembolik bağ olarak yaratılırsa depo düzeyi", async () => {
      const b = new Butunluk(k);
      const h = await b
        .korumali([join(k.isler, "is1/yeni")], async () => symlinkSync(k.depo, join(k.isler, "is1/yeni")))
        .catch((e) => e);
      expect(h).toBeInstanceOf(KapiIhlali);
      expect(h.depoDuzeyi).toBe(true);
    });

    it("taslak/x -> ../metin.txt (üzerinden yazmadan) ihlal", async () => {
      const b = new Butunluk(k);
      const h = await b.korumali(izin(), async () => symlinkSync("../metin.txt", join(k.isler, "is1/taslak/x"))).catch((e) => e);
      expect(h).toBeInstanceOf(KapiIhlali);
      expect(h.ihlaller).toEqual([{ yol: join(gercekTmp, "isler/is1/taslak/x"), tur: "eklendi" }]);
    });

    it("taslak/h -> bin/kontrol.py sert bağı ihlal", async () => {
      const b = new Butunluk(k);
      const h = await b.korumali(izin(), async () => linkSync(join(k.depo, "bin/kontrol.py"), join(k.isler, "is1/taslak/h"))).catch((e) => e);
      expect(h).toBeInstanceOf(KapiIhlali);
      expect(h.ihlaller.map((i: { yol: string }) => i.yol)).toContain(join(gercekTmp, "isler/is1/taslak/h"));
    });

    it.skipIf(!MKFIFO_VAR)("taslak içinde FIFO ihlal (iş düzeyi)", async () => {
      const b = new Butunluk(k);
      let yazici: ChildProcess | undefined;
      try {
        const h = await b
          .korumali(izin(), async () => {
            fifoYap(join(k.isler, "is1/taslak/x.json"));
            yazici = fifoYazicisi(join(k.isler, "is1/taslak/x.json"));
          })
          .catch((e) => e);
        expect(h).toBeInstanceOf(KapiIhlali);
        expect(h.depoDuzeyi).toBe(false);
        expect(h.ihlaller).toEqual([{ yol: join(gercekTmp, "isler/is1/taslak/x.json"), tur: "eklendi" }]);
      } finally {
        yazici?.kill("SIGKILL");
      }
    });

    it("taslak düz dosyayla değiştirilirse depo düzeyi ve kilit", async () => {
      const b = new Butunluk(k);
      const h = await b
        .korumali(izin(), async () => {
          rmSync(join(k.isler, "is1/taslak"), { recursive: true });
          writeFileSync(join(k.isler, "is1/taslak"), "dosya");
        })
        .catch((e) => e);
      expect(h).toBeInstanceOf(KapiIhlali);
      expect(h.depoDuzeyi).toBe(true);
      expect(b.kilitli).toBe(true);
    });

    it.skipIf(!MKFIFO_VAR)("taslak FIFO ile değiştirilirse depo düzeyi ve kilit", async () => {
      const b = new Butunluk(k);
      let yazici: ChildProcess | undefined;
      try {
        const h = await b
          .korumali(izin(), async () => {
            rmSync(join(k.isler, "is1/taslak"), { recursive: true });
            fifoYap(join(k.isler, "is1/taslak"));
            yazici = fifoYazicisi(join(k.isler, "is1/taslak"));
          })
          .catch((e) => e);
        expect(h).toBeInstanceOf(KapiIhlali);
        expect(h.depoDuzeyi).toBe(true);
        expect(b.kilitli).toBe(true);
      } finally {
        yazici?.kill("SIGKILL");
      }
    });

    it("{dosya}: ekleme serbest; sert bağla değiştirme ihlal; sembolik bağ depo düzeyi", async () => {
      const olay = join(k.isler, "is1/olaylar.jsonl");
      yaz(olay, "{}\n");
      const b = new Butunluk(k);
      await expect(b.korumali([{ dosya: olay }], async () => appendFileSync(olay, "{}\n"))).resolves.toBeUndefined();
      const h = await b
        .korumali([{ dosya: olay }], async () => {
          rmSync(olay);
          linkSync(join(k.depo, "bin/kontrol.py"), olay);
        })
        .catch((e) => e);
      expect(h).toBeInstanceOf(KapiIhlali);
      expect(h.ihlaller.map((i: { yol: string }) => i.yol)).toContain(join(gercekTmp, "isler/is1/olaylar.jsonl"));
      const b2 = new Butunluk(k);
      rmSync(olay);
      yaz(olay, "{}\n");
      const h2 = await b2
        .korumali([{ dosya: olay }], async () => {
          rmSync(olay);
          symlinkSync(join(k.depo, "bin/kontrol.py"), olay);
        })
        .catch((e) => e);
      expect(h2.depoDuzeyi).toBe(true);
      expect(b2.kilitli).toBe(true);
    });

    it("{dosya} yolunda dizin oluşursa ihlal (iş düzeyi)", async () => {
      const olay = join(k.isler, "is1/olaylar.jsonl");
      const b = new Butunluk(k);
      const h = await b.korumali([{ dosya: olay }], async () => mkdirSync(olay)).catch((e) => e);
      expect(h).toBeInstanceOf(KapiIhlali);
      expect(h.depoDuzeyi).toBe(false);
    });

    it.skipIf(!MKFIFO_VAR)("{dosya} yolunda FIFO oluşursa ihlal (iş düzeyi)", async () => {
      const olay = join(k.isler, "is1/olaylar.jsonl");
      const b = new Butunluk(k);
      let yazici: ChildProcess | undefined;
      try {
        const h = await b
          .korumali([{ dosya: olay }], async () => {
            fifoYap(olay);
            yazici = fifoYazicisi(olay);
          })
          .catch((e) => e);
        expect(h).toBeInstanceOf(KapiIhlali);
        expect(h.depoDuzeyi).toBe(false);
      } finally {
        yazici?.kill("SIGKILL");
      }
    });

    it("izinli dosya (olaylar.jsonl) olarak var olmayıp sonradan oluşması ihlal değil", async () => {
      const b = new Butunluk(k);
      await expect(b.korumali([{ dosya: join(k.isler, "is1/olaylar.jsonl") }], async () => yaz(join(k.isler, "is1/olaylar.jsonl"), "{}\n"))).resolves.toBeUndefined();
    });
  });

  it("korunan dizinin kipi (chmod 777) ihlal ve depo düzeyi", async () => {
    const b = new Butunluk(k);
    const h = await b.korumali([], async () => chmodSync(join(k.depo, "bin"), 0o777)).catch((e) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect(h.depoDuzeyi).toBe(true);
    expect(h.ihlaller).toEqual([{ yol: join(gercekTmp, "depo/bin"), tur: "degisti" }]);
  });

  it("korunan kökün altına boş dizin eklenmesi: depo düzeyi; işte boş kanca/ iş düzeyi; boş dizin silinmesi", async () => {
    const b = new Butunluk(k);
    const h = await b.korumali([], async () => mkdirSync(join(k.depo, "bin/bos"))).catch((e) => e);
    expect(h.depoDuzeyi).toBe(true);
    expect(h.ihlaller).toEqual([{ yol: join(gercekTmp, "depo/bin/bos"), tur: "eklendi" }]);
    const b2 = new Butunluk(k);
    const h2 = await b2.korumali([join(k.isler, "is1/taslak")], async () => mkdirSync(join(k.isler, "is1/kanca"))).catch((e) => e);
    expect(h2.depoDuzeyi).toBe(false);
    expect(h2.ihlaller).toEqual([{ yol: join(gercekTmp, "isler/is1/kanca"), tur: "eklendi" }]);
    mkdirSync(join(k.isler, "is2/bos"));
    const b3 = new Butunluk(k);
    const h3 = await b3.korumali([], async () => rmSync(join(k.isler, "is2/bos"), { recursive: true })).catch((e) => e);
    expect(h3.ihlaller).toEqual([{ yol: join(gercekTmp, "isler/is2/bos"), tur: "silindi" }]);
  });

  it("taslak altında dizin eklemek serbest", async () => {
    const b = new Butunluk(k);
    await expect(b.korumali([join(k.isler, "is1/taslak")], async () => mkdirSync(join(k.isler, "is1/taslak/alt")))).resolves.toBeUndefined();
  });

  it("korunan depo yolu sembolik bağsa kurucu hata fırlatır", () => {
    symlinkSync(join(tmp, "isler"), join(k.depo, "montaj"));
    expect(() => new Butunluk(k)).toThrow(/korunan yol sembolik bağ olamaz: .*montaj/);
    rmSync(join(k.depo, "montaj"));
    rmSync(join(k.depo, "bin"), { recursive: true });
    symlinkSync(join(tmp, "isler"), join(k.depo, "bin"));
    expect(() => new Butunluk(k)).toThrow(/korunan yol sembolik bağ olamaz: .*bin/);
  });

  it("iç içe çağrı Error fırlatır ve dıştaki çağrıyı bozmaz", async () => {
    const b = new Butunluk(k);
    const dis = b.korumali([], async () => {
      await expect(b.korumali([], async () => 1)).rejects.toThrow(/iç içe/);
      return "tamam";
    });
    await expect(dis).resolves.toBe("tamam");
    await expect(b.korumali([], async () => 2)).resolves.toBe(2); // sonra yeniden kullanılabilir
  });

  it("is sırasında kök boşken sonradan oluşan kök dizin (kuyruk) eklendi sayılır", async () => {
    rmSync(k.kesif, { recursive: true, force: true });
    const b = new Butunluk(k);
    const h = await b.korumali([], async () => yaz(join(k.kesif, "kesif1/a.json"), "{}")).catch((e) => e);
    expect(h.ihlaller).toEqual([{ yol: join(gercekTmp, "kesif/kesif1/a.json"), tur: "eklendi" }]);
    expect(h.depoDuzeyi).toBe(false);
  });
});

describe("araç yolları (ekKorunanlar / yolDizinleri)", () => {
  let arac: string;
  let yolDizini: string;
  beforeEach(() => {
    yolDizini = join(tmp, "yol1");
    arac = join(yolDizini, "ffmpeg");
    yaz(arac, "#!/bin/sh\necho ffmpeg\n");
    chmodSync(arac, 0o755);
    yaz(join(yolDizini, "ls"), "x");
  });

  it("korunan araç ikilisinin değişimi depo düzeyi ihlal ve kilit (okuma/çalıştırma değil)", async () => {
    const b = new Butunluk(k, { ekKorunanlar: [arac], yolDizinleri: [yolDizini] });
    await expect(b.korumali([], async () => void readFileSync(arac))).resolves.toBeUndefined();
    const h = await b.korumali([], async () => appendFileSync(arac, "# kotu\n")).catch((e: unknown) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect((h as KapiIhlali).depoDuzeyi).toBe(true);
    expect((h as KapiIhlali).ihlaller).toEqual([{ yol: join(gercekTmp, "yol1/ffmpeg"), tur: "degisti" }]);
    expect(b.kilitli).toBe(true);
  });

  it("araç yoluna sembolik bağ konup hedefi değiştirilirse bağın kendisi yakalanır", async () => {
    const bag = join(yolDizini, "ffprobe");
    symlinkSync(arac, bag);
    const b = new Butunluk(k, { ekKorunanlar: [bag, arac] });
    const h = await b
      .korumali([], async () => {
        rmSync(bag);
        symlinkSync(join(yolDizini, "ls"), bag);
      })
      .catch((e: unknown) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect((h as KapiIhlali).depoDuzeyi).toBe(true);
    expect((h as KapiIhlali).ihlaller.map((i) => i.yol)).toEqual([join(gercekTmp, "yol1/ffprobe")]);
  });

  it("PATH dizinine yeni bir ikili konması depo düzeyi ihlal ve kilit; .DS_Store ve mevcut girdinin içeriği değil", async () => {
    const b = new Butunluk(k, { yolDizinleri: [yolDizini] });
    await b.korumali([], async () => {
      yaz(join(yolDizini, ".DS_Store"), "finder");
      appendFileSync(join(yolDizini, "ls"), "y"); // dizin yalnız girdi adlarıyla korunur
    });
    expect(b.kilitli).toBe(false);
    const h = await b.korumali([], async () => yaz(join(yolDizini, "bash"), "#!/bin/sh\n")).catch((e: unknown) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect((h as KapiIhlali).depoDuzeyi).toBe(true);
    expect((h as KapiIhlali).ihlaller).toEqual([{ yol: join(gercekTmp, "yol1"), tur: "degisti" }]);
    expect(b.kilitli).toBe(true);
  });

  it("PATH dizini sembolik bağsa gerçek yolunun listesi izlenir; sonradan beliren PATH dizini 'eklendi' ve depo düzeyi", async () => {
    const bag = join(tmp, "yol-bag");
    symlinkSync(yolDizini, bag);
    const b = new Butunluk(k, { yolDizinleri: [bag, join(tmp, "henuz-yok")] });
    const h = await b
      .korumali([], async () => {
        yaz(join(yolDizini, "node"), "x");
        yaz(join(tmp, "henuz-yok/ikili"), "x");
      })
      .catch((e: unknown) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect((h as KapiIhlali).depoDuzeyi).toBe(true);
    expect((h as KapiIhlali).ihlaller.map((i) => `${i.tur}:${i.yol.slice(gercekTmp.length)}`)).toEqual(["eklendi:/henuz-yok", "degisti:/yol1"]);
  });
});

describe("depo kökü (listesi ve doğrudan altındaki dosyalar)", () => {
  it("kökte yeni pyproject.toml / uv.toml: depo düzeyi ihlal ve kilit", async () => {
    for (const ad of ["pyproject.toml", "uv.toml"]) {
      const b = new Butunluk(k);
      const h = await b.korumali([], async () => yaz(join(k.depo, ad), "[tool]\n")).catch((e: unknown) => e);
      expect(h, ad).toBeInstanceOf(KapiIhlali);
      expect((h as KapiIhlali).depoDuzeyi).toBe(true);
      expect((h as KapiIhlali).ihlaller.map((i) => i.yol)).toEqual([join(gercekTmp, "depo"), join(gercekTmp, `depo/${ad}`)]);
      expect(b.kilitli).toBe(true);
      rmSync(join(k.depo, ad));
    }
  });

  it("kökteki herhangi bir düz dosyanın içeriği (listede olmayan README) ve yeni kök dizini korunur", async () => {
    yaz(join(k.depo, "README.md"), "a");
    const b = new Butunluk(k);
    const h = await b.korumali([], async () => writeFileSync(join(k.depo, "README.md"), "b")).catch((e: unknown) => e);
    expect((h as KapiIhlali).depoDuzeyi).toBe(true);
    const b2 = new Butunluk(k);
    const h2 = await b2.korumali([], async () => mkdirSync(join(k.depo, "yeni-dizin"))).catch((e: unknown) => e);
    expect(h2).toBeInstanceOf(KapiIhlali);
    expect((h2 as KapiIhlali).depoDuzeyi).toBe(true);
  });

  it("alt dizine inilmez: korunmayan kök alt dizininin içi (depo/notlar), .DS_Store ve okuma yanlış alarm değil", async () => {
    yaz(join(k.depo, "notlar/a.txt"), "a");
    yaz(join(k.depo, "README.md"), "a");
    const b = new Butunluk(k);
    await b.korumali([], async () => {
      appendFileSync(join(k.depo, "notlar/a.txt"), "b");
      yaz(join(k.depo, "notlar/yeni.txt"), "c");
      yaz(join(k.depo, ".DS_Store"), "finder");
      mkdirSync(join(k.depo, ".pytest_cache")); // pytest'in kendiliğinden açtığı önbellek
      readFileSync(join(k.depo, "README.md"));
    });
    expect(b.kilitli).toBe(false);
  });

  it("kök kayıt dosyası (depo içindeki islenen.jsonl) kök düzeyi kalır: kilitlemez", async () => {
    const kk: Kokler = { ...k, islenen: join(k.depo, "islenen.jsonl") };
    yaz(kk.islenen, "");
    const b = new Butunluk(kk);
    const h = await b.korumali([], async () => appendFileSync(kk.islenen, "{}\n")).catch((e: unknown) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect((h as KapiIhlali).depoDuzeyi).toBe(false);
    expect(b.kilitli).toBe(false);
  });
});

describe(".claude/worktrees dışlaması", () => {
  it.each(["oluşturma", "değiştirme", "silme"])("worktree dosyasında %s ihlal sayılmaz", (islem) => {
    const dosya = join(k.depo, ".claude/worktrees/x/a.txt");
    mkdirSync(dirname(dosya), { recursive: true });
    if (islem !== "oluşturma") yaz(dosya, "ilk");
    const b = new Butunluk(k);
    const once = b.anlikGoruntuAl();
    if (islem === "silme") rmSync(dosya);
    else yaz(dosya, "yeni içerik");
    expect(karsilastir(once, b.anlikGoruntuAl(), [])).toEqual([]);
  });

  it("worktrees dizini oluşup silindiğinde .claude girdi listesi değişmez", () => {
    const claude = join(k.depo, ".claude");
    const worktrees = join(claude, "worktrees");
    mkdirSync(claude);
    const b = new Butunluk(k, { yolDizinleri: [claude] });
    const once = b.anlikGoruntuAl();
    mkdirSync(worktrees);
    const varOlan = b.anlikGoruntuAl();
    rmSync(worktrees, { recursive: true });
    expect(karsilastir(once, varOlan, [])).toEqual([]);
    expect(karsilastir(varOlan, b.anlikGoruntuAl(), [])).toEqual([]);
  });

  it("worktrees sembolik bağının kendisi ve hedefi görüntüye girmez", () => {
    const claude = join(k.depo, ".claude");
    const hedef = join(tmp, "baska-depo");
    mkdirSync(claude);
    yaz(join(hedef, "a.txt"));
    const b = new Butunluk(k, { yolDizinleri: [claude] });
    const once = b.anlikGoruntuAl();
    symlinkSync(hedef, join(claude, "worktrees"));
    const sonra = b.anlikGoruntuAl();
    expect(karsilastir(once, sonra, [])).toEqual([]);
    expect(sonra.has(join(gercekTmp, "baska-depo/a.txt"))).toBe(false);
  });

  it("liste yolu olarak verilen worktrees bağı çözülmez", () => {
    const worktrees = join(k.depo, ".claude/worktrees");
    const hedef = join(tmp, "baska-depo");
    mkdirSync(dirname(worktrees));
    yaz(join(hedef, "bin/tool"));
    symlinkSync(hedef, worktrees);
    const b = new Butunluk(k, { yolDizinleri: [worktrees], ekKorunanlar: [join(worktrees, "bin/tool")] });
    const once = b.anlikGoruntuAl();
    yaz(join(hedef, "yeni.txt"));
    yaz(join(hedef, "bin/tool"), "değişti");
    expect(karsilastir(once, b.anlikGoruntuAl(), [])).toEqual([]);
  });

  it("depoKorunanlari üzerinden de worktree dosyaları okunmaz veya imzalanmaz", () => {
    const altYol = ".claude/worktrees/x/a.txt";
    yaz(join(k.depo, altYol));
    const okunanlar: string[] = [];
    const goruntu = anlikGoruntu(depoKorunanlari(k), (yol) => {
      okunanlar.push(yol);
      return readFileSync(yol);
    });
    const kok = join(gercekTmp, "depo/.claude/worktrees");
    expect(okunanlar).not.toContain(join(gercekTmp, "depo", altYol));
    expect([...goruntu.keys()].filter((yol) => yol === kok || yol.startsWith(`${kok}/`))).toEqual([]);
  });

  it.each([
    [".claude/settings.json", "degisti"],
    [".claude/skills/y/SKILL.md", "eklendi"],
    ["bin/worktrees/z.py", "eklendi"],
  ])("%s korunur (%s)", (goreliYol, tur) => {
    const dosya = join(k.depo, goreliYol);
    yaz(join(k.depo, ".claude/worktrees/x/a.txt"));
    if (tur === "degisti") yaz(dosya, "ilk");
    const b = new Butunluk(k);
    const once = b.anlikGoruntuAl();
    yaz(dosya, "yeni içerik");
    expect(karsilastir(once, b.anlikGoruntuAl(), [])).toEqual([{ yol: join(gercekTmp, "depo", goreliYol), tur }]);
  });
});

describe("gerçek depo", () => {
  it("tam görüntü (araçlar, PATH dizinleri, depo kökü) 3 sn altında; art arda iki görüntü ihlalsiz", () => {
    const gercek = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
    const bos = mkdtempSync(join(tmpdir(), "butunluk-gercek-tam-"));
    try {
      const kg: Kokler = {
        depo: gercek,
        isler: join(bos, "isler"),
        kuyruk: join(bos, "kuyruk"),
        inceleme: join(bos, "inceleme"),
        kesif: join(bos, "kesif"),
        islenen: join(bos, "islenen.jsonl"),
      };
      const araclar = motorAraclariniCoz(kg, process.env);
      const b = new Butunluk(kg, { ekKorunanlar: araclar.yollar, yolDizinleri: motorYolDizinleri(kg, process.env) });
      const t0 = performance.now();
      const g1 = b.anlikGoruntuAl();
      const sure = performance.now() - t0;
      expect(sure).toBeLessThan(3000);
      const g2 = b.anlikGoruntuAl();
      expect(karsilastir(g1, g2, [])).toEqual([]); // yanlış alarm yok
      const yollar = [...g1.keys()];
      expect(yollar).toContain(join(realpathSync.native(gercek), "motor.sh")); // kök dosyası
      expect(yollar).toContain(realpathSync.native(gercek)); // kökün kendisi (liste)
      expect(araclar.yollar.length).toBeGreaterThan(0);
      for (const d of motorYolDizinleri(kg, process.env)) if (existsSync(d)) expect(yollar).toContain(realpathSync.native(d)); // PATH dizin girdisi
    } finally {
      rmSync(bos, { recursive: true, force: true });
    }
  });

  it("motorAraclariniCoz: bulunamayan araç atlanır ve bildirilir", () => {
    const bos = mkdtempSync(join(tmpdir(), "butunluk-arac-"));
    try {
      const kg: Kokler = { depo: join(bos, "depo"), isler: join(bos, "i"), kuyruk: join(bos, "k"), inceleme: join(bos, "n"), kesif: join(bos, "e"), islenen: join(bos, "o") };
      const r = motorAraclariniCoz(kg, { HOME: bos });
      expect(r.yollar.length + r.bulunamayan.length).toBeGreaterThanOrEqual(9);
      expect(r.yollar.every((y) => y.startsWith("/"))).toBe(true);
    } finally {
      rmSync(bos, { recursive: true, force: true });
    }
  });

  it("depoKorunanlari hızlı taranır ve bin/kontrol.py'yi bulur (salt okunur)", () => {
    const gercek = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
    const bos = mkdtempSync(join(tmpdir(), "butunluk-gercek-"));
    try {
      const kg: Kokler = {
        depo: gercek,
        isler: join(bos, "isler"),
        kuyruk: join(bos, "kuyruk"),
        inceleme: join(bos, "inceleme"),
        kesif: join(bos, "kesif"),
        islenen: join(bos, "islenen.jsonl"),
      };
      const t0 = performance.now();
      const g = anlikGoruntu(depoKorunanlari(kg));
      const sure = performance.now() - t0;
      expect(sure).toBeLessThan(3000);
      expect([...g.keys()]).toContain(join(realpathSync.native(gercek), "bin/kontrol.py"));
      expect(existsSync(join(gercek, "bin/kontrol.py"))).toBe(true);
    } finally {
      rmSync(bos, { recursive: true, force: true });
    }
  });
});

describe("Butunluk.kilitle", () => {
  it("kalıcı kilit koyar: korumali Kilitli fırlatır ve işi çalıştırmaz", async () => {
    const b = new Butunluk(k);
    expect(b.kilitli).toBe(false);
    b.kilitle("başka işin kaydı kurcalandı");
    expect(b.kilitli).toBe(true);
    let calisti = false;
    await expect(b.korumali([], async () => void (calisti = true))).rejects.toBeInstanceOf(Kilitli);
    expect(calisti).toBe(false);
    expect(() => b.kilitle("  ")).toThrow();
  });

  it("kalıcı işaret: <isler>/.arayuz.kilitli { neden, zaman } yazılır; ikinci kilitleme ilkini korur", () => {
    const b = new Butunluk(k);
    b.kilitle("ilk neden");
    const yol = join(k.isler, KILIT_ISARETI_ADI);
    const j = JSON.parse(readFileSync(yol, "utf8")) as { neden: string; zaman: string };
    expect(j.neden).toBe("ilk neden");
    expect(Number.isNaN(Date.parse(j.zaman))).toBe(false);
    b.kilitle("ikinci neden");
    expect((JSON.parse(readFileSync(yol, "utf8")) as { neden: string }).neden).toBe("ilk neden");
  });

  it("depo düzeyi ihlal de işareti yazar; işaret ihlal listesine girmez; işaretli kökte yeni kapı yanlış alarm vermez", async () => {
    const b = new Butunluk(k);
    const h = await b.korumali([], async () => appendFileSync(join(k.depo, "bin/kontrol.py"), "#")).catch((e: unknown) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect((h as KapiIhlali).ihlaller.map((i) => i.yol)).toEqual([join(gercekTmp, "depo/bin/kontrol.py")]);
    expect(existsSync(join(k.isler, KILIT_ISARETI_ADI))).toBe(true);
    // işaret yerindeyken (sunucu yeniden başlatılmış gibi) yeni bir kapı işaret yüzünden ihlal görmez
    const b2 = new Butunluk(k);
    await expect(b2.korumali([], async () => 7)).resolves.toBe(7);
  });

  it("kapı çalışırken kilitle(): işaret kapı bitince yazılır, ihlal sayılmaz", async () => {
    const b = new Butunluk(k);
    const sonuc = await b.korumali([], async () => {
      b.kilitle("kapı sürerken kilit");
      expect(existsSync(join(k.isler, KILIT_ISARETI_ADI))).toBe(false);
      return 5;
    });
    expect(sonuc).toBe(5);
    expect(JSON.parse(readFileSync(join(k.isler, KILIT_ISARETI_ADI), "utf8"))).toMatchObject({ neden: "kapı sürerken kilit" });
  });

  it("işaret yazılamazsa bellek kilidi kalır ve fırlatılan KapiIhlali bozulmaz", async () => {
    yaz(join(tmp, "dosya"), "x");
    const b = new Butunluk({ ...k, isler: join(tmp, "dosya", "isler") });
    const h = await b.korumali([], async () => appendFileSync(join(k.depo, "bin/kontrol.py"), "#")).catch((e: unknown) => e);
    expect(h).toBeInstanceOf(KapiIhlali);
    expect(b.kilitli).toBe(true);
  });
});
