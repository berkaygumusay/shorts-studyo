import { beforeEach, describe, expect, it } from "vitest";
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

  it("iptal çalışanın sinyalini keser, bekleyeni hiç başlatmaz", async () => {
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
    const a = q.ekle("a", async () => {
      await bekle(30);
      return "a";
    });
    const b = q.ekle("b", async () => "b");
    q.iptal("a");
    await expect(a).resolves.toBe("a");
    await expect(b).resolves.toBe("b");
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

describe("Rezervasyon", () => {
  it("Promise.all ile iki eşzamanlı al'da tam biri true", async () => {
    const r = new Rezervasyon();
    const sonuc = await Promise.all([
      (async () => r.al("konu:x"))(),
      (async () => r.al("konu:x"))(),
    ]);
    expect(sonuc.filter(Boolean)).toHaveLength(1);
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
    expect(() => y.yayinla("k", olay(1))).not.toThrow();
    expect(gelen).toEqual([1]);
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
