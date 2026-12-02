import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Kokler } from "../src/yollar.js";
import { Cakisma } from "../src/hatalar.js";
import type { Olay } from "../src/tipler.js";
import { olaylariOku, kesifOlaylariOku } from "../src/durum.js";
import {
  OlayYayini,
  Rezervasyon,
  Sira,
  isKanali,
  kaydetVeYayinla,
  kesifKanali,
  kesifKaydetVeYayinla,
} from "../src/sira.js";

const bekle = (ms: number) => new Promise<void>((c) => setTimeout(c, ms));

function ertelenmis() {
  let coz!: () => void;
  const s = new Promise<void>((c) => (coz = c));
  return { s, coz };
}

describe("Sira", () => {
  it("iki iş art arda çalışır, üst üste binmez", async () => {
    const q = new Sira();
    const zam: Record<string, number> = {};
    const is = (ad: string) => async () => {
      zam[ad + "-bas"] = Date.now();
      await bekle(40);
      zam[ad + "-bit"] = Date.now();
      return ad;
    };
    const [a, b] = await Promise.all([q.ekle("a", is("a")), q.ekle("b", is("b"))]);
    expect([a, b]).toEqual(["a", "b"]);
    expect(zam["b-bas"]).toBeGreaterThanOrEqual(zam["a-bit"]!);
  });

  it("calisan ve bekleyenler doğru raporlanır", async () => {
    const q = new Sira();
    const d = ertelenmis();
    const a = q.ekle("a", () => d.s);
    const b = q.ekle("b", async () => 1);
    const c = q.ekle("c", async () => 2);
    expect(q.calisan()).toBe("a");
    expect(q.bekleyenler()).toEqual(["b", "c"]);
    d.coz();
    await Promise.all([a, b, c]);
    expect(q.calisan()).toBeNull();
    expect(q.bekleyenler()).toEqual([]);
  });

  it("sirala tam listeyi atomik değiştirir ve eş etiketli işleri kendi sırasında tutar", async () => {
    const q = new Sira();
    const d = ertelenmis();
    const calisan = q.ekle("a", () => d.s);
    const kosanlar: number[] = [];
    const bekleyenler = ["x", "y", "x"].map((etiket, i) => q.ekle(etiket, async () => { kosanlar.push(i); }));
    try {
      expect(() => q.sirala(["y", "x", "y"])).toThrow(Cakisma);
      expect(q.bekleyenler()).toEqual(["x", "y", "x"]);
      q.sirala(["y", "x", "x"]);
      expect(q.calisan()).toBe("a");
      expect(q.bekleyenler()).toEqual(["y", "x", "x"]);
    } finally {
      d.coz();
      await Promise.all([calisan, ...bekleyenler]);
    }
    expect(kosanlar).toEqual([1, 0, 2]);
  });

  it("ilki reddedilse de ikincisi çalışır", async () => {
    const q = new Sira();
    const a = q.ekle("a", async () => {
      throw new Error("patladı");
    });
    const b = q.ekle("b", async () => "tamam");
    await expect(a).rejects.toThrow("patladı");
    await expect(b).resolves.toBe("tamam");
  });

  it("eşzamanlı fırlatan iş de sırayı durdurmaz", async () => {
    const q = new Sira();
    const a = q.ekle("a", (() => {
      throw new Error("eşzamanlı");
    }) as () => Promise<never>);
    const b = q.ekle("b", async () => "tamam");
    await expect(a).rejects.toThrow("eşzamanlı");
    await expect(b).resolves.toBe("tamam");
  });

  it("iptal çalışanın sinyalini keser, bekleyeni hiç başlatmaz", { timeout: 1000 }, async () => {
    const q = new Sira();
    let bBasladi = false;
    const a = q.ekle(
      "a",
      (sinyal) =>
        new Promise<string>((_coz, red) => {
          sinyal.addEventListener("abort", () => red(new Error("kesildi")));
        }),
    );
    const b = q.ekle("b", async () => {
      bBasladi = true;
      return 1;
    });
    const bSonuc = b.then(
      () => "çözüldü",
      (e: unknown) => e,
    );
    expect(q.iptal("b")).toBe(true);
    expect(q.bekleyenler()).toEqual([]);
    const e = await bSonuc;
    expect(e).toBeInstanceOf(Cakisma);
    expect((e as Error).message).toBe("iptal edildi");
    expect(q.iptal("a")).toBe(true);
    await expect(a).rejects.toThrow("kesildi");
    await q.bosalt();
    expect(bBasladi).toBe(false);
    expect(q.iptal("yok")).toBe(false);
  });

  it("aynı etiketli tüm bekleyenler iptal edilir", async () => {
    const q = new Sira();
    const d = ertelenmis();
    const a = q.ekle("a", () => d.s);
    const x1 = q.ekle("x", async () => 1).catch((e: unknown) => e);
    const y = q.ekle("y", async () => 2);
    const x2 = q.ekle("x", async () => 3).catch((e: unknown) => e);
    expect(q.iptal("x")).toBe(true);
    expect(q.bekleyenler()).toEqual(["y"]);
    expect(await x1).toBeInstanceOf(Cakisma);
    expect(await x2).toBeInstanceOf(Cakisma);
    d.coz();
    await a;
    await expect(y).resolves.toBe(2);
  });

  it("sinyali izlemeyen iş bitince sıra sürer", async () => {
    const q = new Sira();
    let aBitti = 0;
    let bBasladi = 0;
    const a = q.ekle("a", async () => {
      await bekle(30);
      aBitti = Date.now();
      return "a";
    });
    const b = q.ekle("b", async () => {
      bBasladi = Date.now();
      return "b";
    });
    q.iptal("a");
    await expect(a).resolves.toBe("a");
    await expect(b).resolves.toBe("b");
    expect(bBasladi).toBeGreaterThanOrEqual(aBitti);
  });

  it("iptal çalışanla aynı etiketli bekleyeni de düşürür; başka etiket sürer", async () => {
    const q = new Sira();
    let x2Basladi = false;
    const x1 = q.ekle(
      "X",
      (sinyal) =>
        new Promise<string>((_c, red) => {
          // is mikro görevde başlar: iptal önce gelmiş olabilir.
          if (sinyal.aborted) red(new Error("kesildi"));
          else sinyal.addEventListener("abort", () => red(new Error("kesildi")));
        }),
    );
    const x2 = q.ekle("X", async () => {
      x2Basladi = true;
      return 1;
    });
    const y = q.ekle("Y", async () => "y");
    const x2Sonuc = x2.catch((e: unknown) => e);
    const x1Sonuc = x1.catch((e: unknown) => e);
    expect(q.iptal("X")).toBe(true);
    expect(await x2Sonuc).toBeInstanceOf(Cakisma);
    expect((await x1Sonuc as Error).message).toBe("kesildi");
    await expect(y).resolves.toBe("y");
    expect(x2Basladi).toBe(false);
  });

  it("ekle dönmeden is çalışmaz; calisan hemen bildirir, bekleyenler içermez", async () => {
    const q = new Sira();
    let basladi = false;
    const p = q.ekle("a", async () => {
      basladi = true;
    });
    expect(basladi).toBe(false);
    expect(q.calisan()).toBe("a");
    expect(q.bekleyenler()).toEqual([]);
    await p;
    expect(basladi).toBe(true);
    expect(q.calisan()).toBeNull();
  });

  it("is içinden ekle çağrısı üst üste binmeden sonra çalışır", async () => {
    const q = new Sira();
    const sira: string[] = [];
    let ic!: Promise<void>;
    await q.ekle("dis", async () => {
      ic = q.ekle("ic", async () => {
        sira.push("ic");
      });
      await bekle(20);
      sira.push("dis-bit");
    });
    await ic;
    expect(sira).toEqual(["dis-bit", "ic"]);
  });

  it("bosalt boştayken hemen, doluyken iş bitince çözülür", async () => {
    const q = new Sira();
    await q.bosalt();
    let bitti = false;
    void q.ekle("a", async () => {
      await bekle(30);
      bitti = true;
    });
    await q.bosalt();
    expect(bitti).toBe(true);
  });
});

describe("Sira ön koşusu", () => {
  it.each(["duraklat", "bitti"] as const)("ajan varken yalnız ilk işi ön koşar, %s dönüşünde asıl sırayı korur", async (sonuc) => {
    const q = new Sira({ onKosuAcik: () => true });
    const ajan = ertelenmis();
    const motor = ertelenmis();
    const adimlar: string[] = [];
    const a = q.ekle("is:a", () => ajan.s);
    const b = q.ekle("is:b", async () => { adimlar.push("b ana"); }, { onKosu: async () => {
      adimlar.push("b ön");
      await motor.s;
      return sonuc;
    } });
    const c = q.ekle("is:c", async () => { adimlar.push("c ana"); }, { onKosu: async () => {
      adimlar.push("c ön");
      return "bitti";
    } });
    try {
      await bekle(0);
      expect(adimlar).toEqual([]);
      expect(q.calisanlar()).toEqual([{ etiket: "is:a", serit: "motor" }]);
      void q.ajanda(true);
      await bekle(0);
      expect(adimlar).toEqual(["b ön"]);
      expect(q.calisan()).toBe("is:a");
      expect(q.calisanlar()).toEqual([{ etiket: "is:a", serit: "ajan" }, { etiket: "is:b", serit: "motor" }]);
      expect(q.bekleyenler()).toEqual(["is:c"]);
      motor.coz();
      await bekle(0);
      expect(q.bekleyenler()).toEqual(["is:b", "is:c"]);
      expect(q.calisanlar()).toEqual([{ etiket: "is:a", serit: "ajan" }]);
      expect(adimlar).toEqual(["b ön"]);
    } finally {
      motor.coz();
      await q.ajanda(false);
      ajan.coz();
      await Promise.all([a, b, c]);
    }
    expect(adimlar).toEqual(["b ön", "b ana", "c ana"]);
    expect(q.calisanlar()).toEqual([]);
  });

  it.each(["bakim", "yaz:b", "is:hazir-degil"])("başta uygun olmayan %s varsa onu geçen ön koşu başlatmaz", async (etiket) => {
    const q = new Sira({ onKosuAcik: () => true });
    const ajan = ertelenmis();
    const onKosu = vi.fn(async () => "bitti" as const);
    const a = q.ekle("is:a", () => ajan.s);
    void q.ajanda(true);
    const b = q.ekle(etiket, async () => {}, etiket.startsWith("is:") ? undefined : { onKosu });
    const c = q.ekle("is:c", async () => {}, { onKosu });
    ajan.coz();
    await Promise.all([a, b, c]);
    expect(onKosu).not.toHaveBeenCalled();
  });

  it.each([undefined, () => false])("ön koşu kapalıyken ajan adımı sırayı açmaz (%s)", async (onKosuAcik) => {
    const q = onKosuAcik === undefined ? new Sira() : new Sira({ onKosuAcik });
    const ajan = ertelenmis();
    const onKosu = vi.fn(async () => "bitti" as const);
    const a = q.ekle("is:a", () => ajan.s);
    const b = q.ekle("is:b", async () => "ana", { onKosu });
    try {
      void q.ajanda(true);
      await bekle(0);
      expect(q.calisanlar()).toEqual([{ etiket: "is:a", serit: "ajan" }]);
      expect(q.bekleyenler()).toEqual(["is:b"]);
    } finally {
      ajan.coz();
      await a;
      await expect(b).resolves.toBe("ana");
    }
    expect(onKosu).not.toHaveBeenCalled();
  });

  it("iptal ön koşunun sinyalini keser ve asıl gövdeyi düşürür", async () => {
    const q = new Sira({ onKosuAcik: () => true });
    const ajan = ertelenmis();
    const motor = ertelenmis();
    const ana = vi.fn(async () => {});
    let sinyal: AbortSignal | undefined;
    const a = q.ekle("is:a", () => ajan.s);
    void q.ajanda(true);
    const b = q.ekle("is:b", ana, { onKosu: async (s) => {
      sinyal = s;
      if (s.aborted) motor.coz();
      else s.addEventListener("abort", motor.coz, { once: true });
      await motor.s;
      return "duraklat";
    } }).catch((h: unknown) => h);
    try {
      await bekle(0);
      expect(q.iptal("is:b", true)).toBe(false);
      expect(q.iptal("is:b")).toBe(true);
      expect(sinyal?.aborted).toBe(true);
      expect(await b).toBeInstanceOf(Cakisma);
      expect(q.bekleyenler()).toEqual([]);
    } finally {
      motor.coz();
      ajan.coz();
      await Promise.all([a, b]);
    }
    expect(ana).not.toHaveBeenCalled();
  });

  it("ajan çıkışını ön koşu bitene dek bekletir", async () => {
    const q = new Sira({ onKosuAcik: () => true });
    const ajan = ertelenmis();
    const motor = ertelenmis();
    const adimlar: string[] = [];
    const a = q.ekle("is:a", async () => {
      void q.ajanda(true);
      await ajan.s;
      await q.ajanda(false);
      adimlar.push("a ana");
    });
    const b = q.ekle("is:b", async () => { adimlar.push("b ana"); }, { onKosu: async () => {
      await motor.s;
      adimlar.push("b ön");
      return "duraklat";
    } });
    try {
      await bekle(0);
      ajan.coz();
      await bekle(0);
      expect(adimlar).toEqual([]);
    } finally {
      ajan.coz();
      motor.coz();
      await Promise.all([a, b]);
    }
    expect(adimlar).toEqual(["b ön", "a ana", "b ana"]);
  });

  it("duraklayan ön koşu sıranın başından çıkarılamaz", async () => {
    const q = new Sira({ onKosuAcik: () => true });
    const ajan = ertelenmis();
    const ana = q.ekle("is:a", () => ajan.s);
    void q.ajanda(true);
    const ikinci = q.ekle("is:b", async () => {}, { onKosu: async () => "duraklat" });
    const ucuncu = q.ekle("is:c", async () => {});
    try {
      await bekle(0);
      expect(q.onKosuDurumu("is:b")).toBe("sirada");
      expect(() => q.sirala(["is:c", "is:b"])).toThrow(expect.objectContaining({ durum: 409, kod: "kuyruk_degisti" }));
      expect(q.bekleyenler()).toEqual(["is:b", "is:c"]);
      q.sirala(["is:b", "is:c"]);
    } finally {
      ajan.coz();
      await Promise.all([ana, ikinci, ucuncu]);
    }
  });
});

describe("Rezervasyon", () => {
  it("iki eşzamanlı işleyici: ilk satırdaki al ile yalnız biri ilerler", async () => {
    const r = new Rezervasyon();
    let ilerleyen = 0;
    const isleyici = async (): Promise<void> => {
      if (!r.al("konu:x")) throw new Cakisma("meşgul");
      await bekle(10);
      ilerleyen++;
      r.birak("konu:x");
    };
    const sonuc = await Promise.allSettled([isleyici(), isleyici()]);
    expect(sonuc.filter((s) => s.status === "fulfilled")).toHaveLength(1);
    expect(sonuc.filter((s) => s.status === "rejected")).toHaveLength(1);
    expect(ilerleyen).toBe(1);
  });

  it("bırakınca yeniden alınır; tutulmayan anahtarı bırakmak etkisizdir", () => {
    const r = new Rezervasyon();
    r.birak("yok");
    expect(r.al("a")).toBe(true);
    expect(r.al("a")).toBe(false);
    expect(r.al("b")).toBe(true);
    r.birak("a");
    expect(r.al("a")).toBe(true);
  });
});

describe("OlayYayini", () => {
  const olay = (sira: number): Olay => ({ sira, zaman: "2026-01-01T00:00:00.000Z", tur: "durum", ileti: "x" });

  it("abonelere ulaşır, iptalden sonra gelmez; iptal tekrarlanabilir", () => {
    const y = new OlayYayini();
    const gelen: number[] = [];
    const diger: number[] = [];
    const iptal = y.abone("k", (o) => gelen.push(o.sira));
    y.abone("k", (o) => diger.push(o.sira));
    y.yayinla("k", olay(1));
    expect(y.aboneSayisi("k")).toBe(2);
    iptal();
    iptal();
    y.yayinla("k", olay(2));
    y.yayinla("baska", olay(3));
    expect(gelen).toEqual([1]);
    expect(diger).toEqual([1, 2]);
    expect(y.aboneSayisi("k")).toBe(1);
  });

  it("fırlatan abone diğerlerini engellemez, yayıncıya sızmaz", () => {
    const y = new OlayYayini();
    const gelen: number[] = [];
    y.abone("k", () => {
      throw new Error("kötü abone");
    });
    y.abone("k", (o) => gelen.push(o.sira));
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(() => y.yayinla("k", olay(1))).not.toThrow();
    expect(gelen).toEqual([1]);
    expect(uyari).toHaveBeenCalledTimes(1);
    expect(String(uyari.mock.calls[0]![0])).toContain("k");
    uyari.mockRestore();
  });

  it("kanal adları", () => {
    expect(isKanali("a")).toBe("is:a");
    expect(kesifKanali("b")).toBe("kesif:b");
  });
});

describe("kaydetVeYayinla", () => {
  let k: Kokler;
  beforeEach(() => {
    const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sira-")));
    k = {
      depo: t,
      isler: path.join(t, "isler"),
      kuyruk: path.join(t, "kuyruk"),
      inceleme: path.join(t, "inceleme"),
      kesif: path.join(t, "kesif"),
      islenen: path.join(t, "islenen.jsonl"),
    };
  });

  it("işe yazar ve is kanalında yayınlar", () => {
    const y = new OlayYayini();
    const gelen: Olay[] = [];
    y.abone(isKanali("is1"), (o) => gelen.push(o));
    const o = kaydetVeYayinla(k, y, "is1", { tur: "durum", ileti: "merhaba" });
    expect(o.sira).toBe(1);
    expect(gelen).toEqual([o]);
    expect(olaylariOku(k, "is1")).toEqual([o]);
  });

  it("atılan ön koşu gerçek günlüğün veya aynı adlı yeni işin sırasını ilerletmez", () => {
    const y = new OlayYayini();
    const alan = { ...k, isler: path.join(k.depo, "hazirlik") };
    const olay = { tur: "durum", ileti: "adım" } as const;
    expect(kaydetVeYayinla(k, y, "is1", olay).sira).toBe(1);
    fs.cpSync(path.join(k.isler, "is1"), path.join(alan.isler, "is1"), { recursive: true });
    expect(kaydetVeYayinla(alan, y, "is1", olay).sira).toBe(2);
    expect(kaydetVeYayinla(alan, y, "is1", olay).sira).toBe(3);
    fs.rmSync(alan.isler, { recursive: true });
    expect(kaydetVeYayinla(k, y, "is1", olay).sira).toBe(2);
    fs.rmSync(path.join(k.isler, "is1"), { recursive: true });
    expect(kaydetVeYayinla(k, y, "is1", olay).sira).toBe(1);
  });

  it("keşfe yazar ve keşif kanalında yayınlar", () => {
    const y = new OlayYayini();
    const gelen: Olay[] = [];
    y.abone(kesifKanali("kes1"), (o) => gelen.push(o));
    const o = kesifKaydetVeYayinla(k, y, "kes1", { tur: "ajan", ileti: "iz" });
    expect(gelen).toEqual([o]);
    expect(kesifOlaylariOku(k, "kes1")).toEqual([o]);
  });

  it("ekleme fırlatırsa hiçbir şey yayınlanmaz", () => {
    const y = new OlayYayini();
    const gelen: Olay[] = [];
    y.abone(isKanali("A/../x"), (o) => gelen.push(o));
    expect(() => kaydetVeYayinla(k, y, "A/../x", { tur: "durum", ileti: "x" })).toThrow();
    expect(gelen).toEqual([]);
  });
});

it("canlı pencere kapanınca yalnız en son bekleyen ilerlemeyi yollar", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  try {
    const k = {} as Kokler;
    const yayin = new OlayYayini();
    const yuzdeler: number[] = [];
    yayin.abone("is:canli", (o) => yuzdeler.push(o.ilerleme!.yuzde!));
    const ilerle = (yuzde: number) => yayin.canliIsOlayi(k, "canli", {
      tur: "motor", adim: "kur", ileti: "ilerleme", ilerleme: { yuzde, kalan_sure_tahmini_ms: null },
    }, new Date());
    ilerle(20);
    await vi.advanceTimersByTimeAsync(200);
    ilerle(50);
    ilerle(100);
    await vi.advanceTimersByTimeAsync(799);
    expect(yuzdeler).toEqual([20]);
    await vi.advanceTimersByTimeAsync(1);
    expect(yuzdeler).toEqual([20, 100]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(yuzdeler).toEqual([20, 100]);
  } finally {
    vi.useRealTimers();
  }
});

it("kontrol başlasa da sıradaki render tamamlanma bildirimi yayımlanır", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  try {
    const k = {} as Kokler;
    const yayin = new OlayYayini();
    const yayimlanan: unknown[] = [];
    yayin.abone("is:canli", (o) => yayimlanan.push([o.adim, o.ilerleme?.yuzde]));
    const ilerle = (adim: "kur" | "kontrol", yuzde: number) => yayin.canliIsOlayi(k, "canli", {
      tur: "motor", adim, ileti: "ilerleme", ilerleme: { yuzde, kalan_sure_tahmini_ms: null },
    }, new Date());
    ilerle("kur", 20);
    ilerle("kur", 100);
    ilerle("kontrol", 0);
    ilerle("kontrol", 50);
    await vi.advanceTimersByTimeAsync(1000);
    expect(yayimlanan).toEqual([["kur", 20], ["kur", 100]]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(yayimlanan).toEqual([["kur", 20], ["kur", 100], ["kontrol", 50]]);
  } finally {
    vi.useRealTimers();
  }
});
