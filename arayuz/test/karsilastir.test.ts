import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { kaynakAraliklari, ortusme } from "../src/karsilastir.js";
import type { Kokler } from "../src/yollar.js";

type Aralik = [number, number];
const a = "AAAAAAAAAAA";
const b = "BBBBBBBBBBB";
const araliklar = (id: string, ...aralik: Aralik[]) => new Map([[id, aralik]]);

it.each([
  ["ayrık", araliklar(a, [0, 5]), araliklar(a, [5, 7]), 0],
  ["tam", araliklar(a, [0, 5]), araliklar(a, [0, 5]), 1],
  ["kısmi", araliklar(a, [0, 5]), araliklar(a, [2, 10]), 0.6],
  ["farklı videolar", araliklar(a, [0, 5]), araliklar(b, [0, 5]), 0],
  ["iki tarafta birleşen aralıklar", araliklar(a, [5, 10], [0, 7]), araliklar(a, [4, 9], [7, 12]), 0.75],
  ["birden çok video", new Map([...araliklar(a, [0, 5]), ...araliklar(b, [0, 10])]), araliklar(a, [0, 3]), 1],
] as const)("%s aralıkların iki yöndeki en yüksek ortak payı", (_ad, asil, diger, oran) => {
  expect(ortusme(asil, diger)).toBeCloseTo(oran);
  expect(ortusme(diger, asil)).toBeCloseTo(oran);
});

it("harfleri kaynak dosyasından video kimliğine çevirir ve hızı hesaba katar", () => {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), "kaynak-aralik-"));
  try {
    const k: Kokler = { depo: kok, isler: kok, inceleme: kok, kesif: kok, kuyruk: kok, islenen: path.join(kok, "islenen.jsonl") };
    const ad = "deneme";
    const dizin = path.join(kok, ad);
    fs.mkdirSync(dizin);
    const kaynak = path.join(dizin, "kaynaklar.json");
    fs.writeFileSync(kaynak, JSON.stringify({
      A: { url: `https://www.youtube.com/watch?v=${a}&t=9` },
      B: { url: `https://youtu.be/${a}` },
    }));
    expect(kaynakAraliklari(k, ad)).toBeNull();
    fs.writeFileSync(path.join(dizin, "cekimler.json"), JSON.stringify({ cekimler: [
      { bas: 0, son: 1, kaynak: "A", kt: 10, hiz: 2 },
      { bas: 1, son: 3, kaynak: "B", kt: 14 },
    ] }));
    expect(kaynakAraliklari(k, ad)).toEqual(araliklar(a, [10, 12], [14, 16]));
    fs.rmSync(kaynak);
    expect(kaynakAraliklari(k, ad)).toBeNull();
  } finally {
    fs.rmSync(kok, { recursive: true, force: true });
  }
});
