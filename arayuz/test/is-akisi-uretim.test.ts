import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { Butunluk } from "../src/butunluk.js";
import { metniDondur } from "../src/dondur.js";
import { isOku, isYaz, taslakYaz, yaridaKalanlariIsaretle } from "../src/durum.js";
import { AjanOturumYokHatasi, AltyapiHatasi, Kilitli } from "../src/hatalar.js";
import { IsAkisi } from "../src/is-akisi.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { SahteAjan, senaryoyuYukle, type SahteAdim, type Senaryo } from "./yardimci/sahte-ajan.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { ADIMLAR, type IsKaydi } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";
import { fifoYap, fifoYazicisi, MKFIFO_VAR } from "./yardimci/fifo.js";
import { sentetikIs } from "./yardimci/sentetik.js";
import type { ChildProcess } from "node:child_process";

const KAYITLAR = path.join(path.dirname(fileURLToPath(import.meta.url)), "kayitlar");
const AD = "rdr2-the-ghost-train";
const ADAY = "red-dead-redemption-2--the-ghost-train";
const OYUN = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
const METIN = {
  goruntu_yetersiz: null,
  metin: "There's a ghost train in RDR2, and it only shows up at night. Nobody knows why it is there.",
  iddialar: [{ iddia: "Tren geceleri görünür", kaynak: "A", zaman: 1.5, durum: "kanit" as const }],
  kanca_varyantlari: ["Bir.", "İki.", "Üç."],
};

const KURGU = senaryoyuYukle(KAYITLAR).kurgu as SahteAdim;
const KURGU_CIKTISI = (KURGU.cikti ?? {}) as Record<string, unknown>;
const TASLAK_KURGU = JSON.stringify(KURGU_CIKTISI.kurgu, null, 1) + "\n";
const TASLAK_PAKET = JSON.stringify(KURGU_CIKTISI.paket, null, 1) + "\n";

let k: Kokler;
let argvler: string[][];
let kontrolSonuclari: number[];
let onceKancasi: Record<string, (arg: string[]) => void | Promise<void>>;
let sesiBekle: boolean;
let sira: Sira;
let yayin: OlayYayini;
let butunluk: Butunluk;
let motor: Motor;
let ajanOnce: ((asama: string) => void) | undefined;
let ajanSonra: ((asama: string) => void) | undefined;
let oturumYok: Set<string> | undefined;
let okunurKaydi: { asama: string; okunur: string[] }[] = [];
let sesBasladi: (() => void) | undefined;

const sayim = (komut: string): number => argvler.filter((a) => a[0] === komut).length;
const is = (): string => path.join(k.isler, AD);
const yaz = (yol: string, icerik: string): void => {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.rmSync(yol, { force: true });
  fs.writeFileSync(yol, icerik);
};

function iptalHatasi(): Error {
  const e = new Error("iptal");
  e.name = "AbortError";
  return e;
}

// Motorun altındaki sahte süreç: motorun dosya yan etkilerini taklit eder, argv'yi kaydeder.
const calistirici: Calistirici = async (_komut, arg, s) => {
  argvler.push(arg);
  await onceKancasi[arg[0]!]?.(arg);
  const ad = arg[1]!;
  const dizin = path.join(k.isler, ad);
  switch (arg[0]) {
    case "seslendir":
      if (sesiBekle) {
        sesBasladi?.();
        await new Promise<void>((_coz, red) => {
          if (s.sinyal?.aborted) return red(iptalHatasi());
          s.sinyal?.addEventListener("abort", () => red(iptalHatasi()), { once: true });
          setTimeout(() => red(new Error("sahte seslendir: iptal gelmedi")), 30_000).unref();
        });
      }
      yaz(path.join(dizin, "ses", "anlatim", "ham.mp3"), "mp3");
      yaz(path.join(dizin, "ses", "anlatim", "ham.json"), "{}");
      return { kod: 0, out: "", err: "" };
    case "sik":
      yaz(path.join(dizin, "ses", "anlatim.wav"), "wav");
      return { kod: 0, out: "", err: "" };
    case "zaman":
      yaz(path.join(dizin, "zaman", "anlatim.json"), "{}");
      return { kod: 0, out: "", err: "" };
    case "muzik-gecici":
      yaz(path.join(dizin, "ses", "muzik.wav"), "wav");
      yaz(path.join(dizin, "ses", "muzik.json"), "{}");
      return { kod: 0, out: "", err: "" };
    case "kur":
      yaz(path.join(dizin, "cikti", `${ad}.mp4`), "mp4");
      return { kod: 0, out: "", err: "" };
    case "kontrol": {
      const kod = kontrolSonuclari.shift() ?? 0;
      if (kod === 1) yaz(path.join(dizin, "KONTROL.md"), `# Kontrol ${argvler.length}\n- kural kırıldı\n`);
      if (kod === 0) yaz(path.join(dizin, "KONTROL.md"), "# Kontrol\ngeçti\n");
      return { kod, out: "", err: kod === 2 ? "kontrol çöktü" : "" };
    }
    case "paket": {
      const paket = path.join(k.inceleme, ad);
      yaz(path.join(paket, "paket.json"), "{}");
      return { kod: 0, out: `${path.relative(k.depo, paket)}\n`, err: "" };
    }
    default:
      return { kod: 2, out: "", err: `beklenmeyen komut: ${arg[0]}` };
  }
};

const kurguAdimi = (taslakKurgu = TASLAK_KURGU, taslakPaket = TASLAK_PAKET, cikti: Record<string, unknown> = KURGU_CIKTISI): SahteAdim => ({
  cikti: { ...cikti, kurgu: JSON.parse(taslakKurgu), paket: JSON.parse(taslakPaket) },
});

const BAK_TEMIZ: SahteAdim = { cikti: { sorun: null, emin_olunmayan_kareler: [] } };
const BAK_SORUNLU: SahteAdim = { cikti: { sorun: { neden: "kanca karesi karanlık" }, emin_olunmayan_kareler: [{ zaman: 1.5, neden: "kare karanlık" }] } };

const ILK_SENARYO = (duzelt: SahteAdim[] = []): Senaryo => ({ kurgu: [kurguAdimi(), kurguAdimi()], kurgu_duzelt: duzelt });

let boyutOlcuHook: (yol: string) => { w: number; h: number; sure?: number | null } = () => ({ w: 1920, h: 1080, sure: 60 });

type Kurulum = { akis: IsAkisi; ajan: SahteAjan };

function kur(senaryo: Senaryo = ILK_SENARYO([kurguAdimi(), kurguAdimi()])): Kurulum {
  const ajan = new SahteAjan({ kurgu_bak: BAK_TEMIZ, ...senaryo });
  const sarmal = {
    calistir: async (i: Parameters<SahteAjan["calistir"]>[0]) => {
      okunurKaydi.push({ asama: i.asama, okunur: i.okunur });
      ajanOnce?.(i.asama);
      if (i.oturum !== null && oturumYok?.has(i.oturum)) throw new AjanOturumYokHatasi();
      const sonuc = await ajan.calistir(i);
      ajanSonra?.(i.asama);
      return sonuc;
    },
  };
  const akis = new IsAkisi({
    k,
    motor,
    ajan: sarmal as never,
    butunluk,
    sira,
    rezervasyon: new Rezervasyon(),
    yayin,
    diskBosGb: () => 50,
    saat: () => new Date(2026, 0, 2, 3, 4, 5),
    kesifOku: () => null,
    sureOlcer: () => 6,
    boyutOlcer: (y) => boyutOlcuHook(y),
  });
  return { akis, ajan };
}

function kayitHazirla(ek: Partial<IsKaydi> = {}): IsKaydi {
  const adimlar = Object.fromEntries(ADIMLAR.map((a) => [a, ["onay", "topla", "metin"].includes(a) ? "bitti" : "bekliyor"])) as IsKaydi["adimlar"];
  const sha = metniDondur(k, AD, METIN.metin, METIN.iddialar);
  taslakYaz(k, AD, "metin.json", JSON.stringify(METIN, null, 1) + "\n");
  const kayit: IsKaydi = {
    aday: ADAY,
    oyun: OYUN,
    tur: "gizem",
    baslik: "The Ghost Train",
    kesif: "k-abcdefghij",
    asama: "uretim",
    durum: "durduruldu",
    adimlar,
    onayli_metin_sha: sha,
    cekimler_sha: null,
    metin_uyarilari: [],
    geri_donus_nedeni: null,
    kare_uyarilari: [],
    oturum: null,
    kontrol_turu: 0,
    hata: null,
    olusturma: "2026-01-01T00:00:00.000Z",
    guncelleme: "2026-01-01T00:00:00.000Z",
    paket: null,
    kurcalandi: false,
    ...ek,
  };
  isYaz(k, AD, kayit);
  return kayit;
}

async function kos(akis: IsAkisi): Promise<IsKaydi> {
  akis.surdur(AD);
  await sira.bosalt();
  return isOku(k, AD)!;
}

const satirlar = (): Record<string, unknown>[] =>
  fs.existsSync(k.islenen)
    ? fs
        .readFileSync(k.islenen, "utf8")
        .split("\n")
        .filter((s) => s.trim() !== "")
        .map((s) => JSON.parse(s) as Record<string, unknown>)
    : [];

beforeEach(() => {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "is-uretim-")));
  const s = sentetikIs(t, AD);
  k = s.koklar;
  for (const d of [k.kuyruk, k.inceleme, k.kesif, path.join(k.depo, "bin")]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(k.depo, "bin", "kontrol.py"), "# kontrol\n");
  argvler = [];
  kontrolSonuclari = [];
  onceKancasi = {};
  sesiBekle = false;
  ajanOnce = undefined;
  okunurKaydi = [];
  ajanSonra = undefined;
  oturumYok = undefined;
  sesBasladi = undefined;
  sira = new Sira();
  yayin = new OlayYayini();
  butunluk = new Butunluk(k);
  motor = new Motor(k, calistirici, { HOME: "/h" });
});

describe("üretim: mutlu yol ve adım sırası", () => {
  it("tam yol: motor adımları sırayla, sunucu taslağı yazar, paket + islenen + temizlik", async () => {
    kayitHazirla();
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(argvler.map((a) => a[0])).toEqual(["seslendir", "sik", "zaman", "muzik-gecici", "kur", "kontrol", "paket"]);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
    expect(fs.readFileSync(path.join(is(), "taslak", "kurgu.json"), "utf8")).toBe(JSON.stringify(KURGU_CIKTISI.kurgu, null, 1) + "\n");
    expect(fs.readFileSync(path.join(is(), "taslak", "paket.json"), "utf8")).toBe(JSON.stringify(KURGU_CIKTISI.paket, null, 1) + "\n");
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", hata: null, paket: path.join(k.inceleme, AD), kontrol_turu: 0 });
    expect(son.cekimler_sha).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.values(son.adimlar).every((d) => d === "bitti")).toBe(true);
    expect(fs.existsSync(path.join(is(), "kaynak"))).toBe(false); // temizlik
    expect(satirlar()).toEqual([
      { video_idler: ["AAAAAAAAAAA", "BBBBBBBBBBB"], anahtar: ["the", "ghost", "train"], oyun: OYUN.ad, aday: ADAY, durum: "inceleme" },
    ]);
    expect(butunluk.kilitli).toBe(false);
  });

  it("kurgu ajanının girdisi onaylı metni ve kaynakları taşır; kare uyarıları sınırlanır ve temizlenir", async () => {
    kayitHazirla();
    const kareler = Array.from({ length: 25 }, (_, i) => ({ zaman: i, neden: `neden ${i}‮\n${"x".repeat(400)}` }));
    const { akis, ajan } = kur({ ...ILK_SENARYO(), kurgu_bak: { cikti: { sorun: null, emin_olunmayan_kareler: kareler } } });
    const son = await kos(akis);
    expect(ajan.cagrilar[0]!.girdi).toMatchObject({ oyun: OYUN, metin: METIN.metin + "\n", kaynaklar: { A: expect.any(Object), B: expect.any(Object) } });
    expect(son.kare_uyarilari).toHaveLength(20);
    for (const u of son.kare_uyarilari) {
      expect(u.neden.length).toBeLessThanOrEqual(200);
      expect(u.neden).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    }
  });
});

describe("üretim: ajan güvenilmezdir", () => {
  it("kurgu ajanı metin.txt'yi değiştirirse: hata + kurcalandi; kur/kontrol/paket 0", async () => {
    kayitHazirla();
    ajanOnce = () => fs.chmodSync(path.join(is(), "metin.txt"), 0o644);
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { ...kurguAdimi().dosyalar, "metin.txt": "başka metin\n" } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("kapı ihlali");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
    expect(satirlar()).toEqual([]);
  });

  it("kurgu ajanı depodaki kontrol.py'yi değiştirirse: hata ve sunucu kilitlenir; surdur Kilitli, motor çağrısı 0", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { ...kurguAdimi().dosyalar, [path.join(k.depo, "bin", "kontrol.py")]: "sinsi\n" } } });
    const son = await kos(akis);
    expect(son.durum).toBe("hata");
    expect(butunluk.kilitli).toBe(true);
    const onceki = argvler.length;
    expect(() => akis.surdur(AD)).toThrow(Kilitli);
    await sira.bosalt();
    expect(isOku(k, AD)?.durum).toBe("hata");
    expect(argvler.length).toBe(onceki);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("taslaktaki tehlikeli alanlar render'a girmez: kur'dan önceki cekimler.json'da yoklar", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({
      ayar: { konu: "GHOST TRAIN", stil: "x", cikti: "/tmp/x.mp4", oyun: { ad: "Kötü", takma_adlar: ["There"] }, kaynak_ses_db: 12 },
      cikti: "/tmp/y.mp4",
      stil: { font: "x" },
      cekimler: (JSON.parse(TASLAK_KURGU) as { cekimler: unknown[] }).cekimler,
    });
    let gorulen: { ayar: Record<string, unknown>; cekimler: unknown[] } | null = null;
    onceKancasi.kur = () => {
      gorulen = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8")) as typeof gorulen;
    };
    const { akis } = kur({ kurgu: kurguAdimi(kotu) });
    await kos(akis);
    expect(sayim("kur")).toBe(1);
    expect(gorulen!.ayar.stil).toBeUndefined();
    expect(gorulen!.ayar.cikti).toBe(`cikti/${AD}.mp4`);
    expect(gorulen!.ayar.kaynak_ses_db).toBeNull();
    expect(gorulen!.ayar.oyun).toEqual(OYUN); // iş kaydındaki oyun; taslaktaki "Kötü" değil
    expect(JSON.stringify(gorulen)).not.toContain("There");
    expect(JSON.stringify(gorulen)).not.toContain("/tmp/");
  });

  it("kurgu ile kur arasında cekimler.json değişirse: hata, kur çağrılmaz", async () => {
    kayitHazirla();
    const bayrak = { yapildi: false };
    yayin.abone("is:" + AD, (o) => {
      if (o.ileti === "kur başlıyor" && !bayrak.yapildi) {
        bayrak.yapildi = true;
        const yol = path.join(is(), "cekimler.json");
        fs.chmodSync(yol, 0o644);
        fs.appendFileSync(yol, " ");
      }
    });
    const { akis } = kur();
    const son = await kos(akis);
    expect(bayrak.yapildi).toBe(true);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.adimlar.kur).toBe("hata");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("kurgu ajanı çalışırken kilit kapanırsa kendisinden sonra hiçbir şey çalışmaz", async () => {
    kayitHazirla();
    ajanOnce = () => butunluk.kilitle("deneme");
    const { akis } = kur();
    const son = await kos(akis);
    expect(son.durum).toBe("hata");
    expect(son.hata?.ileti).toContain("sunucu kilitli");
    expect(fs.existsSync(path.join(is(), "cekimler.json"))).toBe(false);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
    expect(satirlar()).toEqual([]);
  });
});

describe("üretim: reddedilen taslak ve kontrol turları", () => {
  it("okunur_akistan_gelir", async () => {
    const kontrolYolu = path.join(is(), "kontrol");
    const kontrolluMu = (asama: string): boolean[] => okunurKaydi.filter((o) => o.asama === asama).map((o) => o.okunur.includes(kontrolYolu));
    // ilk kurgu kontrol içermez; kontrol düşünce kurgu_duzelt içerir; kurgu_bak her zaman içerir
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    await kos(kur().akis);
    expect(okunurKaydi.map((o) => o.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect([kontrolluMu("kurgu"), kontrolluMu("kurgu_duzelt"), kontrolluMu("kurgu_bak")]).toEqual([[false], [true], [true]]);
    expect(okunurKaydi[0]!.okunur).toContain(path.join(is(), "taslak"));
    // taslak reddinden açılan kurgu_duzelt kontrol içermez
    okunurKaydi = [];
    kayitHazirla();
    kontrolSonuclari = [];
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    await kos(kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() }).akis);
    expect(okunurKaydi.map((o) => o.asama).slice(0, 2)).toEqual(["kurgu", "kurgu_duzelt"]);
    expect(kontrolluMu("kurgu_duzelt")).toEqual([false]);
  });

  it("bilinmeyen çekim anahtarı: kurgu_duzelt girdisinde anahtar adı var, tur sayılır", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "A", kt: 0, ffmpeg_filtre: "x" }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ rapor: null, red: expect.stringContaining("ffmpeg_filtre") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 1 });
  });

  it("kanıt kartı: kaynak boyutunu aşan bölge gerçek boyutla reddedilir, düzeltilen kart cekimler.json'a girer", async () => {
    kayitHazirla();
    const kartli = (x1: number) =>
      JSON.stringify({
        ayar: (JSON.parse(TASLAK_KURGU) as { ayar: unknown }).ayar,
        cekimler: (JSON.parse(TASLAK_KURGU) as { cekimler: Record<string, unknown>[] }).cekimler.map((c, i) =>
          i === 0 ? { ...c, hiz: 0.02, vurus: 0, altyazi: false, kart: { x0: 1500, y0: 40, x1, y1: 160 } } : c,
        ),
      });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kartli(2000)), kurgu_duzelt: kurguAdimi(kartli(1900)) });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ red: expect.stringContaining("1920×1080") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti" });
    const tablo = JSON.parse(fs.readFileSync(path.join(is(), "cekimler.json"), "utf8")) as { cekimler: Record<string, unknown>[] };
    expect(tablo.cekimler[0]).toMatchObject({ hiz: 0.02, vurus: 0, altyazi: false, kart: { x0: 1500, y0: 40, x1: 1900, y1: 160 } });
  });

  it("kurgu girdisi: kaynaklar gerçek boyut ve süreyle gelir; ölçülemeyen kaynak null (tur yanmaz)", async () => {
    kayitHazirla();
    boyutOlcuHook = (yol) => {
      if (yol.endsWith("B.mp4")) throw new Error("ölçülemedi");
      return { w: 1280, h: 720, sure: 12.345 };
    };
    try {
      const { akis, ajan } = kur();
      await kos(akis);
      const kaynaklar = (ajan.cagrilar[0]!.girdi as { kaynaklar: Record<string, { boyut: unknown; olculen_sure: unknown }> }).kaynaklar;
      expect(kaynaklar.A).toMatchObject({ boyut: { w: 1280, h: 720 }, olculen_sure: 12.35 });
      expect(kaynaklar.B).toMatchObject({ boyut: null, olculen_sure: null });
    } finally {
      boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 60 });
    }
  });

  it("altyapı hatası (ölçüm başarısız) Reddedildi değildir: ajan turu ve son_red yanmaz, iş hata olur, sürdür yineler", async () => {
    kayitHazirla();
    boyutOlcuHook = () => {
      throw new AltyapiHatasi("kaynak boyutu ölçülemedi (ffprobe): A.mp4");
    };
    try {
      const { akis, ajan } = kur();
      const son = await kos(akis);
      expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]); // kurgu_duzelt turu harcanmadı
      expect(son).toMatchObject({ durum: "hata", kontrol_turu: 0 });
      expect(son.tukendi ?? false).toBe(false);
      expect(son.son_red ?? null).toBeNull();
      expect(son.hata?.ileti).toContain("ölçülemedi");
      boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 60 });
      akis.surdur(AD);
      await sira.bosalt();
      expect(isOku(k, AD)).toMatchObject({ asama: "bitti", durum: "bitti" });
    } finally {
      boyutOlcuHook = () => ({ w: 1920, h: 1080, sure: 60 });
    }
  });

  it("üç ardışık reddedilen taslak: kurgu adımı hata, render yok", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [kurguAdimi(kotu), kurguAdimi(kotu)] });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt"]);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kurgu" } });
    expect(son.adimlar.kurgu).toBe("hata");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("kontrol hep düşerse: kurgu_duzelt tam 2, 3 kontrol, hata, paket 0, islenen yok", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ rapor: expect.stringContaining("# Kontrol"), red: null });
    expect(sayim("kontrol")).toBe(3);
    expect(sayim("kur")).toBe(3);
    expect(sayim("paket")).toBe(0);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kontrol", ileti: "kontrol geçmedi (3 tur)" }, paket: null, kontrol_turu: 2 });
    expect(satirlar()).toEqual([]);
    expect(fs.existsSync(path.join(is(), "kaynak"))).toBe(true); // temizlik yapılmadı
  });

  it("kontrol ikinci turda geçer: paket 1, islenen'de bir satır, temizlik, asama bitti", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([2, 2, 1]);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 1, paket: path.join(k.inceleme, AD) });
    expect(satirlar()).toHaveLength(1);
    expect(fs.existsSync(path.join(is(), "kaynak"))).toBe(false);
  });

  it("kontrol çökerse (eski raporlu çıkış 1): hata, kurgu_duzelt çağrılmaz, paket 0", async () => {
    kayitHazirla();
    fs.writeFileSync(path.join(is(), "KONTROL.md"), "# eski rapor\n");
    // Çıkış 1 ama yeni rapor yazılmadı: eski rapor kenara alındığı için MotorHatasi olmalı.
    const eski = calistirici;
    motor = new Motor(
      k,
      async (komut, arg, s) => {
        if (arg[0] === "kontrol") {
          argvler.push(arg);
          return { kod: 1, out: "", err: "" };
        }
        return eski(komut, arg, s);
      },
      { HOME: "/h" },
    );
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu"]);
    expect(sayim("paket")).toBe(0);
    expect(satirlar()).toEqual([]);
  });

  it("kontrol metin_degismeli derse: metin onayına döner, sha'lar null, seslendir bekliyor; yeni onaya kadar ses yok; onayla yeniden bir kez seslendirir", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 0];
    const degismeli = { ...KURGU_CIKTISI, metin_degismeli: { neden: "Anlatım görüntüde olmayan bir şeyi söylüyor.‮" + "y".repeat(400) } };
    const { akis, ajan } = kur({ kurgu: [kurguAdimi(), kurguAdimi()], kurgu_duzelt: kurguAdimi(TASLAK_KURGU, TASLAK_PAKET, degismeli) });
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null, cekimler_sha: null, hata: null });
    expect(geri.geri_donus_nedeni!.length).toBeLessThanOrEqual(300);
    expect(geri.geri_donus_nedeni).toMatch(/^Anlatım görüntüde/);
    expect(geri.geri_donus_nedeni).not.toMatch(/\p{Cf}/u);
    expect(geri.adimlar).toMatchObject({ onay: "bitti", topla: "bitti", metin: "bitti", seslendir: "bekliyor", kur: "bekliyor", kontrol: "bekliyor", paket: "bekliyor" });
    expect(sayim("seslendir")).toBe(1);
    expect(sayim("paket")).toBe(0);
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(1); // yeni onaya kadar artmaz

    // İnsan metni yeniden onaylar: yeniden dondurulur, seslendir bir kez daha, bu sefer kontrol geçer.
    const sha = akis.taslakOku(AD)!.sha;
    await akis.metniOnayla(AD, METIN.metin, false, sha);
    await sira.bosalt();
    expect(sayim("seslendir")).toBe(2);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu", "kurgu_bak"]);
    expect(isOku(k, AD)).toMatchObject({ asama: "bitti", durum: "bitti", geri_donus_nedeni: null, kontrol_turu: 0 });
    expect(sayim("paket")).toBe(1);
    expect(satirlar()).toHaveLength(1);
  });
});

describe("üretim: son bakış (kurgu_bak)", () => {
  it("bakis_temiz_paket", async () => {
    kayitHazirla();
    const kareler = [{ zaman: 2, neden: "geçiş sert" }];
    const { akis, ajan } = kur({ ...ILK_SENARYO(), kurgu_bak: { cikti: { sorun: null, emin_olunmayan_kareler: kareler } } });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ oyun: OYUN, baslik: "The Ghost Train", metin: METIN.metin + "\n", kontrol_raporu: expect.stringContaining("# Kontrol") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kare_uyarilari: kareler, kontrol_turu: 0 });
    expect(sayim("paket")).toBe(1);
  });

  it("bakis_sorun_duzeltir", async () => {
    kayitHazirla();
    const { akis, ajan } = kur({ ...ILK_SENARYO([kurguAdimi()]), kurgu_bak: [BAK_SORUNLU, BAK_TEMIZ] });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_bak", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[2]!.girdi).toEqual({ rapor: null, red: null, bakis: "kanca karesi karanlık", kaynaklar: expect.objectContaining({ A: expect.objectContaining({ boyut: { w: 1920, h: 1080 }, olculen_sure: 60 }) }), metin: fs.readFileSync(path.join(is(), "onay", "metin.txt"), "utf8") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 1, kare_uyarilari: [] });
    expect(sayim("kur")).toBe(2);
    expect(sayim("paket")).toBe(1);
  });

  it("bakis_son_turda_paket_yine_cikar", async () => {
    kayitHazirla({ kontrol_turu: 2 });
    const { akis, ajan } = kur({ ...ILK_SENARYO([kurguAdimi()]), kurgu_bak: BAK_SORUNLU });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu_duzelt", "kurgu_bak"]); // kurgu_duzelt: sürdürülen tur 2
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 2, paket: path.join(k.inceleme, AD) });
    expect(son.tukendi ?? false).toBe(false);
    expect(son.kare_uyarilari).toEqual([
      { zaman: 1.5, neden: "kare karanlık" },
      { zaman: 0, neden: "son bakış: kanca karesi karanlık" },
    ]);
  });

  it("bakis_metin_json_dokunursa_ihlal", async () => {
    kayitHazirla();
    const { akis } = kur({ ...ILK_SENARYO(), kurgu_bak: { ...BAK_TEMIZ, dosyalar: { "taslak/metin.json": "{}" } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(sayim("paket")).toBe(0);
  });

  it("bakis_oturumu_surdurur", async () => {
    kayitHazirla();
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.find((c) => c.asama === "kurgu_bak")!.oturum).toBe("sahte-kurgu");
    expect(son.kurgu_oturum).toBe("sahte-kurgu");
  });
});

describe("üretim: kurgu oturumu", () => {
  it("kurgu_yeni_oturumla_baslar: kurgu oturumsuz çağrılır; kurgu_oturum kurgununki, oturum yazarınki", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu").map((c) => c.oturum)).toEqual([null]);
    expect(son.kurgu_oturum).toBe("sahte-kurgu");
    expect(son.oturum).toBe("sahte-metin");
  });

  it("kurgu_duzelt_kurgu_oturumunu_surdurur", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => [c.asama, c.oturum])).toEqual([["kurgu", null], ["kurgu_duzelt", "sahte-kurgu"], ["kurgu_bak", "sahte-kurgu"]]);
    expect(son).toMatchObject({ kurgu_oturum: "sahte-kurgu", oturum: "sahte-metin" });
  });

  it("kurgu_duzelt girdisi her turda onaylı metni (onay/metin.txt) taşır (I3)", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: kurguAdimi() });
    await kos(akis);
    const onayli = fs.readFileSync(path.join(is(), "onay", "metin.txt"), "utf8");
    expect(onayli.length).toBeGreaterThan(0);
    expect(ajan.cagrilar.find((c) => c.asama === "kurgu_duzelt")!.girdi).toMatchObject({ metin: onayli, rapor: null, red: expect.any(String) });
  });

  it("kayıtlı kurgu oturumu yoksa: alan boşalır, oturumsuz bir kez yeniden denenir (I3)", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    oturumYok = new Set(["sahte-kurgu"]); // kurgu bu kimliği üretir; kurgu_bak onu sürdürmek ister ama CLI'da yok
    const { akis, ajan } = kur();
    const son = await kos(akis);
    expect(ajan.cagrilar.filter((c) => c.asama === "kurgu_bak").map((c) => c.oturum)).toEqual([null]);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kurgu_oturum: "sahte-kurgu_bak" });
  });

  it("metne_donus_kurgu_oturumunu_sifirlar", async () => {
    kayitHazirla({ oturum: "sahte-metin" });
    kontrolSonuclari = [1, 0];
    const degismeli = { ...KURGU_CIKTISI, metin_degismeli: { neden: "Anlatım görüntüde yok." } };
    const { akis } = kur({ kurgu: [kurguAdimi(), kurguAdimi()], kurgu_duzelt: kurguAdimi(TASLAK_KURGU, TASLAK_PAKET, degismeli) });
    const geri = await kos(akis);
    expect(geri).toMatchObject({ asama: "metin_onayi", kurgu_oturum: null, oturum: "sahte-metin" });
  });
});

describe("üretim: sürdürme ve durdurma", () => {
  it("seslendir bitmişse surdur sesi yeniden üretmez: sik'ten devam eder", async () => {
    kayitHazirla({ durum: "yarida" });
    const kayit = isOku(k, AD)!;
    isYaz(k, AD, { ...kayit, adimlar: { ...kayit.adimlar, seslendir: "bitti" } });
    const { akis } = kur();
    const son = await kos(akis);
    expect(sayim("seslendir")).toBe(0);
    expect(argvler.map((a) => a[0])[0]).toBe("sik");
    expect(son.durum).toBe("bitti");
  });

  it("kuyrukta (sirada) kalmış üretim işi yeniden başlatmada yarida olur ve surdur kabul eder", async () => {
    kayitHazirla({ durum: "sirada" });
    expect(yaridaKalanlariIsaretle(k).isler).toEqual([AD]);
    expect(isOku(k, AD)).toMatchObject({ durum: "yarida", asama: "uretim" });
    const { akis } = kur();
    const son = await kos(akis); // surdur durum: yarida kabul eder
    expect(son.durum).toBe("bitti");
    expect(sayim("seslendir")).toBe(1);
  });

  it("çökme sonrası sürdürme: seslendir bütün koşularda tam bir kez", async () => {
    kayitHazirla();
    let ilk = true;
    onceKancasi.zaman = () => {
      if (ilk) {
        ilk = false;
        throw new Error("sahte çökme");
      }
    };
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "zaman" } });
    expect(hata.adimlar).toMatchObject({ seslendir: "bitti", sik: "bitti", zaman: "hata" });
    const son = await kos(akis);
    expect(son.durum).toBe("bitti");
    expect(sayim("seslendir")).toBe(1);
    expect(sayim("sik")).toBe(1);
    expect(sayim("zaman")).toBe(2);
  });

  it("durdur: bekleyen sahte adım iptal edilir; durduruldu, adım bekliyor", async () => {
    kayitHazirla();
    sesiBekle = true;
    const basladi = new Promise<void>((c) => (sesBasladi = c));
    const { akis } = kur();
    akis.surdur(AD);
    await basladi;
    akis.durdur(AD);
    await sira.bosalt(); // iptal işlenmeseydi sahte adım 30 sn bekler ve test zaman aşımına uğrardı
    expect(isOku(k, AD)).toMatchObject({ durum: "durduruldu", hata: null });
    expect(isOku(k, AD)?.adimlar.seslendir).toBe("bekliyor");
    expect([sayim("sik"), sayim("kur"), sayim("paket")]).toEqual([0, 0, 0]);
  });
});

describe("üretim: kapılar ve taslak bütünlüğü (inceleme 1)", () => {
  const bozmalar: [string, (yol: string) => void][] = [
    ["cekimler.json", (d) => { const y = path.join(d, "cekimler.json"); fs.chmodSync(y, 0o644); fs.appendFileSync(y, " "); }],
    ["onay/metin.txt", (d) => { const y = path.join(d, "onay", "metin.txt"); fs.chmodSync(y, 0o644); fs.writeFileSync(y, "sinsi\n"); }],
  ];
  for (const adim of ["kontrol", "paket"]) {
    for (const [dosya, boz] of bozmalar) {
      it(`${adim} başlarken ${dosya} bozulursa: hata, paket yok`, async () => {
        kayitHazirla();
        let yapildi = false;
        yayin.abone("is:" + AD, (o) => {
          if (o.ileti === `${adim} başlıyor` && !yapildi) {
            yapildi = true;
            boz(is());
          }
        });
        const { akis } = kur();
        const son = await kos(akis);
        expect(yapildi).toBe(true);
        expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
        expect(son.adimlar[adim as "kontrol"]).toBe("hata");
        expect(sayim(adim)).toBe(0);
        expect(sayim("paket")).toBe(0);
        expect(fs.existsSync(path.join(k.inceleme, AD))).toBe(false);
        expect(satirlar()).toEqual([]);
      });
    }
  }

  it("kontrol bittikten sonra çökme, cekimler.json değişir, surdur: paket yok", async () => {
    kayitHazirla();
    let ilk = true;
    onceKancasi.paket = () => {
      if (ilk) {
        ilk = false;
        throw new Error("sahte çökme");
      }
    };
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata.adimlar).toMatchObject({ kontrol: "bitti", paket: "hata" });
    bozmalar[0]![1](is());
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(sayim("paket")).toBe(1); // yalnız çöken ilk çağrı
    expect(fs.existsSync(path.join(k.inceleme, AD))).toBe(false);
    expect(satirlar()).toEqual([]);
  });

  it("sunucu_taslagi_kosudan_sonra_yazar: kapı açıkken (ajanSonra) taslak yok; akış bitince var ve cekimler_sha dolu", async () => {
    kayitHazirla();
    const gorulen: boolean[] = [];
    ajanSonra = (asama) => {
      if (asama === "kurgu") gorulen.push(fs.existsSync(path.join(is(), "taslak", "kurgu.json")));
    };
    const { akis } = kur();
    const son = await kos(akis);
    expect(gorulen).toEqual([false]);
    expect(fs.existsSync(path.join(is(), "taslak", "kurgu.json"))).toBe(true);
    expect(son.cekimler_sha).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ajan_taslaga_yazarsa_ihlal: taslak dizini kapıda izinli değildir", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { "taslak/kurgu.json": TASLAK_KURGU } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("taslak/kurgu.json");
    expect(butunluk.kilitli).toBe(false);
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("metin_degismeli_taslak_yazilmaz: iş metin onayına döner, taslak/kurgu.json ve paket.json yok", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { cikti: { ...KURGU_CIKTISI, metin_degismeli: { neden: "x" }, kurgu: {}, paket: {} } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ asama: "metin_onayi", durum: "bekliyor" });
    expect(fs.existsSync(path.join(is(), "taslak", "kurgu.json"))).toBe(false);
    expect(fs.existsSync(path.join(is(), "taslak", "paket.json"))).toBe(false);
  });

  it("bos_taslak_reddedilir_tur_sayar: kurgu {} → çekim yok reddi, kurgu_duzelt turu", async () => {
    kayitHazirla();
    const { akis, ajan } = kur({ kurgu: { cikti: { ...KURGU_CIKTISI, kurgu: {} } }, kurgu_duzelt: [kurguAdimi()], kurgu_bak: BAK_TEMIZ });
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[1]!.girdi).toMatchObject({ red: expect.stringContaining("çekim yok") });
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 1 });
    expect(son.paket).not.toBeNull();
  });

  it("kurgu ajanı taslak/metin.json'ı yeniden yazarsa: hata + kurcalandi", async () => {
    kayitHazirla();
    const { akis } = kur({ kurgu: { ...kurguAdimi(), dosyalar: { ...kurguAdimi().dosyalar, "taslak/metin.json": "{}" } } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("taslak/metin.json");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("kurgu ajanı taslak/metin.json'ı silerse: hata + kurcalandi", async () => {
    kayitHazirla();
    ajanSonra = () => fs.rmSync(path.join(is(), "taslak", "metin.json"));
    const { akis } = kur();
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("taslak/metin.json");
    expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
  });

  it("3 başarısız kontrolden sonra surdur: kontrol_turu sıfırlanır, kurgu yeniden çalışır, ses yeniden üretilmez", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1];
    const { akis, ajan } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kontrol" }, kontrol_turu: 2 });
    kontrolSonuclari = [0];
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt", "kurgu", "kurgu_bak"]);
    expect(son).toMatchObject({ asama: "bitti", durum: "bitti", kontrol_turu: 0 });
    expect(sayim("seslendir")).toBe(1);
    expect(sayim("paket")).toBe(1);
  });

  it("3 reddedilen taslaktan sonra surdur de aynı yoldan çıkar", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "Z", kt: 0 }] });
    const { akis } = kur({ kurgu: [kurguAdimi(kotu), kurguAdimi()], kurgu_duzelt: [kurguAdimi(kotu), kurguAdimi(kotu)] });
    expect((await kos(akis)).hata?.adim).toBe("kurgu");
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0 });
    expect(sayim("seslendir")).toBe(1);
  });

  it("kontrol_turu yalnız kurgu_duzelt döndükten sonra artar (ajan çökerse tur harcanmaz)", async () => {
    kayitHazirla();
    kontrolSonuclari = [1];
    const { akis } = kur({ kurgu: kurguAdimi(), kurgu_duzelt: { cikti: {}, hata: "ajan çöktü" } });
    const son = await kos(akis);
    expect(son.durum).toBe("hata");
    expect(son.kontrol_turu).toBe(0);
  });

  it("reddedilen taslak sonrası ajan çökerse surdur son red nedenini kurgu_duzelt'e verir; kabul edilince temizlenir", async () => {
    kayitHazirla();
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "A", kt: 0, ffmpeg_filtre: "x" }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }, kurguAdimi()] });
    const hata = await kos(akis);
    expect(hata.son_red).toContain("ffmpeg_filtre");
    const son = await kos(akis);
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu", "kurgu_duzelt", "kurgu_duzelt", "kurgu_bak"]);
    expect(ajan.cagrilar[2]!.girdi).toMatchObject({ rapor: null, red: expect.stringContaining("ffmpeg_filtre") });
    expect(son.durum).toBe("bitti");
    expect(son.son_red ?? null).toBeNull();
  });

  it("paket bittikten sonra çökme: sürdürmede islenen'de tam bir satır (dedupe)", async () => {
    kayitHazirla();
    const { akis } = kur();
    await kos(akis);
    expect(satirlar()).toHaveLength(1);
    const kayit = isOku(k, AD)!;
    isYaz(k, AD, { ...kayit, asama: "uretim", durum: "yarida", adimlar: { ...kayit.adimlar, temizlik: "bekliyor" } });
    const son = await kos(akis);
    expect(son.durum).toBe("bitti");
    expect(satirlar()).toHaveLength(1);
  });
});

describe("üretim: taslak anlık görüntüsü ve tükenme (inceleme 2)", () => {
  const metinYolu = (): string => path.join(is(), "taslak", "metin.json");
  const degistirmeler: [string, () => void][] = [
    ["dizinle", () => { fs.rmSync(metinYolu()); fs.mkdirSync(metinYolu()); }],
    ["özdeş bayt kopyasına sembolik bağla", () => {
      const kopya = path.join(is(), "taslak", "kopya.json");
      fs.copyFileSync(metinYolu(), kopya);
      fs.rmSync(metinYolu());
      fs.symlinkSync(kopya, metinYolu());
    }],
    ["FIFO ile", () => {
      fs.rmSync(metinYolu());
      fifoYap(metinYolu());
      yazici = fifoYazicisi(metinYolu()); // bloklayarak okuyan bir gerileme en çok birkaç sn takılır
    }],
  ];
  let yazici: ChildProcess | undefined;
  for (const [ad, degistir] of degistirmeler) {
    // mkfifo yoksa FIFO durumu ATLANIR (sessizce geçmez)
    it.skipIf(ad === "FIFO ile" && !MKFIFO_VAR)(`ajan taslak/metin.json'ı ${ad} değiştirirse: hata + kurcalandi, takılmaz`, async () => {
      kayitHazirla();
      ajanSonra = degistir;
      const { akis } = kur();
      try {
        const son = await kos(akis);
        expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
        expect(son.hata?.ileti).toContain("taslak/metin.json");
        expect([sayim("kur"), sayim("kontrol"), sayim("paket")]).toEqual([0, 0, 0]);
      } finally {
        yazici?.kill("SIGKILL");
        yazici = undefined;
      }
    });
  }

  it("kurgu ajanı metin.json'ı değiştirip ÇÖKERSE de ihlal sayılır (ajanın hatası değil)", async () => {
    kayitHazirla();
    ajanOnce = () => fs.writeFileSync(metinYolu(), "{}");
    const { akis } = kur({ kurgu: { cikti: {}, hata: "ajan çöktü" } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "hata", kurcalandi: true });
    expect(son.hata?.ileti).toContain("kapı ihlali");
  });

  it("son_red temizlenir (denetim/biçim karakteri yok) ve 500 karakteri aşmaz; ajana da temiz gider", async () => {
    kayitHazirla();
    const anahtar = "x\u202Eevil" + "y".repeat(800);
    const kotu = JSON.stringify({ cekimler: [{ bas: 0, son: 6, kaynak: "A", kt: 0, [anahtar]: 1 }] });
    const { akis, ajan } = kur({ kurgu: kurguAdimi(kotu), kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }] });
    const hata = await kos(akis);
    expect(hata.son_red).toBeTruthy();
    expect(hata.son_red).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    expect(hata.son_red!.length).toBeLessThanOrEqual(500);
    const red = (ajan.cagrilar[1]!.girdi as { red: string }).red;
    expect(red).not.toMatch(/[\p{Cc}\p{Cf}]/u);
    expect(red.length).toBeLessThanOrEqual(500);
  });

  it("tur tükenince tukendi: true; surdur sıfırlar ve temizler", async () => {
    kayitHazirla();
    kontrolSonuclari = [1, 1, 1];
    const { akis } = kur();
    const hata = await kos(akis);
    expect(hata).toMatchObject({ tukendi: true, hata: { adim: "kontrol", ileti: "kontrol geçmedi (3 tur)" } });
    kontrolSonuclari = [0];
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 0 });
    expect(son.tukendi ?? false).toBe(false);
  });

  it("kontrol motor çökmesi (tur 2 olsa da): tükenme sayılmaz, kontrol'den normal sürer, tur sıfırlanmaz", async () => {
    kayitHazirla({ kontrol_turu: 2 });
    kontrolSonuclari = [2, 0];
    const { akis, ajan } = kur({ kurgu_duzelt: kurguAdimi() });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kontrol" } });
    expect(hata.tukendi ?? false).toBe(false);
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 2 });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu_duzelt", "kurgu_bak"]); // kurgu yeniden çalışmadı
    expect(sayim("kur")).toBe(1);
  });

  it("kurgu'da reddedilme dışı hata (tur 2 olsa da): tur sıfırlanmaz", async () => {
    kayitHazirla({ kontrol_turu: 2 });
    const { akis, ajan } = kur({ kurgu_duzelt: [{ cikti: {}, hata: "ajan çöktü" }, kurguAdimi()] });
    const hata = await kos(akis);
    expect(hata).toMatchObject({ durum: "hata", hata: { adim: "kurgu" } });
    const son = await kos(akis);
    expect(son).toMatchObject({ durum: "bitti", kontrol_turu: 2 });
    expect(ajan.cagrilar.map((c) => c.asama)).toEqual(["kurgu_duzelt", "kurgu_duzelt", "kurgu_bak"]);
  });
});
