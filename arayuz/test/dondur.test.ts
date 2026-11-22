import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  cekimleriDogrula,
  cekimleriKur,
  metniDondur,
  onayliMetniDogrula,
  paketiKur,
} from "../src/dondur.js";
import { KapiIhlali, Reddedildi } from "../src/hatalar.js";
import type { IsKaydi, Oyun } from "../src/tipler.js";
import { sentetikIs, type SentetikIs } from "./yardimci/sentetik.js";

const DEPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const KURGU = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "kayitlar", "kurgu.json"), "utf8")) as {
  dosyalar: Record<string, string>;
};
const TASLAK = JSON.parse(KURGU.dosyalar["taslak/kurgu.json"]!) as Record<string, unknown>;
const PAKET = JSON.parse(KURGU.dosyalar["taslak/paket.json"]!) as Record<string, unknown>;

const sha = (b: string | Buffer) => createHash("sha256").update(b).digest("hex");
const GTA = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: "Rockstar Games" };

function kayit(oyun: Oyun = GTA): IsKaydi {
  return { oyun } as unknown as IsKaydi;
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
function kur(t: unknown = TASLAK, oyun: Oyun = GTA, sure = 6) {
  const h = cekimleriKur(s.koklar, s.ad, kayit(oyun), t, sabitSure(sure));
  return { h, cikti: JSON.parse(readFileSync(join(s.is, "cekimler.json"), "utf8")) as any };
}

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
    writeFileSync(join(s.is, "metin.txt"), "Sahte.\n");
    expect(() => onayliMetniDogrula(s.koklar, s.ad, h)).toThrow(KapiIhlali);
    expect(readFileSync(join(s.is, "metin.txt"), "utf8")).toBe("Merhaba.\n");
  });

  it("onay/ da bozuksa geri yazmadan fırlatır", () => {
    const h = metniDondur(s.koklar, s.ad, "Merhaba.", []);
    writeFileSync(join(s.is, "metin.txt"), "Sahte.\n");
    writeFileSync(join(s.is, "onay", "metin.txt"), "Sahte 2.\n");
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

describe("cekimleriKur", () => {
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
      altyazi: { birlestir: [] },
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
        flas: [1.5, 3],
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
    expect(cikti.ayar.ust_baslik).toEqual({ y: 200 });
    expect(cikti.ayar.altyazi).toEqual({ birlestir: [["GTA", "6", "GTA 6"]] });
    expect(cikti.ayar.kunye).toEqual({ y: 300 });
    expect(cikti.ayar.sayac).toEqual([{ t: 1, metin: "1/3" }]);
    expect(cikti.ayar.flas).toEqual([1.5, 3]);
    for (const a of ["stil", "anlatim_zinciri", "sfx", "metin_dosyasi", "oyun", "sunucu", "kip", "anlatim_t"]) {
      expect(cikti.ayar).not.toHaveProperty(a);
    }
    expect(Object.keys(cikti.kaynaklar)).toEqual(["A", "B"]);
    expect(cikti).not.toHaveProperty("sfx");
    expect(Object.keys(cikti).sort()).toEqual(["ayar", "cekimler", "kaynaklar"]);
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

  it("katman/isaret içinde yol benzeri değerleri reddeder, düz yazıyı geçirir", () => {
    const kotu: unknown[] = ["../../x.png", "/etc/passwd", "a/b.png", "C:\\x\\y.png"];
    for (const v of kotu) {
      expect(() => kur(taslak((x) => (x.cekimler[0].katman = [{ tur: "yazi", metin: v }])))).toThrow(Reddedildi);
    }
    expect(() => kur(taslak((x) => (x.cekimler[0].katman = [{ tur: "resim", dosya: "x" }])))).toThrow(Reddedildi);
    expect(() => kur(taslak((x) => (x.cekimler[0].isaret = [{ sx: 1, sy: 2, r: 3, ic: { dosya: "x" } }])))).toThrow(Reddedildi);
    const { cikti } = kur(
      taslak((x) => {
        x.cekimler[0].katman = [{ tur: "yazi", metin: "GTA V: Predator mission + peyote secret" }, { metin: "Antler totem" }];
        x.cekimler[0].isaret = [{ sx: 10, sy: 20, r: 30 }];
      }),
    );
    expect(cikti.cekimler[0].katman).toHaveLength(2);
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

  it("kaynaklar.json yoksa Reddedildi", () => {
    rmSync(join(s.is, "kaynaklar.json"));
    expect(() => kur()).toThrow(Reddedildi);
  });
});

describe("cekimleriDogrula", () => {
  it("uyuşuyorsa döner; bir bayt değişince fırlatır; dosya yoksa fırlatır", () => {
    const { h } = kur();
    expect(() => cekimleriDogrula(s.koklar, s.ad, h)).not.toThrow();
    const yol = join(s.is, "cekimler.json");
    const b = readFileSync(yol);
    b[b.length - 2] = b[b.length - 2] === 0x20 ? 0x21 : 0x20;
    writeFileSync(yol, b);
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
      env: { ...process.env, UV_OFFLINE: "1" },
    });
    expect(r.status, r.stderr).toBe(0);
    const pngler = readdirSync(join(g.is, "kontrol")).filter((f) => f.endsWith(".png"));
    expect(pngler.length).toBeGreaterThan(0);
  });
});
