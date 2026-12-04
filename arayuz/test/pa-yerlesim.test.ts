import fs from "node:fs";
import { expect, it } from "vitest";
import { paYerlesim, type PaMetin } from "../src/animasyon/pa-yerlesim.js";
import { geciciZamanCizelgesi } from "../src/animasyon/pa-vurus.js";

const kayan = JSON.parse(fs.readFileSync(new URL("./fikstur/pa-s004-timeline.json", import.meta.url), "utf8"));
const sabit = geciciZamanCizelgesi({ gecici_bpm: 120, olcu: 16 });

function metin(ilk = "Müzik başlıyor."): PaMetin {
  return {
    baslik: "Giriş",
    ekranlar: (["baslik", "tarihce", "anlam", "anlam", "kapanis"] as const).map((bolum, i) => ({
      bolum, olcu_sayisi: 3,
      cumleler: [{ id: `s${i}a`, text: i === 0 ? ilk : "Ses yükseliyor.", facts: ["f1"] },
        ...(bolum === "kapanis" ? [] : [{ id: `s${i}b`, text: "Sahne açılıyor.", facts: ["f1"] }])],
    })),
  };
}

it("s004'te gerçek vuruş ve yarım vuruş sürelerini kullanır", () => {
  const { narration, ekranlar, yerlesim_hatasi } = paYerlesim(kayan, metin());
  expect(yerlesim_hatasi).toBeNull();
  expect(narration.lines[1]).toMatchObject({ card: 1, part: "baslik", bar: 1, beat: 4, slot: "s1", role: "cumle2" });
  expect(ekranlar[0]?.cumleler[0]).toMatchObject({ kelime: 2, sure_sn: 2.345215, sigiyor: true });
  expect(ekranlar[1]).toMatchObject({ olcu_bas: 4, ekran: 2, olcu_sayisi: 3 });
});

it("sabit tempoda ikinci cümleyi bir sonraki yarım vuruşa yuvarlar ve kapanışa tüm ekranı verir", () => {
  const { narration, ekranlar, yerlesim_hatasi } = paYerlesim(sabit, metin());
  expect(yerlesim_hatasi).toBeNull();
  expect(ekranlar[0]?.cumleler[0]?.gereken_sn).toBe(2.25);
  expect(ekranlar[0]?.cumleler.map(({ sure_sn }) => sure_sn)).toEqual([2.5, 3.5]);
  expect(narration.lines[1]).toMatchObject({ bar: 2, beat: 2 });
  expect(ekranlar.at(-1)).toMatchObject({ bolum: "kapanis", olcu_bas: 13, cumleler: [{ sure_sn: 6, sigiyor: true }] });
});

it("süre, kelime ve segment aşımını birbirinden bağımsız saptar", () => {
  expect(paYerlesim(sabit, metin("uzun".repeat(18))).ekranlar[0]?.cumleler[0]?.sigiyor).toBe(false);
  const yavas = geciciZamanCizelgesi({ gecici_bpm: 40, olcu: 16 });
  expect(paYerlesim(yavas, metin("a ".repeat(16).trim())).ekranlar[0]?.cumleler[0]?.sigiyor).toBe(true);
  expect(paYerlesim(yavas, metin("a ".repeat(17).trim())).ekranlar[0]?.cumleler[0]).toMatchObject({ kelime: 17, sigiyor: false });
  const kisitli = paYerlesim({ ...kayan, vocal_in: { t: 22, bar: 8, beat: 1 } }, metin());
  expect(kisitli.yerlesim_hatasi).toMatch(/segment/u);
  expect(kisitli.ekranlar.at(-1)?.cumleler[0]?.sigiyor).toBe(false);
});

it("kayan temponun iki gerçek vuruş zamanından yarım vuruşu hesaplar", () => {
  const { narration, ekranlar } = paYerlesim(kayan, metin("Müzik yavaş başlar."));
  expect(narration.lines[1]).toMatchObject({ bar: 1, beat: 4.5 });
  expect(ekranlar[0]?.cumleler[0]?.sure_sn).toBeCloseTo(2.7515645, 8);
});

it("dört ölçüyü yalnız en uzun metinli tek ekrana verir", () => {
  const tl = geciciZamanCizelgesi({ gecici_bpm: 90, olcu: 18 });
  const taslak = metin("Müzik oldukça yavaş başlıyor.");
  taslak.ekranlar[0]!.olcu_sayisi = 4;
  expect(paYerlesim(tl, taslak).yerlesim_hatasi).toBeNull();
  taslak.ekranlar[1]!.olcu_sayisi = 4;
  expect(paYerlesim(tl, taslak).yerlesim_hatasi).toMatch(/en uzun/u);
  taslak.ekranlar[0]!.olcu_sayisi = 3;
  expect(paYerlesim(tl, taslak).yerlesim_hatasi).toMatch(/en uzun/u);
});

it("ses bütçesi ikinci cümleyi kaydırır ve ekrana sığmayan sesi gösterir", () => {
  const taslak = metin();
  const ses = Object.fromEntries(taslak.ekranlar.flatMap(({ cumleler }) =>
    cumleler.map(({ id }) => [id, { ses_sn: id === "s0a" ? 3 : id === "s0b" ? 4 : 1, lead: 0.02 }])));
  const sonuc = paYerlesim(sabit, taslak, ses);
  expect(sonuc.ekranlar[0]?.cumleler).toMatchObject([
    { ses_sn: 3, sure_sn: 3.5, sigiyor: true }, { ses_sn: 4, sure_sn: 2.5, sigiyor: false },
  ]);
  expect(sonuc.narration.lines[1]).toMatchObject({ bar: 2, beat: 4 });
});
