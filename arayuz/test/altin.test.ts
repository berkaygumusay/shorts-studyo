// Altın (karakterizasyon) testleri: dondur.ts çıktılarının ve üretim koşusunun BUGÜNKÜ davranışını kilitler.
// Beklenen baytlar test/altin-ciktilar/ altındadır: kodun bugün yazdığı dosyalardır, "doğru" olduğu iddiası değil.
// Bir hız/kalite değişikliği bunlardan birini düşürürse fark bilerek yapılmıştır ya da kazara; sha sabitleri de el ile
// güncellenir. Mevcut testlerin yardımcıları (sentetik, sahte-ajan) yeniden kullanılır.
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Butunluk } from "../src/butunluk.js";
import { cekimleriKur, metniDondur, paketiKur } from "../src/dondur.js";
import { isOku, isYaz, olaylariOku, taslakYaz } from "../src/durum.js";
import { IsAkisi } from "../src/is-akisi.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { ADIMLAR, type IsKaydi, type Olay, type Oyun } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";
import { SahteAjan, senaryoyuYukle, type SahteAdim, type Senaryo } from "./yardimci/sahte-ajan.js";
import { sahteUretimIsi } from "./yardimci/sentetik.js";

const TEST = path.dirname(fileURLToPath(import.meta.url));
const ALTIN = path.join(TEST, "altin-ciktilar");
const KAYITLAR = path.join(TEST, "kayitlar");
const altin = (ad: string): string => fs.readFileSync(path.join(ALTIN, ad), "utf8");
const sha = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex");
const mod = (yol: string): number => fs.statSync(yol).mode & 0o777;

const GTA: Oyun = { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: ["GTA VI"], yayinci: "Rockstar Games" };
const RDR2: Oyun = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: ["RDR 2"], yayinci: "Rockstar Games" };
const GTA_BIRLESTIR = [["a", ".m.", "a.m."], ["GTA", "6", "GTA 6"], ["GTA", "VI", "GTA VI"]];

function cekimAltini(dosya: string, birlestir: string[][]): string {
  const tablo = JSON.parse(altin(dosya));
  tablo.ayar.altyazi.birlestir = birlestir;
  return JSON.stringify(tablo, null, 1) + "\n";
}

// ---------------------------------------------------------------- dondur.ts: sabit girdi -> sabit bayt
// Her izinli alan ve alan sırası kullanılır; girdideki anahtar sırası bilerek karışıktır (çıktı sırası şemadan gelir).
const TASLAK = {
  cekimler: [
    { kt: 2, kaynak: "A", son: 1.5, bas: 0, vurus: 0.1, hiz: 1.25, gama: 1.1, parlaklik: 1.2, kadraj: [{ z: 1, y: 0.5, x: 0.5, u: 0 }, { egri: "o", z: 2, x: 0.6, y: 0.4, u: 1 }] },
    { bas: 1.5, son: 3, kaynak: "B", kt: 0.5, altyazi: false, altyazi_y: 1500, bulanik: 20, karart: 0.3, isaret: [{ r: 40, sy: 300, sx: 600, bas: 0.2, son: 1.2, kalinlik: 10, oran: 1.5 }] },
    {
      bas: 3, son: 4.5, kaynak: "A", kt: 5,
      kadraj: [{ t: 0, x: 0.5, y: 0.5, z: 1.5 }, { egri: "i", t: 1, x: 0.4, y: 0.6, z: 1 }],
      katman: [
        { satirlar: [["Guid", 60, "vurgu"], ["sub text", 30, "gri"]], tur: "panel", ikon: "film", bas: 0.2, son: 1.3, orta_y: 700, vurgu: "kirmizi" },
        { r: 50, sy: 400, sx: 800, tur: "pin", renk: [10, 20, 30], bas: 0, son: 1 },
        { dy: -200, dx: 0, sx: 500, sy: 500, tur: "ok", bosluk: 30, renk: "beyaz" },
      ],
    },
    { bas: 4.5, son: 6, kaynak: "B", kt: 9, kart: { genislik: 900, y1: 400, x1: 700, y0: 100, x0: 300, bas: 0.1, pop: 0.3, karart: 0.5, orta_y: 900 } },
  ],
  ayar: {
    muzik: { konusmada_kis_db: -4, db: -20, ofset: 1.5 },
    flas: [{ guc: 0.8, t: 1.5, sure_once: 0.1, sure_sonra: 0.3 }, { t: 3 }],
    sayac: [{ metin: "1", t: 0.5 }, { t: 4, metin: null }],
    altyazi: { birlestir: [["a", ".m.", "a.m."]] },
    konu: "GHOST TRAIN",
  },
};

const IDDIALAR = [
  { iddia: "Tren | geceleri görünür", kaynak: "A", zaman: 12.5, durum: "kanit" as const },
  { iddia: "Satır\n  sonu olan iddia", kaynak: null, zaman: null, durum: "bilinmiyor" as const },
  { iddia: "Üçüncü", kaynak: "B", zaman: 0, durum: "kanit" as const },
];

let tmp: string;
let k: Kokler;
let is: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "altin-")));
  k = { depo: tmp, isler: path.join(tmp, "isler"), kuyruk: path.join(tmp, "kuyruk"), inceleme: path.join(tmp, "inc"), kesif: path.join(tmp, "kes"), islenen: path.join(tmp, "i.jsonl") };
  is = path.join(k.isler, "deneme");
  fs.mkdirSync(path.join(is, "ses"), { recursive: true });
  fs.writeFileSync(
    path.join(is, "kaynaklar.json"),
    JSON.stringify({ A: { dosya: "kaynak/A.mp4", kanal: "K", etiket: "@k", url: "https://x.test/a", baslik: "b" }, B: { dosya: "kaynak/B.mp4", kanal: "L", etiket: "@l", url: "https://x.test/b", baslik: "c" } }, null, 1),
  );
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const kayit = (oyun: Oyun): IsKaydi => ({ oyun }) as unknown as IsKaydi;
const boyut = () => ({ w: 1920, h: 1080 });

describe("cekimleriKur: sabit girdi -> sabit bayt", () => {
  it("RDR2 işi: cekimler.json baytları, sha ve salt okunur kip", () => {
    const h = cekimleriKur(k, "deneme", kayit(RDR2), TASLAK, () => 6.0, boyut);
    const yazilan = fs.readFileSync(path.join(is, "cekimler.json"), "utf8");
    expect(yazilan).toBe(cekimAltini("cekimler-rdr2.json", [["a", ".m.", "a.m."], ["RDR", "2", "RDR 2"]]));
    expect(h).toBe("2b7a1dbaf3c3a471e5a589630840b516ce63210f29bd3cd50943ebc5f27c0495");
    expect(sha(yazilan)).toBe(h);
    expect(mod(path.join(is, "cekimler.json"))).toBe(0o444);
    expect(fs.readdirSync(is).sort()).toEqual(["cekimler.json", "kaynaklar.json", "ses"]); // geçici dosya kalmaz
  });

  it("GTA işi: ayar.oyun yazılmaz, GTA altyazı kuralları sabittir", () => {
    const h = cekimleriKur(k, "deneme", kayit(GTA), TASLAK, () => 6.0, boyut);
    const yazilan = fs.readFileSync(path.join(is, "cekimler.json"), "utf8");
    expect(yazilan).toBe(cekimAltini("cekimler-gta.json", GTA_BIRLESTIR));
    expect(h).toBe("92724109535c02006ef38a23c30f3f641e6848a7d1d7eb49fb574caa00a97270");
    const rdr = JSON.parse(altin("cekimler-rdr2.json"));
    delete rdr.ayar.oyun;
    rdr.ayar.altyazi.birlestir = GTA_BIRLESTIR;
    expect(JSON.parse(yazilan)).toEqual(rdr);
  });

  it("anahtar sırası: ayar ve çekim alanları şemadaki sırayla yazılır", () => {
    cekimleriKur(k, "deneme", kayit(RDR2), TASLAK, () => 6.0, boyut);
    const c = JSON.parse(fs.readFileSync(path.join(is, "cekimler.json"), "utf8"));
    expect(Object.keys(c)).toEqual(["ayar", "cekimler", "kaynaklar"]);
    expect(Object.keys(c.ayar)).toEqual(["cikti", "sure", "konu", "kelimeler", "anlatim", "altyazi", "kunye", "sayac", "flas", "muzik", "oyun", "kaynak_ses_db"]);
    expect(c.cekimler.map((x: object) => Object.keys(x))).toEqual([
      ["bas", "son", "kaynak", "kt", "hiz", "kadraj", "parlaklik", "gama", "vurus"],
      ["bas", "son", "kaynak", "kt", "bulanik", "karart", "altyazi", "isaret", "altyazi_y"],
      ["bas", "son", "kaynak", "kt", "kadraj", "katman"],
      ["bas", "son", "kaynak", "kt", "kart"],
    ]);
    expect(c.cekimler[0].kadraj.map((x: object) => Object.keys(x))).toEqual([["u", "x", "y", "z"], ["u", "x", "y", "z", "egri"]]);
    expect(c.cekimler[2].katman.map((x: object) => Object.keys(x))).toEqual([
      ["tur", "bas", "son", "satirlar", "ikon", "vurgu", "orta_y"],
      ["tur", "bas", "son", "sx", "sy", "r", "renk"],
      ["tur", "sx", "sy", "dx", "dy", "bosluk", "renk"],
    ]);
    expect(Object.keys(c.cekimler[3].kart)).toEqual(["x0", "y0", "x1", "y1", "bas", "pop", "karart", "genislik", "orta_y"]);
    expect(Object.keys(c.ayar.muzik)).toEqual(["dosya", "ofset", "db", "konusmada_kis_db"]);
    expect(Object.keys(c.ayar.flas[0])).toEqual(["t", "sure_once", "sure_sonra", "guc"]);
  });

  it("asgari taslak: yalnız sunucu alanları ve varsayılanlar", () => {
    const h = cekimleriKur(k, "deneme", kayit(GTA), { ayar: { konu: "UFO" }, cekimler: [{ bas: 0, son: 3, kaynak: "A", kt: 0 }, { bas: 3, son: 6, kaynak: "B", kt: 0 }] }, () => 6.0, boyut);
    const yazilan = fs.readFileSync(path.join(is, "cekimler.json"), "utf8");
    expect(JSON.parse(yazilan).ayar).toEqual({
      cikti: "cikti/deneme.mp4", sure: 6, konu: "UFO", kelimeler: "zaman/anlatim.json", anlatim: "ses/anlatim.wav",
      altyazi: { birlestir: [["GTA", "6", "GTA 6"], ["GTA", "VI", "GTA VI"]] }, kunye: { y: 392 }, muzik: { dosya: "ses/muzik.wav" }, kaynak_ses_db: null,
    });
    expect(Object.keys(JSON.parse(yazilan).ayar)).toEqual(["cikti", "sure", "konu", "kelimeler", "anlatim", "altyazi", "kunye", "muzik", "kaynak_ses_db"]);
    expect(sha(yazilan)).toBe(h);
  });

  it("son çekim ölçülen süreye çekilir (tolerans içinde), başlangıçlar bitişik yapılır", () => {
    cekimleriKur(k, "deneme", kayit(GTA), { ayar: { konu: "UFO" }, cekimler: [{ bas: 0, son: 3, kaynak: "A", kt: 0 }, { bas: 3.0004, son: 5.97, kaynak: "B", kt: 1 }] }, () => 6.0, boyut);
    const c = JSON.parse(fs.readFileSync(path.join(is, "cekimler.json"), "utf8"));
    expect(c.cekimler.map((x: { bas: number; son: number }) => [x.bas, x.son])).toEqual([[0, 3], [3, 6]]);
    expect(c.ayar.sure).toBe(6);
  });
});

describe("metniDondur: dosyalar", () => {
  it("onay/metin.txt, metin.txt, metin.md baytları, sha ve kipler", () => {
    const h = metniDondur(k, "deneme", "\r\n  There's a ghost train in GTA 6.\r\nNobody knows why.  \n\n", IDDIALAR);
    const beklenen = "There's a ghost train in GTA 6.\nNobody knows why.\n";
    expect(fs.readFileSync(path.join(is, "onay", "metin.txt"), "utf8")).toBe(beklenen);
    expect(fs.readFileSync(path.join(is, "metin.txt"), "utf8")).toBe(beklenen);
    expect(fs.readFileSync(path.join(is, "metin.md"), "utf8")).toBe(altin("metin.md"));
    expect(h).toBe("58f6903dd5805d8d51b434ffa40c5aa5855128eb40045dfd77c1814ba934a2fa");
    expect(sha(beklenen)).toBe(h);
    expect(mod(path.join(is, "metin.txt"))).toBe(0o444);
    expect(mod(path.join(is, "onay", "metin.txt"))).toBe(0o444);
    expect(fs.readdirSync(is).sort()).toEqual(["kaynaklar.json", "metin.md", "metin.txt", "onay", "ses"]);
    expect(fs.readdirSync(path.join(is, "onay"))).toEqual(["metin.txt"]);
  });

  it("iddiasız metin: tablo başlığı ve boş gövde", () => {
    metniDondur(k, "deneme", "Merhaba.", []);
    expect(fs.readFileSync(path.join(is, "metin.md"), "utf8")).toBe(
      "# Onaylı metin\n\nMerhaba.\n\n## İddia ve kanıt\n\n| iddia | kaynak | zaman | durum |\n| --- | --- | --- | --- |\n",
    );
  });
});

describe("paketiKur: paket.json", () => {
  it("notlu paket: alan sırası şemadandır, baytlar sabit", () => {
    paketiKur(k, "deneme", { notlar: ["Not 1", "Not | 2"], hashtag: ["#rdr2", "#shorts2"], sabit_yorum: "Kaynaklar: A ve B.", aciklama: "Satır 1\nSatır 2 ✓", basliklar: ["Bir", "İki", "Üç"] });
    const yol = path.join(is, "paket.json");
    expect(fs.readFileSync(yol, "utf8")).toBe(altin("paket-notlu.json"));
    expect(mod(yol)).toBe(0o444);
    expect(Object.keys(JSON.parse(fs.readFileSync(yol, "utf8")))).toEqual(["basliklar", "aciklama", "sabit_yorum", "hashtag", "notlar"]);
  });

  it("notsuz paket: notlar anahtarı hiç yazılmaz", () => {
    paketiKur(k, "deneme", { hashtag: [], sabit_yorum: "y", aciklama: "a", basliklar: ["1", "2", "3"], bilinmeyen: "atılır" });
    expect(fs.readFileSync(path.join(is, "paket.json"), "utf8")).toBe(altin("paket-notsuz.json"));
  });
});

// ---------------------------------------------------------------- üretim koşusu: motor çağrı sırası ve olay dizisi
// Mevcut is-akisi-uretim.test.ts'in sahte motor süreci küçültülmüş hâli (o dosyada dışa aktarılmadığı için kopya);
// sahte ajan ve kayıtlı senaryo yardımcıları aynıdır.
const AD = "rdr2-the-ghost-train";
const ADAY = "red-dead-redemption-2--the-ghost-train";
const OYUN = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
const METIN = {
  goruntu_yetersiz: null,
  metin: "There's a ghost train in RDR2, and it only shows up at night. Nobody knows why it is there.",
  iddialar: [{ iddia: "Tren geceleri görünür", kaynak: "A", zaman: 1.5, durum: "kanit" as const }],
  kanca_varyantlari: ["Bir.", "İki.", "Üç."],
};

type MotorCagrisi = { komut: string; arg: string[]; cwd: string; env: Record<string, string> };

describe("üretim koşusu: tam diziler", () => {
  let ur: Kokler;
  let cagrilar: MotorCagrisi[];
  let canliOlaylar: Olay[];
  let sira: Sira;

  const yaz = (yol: string, icerik: string): void => {
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.rmSync(yol, { force: true });
    fs.writeFileSync(yol, icerik);
  };
  const goreli = (p: string): string => path.relative(ur.depo, p) || ".";

  const calistirici: Calistirici = async (komut, arg, s) => {
    cagrilar.push({
      komut: goreli(komut),
      arg,
      cwd: goreli(s.cwd),
      // PATH ve HOME dizini makineye bağlıdır; yol değerleri depoya göre yazılır
      env: Object.fromEntries(Object.entries(s.env).filter(([a]) => a !== "PATH").sort().map(([a, v]) => [a, a.startsWith("MOTOR_") ? goreli(v) : v])),
    });
    const dizin = path.join(ur.isler, arg[1]!);
    switch (arg[0]) {
      case "seslendir":
        yaz(path.join(dizin, "ses", "anlatim", "ham.mp3"), "mp3");
        return { kod: 0, out: "", err: "" };
      case "sik":
        yaz(path.join(dizin, "ses", "anlatim.wav"), "wav");
        return { kod: 0, out: "", err: "" };
      case "zaman":
        yaz(path.join(dizin, "zaman", "anlatim.json"), "{}");
        return { kod: 0, out: "", err: "" };
      case "muzik-gecici":
        yaz(path.join(dizin, "ses", "muzik.wav"), "wav");
        return { kod: 0, out: "", err: "" };
      case "kur":
        yaz(path.join(dizin, "cikti", `${arg[1]}.mp4`), "mp4");
        return { kod: 0, out: "", err: "" };
      case "kontrol":
        yaz(path.join(dizin, "KONTROL.md"), "# Kontrol\ngeçti\n");
        return { kod: 0, out: "", err: "" };
      case "paket": {
        const paket = path.join(ur.inceleme, arg[1]!);
        yaz(path.join(paket, "paket.json"), "{}");
        return { kod: 0, out: `${path.relative(ur.depo, paket)}\n`, err: "" };
      }
      default:
        return { kod: 2, out: "", err: `beklenmeyen komut: ${arg[0]}` };
    }
  };

  beforeEach(() => {
    vi.stubEnv("ARAYUZ_TEST", "1");
    ur = sahteUretimIsi(path.join(tmp, "uretim"), AD).koklar;
    for (const d of [ur.kuyruk, ur.inceleme, ur.kesif, path.join(ur.depo, "bin")]) fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(ur.depo, "bin", "kontrol.py"), "# kontrol\n");
    cagrilar = [];
    canliOlaylar = [];
    sira = new Sira();
  });

  afterEach(() => vi.unstubAllEnvs());

  async function kos(): Promise<{ son: IsKaydi; ajan: SahteAjan }> {
    const yayin = new OlayYayini();
    yayin.abone("is:" + AD, (o) => canliOlaylar.push(o));
    const kurgu = senaryoyuYukle(KAYITLAR).kurgu as SahteAdim;
    const cikti = (kurgu.cikti ?? {}) as Record<string, unknown>;
    const adim: SahteAdim = { cikti: { ...cikti, kurgu: cikti.kurgu, paket: cikti.paket } };
    const senaryo: Senaryo = {
      kurgu: [adim, adim],
      kurgu_bak: { cikti: { sorun: null, emin_olunmayan_kareler: [] } },
    };
    const ajan = new SahteAjan(senaryo);
    const butunluk = new Butunluk(ur);
    const motor = new Motor(ur, calistirici, { HOME: "/h" });
    const akis = new IsAkisi({
      k: ur, motor, ajan, butunluk, sira, rezervasyon: new Rezervasyon(), yayin,
      diskBosGb: () => 50,
      saat: () => new Date(2026, 0, 2, 3, 4, 5),
      kesifOku: () => null,
      sureOlcer: () => 6,
      boyutOlcer: () => ({ w: 1920, h: 1080, sure: 60 }),
    });
    const adimlar = Object.fromEntries(ADIMLAR.map((a) => [a, ["onay", "topla", "metin"].includes(a) ? "bitti" : "bekliyor"])) as IsKaydi["adimlar"];
    const metinSha = metniDondur(ur, AD, METIN.metin, METIN.iddialar);
    taslakYaz(ur, AD, "metin.json", JSON.stringify(METIN, null, 1) + "\n");
    isYaz(ur, AD, {
      aday: ADAY, oyun: OYUN, tur: "gizem", baslik: "The Ghost Train", kesif: "k-abcdefghij", asama: "uretim", durum: "durduruldu",
      adimlar, onayli_metin_sha: metinSha, cekimler_sha: null, metin_uyarilari: [], geri_donus_nedeni: null, kare_uyarilari: [],
      oturum: null, kontrol_turu: 0, hata: null, olusturma: "2026-01-01T00:00:00.000Z", guncelleme: "2026-01-01T00:00:00.000Z",
      paket: null, kurcalandi: false,
    } as IsKaydi);
    akis.surdur(AD, { ucretli_onay: true, metin_sha256: metinSha });
    await sira.bosalt();
    return { son: isOku(ur, AD)!, ajan };
  }

  const ortak = {
    komut: "motor.sh",
    cwd: ".",
    env: { MOTOR_INCELEME: "inceleme", MOTOR_ISLENEN: "islenen.jsonl", MOTOR_ISLER: "isler",
      MOTOR_IZIN: "kanallar/easter-egg-lab/izin", MOTOR_KESIF: "kesif", MOTOR_KUYRUK: "kuyruk",
      MOTOR_MARKA: "kanallar/easter-egg-lab/marka", PYTHONDONTWRITEBYTECODE: "1" },
  };

  it("motor çağrıları: sıra, argv, cwd ve ortam (PATH hariç) tam eşit", async () => {
    const { son, ajan } = await kos();
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti" });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
    expect(cagrilar).toEqual(
      [
        ["seslendir", AD],
        ["sik", AD],
        ["zaman", AD],
        ["muzik-gecici", AD],
        ["kur", AD],
        ["kontrol", AD],
        ["paket", AD],
      ].map((arg) => ({ ...ortak, arg, env: { ...ortak.env, HOME: "/h",
        ...(arg[0] === "seslendir" ? { STUDYO_CARTESIA_ONBELLEK: "1" } : {}),
        ...(arg[0] === "kur" ? { MOTOR_KUR_CANLI_DIZIN: `isler/${AD}` } : {}),
      } })),
    );
  });

  it("adım olayları: tam dizi (tur, ileti, adım) ve sıra numaraları", async () => {
    await kos();
    // sure_ms: yalnız "bitti" olaylarında; saat enjekte (sabit) olduğundan 0'dır. Başka olayda alan yoktur.
    const dizi = (o: Olay[]) => o.map((x) => [x.tur, x.ileti, x.adim ?? null, x.sure_ms ?? null]);
    expect(dizi(olaylariOku(ur, AD))).toEqual(BEKLENEN_OLAYLAR);
    expect(dizi(canliOlaylar.filter((o) => o.sira > 0))).toEqual(BEKLENEN_OLAYLAR);
    expect(olaylariOku(ur, AD).map((o) => o.sira)).toEqual(BEKLENEN_OLAYLAR.map((_, i) => i + 1));
  });

  it("kayıt: adım listesi, durumlar ve donmuş çekim tablosunun sha'sı", async () => {
    const { son } = await kos();
    expect([...ADIMLAR]).toEqual(["onay", "topla", "metin", "seslendir", "sik", "zaman", "muzik", "kurgu", "kur", "kontrol", "paket", "temizlik"]);
    expect(son.adimlar).toEqual(Object.fromEntries(ADIMLAR.map((a) => [a, "bitti"])));
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", hata: null, kontrol_turu: 0, kurcalandi: false, paket: path.join(ur.inceleme, AD) });
    expect(son.cekimler_sha).toBe(CEKIMLER_SHA);
    expect(sha(fs.readFileSync(path.join(ur.isler, AD, "cekimler.json")))).toBe(CEKIMLER_SHA);
  });
});

const BEKLENEN_OLAYLAR: (string | number | null)[][] = [
  ["durum", "üretim başlıyor", null, null],
  ["adim", "seslendir başlıyor", "seslendir", null],
  ["adim", "seslendir bitti", "seslendir", 0],
  ["adim", "sik başlıyor", "sik", null],
  ["adim", "sik bitti", "sik", 0],
  ["adim", "zaman başlıyor", "zaman", null],
  ["adim", "zaman bitti", "zaman", 0],
  ["adim", "muzik başlıyor", "muzik", null],
  ["adim", "muzik bitti", "muzik", 0],
  ["adim", "kurgu başlıyor", "kurgu", null],
  ["ajan", "kurgu için ajan başlıyor", null, null],
  ["ajan", "ajan çalışıyor", null, null],
  ["ajan", "kurgu için ajan bitti", null, null],
  ["adim", "kurgu bitti", "kurgu", 0],
  ["adim", "kur başlıyor", "kur", null],
  ["adim", "kur bitti", "kur", 0],
  ["adim", "kontrol başlıyor", "kontrol", null],
  ["ajan", "kurgu_bak için ajan başlıyor", null, null],
  ["ajan", "ajan çalışıyor", null, null],
  ["ajan", "kurgu_bak için ajan bitti", null, null],
  ["adim", "kontrol bitti", "kontrol", 0],
  ["adim", "paket başlıyor", "paket", null],
  ["adim", "paket bitti", "paket", 0],
  ["adim", "temizlik başlıyor", "temizlik", null],
  ["adim", "temizlik bitti", "temizlik", 0],
  ["motor", "kaynaklar ve çekim önbelleği saklandı", null, null],
  ["durum", "iş bitti: paket incelemede", null, null],
];
const CEKIMLER_SHA = "4d54a8479ecd44335e1cb59791cfec4d40d3b76e2c18b15b1c71414586b4f047";
