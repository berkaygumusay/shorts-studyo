import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, symlinkSync, utimesSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cekimleriDogrula,
  cekimleriKur,
  metniDondur,
  onayliMetniDogrula,
  oyunBirlestirKurallari,
  paketiKur,
  boyutOnbelleginiTemizle,
  ffprobeBoyut,
  type BoyutOlcer,
} from "../src/dondur.js";
import { AltyapiHatasi, KapiIhlali, Reddedildi } from "../src/hatalar.js";
import { IsKaydiSemasi, type IsKaydi, type Oyun } from "../src/tipler.js";
import { isYaz } from "../src/durum.js";
import { EEL_KANAL_GORELI } from "../src/yollar.js";
import { sentetikIs, type SentetikIs } from "./yardimci/sentetik.js";

const DEPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const KURGU = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "kayitlar", "kurgu.json"), "utf8")) as {
  cikti: { kurgu: Record<string, unknown>; paket: Record<string, unknown> };
};
const TASLAK = KURGU.cikti.kurgu;
const PAKET = KURGU.cikti.paket;

const sha = (b: string | Buffer) => createHash("sha256").update(b).digest("hex");
const GTA = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: "Rockstar Games" };

function kayit(oyun: Oyun = GTA): IsKaydi {
  return { oyun } as unknown as IsKaydi;
}

// Salt okunur dosyayı bozar (ajan dizin yazabildiği için silip yeniden yazar).
function boz(yol: string, icerik: string | Buffer) {
  rmSync(yol, { force: true });
  writeFileSync(yol, icerik);
}

const sabitSure = (s: number) => () => s;

let tmp: string;
let s: SentetikIs;
beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "dondur-"));
  s = { koklar: { depo: tmp, isler: join(tmp, "isler"), kuyruk: join(tmp, "kuyruk"), inceleme: join(tmp, "inc"), kesif: join(tmp, "kes"), islenen: join(tmp, "i.jsonl") }, ad: "deneme", is: join(tmp, "isler", "deneme") } as SentetikIs;
  mkdirSync(join(s.is, "ses"), { recursive: true });
  writeFileSync(
    join(s.is, "kaynaklar.json"),
    JSON.stringify({ A: { dosya: "kaynak/A.mp4", kanal: "K", etiket: "@k", url: "https://x.test/a", baslik: "b" }, B: { dosya: "kaynak/B.mp4", kanal: "L", etiket: "@l", url: "https://x.test/b", baslik: "c" } }, null, 1),
  );
});
afterEach(() => rmSync(tmp, { recursive: true, force: true }));

function taslak(degis: (t: any) => void): unknown {
  const t = structuredClone(TASLAK) as any;
  degis(t);
  return t;
}
function kur(t: unknown = TASLAK, oyun: Oyun = GTA, sure = 6, boyutOlc: BoyutOlcer = () => ({ w: 1920, h: 1080, sure: 60 })) {
  const h = cekimleriKur(s.koklar, s.ad, kayit(oyun), t, sabitSure(sure), boyutOlc);
  return { h, cikti: JSON.parse(readFileSync(join(s.is, "cekimler.json"), "utf8")) as any };
}

it("kaynak analizindeki kötü aralık ve kadrajdaki katman uyarıdır; tablonun SHA'sını değiştirmez", () => {
  const t = taslak((g) => {
    g.cekimler[0].hiz = 2;
    g.cekimler[0].kadraj = [{ u: 0, x: 0.2, y: 0.5, z: 1 }, { u: 1, x: 0.5, y: 0.5, z: 1 }];
  });
  const uyari = vi.fn();
  const olc = () => ({ w: 1920, h: 1080, sure: 60 });
  const normal = kur(t, GTA, 6, olc);
  const h = cekimleriKur(s.koklar, s.ad, kayit(), t, sabitSure(6), olc, uyari, (harf) =>
    harf === "A" ? {
      kotu: [{ tur: "siyah", bas: 2.7, son: 3 }, { tur: "donuk", bas: 2.8, son: 3.05 }],
      katman: [{ x0: 950, y0: 530, x1: 970, y1: 550 }],
      kadraj: [],
    } : null,
  );
  expect(h).toBe(normal.h);
  expect(uyari.mock.calls).toEqual([
    [{ zaman: 0, neden: expect.stringMatching(/cekimler\[0\] kaynak A .* siyah görüntüyle kesişiyor .*başka an seç/) }],
    [{ zaman: 0, neden: expect.stringContaining("kadraj merkezi kaynakta sabit bir yazı/logo bölgesinde (HUD/filigran olabilir)") }],
    [{ zaman: 3, neden: expect.stringContaining("siyah görüntüyle kesişiyor") }],
    [{ zaman: 3, neden: expect.stringContaining("kadraj merkezi kaynakta sabit bir yazı/logo bölgesinde (HUD/filigran olabilir)") }],
  ]);
  uyari.mockClear();
  expect(cekimleriKur(s.koklar, s.ad, kayit(), t, sabitSure(6), olc, uyari, () => null)).toBe(h);
  expect(uyari).not.toHaveBeenCalled();
});

describe("metniDondur", () => {
  const iddialar = [{ iddia: "Tren geceleri görünür", kaynak: "A", zaman: 12.5, durum: "kanit" as const }];

  it("metni normalleştirir, sha'sı onay/metin.txt baytlarıdır, metin.md tabloyu içerir", () => {
    const h = metniDondur(s.koklar, s.ad, "\r\n  There's a train.\r\nSecond line.  \n\n", iddialar);
    const beklenen = "There's a train.\nSecond line.\n";
    expect(readFileSync(join(s.is, "onay", "metin.txt"), "utf8")).toBe(beklenen);
    expect(readFileSync(join(s.is, "metin.txt"), "utf8")).toBe(beklenen);
    expect(h).toBe(sha(beklenen));
    const md = readFileSync(join(s.is, "metin.md"), "utf8");
    expect(md).toContain("There's a train.");
    expect(md).toContain("| iddia | kaynak | zaman | durum |");
    expect(md).toContain("| Tren geceleri görünür | A | 12.5 | kanit |");
  });
});

describe("onayliMetniDogrula", () => {
  it("uyuşuyorsa sessizce döner", () => {
    const h = metniDondur(s.koklar, s.ad, "Merhaba.", []);
    expect(() => onayliMetniDogrula(s.koklar, s.ad, h)).not.toThrow();
  });

  it("değiştirilmiş metin.txt'yi onay kopyasından geri yazar VE fırlatır", () => {
    const h = metniDondur(s.koklar, s.ad, "Merhaba.", []);
    boz(join(s.is, "metin.txt"), "Sahte.\n");
    expect(() => onayliMetniDogrula(s.koklar, s.ad, h)).toThrow(KapiIhlali);
    expect(readFileSync(join(s.is, "metin.txt"), "utf8")).toBe("Merhaba.\n");
  });

  it("onay/ da bozuksa geri yazmadan fırlatır", () => {
    const h = metniDondur(s.koklar, s.ad, "Merhaba.", []);
    boz(join(s.is, "metin.txt"), "Sahte.\n");
    boz(join(s.is, "onay", "metin.txt"), "Sahte 2.\n");
    let e: unknown;
    try {
      onayliMetniDogrula(s.koklar, s.ad, h);
    } catch (x) {
      e = x;
    }
    expect(e).toBeInstanceOf(KapiIhlali);
    expect((e as KapiIhlali).depoDuzeyi).toBe(false);
    expect(readFileSync(join(s.is, "metin.txt"), "utf8")).toBe("Sahte.\n");
  });

  it("onay/metin.txt yoksa fırlatır", () => {
    const h = metniDondur(s.koklar, s.ad, "Merhaba.", []);
    rmSync(join(s.is, "onay", "metin.txt"));
    expect(() => onayliMetniDogrula(s.koklar, s.ad, h)).toThrow(KapiIhlali);
  });
});

describe("oyunBirlestirKurallari", () => {
  it("iki ve üç kelimeli oyun adlarını girdi sırasında ve birer kez tutar", () => {
    expect(oyunBirlestirKurallari({
      ad: "Grand Theft Auto VI", kisa_ad: "GTA 6", takma_adlar: ["GTA VI", "GTA6", "Grand Theft Auto 6", "GTA 6"],
    })).toEqual([["GTA", "6", "GTA 6"], ["GTA", "VI", "GTA VI"]]);
    expect(oyunBirlestirKurallari({
      ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: ["Red Dead 2"],
    })).toEqual([["Red", "Dead", "2", "Red Dead 2"]]);
  });

  it("31 karakterlik kelimeyi ve 30 karakteri aşan birleşik adı atlar", () => {
    expect(oyunBirlestirKurallari({ ad: `${"x".repeat(31)} 2`, kisa_ad: `${"x".repeat(29)} 2` })).toEqual([]);
  });
});

describe("cekimleriKur", () => {
  it.each([
    { senaryo: "%60 örtüşme", son: 2.5, oran: 60 },
    { senaryo: "tam %50 örtüşme", son: 1.5 },
    { senaryo: "%40 örtüşme", son: 0.5 },
    { senaryo: "başka grup", son: 2.5, ayniGrup: false },
    { senaryo: "kısa kardeşin tamamı", son: 0, oran: 100 },
    { senaryo: "canlı eşleme silinmiş", son: 2.5, canli: "silindi", oran: 60 },
    { senaryo: "canlı eşleme değişmiş", son: 2.5, canli: "değişti", oran: 60 },
    { senaryo: "dondurulmuş eşleme boş, canlı eşleme sağlam", son: 2.5, bosEsleme: true, oran: 60 },
    { senaryo: "tablonun SHA'sı uyuşmuyor", son: 2.5, bozuk: true },
    { senaryo: "kardeş kaydı kurcalanmış", son: 2.5, kurcalandi: true },
  ])("kardeş ön kapısı: $senaryo", ({ son, oran, ayniGrup = true, canli, bosEsleme, bozuk, kurcalandi }) => {
    const kaynaklar = {
      A: { dosya: "kaynak/A.mp4", etiket: "@a", url: "https://www.youtube.com/watch?v=AAAAAAAAAAA" },
      B: { dosya: "kaynak/B.mp4", etiket: "@b", url: "https://www.youtube.com/watch?v=BBBBBBBBBBB" },
    };
    const cekimler = [
      { bas: 0, son: 2.5, kaynak: "A", kt: 0 },
      { bas: 2.5, son: 5, kaynak: "B", kt: 0 },
      { bas: 5, son: 7.5, kaynak: "A", kt: 10 },
      { bas: 7.5, son: 10, kaynak: "B", kt: 10 },
    ];
    const kardesCekimleri = son === 0 ? cekimler.slice(0, 1) : [
      cekimler[0],
      { bas: 2.5, son: 3.5, kaynak: "A", kt: 10 },
      { bas: 3.5, son: 3.5 + son, kaynak: "B", kt: 0 },
      { bas: 3.5 + son, son: 10, kaynak: "A", kt: 30 },
    ];
    const tablo = JSON.stringify({ kaynaklar: bosEsleme ? {} : kaynaklar, cekimler: kardesCekimleri });
    const ilk = join(s.koklar.isler, "ilk");
    mkdirSync(ilk);
    writeFileSync(join(ilk, "cekimler.json"), bozuk ? tablo + "\n" : tablo);
    if (canli !== "silindi") {
      const canliKaynaklar = canli === "değişti" ? {
        A: { ...kaynaklar.A, url: "https://youtu.be/CCCCCCCCCCC" },
        B: { ...kaynaklar.B, url: "https://youtu.be/DDDDDDDDDDD" },
      } : kaynaklar;
      writeFileSync(join(ilk, "kaynaklar.json"), JSON.stringify(canliKaynaklar));
    }
    const ornek = IsKaydiSemasi.parse(JSON.parse(readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit);
    isYaz(s.koklar, "ilk", { ...ornek, kardes: { grup: "ilk", sira: 1 }, cekimler_sha: sha(tablo), kurcalandi });
    writeFileSync(join(s.is, "kaynaklar.json"), JSON.stringify(kaynaklar));

    const dondur = () => cekimleriKur(s.koklar, s.ad, {
      ...ornek, kardes: { grup: ayniGrup ? "ilk" : "baska", sira: 2 },
    }, { ayar: { konu: "GHOST TRAIN" }, cekimler }, sabitSure(10), () => ({ w: 1920, h: 1080, sure: 60 }));
    const tabloYolu = join(s.is, "cekimler.json");
    if (bozuk || kurcalandi) {
      expect(dondur).toThrow(new Reddedildi("kardeş ilk tablosu okunamadı; örtüşme ölçülemedi"));
      expect(existsSync(tabloYolu)).toBe(false);
    } else if (oran !== undefined) {
      expect(dondur).toThrow(new Reddedildi(`kaynak aralığı ilk ile %${oran} örtüşüyor (sınır %50): aynı görüntüyü tekrar kullanma, başka kaynak ya da başka anlar seç`));
      expect(existsSync(tabloYolu)).toBe(false);
    } else {
      expect(dondur()).toBe(sha(readFileSync(tabloYolu)));
    }
  });

  it("taslaktaki izinli alanları alır, sunucu alanlarını yazar", () => {
    const { h, cikti } = kur();
    expect(h).toBe(sha(readFileSync(join(s.is, "cekimler.json"))));
    expect(cikti.ayar).toMatchObject({
      konu: "GHOST TRAIN",
      cikti: "cikti/deneme.mp4",
      sure: 6,
      anlatim: "ses/anlatim.wav",
      kelimeler: "zaman/anlatim.json",
      kaynak_ses_db: null,
      muzik: { dosya: "ses/muzik.wav" },
      altyazi: { birlestir: [["GTA", "6", "GTA 6"], ["GTA", "VI", "GTA VI"]] },
      kunye: { y: 392 },
    });
    expect(cikti.cekimler).toHaveLength(4);
    expect(cikti.cekimler[1]).toEqual({ bas: 1.5, son: 3, kaynak: "B", kt: 0.5 });
    expect(cikti.kaynaklar.A.kanal).toBe("K");
    expect(readFileSync(join(s.is, "cekimler.json"), "utf8")).toMatch(/\n$/);
  });

  it("izin listesi dışındaki ayar anahtarlarını atar, sunucu değerleri ezilmez", () => {
    const t = taslak((x) => {
      x.ayar = {
        ...x.ayar,
        stil: { altyazi: { boyut: 1 } },
        anlatim_zinciri: "volume=10",
        sfx: [{ dosya: "/etc/passwd" }],
        metin_dosyasi: "../../gizli.txt",
        cikti: "/tmp/x.mp4",
        anlatim: "/etc/passwd",
        kelimeler: "../x.json",
        kaynak_ses_db: 0,
        oyun: { ad: "Sahte", kisa_ad: "S", takma_adlar: ["There"], yayinci: null },
        ust_baslik: { metin: "SAHTE", y: 200 },
        sunucu: { dosya: "x" },
        kip: "sunucu",
        anlatim_t: 3,
        muzik: { dosya: "kaynak/A.mp4", ofset: 1.5, db: -20, konusmada_kis_db: -8, ekstra: 1 },
        altyazi: { birlestir: [["GTA", "6", "GTA 6"]], yazi: "x" },
        kunye: { y: 300, dosya: "x" },
        sayac: [{ t: 1, metin: "1/3" }],
        flas: [{ t: 1.5, sure_once: 0.1, guc: 0.8 }, { t: 3 }],
      };
      x.kaynaklar = { Z: { dosya: "kaynak/Z.mp4" } };
      x.sfx = [{ dosya: "x" }];
    });
    const { cikti } = kur(t);
    expect(cikti.ayar.cikti).toBe("cikti/deneme.mp4");
    expect(cikti.ayar.anlatim).toBe("ses/anlatim.wav");
    expect(cikti.ayar.kelimeler).toBe("zaman/anlatim.json");
    expect(cikti.ayar.kaynak_ses_db).toBeNull();
    expect(cikti.ayar.muzik).toEqual({ dosya: "ses/muzik.wav", ofset: 1.5, db: -20, konusmada_kis_db: -8 });
    expect(cikti.ayar).not.toHaveProperty("ust_baslik");
    expect(cikti.ayar.altyazi).toEqual({ birlestir: [["GTA", "6", "GTA 6"], ["GTA", "VI", "GTA VI"]] });
    expect(cikti.ayar.kunye).toEqual({ y: 392 });
    expect(cikti.ayar.sayac).toEqual([{ t: 1, metin: "1/3" }]);
    expect(cikti.ayar.flas).toEqual([{ t: 1.5, sure_once: 0.1, guc: 0.8 }, { t: 3 }]);
    for (const a of ["stil", "anlatim_zinciri", "sfx", "metin_dosyasi", "oyun", "sunucu", "kip", "anlatim_t"]) {
      expect(cikti.ayar).not.toHaveProperty(a);
    }
    expect(Object.keys(cikti.kaynaklar)).toEqual(["A", "B"]);
    expect(cikti).not.toHaveProperty("sfx");
    expect(Object.keys(cikti).sort()).toEqual(["ayar", "cekimler", "kaynaklar"]);
  });

  it("otomatik oyun kurallarını ajan kurallarından sonra ekler, birebir eşleşeni atlar", () => {
    const t = taslak((x) => {
      x.ayar.altyazi = { birlestir: [["old", "-school", "old-school"], ["gta", "6", "gta 6"], ["GTA", "VI", "GTA VI"]] };
    });
    expect(kur(t).cikti.ayar.altyazi.birlestir).toEqual([
      ["old", "-school", "old-school"], ["gta", "6", "gta 6"], ["GTA", "VI", "GTA VI"], ["GTA", "6", "GTA 6"],
    ]);
  });

  it("20 kural sınırında ajan kurallarına öncelik verir", () => {
    const ajan = Array.from({ length: 19 }, (_, i) => ["Part", String(i), `Part ${i}`]);
    const t = taslak((x) => { x.ayar.altyazi = { birlestir: ajan }; });
    expect(kur(t).cikti.ayar.altyazi.birlestir).toEqual([...ajan, ["GTA", "6", "GTA 6"]]);
  });

  it("SHA denetimli tabloyu yeniden dondururken oyun kurallarını yinelemez", () => {
    const t = taslak((x) => { x.ayar.altyazi = { birlestir: [["old", "-school", "old-school"]] }; });
    const { h, cikti } = kur(t);
    cekimleriDogrula(s.koklar, s.ad, h);
    const yeniSha = cekimleriKur(s.koklar, s.ad, kayit(), cikti, sabitSure(6), () => ({ w: 1920, h: 1080, sure: 60 }),
      undefined, undefined, { donmus: cikti });
    expect(yeniSha).toBe(h);
    const yeniden = JSON.parse(readFileSync(join(s.is, "cekimler.json"), "utf8"));
    expect(yeniden.ayar.altyazi.birlestir).toEqual([
      ["old", "-school", "old-school"], ["GTA", "6", "GTA 6"], ["GTA", "VI", "GTA VI"],
    ]);
  });

  it("eski SHA denetimli tabloyu aynı işe korur, yeni çıktıya oyun kurallarını ekler", () => {
    const { cikti } = kur();
    const eskiKurallar = [["old", "-school", "old-school"]];
    cikti.ayar.altyazi = { birlestir: eskiKurallar };
    const eskiBaytlar = JSON.stringify(cikti, null, 1) + "\n";
    boz(join(s.is, "cekimler.json"), eskiBaytlar);
    const eskiSha = sha(eskiBaytlar);
    cekimleriDogrula(s.koklar, s.ad, eskiSha);

    const olc = () => ({ w: 1920, h: 1080, sure: 60 });
    const secenek = { donmus: cikti };
    expect(cekimleriKur(s.koklar, s.ad, kayit(), cikti, sabitSure(6), olc, undefined, undefined, secenek)).toBe(eskiSha);

    const varyant = join(s.koklar.isler, "varyant");
    mkdirSync(join(varyant, "ses"), { recursive: true });
    writeFileSync(join(varyant, "kaynaklar.json"), readFileSync(join(s.is, "kaynaklar.json")));
    cekimleriKur(s.koklar, "varyant", kayit(), cikti, sabitSure(6), olc, undefined, undefined, secenek);
    const yeni = JSON.parse(readFileSync(join(varyant, "cekimler.json"), "utf8"));
    expect(yeni.ayar.altyazi.birlestir).toEqual([["old", "-school", "old-school"], ["GTA", "6", "GTA 6"], ["GTA", "VI", "GTA VI"]]);
  });

  it("varsayılan oyunda ayar.oyun yazılmaz, başka oyunda kayıttaki oyun yazılır", () => {
    expect(kur().cikti.ayar).not.toHaveProperty("oyun");
    const rdr = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
    expect(kur(TASLAK, rdr).cikti.ayar.oyun).toEqual(rdr);
  });

  it("bilinmeyen çekim anahtarını adlandırarak reddeder", () => {
    const t = taslak((x) => (x.cekimler[0].kaynak_ses_db = 0));
    expect(() => kur(t)).toThrow(/kaynak_ses_db/);
    expect(() => kur(t)).toThrow(Reddedildi);
    expect(existsSync(join(s.is, "cekimler.json"))).toBe(false);
  });

  it("bilinmeyen kaynak harfini reddeder", () => {
    expect(() => kur(taslak((x) => (x.cekimler[0].kaynak = "Z")))).toThrow(Reddedildi);
  });

  it("katman/isaret: dosya anahtarı reddedilir; yol benzeri yazı yalnız çizilen metindir, düz yazı geçer", () => {
    expect(() => kur(taslak((x) => (x.cekimler[0].katman = [{ tur: "ok", sx: 1, sy: 1, dosya: "x" }])))).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.cekimler[0].isaret = [{ sx: 1, sy: 2, r: 3, ic: { dosya: "x" } }])))).toThrow(Reddedildi);
    const { cikti } = kur(
      taslak((x) => {
        x.cekimler[0].katman = [{ tur: "panel", satirlar: [["GTA V: Predator mission + peyote secret", 40, "beyaz"], ["24/7.5", 30, "gri"]] }, { tur: "panel", satirlar: [["Antler totem", 62, "beyaz"]] }, { tur: "ok", sx: 1, sy: 1 }];
        x.cekimler[0].isaret = [{ sx: 10, sy: 20, r: 30 }];
      }),
    );
    expect(cikti.cekimler[0].katman).toHaveLength(3);
    expect(cikti.cekimler[0].isaret).toEqual([{ sx: 10, sy: 20, r: 30 }]);
  });

  it("taslak nesne değilse ya da cekimler boşsa reddeder", () => {
    expect(() => kur(null)).toThrow(Reddedildi);
    expect(() => kur("x")).toThrow(Reddedildi);
    expect(() => kur([])).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.cekimler = [])))).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => delete x.cekimler))).toThrow(Reddedildi);
  });

  it("çekimler bitişik değilse, son <= bas ya da sayı sonlu değilse reddeder", () => {
    expect(() => kur(taslak((x) => (x.cekimler[1].bas = 1.7)))).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.cekimler[0].bas = 0.2)))).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.cekimler[0].son = 0)))).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.cekimler[0].kt = "0")))).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.cekimler[0].kt = null)))).toThrow(Reddedildi);
  });

  it("sure anlatım süresine eşittir; son çekim 0.05 içinde ise sure'ye çekilir, fazlaysa reddedilir", () => {
    const { cikti } = kur(TASLAK, GTA, 6.03);
    expect(cikti.ayar.sure).toBe(6.03);
    expect(cikti.cekimler[3].son).toBe(6.03);
    expect(() => kur(TASLAK, GTA, 6.2)).toThrow(/6\.2.*6|6.*6\.2/);
    expect(() => kur(TASLAK, GTA, 6.2)).toThrow(Reddedildi);
  });

  it("kaynaklar.json yoksa ya da bozuksa AltyapiHatasi (Reddedildi değil: ajan turu yanmaz)", () => {
    rmSync(join(s.is, "kaynaklar.json"));
    expect(() => kur()).toThrow(AltyapiHatasi);
    expect(() => kur()).not.toThrow(Reddedildi);
    writeFileSync(join(s.is, "kaynaklar.json"), "{bozuk");
    expect(() => kur()).toThrow(AltyapiHatasi);
  });
});

describe("kontrol.py ile aynı kurallar (render'dan önce)", () => {
  const ayar = (a: Record<string, unknown>) => taslak((x) => (x.ayar = { ...x.ayar, ...a }));
  const hata = (t: unknown, sure = 6, olc?: BoyutOlcer): string => {
    try {
      kur(t, GTA, sure, olc);
    } catch (e) {
      expect(e).toBeInstanceOf(Reddedildi);
      return (e as Error).message;
    }
    throw new Error("reddedilmedi");
  };
  /** Kabul edilen taslağın ön kapı UYARILARI (ret değil): neden metinleri. */
  const uyar = (t: unknown, sure = 6, olc?: BoyutOlcer): string[] => {
    const u: string[] = [];
    cekimleriKur(s.koklar, s.ad, kayit(GTA), t, sabitSure(sure), olc ?? (() => ({ w: 1920, h: 1080, sure: 60 })), (x) => u.push(x.neden));
    return u;
  };
  const dizi = (...c: [number, number, string, number?][]) =>
    taslak((x) => (x.cekimler = c.map(([bas, son, kaynak, kt = 0]) => ({ bas, son, kaynak, kt }))));

  it("konu zorunlu", () => {
    expect(hata(taslak((x) => (x.ayar = {})))).toMatch(/ayar\.konu zorunlu/);
    expect(hata(taslak((x) => delete x.ayar))).toMatch(/ayar\.konu zorunlu/);
  });

  it("bant genişliği: kısa konu sığar, uzun konu sığmaz ve kısaltma söylenir", () => {
    expect(() => kur(ayar({ konu: "UFO" }))).not.toThrow();
    expect(() => kur(ayar({ konu: "SECRET GHOST TRAIN HIDDEN" }))).not.toThrow();
    expect(hata(ayar({ konu: "MMMMMMMMMMMMMMMMMMMMMMMMMMMM" }))).toMatch(/konuyu kısalt/);
    expect(hata(ayar({ konu: "WWWWWWWWWWWWWWWWWWWWWWWWW" }))).toMatch(/px/);
    // uzun kısa ad bantı genişletir
    const uzun = { ad: "Some Long Game Name", kisa_ad: "LONGGAMENAMEHERE", takma_adlar: [], yayinci: null };
    expect(() => kur(ayar({ konu: "GHOST TRAIN" }), uzun)).not.toThrow();
    expect(() => kur(ayar({ konu: "SECRET GHOST TRAIN HIDDEN" }), uzun)).toThrow(/konuyu kısalt/);
  });

  it("çekim 4,0 sn'yi aşamaz; anlatıma çekilen son çekim anlaşılır reddedilir", () => {
    expect(hata(dizi([0, 4.2, "A"], [4.2, 6, "B"]))).toMatch(/cekimler\[0\] 4,2 sn/);
    expect(() => kur(dizi([0, 4, "A"], [4, 8, "B"]), GTA, 8)).not.toThrow(); // tam 4,0 geçer
    // 3,98 + çekme (0,03) = 4,01 > 4,0
    const m = hata(dizi([0, 4, "A"], [4, 7.98, "B"]), 8.01);
    expect(m).toMatch(/son çekim anlatım süresine 8,01 sn/);
  });

  it("tek kaynaktan art arda tavan; bulanik>=15 seriyi böler; ≥2 kaynak; %55 payı", () => {
    expect(hata(dizi([0, 2.5, "A"], [2.5, 5, "A"], [5, 6, "B"]))).toMatch(/kaynak A art arda 5 sn/);
    const bol = taslak((x) => {
      x.cekimler = [
        { bas: 0, son: 2.5, kaynak: "A", kt: 0 },
        { bas: 2.5, son: 5.5, kaynak: "B", kt: 0, bulanik: 20 },
        { bas: 5.5, son: 8, kaynak: "A", kt: 3 },
        { bas: 8, son: 10, kaynak: "B", kt: 10 },
      ];
    });
    expect(() => kur(bol, GTA, 10)).not.toThrow();
    expect(hata(dizi([0, 3, "A"], [3, 6, "A", 3]))).toMatch(/en az 2 kaynak/);
    expect(hata(dizi([0, 2, "A"], [2, 2.6, "B"], [2.6, 4.6, "A", 2], [4.6, 6, "B", 1]))).toMatch(/kaynak A süreyi %6\d/);
    // bulanik kart da paya sayılır
    const kart = taslak((x) => (x.cekimler = [{ bas: 0, son: 3.5, kaynak: "A", kt: 0, bulanik: 30 }, { bas: 3.5, son: 6, kaynak: "B", kt: 0 }]));
    expect(hata(kart)).toMatch(/kaynak A süreyi %58/);
  });

  it("seri tavanı ayar.json'dan okunur", () => {
    mkdirSync(s.koklar.depo, { recursive: true });
    writeFileSync(join(s.koklar.depo, "ayar.json"), JSON.stringify({ kurgu: { tek_kaynak_seri_azami_sn: 2 } }));
    expect(hata(dizi([0, 1.5, "A"], [1.5, 3, "A", 2], [3, 6, "B"]))).toMatch(/en çok 2 sn/);
  });

  it("kaynak süresi aşımı ret değil UYARI: kt + hiz×süre ölçülen süreyi aşar; ölçüm kaynak başına bir kez", () => {
    const sayim: string[] = [];
    const olc: BoyutOlcer = (y) => (sayim.push(y), { w: 1920, h: 1080, sure: 3 });
    const u = uyar(dizi([0, 1.5, "A", 2], [1.5, 3, "B", 0], [3, 4.5, "A", 0], [4.5, 6, "B", 0]), 6, olc);
    expect(u.join(" | ")).toMatch(/cekimler\[0\] kaynak A yalnız 3 sn.*kt'yi en çok 1,5/);
    expect(sayim).toHaveLength(2);
    const hizli = taslak((x) => (x.cekimler = [{ bas: 0, son: 3, kaynak: "A", kt: 0, hiz: 2 }, { bas: 3, son: 6, kaynak: "B", kt: 0 }]));
    expect(uyar(hizli, 6, olc).join(" ")).toMatch(/hiz 2/);
    // süre ölçülemediyse (null) uyarı da yok
    expect(uyar(TASLAK, 6, () => ({ w: 1920, h: 1080, sure: null }))).toEqual([]);
  });

  it("isaret/pin/ok koordinatı kaynak dışıysa UYARI (ret değil)", () => {
    const olc: BoyutOlcer = () => ({ w: 1280, h: 720, sure: 60 });
    for (const [alan, v] of [
      ["isaret", [{ sx: 1300, sy: 10, r: 5 }]],
      ["isaret", [{ sx: 10, sy: -1, r: 5 }]],
      ["katman", [{ tur: "pin", sx: 5, sy: 721 }]],
      ["katman", [{ tur: "ok", sx: 1281, sy: 5 }]],
    ] as [string, unknown][]) {
      const u = uyar(taslak((x) => (x.cekimler[0][alan] = v)), 6, olc);
      expect(u.join(" "), JSON.stringify(v)).toMatch(/1280×720/);
    }
    expect(uyar(taslak((x) => (x.cekimler[0].isaret = [{ sx: 1280, sy: 720, r: 5 }])), 6, olc)).toEqual([]);
  });

  it("kadraj z < 1 reddedilmez, 1'e kırpılır (kur.py gibi); z > 4 hâlâ ret", () => {
    const { cikti } = kur(taslak((x) => (x.cekimler[0].kadraj = [{ x: 0.5, y: 0.5, z: 0.9 }, { x: 0.5, y: 0.5, z: -3 }])));
    expect(cikti.cekimler[0].kadraj.map((k: any) => k.z)).toEqual([1, 1]);
    expect(() => kur(taslak((x) => (x.cekimler[0].kadraj = [{ x: 0.5, y: 0.5, z: 4.5 }])))).toThrow(Reddedildi);
  });

  it("müzik ofseti: dosya varsa her zaman ölçülür (gecici işareti sayılmaz); aşım UYARI, ofset 0 iken kısa müzik uyarısız", () => {
    const ofset = (o: number) => ayar({ muzik: { ofset: o } });
    const olc = () => ({ w: 1920, h: 1080, sure: 60 });
    // müzik dosyası yok: bugünkü davranış
    expect(uyar(ofset(100))).toEqual([]);
    writeFileSync(join(s.is, "ses", "muzik.wav"), "x");
    writeFileSync(join(s.is, "ses", "muzik.json"), JSON.stringify({ gecici: true }));
    // sabitSure 6: geçici işareti olsa da ölçülen 6 sn esastır
    expect(uyar(ofset(0))).toEqual([]);
    expect(uyar(ofset(2.5)).join(" ")).toMatch(/müzik 6 sn.*ofset en çok 0/);
    const kisa = (p: string) => (p.endsWith("muzik.wav") ? 3 : 6);
    const topla = (t: unknown): string[] => {
      const u: string[] = [];
      cekimleriKur(s.koklar, s.ad, kayit(GTA), t, kisa, olc, (x) => u.push(x.neden));
      return u;
    };
    expect(topla(TASLAK)).toEqual([]);
    expect(topla(ayar({ muzik: { ofset: 1 } })).join(" ")).toMatch(/ofset 1 fazla/);
    // ölçüm hatası altyapı hatasıdır
    const bozuk = (p: string) => {
      if (p.endsWith("muzik.wav")) throw new AltyapiHatasi("ölçülemedi");
      return 6;
    };
    expect(() => cekimleriKur(s.koklar, s.ad, kayit(GTA), TASLAK, bozuk, olc)).toThrow(AltyapiHatasi);
  });

  it("kaynak süresi: kt, kaynak süresinden 0,1 sn'den yakınsa UYARI", () => {
    const olc: BoyutOlcer = () => ({ w: 1920, h: 1080, sure: 10 });
    const t = taslak((x) => (x.cekimler = [{ bas: 0, son: 0.05, kaynak: "A", kt: 9.95 }, { bas: 0.05, son: 3, kaynak: "B", kt: 0 }, { bas: 3, son: 6, kaynak: "A", kt: 0 }]));
    expect(uyar(t, 6, olc).join(" ")).toMatch(/cekimler\[0\].*kt 9,95.*en çok 9,9/);
  });

  it("aynı türden çok uyarı: 6 örnek ve 'N tane daha'", () => {
    const olc: BoyutOlcer = () => ({ w: 1920, h: 1080, sure: 1 });
    const t = taslak((x) => (x.cekimler = Array.from({ length: 10 }, (_, i) => ({ bas: i * 0.6, son: (i + 1) * 0.6, kaynak: i % 2 ? "B" : "A", kt: 5 }))));
    const m = uyar(t, 6, olc).join(" | ");
    expect(m).toContain("cekimler[5]");
    expect(m).not.toContain("cekimler[6] kaynak");
    expect(m).toMatch(/ve 4 tane daha/);
  });

  it("altyazı birleştirme: yerine geçen metin en çok 3 kelime", () => {
    expect(() => kur(ayar({ altyazi: { birlestir: [["a", "b", "c", "d", "a b c d"]] } }))).toThrow(/en çok 3 kelime/);
    expect(() => kur(ayar({ altyazi: { birlestir: [["a", "b", "c", "a b c"]] } }))).not.toThrow();
  });

  it("bant: ayar.oyun'suz GTA 6'da sınır tuval (1080), ayar.oyun'lu işte azami_genislik", () => {
    mkdirSync(s.koklar.depo, { recursive: true });
    writeFileSync(join(s.koklar.depo, "ayar.json"), JSON.stringify({ stil: { ust_baslik: { azami_genislik: 700 } } }));
    const konu = ayar({ konu: "MYSTERIOUS GHOST TRAIN" }); // ~789 px
    expect(() => kur(konu)).not.toThrow(); // GTA 6: 1080
    const rdr2 = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
    expect(() => kur(konu, rdr2)).toThrow(/en çok 700 px/);
  });

  it("bant ölçümü kayıttaki ham kısa ad değil oyun bilgisinin kısa adıdır", () => {
    mkdirSync(s.koklar.depo, { recursive: true });
    writeFileSync(join(s.koklar.depo, "ayar.json"), JSON.stringify({ stil: { ust_baslik: { azami_genislik: 700 } } }));
    const ham = { ad: "Grand Theft Auto VI", kisa_ad: "WWWWWWWWWWWWWWWWWWWW", takma_adlar: [], yayinci: null };
    // oyun.py: GTA yazımının kısa adı "GTA 6"; ayar.oyun yazıldığı için sınır azami_genislik (kur.py ile aynı)
    expect(() => kur(ayar({ konu: "MYSTERIOUS GHOST TRAIN" }), ham)).toThrow(/IN GTA 6\?.*en çok 700 px/);
    expect(() => kur(ayar({ konu: "UFO" }), ham)).not.toThrow();
  });

  it("kaynaklar.json'da boş etiket ya da url AltyapiHatasi (künye kuralı)", () => {
    const k = JSON.parse(readFileSync(join(s.is, "kaynaklar.json"), "utf8"));
    k.B.etiket = "";
    writeFileSync(join(s.is, "kaynaklar.json"), JSON.stringify(k));
    expect(() => kur()).toThrow(AltyapiHatasi);
    k.B.etiket = "@l";
    delete k.A.url;
    writeFileSync(join(s.is, "kaynaklar.json"), JSON.stringify(k));
    expect(() => kur()).toThrow(AltyapiHatasi);
  });

  it("birden çok sorun tek iletide, düzeltme yönüyle gelir", () => {
    const m = hata(taslak((x) => { x.ayar = {}; x.cekimler = [{ bas: 0, son: 6, kaynak: "A", kt: 0 }]; }));
    expect(m).toMatch(/konu zorunlu.*4,0.*en az 2 kaynak/s);
  });
});

describe("değer doğrulama", () => {
  const ayar = (a: Record<string, unknown>) => taslak((x) => (x.ayar = { ...x.ayar, ...a }));
  const cekim = (a: Record<string, unknown>) => taslak((x) => Object.assign(x.cekimler[0], a));

  it("altyazi.birlestir kuralları: geçerliler geçer, yeniden yazanlar reddedilir", () => {
    const ok = [["GTA", "6", "GTA 6"], ["2", "a", ".m.", "2AM"]];
    expect(kur(ayar({ altyazi: { birlestir: ok } })).cikti.ayar.altyazi.birlestir).toEqual([...ok, ["GTA", "VI", "GTA VI"]]);
    for (const kotu of [["GTA", "6", "FIFA"], ["GTA"], ["a", "a"], ["a", "", "a"], [1, 2, "12"], ["x".repeat(31), "y", "z"], "GTA"]) {
      expect(() => kur(ayar({ altyazi: { birlestir: [kotu] } })), JSON.stringify(kotu)).toThrow(Reddedildi);
    }
    expect(() => kur(ayar({ altyazi: { birlestir: Array(21).fill(["a", "b", "ab"]) } }))).toThrow(Reddedildi);
  });

  it("sayısal aralıklar; sayı yerine metin reddedilir", () => {
    const kotu: [string, unknown][] = [
      ["muzik", { db: -5 }], ["muzik", { db: -31 }], ["muzik", { konusmada_kis_db: 1 }], ["muzik", { ofset: -1 }],
      ["muzik", { ofset: 601 }], ["muzik", { db: "-16" }],
    ];
    for (const [a, v] of kotu) expect(() => kur(ayar({ [a]: v })), JSON.stringify(v)).toThrow(Reddedildi);
    for (const c of [{ kt: -1 }, { hiz: 0.019 }, { hiz: 0 }, { hiz: -1 }, { hiz: 5 }, { gama: 0.1 }, { gama: 6 }, { parlaklik: 0.1 }, { parlaklik: 4 }, { bulanik: -1 }, { bulanik: 61 }, { karart: 1.1 }, { karart: "0.5" }, { altyazi: 0 }, { hiz: Infinity }]) {
      expect(() => kur(cekim(c)), JSON.stringify(c)).toThrow(Reddedildi);
    }
    expect(() => kur(cekim({ hiz: 0.55, gama: 1.15, parlaklik: 1.25, bulanik: 30, karart: 0.5, altyazi: false }))).not.toThrow();
    expect(kur(cekim({ hiz: 0.02 })).cikti.cekimler[0].hiz).toBe(0.02);
  });

  it("vurus ve altyazi_y: aralıkta geçer, dışında reddedilir", () => {
    const { cikti } = kur(cekim({ vurus: 0, altyazi_y: 1500 }));
    expect(cikti.cekimler[0].vurus).toBe(0);
    expect(cikti.cekimler[0].altyazi_y).toBe(1500);
    expect(kur(cekim({ vurus: 0.5, altyazi_y: 500 })).cikti.cekimler[0]).toMatchObject({ vurus: 0.5, altyazi_y: 500 });
    expect(kur(cekim({ altyazi_y: 1800 })).cikti.cekimler[0].altyazi_y).toBe(1800);
    for (const c of [{ vurus: -0.01 }, { vurus: 0.51 }, { vurus: "0.1" }, { altyazi_y: 0 }, { altyazi_y: 499 }, { altyazi_y: 1801 }, { altyazi_y: null }]) {
      expect(() => kur(cekim(c)), JSON.stringify(c)).toThrow(Reddedildi);
    }
  });

  describe("kart", () => {
    const BOYUT = { w: 1920, h: 1080 };
    const olculen: string[] = [];
    const olc: BoyutOlcer = (yol) => {
      olculen.push(yol);
      return BOYUT;
    };
    const kartli = (k: unknown, ek: Record<string, unknown> = {}) => cekim({ kart: k, ...ek });
    const KART = { x0: 1500, y0: 40, x1: 1900, y1: 160 };
    beforeEach(() => (olculen.length = 0));

    it("geçerli kart geçer; her kaynak yalnız bir kez ölçülür", () => {
      const k = { ...KART, bas: 0.3, pop: 0.22, karart: 0.45, genislik: 980, orta_y: 800 };
      const { cikti } = kur(kartli(k, { altyazi: false }), GTA, 6, olc);
      expect(cikti.cekimler[0].kart).toEqual(k);
      expect(olculen).toEqual([join(s.is, "kaynak", "A.mp4"), join(s.is, "kaynak", "B.mp4")]);
    });

    it("kartsız taslakta da kaynaklar (süre/koordinat için) birer kez ölçülür", () => {
      expect(() => kur(TASLAK, GTA, 6, olc)).not.toThrow();
      expect(olculen).toHaveLength(2);
    });

    it("bölge kaynak boyutunu aşarsa gerçek boyutu söyleyerek reddedilir", () => {
      for (const k of [{ ...KART, x1: 1921 }, { x0: 0, y0: 100, x1: 1920, y1: 1081 }]) {
        expect(() => kur(kartli(k), GTA, 6, olc), JSON.stringify(k)).toThrow(/1920.1080/);
      }
      expect(() => kur(kartli({ x0: 0, y0: 100, x1: 1920, y1: 1080 }), GTA, 6, olc)).not.toThrow();
    });

    it("bölge biçimi: tamsayı, sıralı, en az 8 px, eksi yok; büyütülmüş yükseklik 16–1920 px", () => {
      for (const k of [
        { ...KART, x0: -1 }, { ...KART, x0: 1.5 }, { ...KART, x1: 1500 }, { ...KART, x1: 1400 }, { ...KART, y1: 40 },
        { ...KART, x1: 1507 }, { ...KART, y1: 47 }, { x0: 1, y0: 1, x1: 9 }, { ...KART, x0: "1500" },
        { x0: 0, y0: 0, x1: 100, y1: 1000 }, { x0: 0, y0: 0, x1: 500, y1: 1000, genislik: 1000 },
        { x0: 0, y0: 0, x1: 1920, y1: 8, genislik: 100 }, { x0: 0, y0: 0, x1: 1920, y1: 30 },
      ]) {
        expect(() => kur(kartli(k), GTA, 6, olc), JSON.stringify(k)).toThrow(Reddedildi);
      }
      expect(() => kur(kartli({ x0: 0, y0: 0, x1: 500, y1: 960, genislik: 1000 }), GTA, 6, olc)).not.toThrow();
      expect(() => kur(kartli({ x0: 0, y0: 0, x1: 1920, y1: 32 }), GTA, 6, olc)).not.toThrow(); // 32×980/1920 ≈ 16,3 px
    });

    it("isteğe bağlı alanların aralıkları; tanımsız anahtar reddedilir", () => {
      for (const ek of [
        { pop: 0 }, { pop: 0.04 }, { pop: 2.1 }, { karart: -0.1 }, { karart: 1.1 }, { genislik: 99 }, { genislik: 1081 },
        { orta_y: -1 }, { orta_y: 1921 }, { bas: -1 }, { renk: "beyaz" },
      ]) {
        expect(() => kur(kartli({ ...KART, ...ek }), GTA, 6, olc), JSON.stringify(ek)).toThrow(Reddedildi);
      }
      for (const k of [null, [], "kart", 1]) expect(() => kur(kartli(k), GTA, 6, olc), JSON.stringify(k)).toThrow(Reddedildi);
    });

    it("ölçülemeyen kaynak AltyapiHatasi olur, Reddedildi değil", () => {
      const bozuk: BoyutOlcer = () => {
        throw new AltyapiHatasi("kaynak boyutu ölçülemedi: A.mp4");
      };
      let e: unknown;
      try { kur(kartli(KART), GTA, 6, bozuk); } catch (x) { e = x; }
      expect(e).toBeInstanceOf(AltyapiHatasi);
      expect(e).not.toBeInstanceOf(Reddedildi);
      expect(existsSync(join(s.is, "cekimler.json"))).toBe(false);
    });
  });

  it("bitişiklik: bas tam önceki son olarak yazılır; kırpılan son çekim boşalırsa reddedilir", () => {
    const { cikti } = kur(taslak((x) => (x.cekimler[1].bas = 1.5004)));
    expect(cikti.cekimler[1].bas).toBe(1.5);
    expect(cikti.cekimler[0].bas).toBe(0);
    const t = taslak((x) => {
      x.cekimler[3].bas = 4.5;
      x.cekimler[3].son = 4.52;
      x.cekimler[2].son = 4.5;
    });
    expect(() => kur(t, GTA, 4.5)).toThrow(Reddedildi);
  });

  it("sayac ve flas şemaları", () => {
    for (const a of [
      { sayac: [{ t: -1, metin: "1" }] }, { sayac: [{ t: 1, metin: "x".repeat(21) }] }, { sayac: [{ t: 1, metin: "1", y: 5 }] },
      { sayac: Array(11).fill({ t: 1, metin: null }) }, { flas: [1.5] }, { flas: [{ t: 1, guc: 2 }] }, { flas: [{ t: 1, ekstra: 1 }] },
    ]) {
      expect(() => kur(ayar(a)), JSON.stringify(a)).toThrow(Reddedildi);
    }
    expect(kur(ayar({ sayac: [{ t: 16.4, metin: null }] })).cikti.ayar.sayac).toEqual([{ t: 16.4, metin: null }]);
  });

  it("konu sınırları", () => {
    for (const konu of ["", "   ", "x".repeat(41), "A\nB", "A\u0007"]) expect(() => kur(ayar({ konu })), JSON.stringify(konu)).toThrow(Reddedildi);
  });

  it("kunye.y ve ust_baslik.y taslaktan alınmaz", () => {
    const { cikti } = kur(ayar({ kunye: { y: 1 }, ust_baslik: { y: 2 } }));
    expect(cikti.ayar.kunye).toEqual({ y: 392 });
    expect(cikti.ayar).not.toHaveProperty("ust_baslik");
  });

  it("donmuş çıktılar salt okunur olur ve yeniden kurulabilir", () => {
    metniDondur(s.koklar, s.ad, "Bir.", []);
    metniDondur(s.koklar, s.ad, "İki.", []);
    expect(readFileSync(join(s.is, "metin.txt"), "utf8")).toBe("İki.\n");
    kur();
    kur();
    paketiKur(s.koklar, s.ad, PAKET);
    paketiKur(s.koklar, s.ad, PAKET);
    for (const f of ["metin.txt", "onay/metin.txt", "cekimler.json", "paket.json"]) {
      expect(statSync(join(s.is, f)).mode & 0o777, f).toBe(0o444);
    }
  });

  it("paket: üç ters tırnak, kontrol karakteri, hashtag ve uzunluk sınırları", () => {
    const kotu: Record<string, unknown>[] = [
      { aciklama: "a ``` b" }, { sabit_yorum: "x\u0000" }, { aciklama: "" }, { sabit_yorum: "" }, { aciklama: "x".repeat(4001) },
      { sabit_yorum: "x".repeat(1001) }, { basliklar: ["a\nb", "b", "c"] }, { basliklar: ["a", "b", "c```"] }, { hashtag: ["rdr2"] },
      { hashtag: ["#a b"] }, { hashtag: Array(16).fill("#a") }, { notlar: ["x".repeat(301)] }, { notlar: Array(11).fill("x") },
      { notlar: ["a\nb"] }, { hashtag: ["#a\n"] },
    ];
    for (const k of kotu) expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, ...k }), JSON.stringify(k).slice(0, 50)).toThrow(Reddedildi);
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, aciklama: "Satır 1\nSatır 2" })).not.toThrow();
  });
});

describe("kalıtsal anahtar adları, biçim karakterleri, çekim sayısı", () => {
  const ayar = (a: Record<string, unknown>) => taslak((x) => (x.ayar = { ...x.ayar, ...a }));
  const MIRAS = ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"];
  // __proto__ JSON.parse ile gerçek (own) anahtar olur
  const hileli = (ad: string) => JSON.parse(`{"t":1,"${ad}":{"dosya":"/etc/passwd"}}`);
  const yazilan = () => readFileSync(join(s.is, "cekimler.json"), "utf8");

  it.each(MIRAS)("%s: sayac/flas girdisi, çekim, ayar, ayar.muzik reddedilir; dosyaya sızmaz", (ad) => {
    const olusan: unknown[] = [
      ayar({ sayac: [hileli(ad)] }),
      ayar({ flas: [hileli(ad)] }),
      taslak((x) => (x.cekimler[0] = { ...x.cekimler[0], ...JSON.parse(`{"${ad}":{"dosya":"/etc/passwd"}}`) })),
      taslak((x) => (x.ayar = { ...x.ayar, ...JSON.parse(`{"${ad}":{"dosya":"/etc/passwd"}}`) })),
      ayar({ muzik: JSON.parse(`{"${ad}":{"dosya":"/etc/passwd"}}`) }),
    ];
    for (const [i, t] of olusan.entries()) {
      if (i === 3) {
        // ayar düzeyinde izinsiz anahtar atılır (reddedilmez): iz bırakmamalı
        try { kur(t); } catch (e) { expect(e).toBeInstanceOf(Reddedildi); }
        expect(yazilan()).not.toContain("/etc/passwd");
        continue;
      }
      if (i === 4) {
        // muzik içinde izinsiz anahtar atılır ya da reddedilir; iz bırakmamalı
        try { kur(t); } catch (e) { expect(e).toBeInstanceOf(Reddedildi); }
        if (existsSync(join(s.is, "cekimler.json"))) expect(yazilan()).not.toContain("/etc/passwd");
        continue;
      }
      expect(() => kur(t), `${ad} #${i}`).toThrow(Reddedildi);
    }
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, ...JSON.parse(`{"${ad}":"/etc/passwd"}`) })).not.toThrow();
    expect(readFileSync(join(s.is, "paket.json"), "utf8")).not.toContain("/etc/passwd");
  });

  it("t zorunlu; girdi düz nesne olmalı", () => {
    for (const a of [{ sayac: [{}] }, { sayac: [{ metin: "1" }] }, { flas: [{ guc: 1 }] }, { flas: [{}] }, { sayac: [[]] }, { flas: [[1]] }, { flas: [null] }]) {
      expect(() => kur(ayar(a)), JSON.stringify(a)).toThrow(Reddedildi);
    }
  });

  it("biçim karakterleri (U+202E, sıfır genişlik, U+2028) her yazıda reddedilir", () => {
    const k = ["\u202E", "\u200B", "\u2028", "\u2029"];
    for (const c of k) {
      expect(() => kur(ayar({ konu: `AB${c}CD` })), c).toThrow(Reddedildi);
      expect(() => kur(ayar({ sayac: [{ t: 1, metin: `1${c}` }] })), c).toThrow(Reddedildi);
      expect(() => kur(taslak((x) => (x.cekimler[0].katman = [{ tur: "panel", satirlar: [[`ab${c}`, 40, "beyaz"]] }]))), c).toThrow(Reddedildi);
      expect(() => kur(taslak((x) => (x.cekimler[0].isaret = [{ sx: 1, sy: 1, r: 1, not: `a${c}` }]))), c).toThrow(Reddedildi);
      for (const alan of [{ basliklar: ["a", "b", `c${c}`] }, { hashtag: ["#a"], aciklama: `x${c}` }, { sabit_yorum: `x${c}` }, { notlar: [`x${c}`] }]) {
        expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, ...alan }), c).toThrow(Reddedildi);
      }
    }
  });

  it("61 çekim reddedilir", () => {
    const cek = Array.from({ length: 61 }, (_, i) => ({ bas: i * 0.1, son: (i + 1) * 0.1, kaynak: "A", kt: 0 }));
    expect(() => kur({ ayar: { konu: "X" }, cekimler: cek }, GTA, 6.1)).toThrow(Reddedildi);
    const altmis = Array.from({ length: 60 }, (_, i) => ({ bas: i * 0.1, son: (i + 1) * 0.1, kaynak: i % 2 ? "A" : "B", kt: 0 }));
    expect(() => kur({ ayar: { konu: "X" }, cekimler: altmis }, GTA, 6)).not.toThrow();
  });
});

describe("kadraj, katman, isaret şemaları", () => {
  const MIRAS = ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__", "dosya"];
  const sok = (ad: string) => JSON.parse(`{"${ad}":{"dosya":"/etc/passwd"}}`);
  const KADRAJ = { u: 0, x: 0.5, y: 0.5, z: 1 };
  const PANEL = { tur: "panel", satirlar: [["Antler totem", 62, "beyaz"]] };
  const yazilan = () => (existsSync(join(s.is, "cekimler.json")) ? readFileSync(join(s.is, "cekimler.json"), "utf8") : "");
  const sek = (alan: string, v: unknown) => taslak((x) => (x.cekimler[0][alan] = v));

  it.each(MIRAS)("%s: kadraj/katman/isaret girdisinde reddedilir, dosyaya sızmaz", (ad) => {
    for (const [alan, girdi] of [
      ["kadraj", { ...KADRAJ, ...sok(ad) }],
      ["katman", { ...PANEL, ...sok(ad) }],
      ["isaret", { sx: 1, sy: 1, r: 1, ...sok(ad) }],
    ] as const) {
      expect(() => kur(sek(alan, [girdi])), `${alan}.${ad}`).toThrow(Reddedildi);
      expect(yazilan()).not.toContain("/etc/passwd");
    }
  });

  it("bilinmeyen tur, bilinmeyen anahtar, sayı/uzunluk sınırları", () => {
    const kotu: [string, unknown][] = [
      ["katman", [{ tur: "yazi", satirlar: [] }]], ["katman", [{ satirlar: [["a", 40, "beyaz"]] }]], ["katman", [{ ...PANEL, metin: "x" }]],
      ["katman", Array(11).fill(PANEL)], ["katman", [{ tur: "panel", satirlar: Array(7).fill(["a", 40, "beyaz"]) }]],
      ["katman", [{ tur: "panel", satirlar: [["x".repeat(61), 40, "beyaz"]] }]], ["katman", [{ tur: "panel", satirlar: [["a", 40, "mor"]] }]],
      ["katman", [{ tur: "panel", satirlar: [["a", 40, [1, 2, 300]]] }]], ["katman", [{ ...PANEL, ikon: "bomba" }]],
      ["katman", [{ ...PANEL, bas: -1 }]], ["katman", [{ tur: "pin" }]], ["katman", [{ tur: "ok", sx: "1", sy: 1 }]],
      ["kadraj", Array(21).fill(KADRAJ)], ["kadraj", [{ ...KADRAJ, z: 9 }]], ["kadraj", [{ ...KADRAJ, x: 5 }]], ["kadraj", [{ ...KADRAJ, egri: "zipla" }]],
      ["kadraj", [{ x: 0.5, y: 0.5 }]], ["kadraj", [{ ...KADRAJ, t: 1 }]], ["kadraj", [{ ...KADRAJ, u: -1 }]], ["kadraj", ["x"]],
      ["isaret", [{ sx: 1, sy: 1 }]], ["isaret", [{ sx: 1, sy: 1, r: 1, tur: "x" }]], ["isaret", Array(11).fill({ sx: 1, sy: 1, r: 1 })],
    ];
    for (const [a, v] of kotu) expect(() => kur(sek(a, v)), `${a} ${JSON.stringify(v).slice(0, 60)}`).toThrow(Reddedildi);
  });

  it("geçerli şekiller aynen yazılır", () => {
    const { cikti } = kur(
      taslak((x) => {
        const c = x.cekimler[0];
        c.kadraj = [{ t: 0, x: 0.5, y: 0.5, z: 1 }, { u: 1, x: 0.4, y: 0.6, z: 1.5, egri: "o" }];
        c.katman = [{ ...PANEL, ikon: "pin", orta_y: 1030, bas: 0.4, son: 1, vurgu: [255, 0, 0], min_genislik: 600 }, { tur: "pin", sx: 5, sy: 6, r: 40, renk: "kirmizi" }, { tur: "ok", sx: 1, sy: 2, dx: 5, dy: -260, bosluk: 40 }];
        c.isaret = [{ sx: 1, sy: 2, r: 3, bas: 0, son: 2, kalinlik: 10, oran: 0.8 }];
      }),
    );
    expect(cikti.cekimler[0].kadraj[1]).toEqual({ u: 1, x: 0.4, y: 0.6, z: 1.5, egri: "o" });
    expect(cikti.cekimler[0].katman).toHaveLength(3);
    expect(cikti.cekimler[0].isaret[0]).toEqual({ sx: 1, sy: 2, r: 3, bas: 0, son: 2, kalinlik: 10, oran: 0.8 });
  });

  it("paket: yalnız başına vekil karakter reddedilir; ZWJ yalnız açıklama/sabit_yorum/başlıkta serbest", () => {
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, basliklar: ["a", "b", "c\uD800"] })).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.ayar = { ...x.ayar, konu: "AB\uDC00" })))).toThrow(Reddedildi);
    const aile = "\u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, aciklama: `Aile ${aile}`, sabit_yorum: `x ${aile}`, basliklar: [`a ${aile}`, "b", "c"] })).not.toThrow();
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, notlar: [`x ${aile}`] })).toThrow(Reddedildi);
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, hashtag: ["#a\u200D"] })).toThrow(Reddedildi);
  });

  it("gerçek bigfoot çekimleri ve kayıtlı taslak kabul edilir", () => {
    expect(() => kur(TASLAK)).not.toThrow();
    const yol = join(DEPO, EEL_KANAL_GORELI, "isler", "bigfoot", "cekimler.json");
    if (!existsSync(yol)) return;
    const gercek = JSON.parse(readFileSync(yol, "utf8")) as { cekimler: any[]; ayar: any };
    writeFileSync(join(s.is, "kaynaklar.json"), JSON.stringify(Object.fromEntries(["A", "B", "C", "D", "E"].map((h) => [h, { dosya: `kaynak/${h}.mp4`, kanal: h, etiket: "@x", url: "https://x.test", baslik: "b" }]))));
    const { cekimler, ayar } = gercek;
    expect(() => kur({ ayar: { konu: ayar.konu, sayac: ayar.sayac, altyazi: ayar.altyazi, muzik: ayar.muzik }, cekimler }, GTA, cekimler[cekimler.length - 1].son)).not.toThrow();
  });
});

describe("cekimleriDogrula", () => {
  it("uyuşuyorsa döner; bir bayt değişince fırlatır; dosya yoksa fırlatır", () => {
    const { h } = kur();
    expect(() => cekimleriDogrula(s.koklar, s.ad, h)).not.toThrow();
    const yol = join(s.is, "cekimler.json");
    const b = readFileSync(yol);
    b[b.length - 2] = b[b.length - 2] === 0x20 ? 0x21 : 0x20;
    boz(yol, b);
    expect(() => cekimleriDogrula(s.koklar, s.ad, h)).toThrow(KapiIhlali);
    rmSync(yol);
    expect(() => cekimleriDogrula(s.koklar, s.ad, h)).toThrow(KapiIhlali);
  });

  it("kanca/ varsa fırlatır", () => {
    const { h } = kur();
    mkdirSync(join(s.is, "kanca"));
    let e: unknown;
    try {
      cekimleriDogrula(s.koklar, s.ad, h);
    } catch (x) {
      e = x;
    }
    expect(e).toBeInstanceOf(KapiIhlali);
    expect((e as KapiIhlali).depoDuzeyi).toBe(false);
    expect((e as KapiIhlali).ihlaller.map((i) => i.yol).join()).toContain("kanca");
  });
});

describe("paketiKur", () => {
  it("geçerli taslağı yalnız şema alanlarıyla yazar", () => {
    paketiKur(s.koklar, s.ad, { ...PAKET, ekstra: "x", sabit: 1 });
    const p = JSON.parse(readFileSync(join(s.is, "paket.json"), "utf8"));
    expect(Object.keys(p).sort()).toEqual(["aciklama", "basliklar", "hashtag", "notlar", "sabit_yorum"]);
  });

  it("notlar isteğe bağlıdır", () => {
    const { notlar: _n, ...yok } = PAKET as any;
    paketiKur(s.koklar, s.ad, yok);
    expect(JSON.parse(readFileSync(join(s.is, "paket.json"), "utf8"))).not.toHaveProperty("notlar");
  });

  it("2 başlık, 101 karakterlik başlık ya da eksik alan Reddedildi", () => {
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, basliklar: ["a", "b"] })).toThrow(Reddedildi);
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, basliklar: ["a", "b", "x".repeat(101)] })).toThrow(Reddedildi);
    expect(() => paketiKur(s.koklar, s.ad, { ...PAKET, aciklama: undefined })).toThrow(Reddedildi);
    expect(() => paketiKur(s.koklar, s.ad, "x")).toThrow(Reddedildi);
    expect(existsSync(join(s.is, "paket.json"))).toBe(false);
  });
});

describe("ffprobeBoyut: yol denetimi, akış süresi, önbellek", () => {
  it("iş dizini dışındaki ya da bağ olan kaynak AltyapiHatasi; gerçek dosya ölçülür ve önbelleğe girer", { timeout: 60_000 }, () => {
    boyutOnbelleginiTemizle();
    const g = sentetikIs(tmp, "yol");
    const sabit = new Date(1_700_000_000_000);
    utimesSync(g.kaynakA, sabit, sabit); // ns duyarlığı kaybolmasın: test mtime'ı tam saniyeye sabitler
    const o = ffprobeBoyut(g.kaynakA, g.is);
    expect(o).toMatchObject({ w: 1280, h: 720 });
    expect(o.sure).toBeGreaterThan(5.5);
    // iş dışı gerçek dosya
    const dis = join(tmp, "dis.mp4");
    writeFileSync(dis, "x");
    expect(() => ffprobeBoyut(dis, g.is)).toThrow(AltyapiHatasi);
    // iş içinden dışarıyı gösteren bağ
    const bag = join(g.is, "kaynak", "bag.mp4");
    symlinkSync(dis, bag);
    expect(() => ffprobeBoyut(bag, g.is)).toThrow(AltyapiHatasi); // bağ çözülünce iş dışı
    // dizin düz dosya değil
    expect(() => ffprobeBoyut(join(g.is, "kaynak"), g.is)).toThrow(AltyapiHatasi);
    // önbellek: aynı mtime+boyutla bozulan dosya yine eski sonucu verir; mtime değişince yeniden ölçülür
    const yedek = readFileSync(g.kaynakA);
    writeFileSync(g.kaynakA, Buffer.alloc(yedek.length));
    utimesSync(g.kaynakA, sabit, sabit);
    expect(ffprobeBoyut(g.kaynakA, g.is)).toEqual(o);
    utimesSync(g.kaynakA, sabit, new Date(sabit.getTime() + 5000));
    expect(() => ffprobeBoyut(g.kaynakA, g.is)).toThrow(AltyapiHatasi);
    // başarısızlık önbelleğe girmez
    writeFileSync(g.kaynakA, yedek);
    expect(ffprobeBoyut(g.kaynakA, g.is)).toMatchObject({ w: 1280, h: 720 });
  });
});

describe("ffprobeBoyut: döndürülmüş kaynak", () => {
  it.skipIf(spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status !== 0)(
    "320×180 kaynakta 90° döndürme işareti ölçülen boyutları değiştirir",
    () => {
      const giris = join(s.is, "giris.mp4");
      const cikti = join(s.is, "cikti.mp4");
      const uret = spawnSync(
        "ffmpeg",
        ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=10", "-t", "1", "-c:v", "libx264", "-pix_fmt", "yuv420p", giris],
        { encoding: "utf8" },
      );
      expect(uret.status, uret.stderr).toBe(0);
      const isaretle = spawnSync(
        "ffmpeg",
        ["-v", "error", "-display_rotation", "90", "-i", giris, "-c", "copy", cikti],
        { encoding: "utf8" },
      );
      expect(isaretle.status, isaretle.stderr).toBe(0);

      expect(ffprobeBoyut(giris, s.is)).toMatchObject({ w: 320, h: 180 });
      expect(ffprobeBoyut(cikti, s.is)).toMatchObject({ w: 180, h: 320 });
    },
  );

  it("90/270° display matrix'te w/h yer değiştirir (montaj/kur.py kaynak_bilgi ile aynı); 180°'de değişmez", { timeout: 60_000 }, () => {
    boyutOnbelleginiTemizle();
    const g = sentetikIs(tmp, "donuk"); // kaynaklar 1280x720
    const dondur = (aci: number, ad: string): string => {
      const hedef = join(g.is, "kaynak", ad);
      const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-display_rotation", String(aci), "-i", g.kaynakA, "-c", "copy", hedef], { shell: false, encoding: "utf8" });
      expect(r.status, r.stderr).toBe(0);
      return hedef;
    };
    expect(ffprobeBoyut(g.kaynakA, g.is)).toMatchObject({ w: 1280, h: 720 });
    expect(ffprobeBoyut(dondur(90, "d90.mp4"), g.is)).toMatchObject({ w: 720, h: 1280 });
    expect(ffprobeBoyut(dondur(270, "d270.mp4"), g.is)).toMatchObject({ w: 720, h: 1280 });
    expect(ffprobeBoyut(dondur(180, "d180.mp4"), g.is)).toMatchObject({ w: 1280, h: 720 });
  });
});

describe("gerçek montaj", () => {
  it("cekimleriKur çıktısı kur.py --kare ile PNG üretir", { timeout: 120_000 }, () => {
    const g = sentetikIs(tmp, "gercek");
    const h = cekimleriKur(g.koklar, g.ad, kayit(), TASLAK); // gerçek ffprobe
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    const cikti = JSON.parse(readFileSync(join(g.is, "cekimler.json"), "utf8"));
    expect(Math.abs(cikti.ayar.sure - 6)).toBeLessThan(0.1);
    const r = spawnSync(join(DEPO, "montaj", "kur.py"), ["cekimler.json", "--kare", "0.5"], {
      cwd: g.is,
      shell: false,
      encoding: "utf8",
      env: { ...process.env, UV_OFFLINE: "1", PYTHONDONTWRITEBYTECODE: "1" }, // __pycache__ yazımı eşzamanlı ajanların dosya sayımlarını bozmasın
    });
    expect(r.status, r.stderr).toBe(0);
    const pngler = readdirSync(join(g.is, "kontrol")).filter((f) => f.endsWith(".png"));
    expect(pngler.length).toBeGreaterThan(0);
  });
});
