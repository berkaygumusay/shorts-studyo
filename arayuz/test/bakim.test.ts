import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bakimOlc } from "../src/bakim.js";
import { varyantIsAdi } from "../src/varyantlar.js";
import type { Kokler } from "../src/yollar.js";

let t: string;
let k: Kokler;
const dosya = (yol: string, boyut: number): void => {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, Buffer.alloc(boyut, 1));
};
const durum = (ad: string): string | null => (ad === "a" ? "bitti" : null);

beforeEach(() => {
  t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "bakim-")));
  k = { depo: path.join(t, "depo"), isler: path.join(t, "isler"), kuyruk: path.join(t, "kuyruk"), inceleme: path.join(t, "inceleme"), kesif: path.join(t, "kesif"), islenen: path.join(t, "islenen.jsonl") };
  fs.mkdirSync(k.depo, { recursive: true });
});
afterEach(() => fs.rmSync(t, { recursive: true, force: true }));

describe("bakimOlc", () => {
  it("kökler yoksa: sıfırlar, eksik alanı yok", async () => {
    const r = await bakimOlc(k, { durum });
    expect(r.toplam).toBe(0);
    expect(r.isler).toEqual([]);
    expect(r.kalemler.map((e) => e.anahtar)).toEqual(["kaynaklar", "ara", "onbellek", "paketler", "isler"]);
    expect(r.kalemler.every((e) => e.boyut === 0 && e.adet === 0 && e.silinebilir === false)).toBe(true);
    expect("eksik" in r).toBe(false);
    expect(typeof r.disk_bos === "number" || r.disk_bos === null).toBe(true);
  });

  it("boyutlar: kaynak bağı izlenmez, ham dosya bir kez; ara; paketler; toplam = isler + paketler", async () => {
    dosya(path.join(k.isler, "a", "kaynak", "ham", "x.mp4"), 1000);
    dosya(path.join(k.isler, "a", "kaynak", "ham", "x.info.json"), 10);
    fs.symlinkSync("ham/x.mp4", path.join(k.isler, "a", "kaynak", "A.mp4"));
    dosya(path.join(k.isler, "a", "ara", "miks.wav"), 100);
    dosya(path.join(k.isler, "a", "ara", "ic", "m2.wav"), 200);
    dosya(path.join(k.isler, "a", "dokum", "x.txt"), 30); // ajan girdisi: ara değil
    dosya(path.join(k.isler, "a", "kare", "x_01.jpg"), 40); // ajan girdisi: ara değil
    dosya(path.join(k.isler, "a", "ses", "anlatim.wav"), 400); // ara değil
    dosya(path.join(k.isler, "a", "is.json"), 50);
    dosya(path.join(k.isler, "b", "is.json"), 7);
    dosya(path.join(k.inceleme, "2026-11-25-a", "a.mp4"), 3000);
    dosya(path.join(k.depo, "disarida.bin"), 99999); // dışarıdaki bağ hedefi
    fs.symlinkSync(path.join(k.depo, "disarida.bin"), path.join(k.isler, "b", "kacak")); // izlenmez
    fs.symlinkSync(k.depo, path.join(k.isler, "bag-is")); // iş dizini olarak bağ: yok sayılır
    dosya(path.join(k.isler, "Gecersiz Ad", "x"), 5); // geçersiz ad: yok sayılır

    const r = await bakimOlc(k, { durum });
    const bag = fs.lstatSync(path.join(k.isler, "a", "kaynak", "A.mp4")).size;
    const kaynak = 1000 + 10 + bag;
    const a = kaynak + 100 + 200 + 30 + 40 + 400 + 50;
    const b = 7 + fs.lstatSync(path.join(k.isler, "b", "kacak")).size;
    const kalem = Object.fromEntries(r.kalemler.map((e) => [e.anahtar, e]));
    expect(kalem.kaynaklar).toMatchObject({ boyut: kaynak, adet: 1 });
    expect(kalem.ara).toMatchObject({ boyut: 300, adet: 2 });
    expect(kalem.paketler).toMatchObject({ boyut: 3000, adet: 1 });
    expect(kalem.isler).toMatchObject({ boyut: a + b, adet: 2 });
    expect(kalem.onbellek).toMatchObject({ boyut: 0, adet: 0 });
    expect(r.toplam).toBe(a + b + 3000);
    expect(r.isler).toEqual([
      { ad: "a", boyut: a, kaynak_boyut: kaynak, durum: "bitti" },
      { ad: "b", boyut: b, kaynak_boyut: 0, durum: null },
    ]);
  });

  it("sert bağlı dosya bir kez sayılır", async () => {
    dosya(path.join(k.isler, "a", "x.bin"), 500);
    fs.linkSync(path.join(k.isler, "a", "x.bin"), path.join(k.isler, "a", "y.bin"));
    expect((await bakimOlc(k, { durum })).toplam).toBe(500);
  });

  it("kayıtsız varyantları ana işe, is.json bulunan benzer adlı işi ayrı satıra sayar", async () => {
    const uzun = `uzun-${"a".repeat(58)}`;
    dosya(path.join(k.isler, uzun, "is.json"), 5);
    dosya(path.join(k.isler, varyantIsAdi(uzun, "v-1"), "cikti", "video.mp4"), 9);
    dosya(path.join(k.isler, "a", "is.json"), 10);
    dosya(path.join(k.isler, "a-v-1", "ses", "anlatim", "ham.mp3"), 25);
    dosya(path.join(k.isler, "a-v-1", "ara", "miks.wav"), 50);
    fs.symlinkSync("../a/kaynak", path.join(k.isler, "a-v-1", "kaynak"));
    dosya(path.join(k.isler, "a-v-2", "is.json"), 20);
    dosya(path.join(k.isler, "b-v-1", "metin.txt"), 3);
    const bag = fs.lstatSync(path.join(k.isler, "a-v-1", "kaynak")).size;

    const r = await bakimOlc(k, { durum, bitti: (ad) => ad === "a" });
    expect(r.isler.map(({ ad, boyut }) => [ad, boyut])).toEqual([["a", 85 + bag], ["a-v-2", 20], [uzun, 14], ["b-v-1", 3]]);
    expect(r.kalemler).toContainEqual(expect.objectContaining({ anahtar: "ara", adet: 2, boyut: 59, silinebilir: true }));
    expect(r.toplam).toBe(122 + bag);
  });

  it("girdi sınırı aşılınca eksik:true; zaman sınırı da", async () => {
    for (let i = 0; i < 30; i++) dosya(path.join(k.isler, "a", `d${i}`, "f"), 1);
    const r = await bakimOlc(k, { durum, azamiGirdi: 10 });
    expect(r.eksik).toBe(true);
    const z = await bakimOlc(k, { durum, azamiMs: -1 });
    expect(z.eksik).toBe(true);
    expect((await bakimOlc(k, { durum })).eksik).toBeUndefined();
  });

  it("olay döngüsünü kilitlemez: yürüyüş sürerken zamanlayıcı çalışır", async () => {
    for (let i = 0; i < 200; i++) dosya(path.join(k.isler, "a", `d${i}`, "f"), 1);
    let tik = 0;
    const h = setInterval(() => tik++, 0);
    await bakimOlc(k, { durum });
    clearInterval(h);
    expect(tik).toBeGreaterThan(0);
  });
});
