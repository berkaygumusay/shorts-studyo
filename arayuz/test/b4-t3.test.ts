import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import type { Ajan } from "../src/ajan.js";
import { AjanModelleri } from "../src/ajan-modelleri.js";
import { uygulamaKur } from "../src/ana.js";
import type { Butunluk } from "../src/butunluk.js";
import { cekimleriKur, metniDondur } from "../src/dondur.js";
import { isOku, isYaz, taslakOku } from "../src/durum.js";
import { IsAkisi } from "../src/is-akisi.js";
import { Motor } from "../src/motor.js";
import { Oturum } from "../src/oturum.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { sunucuyuKur, type KesifArayuzu } from "../src/sunucu.js";
import { IsKaydiSemasi, type IsKaydi } from "../src/tipler.js";
import { zamanEsle } from "../src/varyant-zaman.js";
import type { Kokler } from "../src/yollar.js";

const AD = "film";
const PORT = 4318;
const CEREZ = "b2".repeat(32);
const ORNEK = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit);
const ILK = "Look inside GTA 6.";
const KANCA = "Return to GTA 6.";
const GOVDE = "Find the lantern near the bridge.";
const KATMAN = [{ sx: 150, sy: 200, r: 40, bas: 0.4, son: 1 }];
const TABLO = {
  ayar: { konu: "LANTERN", sayac: [{ t: 1, metin: "1" }], flas: [{ t: 2, guc: 0.2 }] },
  cekimler: [{ bas: 0, son: 2, kaynak: "A", kt: 1, hiz: 1 }, { bas: 2, son: 4, kaynak: "B", kt: 2, hiz: 1, isaret: KATMAN }],
};
const sha = (b: string) => createHash("sha256").update(b).digest("hex");
const rapor = "| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n| Görüntü | EVET | iyi |\n| Analiz | UYARI | bak |\n";

let kok: string;
let k: Kokler;
let sira: Sira;
let app: ReturnType<typeof sunucuyuKur>;
let akis: IsAkisi;
let argv: string[][];
let ajanIstegi: Parameters<Ajan["calistir"]>[0] | undefined;
let ajanDuzenle: (taslak: typeof TABLO) => void;
let kilitli: boolean;
let diskGb: number;
let kontrolKodu: number;
let sesKodu: number;
let sesBekle: ((sinyal: AbortSignal | undefined) => Promise<void>) | undefined;
let varyantSure: number;
let varyantZaman: ReturnType<typeof zamanlar> | undefined;

function yaz(yol: string, metin: string) {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, metin);
}
const isYolu = (alt: string, ad = AD) => path.join(k.isler, ad, alt);
const paketYolu = (ad = AD) => path.join(k.inceleme, `2025-01-02-${ad}`);
const oku = (alt: string, ad = AD) => fs.readFileSync(isYolu(alt, ad), "utf8");
const tabloOku = (ad = AD) => JSON.parse(oku("cekimler.json", ad));

function zamanlar(kanca: string, sure = 4) {
  const kelimeler = `${kanca} ${GOVDE}`.split(" ");
  return { duration: sure, words: kelimeler.map((word, i) => ({
    word, start: i * sure / kelimeler.length, end: (i + 1) * sure / kelimeler.length,
  })) };
}

function isKur(ek: Partial<IsKaydi> = {}, ad = AD) {
  const kaynaklar = Object.fromEntries(["A", "B"].map((h) => [h, { dosya: `kaynak/${h}.mp4`, kanal: h, etiket: `@${h}`, url: `https://example.invalid/${h}` }]));
  const paket = paketYolu(ad);
  const onayli_metin_sha = metniDondur(k, ad, `${ILK} ${GOVDE}`, []);
  const kayit = { ...ORNEK, oyun: { ad: "GTA 6", kisa_ad: "GTA 6", takma_adlar: [], yayinci: "Rockstar Games" },
    paket, onayli_metin_sha, kurgu_oturum: "eski-oturum", ...ek };
  for (const [alt, metin] of Object.entries({
    "kaynaklar.json": JSON.stringify(kaynaklar), "kaynak/A.mp4": "A", "kaynak/B.mp4": "B",
    "ses/anlatim.wav": "ses", "ses/muzik.wav": "müzik", "ses/muzik.json": "{}",
    "paket.json": '{"not":"önceki"}', "zaman/anlatim.json": JSON.stringify(zamanlar(ILK)),
    "taslak/metin.json": JSON.stringify({ metin: "Taslak metin.", kanca_varyantlari: [KANCA, "There is a secret."] }),
    [`cikti/${ad}.mp4`]: "eski video",
  })) yaz(isYolu(alt, ad), metin);
  const cekimler_sha = cekimleriKur(k, ad, kayit, TABLO, () => 4, () => ({ w: 1920, h: 1080, sure: 30 }));
  yaz(path.join(paket, `${ad}.mp4`), "eski paket videosu");
  isYaz(k, ad, { ...kayit, cekimler_sha });
  return isOku(k, ad)!;
}

function iste(yol: string, govde?: unknown) {
  const headers = { Host: `127.0.0.1:${PORT}`, Cookie: `arayuz_oturum=${CEREZ}`, "X-Arayuz": "1", "Content-Type": "application/json" };
  return app.request(`http://127.0.0.1:${PORT}${yol}`, { headers, method: govde === undefined ? "GET" : "POST", body: JSON.stringify(govde) });
}
const yeniden = (indis = "0", not = "Yeni açı") => iste(`/api/is/film/cekim/${indis}/yeniden`, { not });
const varyant = (g: unknown = { kanca: KANCA, ucretli_onay: true }, ad = AD) => iste(`/api/is/${ad}/varyant`, g);
const cekimDurumu = async () => (await iste("/api/is/film/cekim-yeniden")).json();
const varyantlar = async () => (await iste("/api/is/film/varyantlar")).json();
async function kod(r: Response, status: number, kod?: string) {
  expect(r.status).toBe(status);
  if (kod) expect(await r.json()).toMatchObject({ kod });
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "b4-t3-")));
  k = { depo: kok, isler: path.join(kok, "isler"), inceleme: path.join(kok, "inceleme"), kuyruk: path.join(kok, "kuyruk"), kesif: path.join(kok, "kesif"), islenen: path.join(kok, "islenen.jsonl") };
  kesitKanaliYaz(k.depo);
  fs.mkdirSync(k.isler);
  sira = new Sira();
  argv = [];
  ajanIstegi = undefined;
  ajanDuzenle = (t) => { t.cekimler[0]!.kt = 5; };
  kilitli = false;
  diskGb = 10;
  kontrolKodu = 0;
  sesKodu = 0;
  sesBekle = undefined;
  varyantSure = 4;
  varyantZaman = undefined;
  const butunluk = { get kilitli() { return kilitli; }, kilitNedeni: null, korumali: (_izin: unknown, kos: () => unknown) => kos() };
  const ajan: Ajan = {
    async calistir(i) {
      ajanIstegi = i;
      const taslak = JSON.parse(taslakOku(k, AD, "kurgu.json")!);
      ajanDuzenle(taslak);
      return { cikti: i.sema.parse({ kurgu: taslak, paket: { not: "kullanılmamalı" }, ozet: "", metin_degismeli: null, emin_olunmayan_kareler: [] }), oturum: "yeni" };
    },
  };
  const motor = new Motor(k, async (_komut, arg, sec) => {
    argv.push(arg);
    const [komut, ad = AD] = arg;
    switch (komut) {
      case "seslendir":
        for (const alt of ["ham.mp3", "ham.json", "ham.kelimeler.json", "gecici.wav"]) yaz(isYolu(`ses/anlatim/${alt}`, ad), alt);
        await sesBekle?.(sec.sinyal);
        return { kod: sesKodu, out: "", err: "" };
      case "sik": yaz(isYolu("ses/anlatim.wav", ad), "ses"); break;
      case "zaman": yaz(isYolu("zaman/anlatim.json", ad), JSON.stringify(varyantZaman ?? zamanlar(KANCA, varyantSure))); break;
      case "kur":
        yaz(isYolu(`cikti/${ad}.mp4`, ad), "yeni video");
        if (ad !== AD) yaz(isYolu("ara/miks.wav", ad), "miks");
        break;
      case "kontrol":
        yaz(isYolu("KONTROL.md", ad), kontrolKodu === 0 ? rapor : rapor.replace("EVET", "HAYIR"));
        return { kod: kontrolKodu, out: "", err: "" };
      case "paket": {
        const tarih = arg[2] === "--tarih" ? arg[3]! : "2026-11-27";
        const hedef = path.join(sec.env.MOTOR_INCELEME!, `${tarih}-${ad}`);
        yaz(path.join(hedef, `${ad}.mp4`), oku(`cikti/${ad}.mp4`, ad));
        return { kod: 0, out: hedef + "\n", err: "" };
      }
      default: throw new Error(`beklenmeyen komut: ${komut}`);
    }
    return { kod: 0, out: "", err: "" };
  }, {}, undefined, { kilitli: () => kilitli });
  const yayin = new OlayYayini();
  akis = new IsAkisi({ k, motor, sira, yayin, butunluk: butunluk as unknown as Butunluk, rezervasyon: new Rezervasyon(),
    ajan, kesifOku: () => null, diskBosGb: () => diskGb,
    sureOlcer: (yol) => yol.includes("-v-") ? varyantSure : 4, boyutOlcer: () => ({ w: 1920, h: 1080, sure: 30 }) });
  const degerler = ["a1".repeat(32), CEREZ];
  const oturum = new Oturum(() => degerler.shift()!);
  oturum.degistir("a1".repeat(32));
  app = sunucuyuKur({ k, is: akis, sira, yayin, butunluk, motor, oturum, port: PORT,
    kesif: { listele: () => [] } as unknown as KesifArayuzu, modeller: new AjanModelleri({ isler: k.isler, sira }),
    diskBosGb: () => diskGb, turler: {} });
});

afterEach(async () => {
  await sira.bosalt();
  fs.rmSync(kok, { recursive: true, force: true });
});

it("tek çekimi yeni ajan oturumuyla değiştirir, tabloyu dondurur ve paketler", async () => {
  const kayit = isKur();
  const once = tabloOku();
  await kod(await yeniden(), 202);
  await sira.bosalt();
  expect(ajanIstegi).toMatchObject({ asama: "kurgu_duzelt", oturum: null, girdi: {
    oyun: kayit.oyun, metin: expect.stringContaining(GOVDE), rapor: null, red: null, bakis: null,
    kaynaklar: { A: { olculen_sure: 30, boyut: { w: 1920, h: 1080 } } },
    yeniden: { sira: 0, not: "Yeni açı", cekim: once.cekimler[0] },
  } });
  once.cekimler[0].kt = 5;
  expect(tabloOku()).toEqual(once);
  expect(argv).toEqual([["kur", AD], ["kontrol", AD], ["paket", AD, "--tarih", "2025-01-02"]]);
  expect(isOku(k, AD)).toMatchObject({ asama: kayit.asama, durum: kayit.durum, adimlar: kayit.adimlar,
    kurgu_oturum: kayit.kurgu_oturum, cekimler_sha: sha(oku("cekimler.json")) });
  expect(oku("paket.json")).toBe('{"not":"önceki"}');
  expect(await cekimDurumu()).toEqual({ durum: "bitti", sira: 0, hata: null, eskiyecek_varyant: 0 });
  expect(fs.readFileSync(path.join(isOku(k, AD)!.paket!, "film.mp4"), "utf8")).toBe("yeni video");
});

it.each(["tablo kaydı", "iki taşıma arası", "paket kaydı", "tamamlandı", "bozuk yedek"])("%s kesintisinden sonra tek çekimi açılışta toparlar", async (asama) => {
  const kayit = isKur();
  const once = oku("cekimler.json");
  await kod(await varyant(), 202);
  await sira.bosalt();
  yaz(isYolu("cikti/film-v-1.mp4", "film-v-1"), "önceki sürümün varyant çıktısı");
  const goruntu = path.join(kok, "kesinti");
  const rename = fs.renameSync;
  const izle = vi.spyOn(fs, "renameSync").mockImplementation((kaynak, hedef) => {
    if (asama === "paket kaydı" && path.basename(String(kaynak)) === "niyet.json" && path.basename(String(hedef)) === "bitti.json") kopyala();
    rename(kaynak, hedef);
    if (((asama === "tablo kaydı" || asama === "bozuk yedek") && hedef === isYolu("is.json")) ||
        (asama === "iki taşıma arası" && kaynak === paketYolu() && path.basename(String(hedef)) === "eski") ||
        (asama === "tamamlandı" && path.basename(String(hedef)) === "bitti.json")) kopyala();
  });
  function kopyala() {
    if (fs.existsSync(goruntu)) return;
    fs.cpSync(k.isler, path.join(goruntu, "isler"), { recursive: true, verbatimSymlinks: true });
    fs.cpSync(k.inceleme, path.join(goruntu, "inceleme"), { recursive: true });
  }
  try {
    await kod(await yeniden(), 202);
    await sira.bosalt();
  } finally {
    izle.mockRestore();
  }
  expect(await cekimDurumu()).toEqual({ durum: "bitti", sira: 0, hata: null, eskiyecek_varyant: 0 });
  expect(await varyantlar()).toMatchObject({ ogeler: [{ durum: "eski", hata: "ana video değişti", medya: null }] });
  expect(fs.existsSync(path.join(paketYolu(), "kancalar"))).toBe(false);
  expect(fs.existsSync(isYolu("cikti", "film-v-1"))).toBe(false);
  expect(oku("ses/anlatim/ham.mp3", "film-v-1")).toBe("ham.mp3");
  // Eski dosya elle yerine gelse bile medya ucu onu yayımlamaz.
  const medya = "/api/is/film/varyant/v-1/medya/video";
  yaz(path.join(paketYolu(), "kancalar/v-1.mp4"), "eski varyant");
  await kod(await iste(medya), 404);

  for (const [ad, hedef] of [["isler", k.isler], ["inceleme", k.inceleme]] as const) {
    fs.rmSync(hedef, { recursive: true });
    fs.renameSync(path.join(goruntu, ad), hedef);
  }
  expect(isOku(k, AD)?.cekimler_sha).not.toBe(kayit.cekimler_sha);
  fs.copyFileSync(new URL("../../ayar.json", import.meta.url), path.join(k.depo, "ayar.json"));
  const kur = () => uygulamaKur({
    env: { ARAYUZ_TEST: "1", MOTOR_DEPO: k.depo, MOTOR_MUZIK: `${kok}/muzik` },
    ajan: { calistir: async () => { throw new Error("ajan çağrılmamalı"); } },
    calistirici: async () => { throw new Error("motor çağrılmamalı"); },
  });
  if (asama === "bozuk yedek") {
    const yedek = fs.readdirSync(isYolu("ara")).find((ad) => ad.startsWith("cekim-yedek-"))!;
    const tabloYedegi = isYolu(`ara/${yedek}/0`);
    const guncelTablo = oku("cekimler.json");
    fs.unlinkSync(tabloYedegi); // Dondurulmuş tablo ve kopyası salt okunur.
    yaz(tabloYedegi, "bozuk");
    const bozuk = kur();
    try {
      expect(bozuk.is.cekimYenidenDurumu(AD)).toMatchObject({ durum: "hata", hata: expect.stringContaining("yedeği bozuldu") });
      expect(() => bozuk.is.cekimYeniden(AD, 0, "Yeni açı")).toThrow("geri yükleme bekliyor");
      expect(oku("cekimler.json")).toBe(guncelTablo);
      expect(fs.existsSync(isYolu(`ara/${yedek}/niyet.json`))).toBe(true);
    } finally {
      await bozuk.kapat();
    }
    yaz(tabloYedegi, once);
  }
  const u = kur();
  try {
    const bitti = asama === "tamamlandı";
    expect(u.is.cekimYenidenDurumu(AD)).toEqual(bitti ? { durum: "bitti", sira: 0, hata: null, eskiyecek_varyant: 0 }
      : { durum: "hata", sira: 0, hata: "sunucu kapandı; önceki çekim geri yüklendi", eskiyecek_varyant: 1 });
    expect(u.is.varyantlarOku(AD).ogeler[0]?.durum).toBe(bitti ? "eski" : "bitti");
    expect(fs.existsSync(path.join(paketYolu(), "kancalar/v-1.mp4"))).toBe(!bitti);
    expect(fs.existsSync(isYolu("cikti", "film-v-1"))).toBe(!bitti);
    if (bitti) {
      expect(isOku(k, AD)?.cekimler_sha).toBe(sha(oku("cekimler.json")));
      expect(oku("cikti/film.mp4")).toBe("yeni video");
    } else {
      expect(isOku(k, AD)).toMatchObject({ cekimler_sha: kayit.cekimler_sha, paket: kayit.paket });
      expect(oku("cekimler.json")).toBe(once);
      expect(oku("cikti/film.mp4")).toBe("eski video");
      expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("eski paket videosu");
    }
    expect(fs.readdirSync(isYolu("ara")).filter((ad) => ad.startsWith("cekim-yedek-"))).toEqual([]);
    expect(fs.readdirSync(k.inceleme)).toEqual(["2025-01-02-film"]);
  } finally {
    await u.kapat();
  }
});

it("çekim tablosu aynı kalırsa bitmiş kanca varyantı yayında kalır", async () => {
  const kayit = isKur();
  await kod(await varyant(), 202);
  await sira.bosalt();
  ajanDuzenle = () => {};
  await kod(await yeniden(), 202);
  await sira.bosalt();
  expect(await cekimDurumu()).toEqual({ durum: "bitti", sira: 0, hata: null, eskiyecek_varyant: 1 });
  expect(isOku(k, AD)?.cekimler_sha).toBe(kayit.cekimler_sha);
  expect(await varyantlar()).toMatchObject({ ogeler: [{ durum: "bitti", hata: null }] });
  await kod(await iste("/api/is/film/varyant/v-1/medya/video"), 200);
});

it.each(["başka çekim", "sınır", "ayar", "kontrol"])("%s değişikliği ya da reddi eski çıktıları korur", async (tur) => {
  const kayit = isKur();
  const once = oku("cekimler.json");
  if (tur === "başka çekim") ajanDuzenle = (t) => { t.cekimler[1]!.kt = 8; };
  if (tur === "sınır") ajanDuzenle = (t) => { t.cekimler[0]!.son = 1.9; };
  if (tur === "ayar") ajanDuzenle = (t) => { t.ayar.konu = "OTHER"; };
  if (tur === "kontrol") kontrolKodu = 1;
  await kod(await yeniden(), 202);
  await sira.bosalt();
  expect(await cekimDurumu()).toMatchObject({ durum: "hata", sira: 0,
    hata: expect.stringContaining(tur === "kontrol" ? "kontrol" : "ajan yalnız çekim 0'yi değiştirmeli") });
  expect(argv).toEqual(tur === "kontrol" ? [["kur", AD], ["kontrol", AD]] : []);
  expect(oku("cekimler.json")).toBe(once);
  expect(oku("cikti/film.mp4")).toBe("eski video");
  expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("eski paket videosu");
  expect(isOku(k, AD)).toEqual(kayit);
});

it("çekim isteğinde bitiş, indis, not, kaynak, çakışma, kilit ve bütünlük kapıları çalışır", async () => {
  isKur({ asama: "uretim", paket: null });
  await kod(await yeniden(), 409, "is_bitmedi");
  isKur();
  await kod(await yeniden("2"), 400);
  await kod(await yeniden("1.2"), 400);
  await kod(await yeniden("0", "\u200b"), 400);
  await kod(await yeniden("0", "a".repeat(501)), 400);
  fs.unlinkSync(isYolu("kaynak/A.mp4"));
  await kod(await yeniden(), 409, "kaynak_yok");
  isKur();
  let birak!: () => void;
  const kosu = sira.ekle("varyant:film:v-1", () => new Promise<void>((coz) => { birak = coz; }));
  try {
    await kod(await yeniden(), 409, "kullanimda");
    await kod(await varyant(), 409, "kullanimda");
  } finally {
    birak();
    await kosu;
  }
  kilitli = true;
  await kod(await yeniden(), 423);
  await kod(await varyant(), 423);
  kilitli = false;
  fs.unlinkSync(isYolu("cekimler.json"));
  yaz(isYolu("cekimler.json"), "{}");
  await kod(await yeniden(), 422);
  expect(argv).toEqual([]);
});

it("açık ücretli onay ister, kancayı ve tam metnin kelime sınırını kontrol eder", async () => {
  isKur();
  for (const g of [{ kanca: KANCA }, { kanca: KANCA, ucretli_onay: "true" }, { kanca: KANCA, ucretli_onay: false }]) {
    await kod(await varyant(g), 422, "ucretli_onay_gerekli");
  }
  const sonuc = await varyant({ kanca: "A secret is here.", ucretli_onay: true });
  expect(sonuc.status).toBe(422);
  expect(await sonuc.json()).toMatchObject({ hata: expect.stringContaining("kanca kuralı") });
  const govde = "a ".repeat(206).trimEnd();
  const kayit = isOku(k, AD)!;
  isYaz(k, AD, { ...kayit, onayli_metin_sha: metniDondur(k, AD, `${ILK} ${govde}`, []) });
  expect((await varyantlar()).adaylar[0]).toMatchObject({ gecerli: false, neden: expect.stringContaining("kelime") });
  await kod(await varyant(), 422);
  expect(argv).toEqual([]);
});

it("disk 2 GB'tan azsa varyant isteğini 507 ile reddeder ve seslendirme başlamaz", async () => {
  isKur();
  diskGb = 1.9;
  const yanit = await varyant();
  await sira.bosalt();
  expect(yanit.status).toBe(507);
  expect(await yanit.json()).toEqual({ hata: "disk boş alanı 2 GB'tan az" });
  expect(argv).toEqual([]);
  expect((await varyantlar()).ogeler).toEqual([]);
});

it("kabulden sonra disk 2 GB'ın altına düşerse varyant seslendirilmeden hata alır", async () => {
  isKur();
  diskGb = 2;
  let birak!: () => void;
  void sira.ekle("baska", () => new Promise<void>((coz) => { birak = coz; }));
  try {
    await kod(await varyant(), 202);
    expect(sira.bekleyenler()).toEqual(["varyant:film:v-1"]);
    diskGb = 1.9;
  } finally {
    birak();
    await sira.bosalt();
  }
  expect(argv).toEqual([]);
  expect((await varyantlar()).ogeler).toMatchObject([{ kimlik: "v-1", durum: "hata", hata: "disk boş alanı 2 GB'tan az", medya: null }]);
});

it.each([ILK, `${ILK}${GOVDE}`])("ayrılabilir gövdesi olmayan onaylı metni reddeder (%s)", async (metin) => {
  const kayit = isKur();
  isYaz(k, AD, { ...kayit, onayli_metin_sha: metniDondur(k, AD, metin, []) });
  const hata = "onaylı metin tek cümle: varyant için gövde yok";
  expect((await varyantlar()).adaylar[0]).toMatchObject({ gecerli: false, neden: hata });
  const yanit = await varyant();
  expect(yanit.status).toBe(422);
  expect(await yanit.json()).toMatchObject({ hata });
  expect(argv).toEqual([]);
});

it.each([`${KANCA}\n`, `\r${KANCA}`, `${KANCA} Another sentence.`])("çok satırlı ve çok cümleli kancaları reddeder (%j)", async (kanca) => {
  isKur();
  yaz(isYolu("taslak/metin.json"), JSON.stringify({ kanca_varyantlari: [kanca] }));
  expect((await varyantlar()).adaylar[0]).toMatchObject({ gecerli: false, neden: "kanca tek cümle olmalı" });
  const yanit = await varyant({ kanca, ucretli_onay: true });
  expect(yanit.status).toBe(422);
  expect(await yanit.json()).toMatchObject({ hata: "kanca tek cümle olmalı" });
  expect(argv).toEqual([]);
});

it("bellekteki ve diskteki iş adlarını atlar, boş kimlik kalmayınca 409 döner", async () => {
  const kayit = isKur();
  let birak!: () => void;
  void sira.ekle("baska", () => new Promise<void>((coz) => { birak = coz; }));
  try {
    akis["girisYaz"]("film-v-1", kayit);
    expect(fs.existsSync(isYolu("is.json", "film-v-1"))).toBe(false);
    isYaz(k, "film-v-2", kayit);
    const yanit = await varyant();
    expect(yanit.status).toBe(202);
    expect(await yanit.json()).toMatchObject({ ogeler: [{ kimlik: "v-3" }] });
  } finally {
    birak();
    await sira.bosalt();
  }
  expect(argv.filter(([komut]) => komut === "seslendir")).toEqual([["seslendir", "film-v-3"]]);
  await kod(await varyant(), 409, "sinir");
});

it.each(["kaynaklar", "ara"])("%s bakımı varyant çıktılarını temizler ve ham sesi korur", async (anahtar) => {
  isKur();
  isKur({}, "film-v-2"); // Eski adlandırmayla üretilmiş bağımsız iş.
  for (const alt of ["ara/miks.wav", "cikti/film-v-1.mp4", "ses/anlatim/ham.mp3", "ses/anlatim/ham.json"]) {
    yaz(isYolu(alt, "film-v-1"), alt);
  }
  fs.symlinkSync("../film/kaynak", isYolu("kaynak", "film-v-1"));
  await kod(await iste("/api/bakim/temizle", { anahtarlar: [anahtar], isler: [AD] }), 202);
  await sira.bosalt();
  expect(fs.existsSync(isYolu("ara", "film-v-1"))).toBe(false);
  expect(fs.existsSync(isYolu("cikti", "film-v-1"))).toBe(false);
  expect(oku("ses/anlatim/ham.mp3", "film-v-1")).toBe("ses/anlatim/ham.mp3");
  expect(oku("ses/anlatim/ham.json", "film-v-1")).toBe("ses/anlatim/ham.json");
  expect(oku("cikti/film-v-2.mp4", "film-v-2")).toBe("eski video");
  expect(fs.readlinkSync(isYolu("kaynak", "film-v-1"))).toBe("../film/kaynak");
  expect((await varyantlar()).kaynaklar_var).toBe(anahtar !== "kaynaklar");
});

it("taslak adaylarını ve tam metin karakter ücretini gösterir, ücretli sesi bir kez çalıştırır ve yalnız varyant videosunu ekler", async () => {
  const kayit = isKur();
  const once = oku("cekimler.json");
  expect(await varyantlar()).toEqual({
    adaylar: [{ sira: 0, kanca: KANCA, gecerli: true, neden: null, karakter: `${KANCA} ${GOVDE}`.length },
      { sira: 1, kanca: "There is a secret.", gecerli: false, neden: expect.any(String), karakter: `There is a secret. ${GOVDE}`.length }],
    ogeler: [], ucret: { saglayici: "cartesia", karakter: `${KANCA} ${GOVDE}`.length, govde_karakter: GOVDE.length }, kaynaklar_var: true,
  });
  const yanit = await varyant();
  expect(yanit.status).toBe(202);
  expect(await yanit.json()).toMatchObject({ ogeler: [{ kimlik: "v-1", kanca: KANCA }] });
  await sira.bosalt();
  expect(argv).toEqual(["seslendir", "sik", "zaman", "kur", "kontrol"].map((komut) => [komut, "film-v-1"]));
  const tablo = tabloOku("film-v-1");
  const { isaret, ...ikinci } = TABLO.cekimler[1]!;
  expect(tablo).toMatchObject({ ayar: { cikti: "cikti/film-v-1.mp4" }, cekimler: [TABLO.cekimler[0], ikinci] });
  expect(tablo.cekimler[1].isaret[0]).toMatchObject({ sx: isaret![0]!.sx, sy: isaret![0]!.sy, r: isaret![0]!.r });
  expect(tablo.cekimler[1].isaret[0].bas).toBeCloseTo(isaret![0]!.bas);
  expect(oku("metin.txt", "film-v-1").trim()).toBe(`${KANCA} ${GOVDE}`);
  expect(fs.readlinkSync(isYolu("kaynak", "film-v-1"))).toBe("../film/kaynak");
  varyantArtiklariniDogrula();
  expect(oku("cekimler.json")).toBe(once);
  expect(oku("cikti/film.mp4")).toBe("eski video");
  expect(isOku(k, AD)).toEqual(kayit);
  expect(fs.readFileSync(path.join(paketYolu(), "film.mp4"), "utf8")).toBe("eski paket videosu");
  const medya = "/api/is/film/varyant/v-1/medya/video";
  expect(await varyantlar()).toMatchObject({ ogeler: [{ durum: "bitti", sure_sn: 4, hata: null, medya, kontrol: { gecti: true, dusen: 0, uyari: 1 } }] });
  expect(await (await iste(medya)).text()).toBe("yeni video");
  const video = path.join(paketYolu(), "kancalar/v-1.mp4");
  fs.unlinkSync(video);
  const asil = path.join(paketYolu(), "film.mp4");
  fs.linkSync(asil, video);
  await kod(await iste(medya), 422);
  fs.unlinkSync(video);
  fs.symlinkSync("../film.mp4", video);
  await kod(await iste(medya), 422);
  expect((await (await iste("/api/durum")).json()).isler.map((i: { ad: string }) => i.ad)).toEqual([AD]);
  expect(ajanIstegi).toBeUndefined();
});

it("POST ücret bilgisini kullanıcının seçtiği kanca ve onaylı gövdeye göre döndürür", async () => {
  isKur();
  const kanca = "Uncover the hidden place 🏮 in GTA 6.";
  yaz(isYolu("taslak/metin.json"), JSON.stringify({ kanca_varyantlari: [KANCA, ` ${kanca} `] }));
  const karakter = Array.from(`${kanca} ${GOVDE}`).length;
  const yanit = await varyant({ kanca: ` ${kanca} `, ucretli_onay: true });
  expect(yanit.status).toBe(202);
  expect(await yanit.json()).toMatchObject({ ucret: { saglayici: "cartesia", karakter, govde_karakter: GOVDE.length } });
  expect(await varyantlar()).toMatchObject({
    adaylar: [{ karakter: `${KANCA} ${GOVDE}`.length }, { karakter }],
    ucret: { saglayici: "cartesia", karakter: `${KANCA} ${GOVDE}`.length, govde_karakter: GOVDE.length },
  });
  await sira.bosalt();
  expect(oku("metin.txt", "film-v-1").trim()).toBe(`${kanca} ${GOVDE}`);
});

it("aday yokken de Cartesia ücret nesnesini ve gövde uzunluğunu döndürür", async () => {
  isKur();
  fs.unlinkSync(isYolu("taslak/metin.json"));
  expect(await varyantlar()).toMatchObject({
    adaylar: [], ucret: { saglayici: "cartesia", karakter: `${ILK} ${GOVDE}`.length, govde_karakter: GOVDE.length },
  });
});

it.each(["cekim-yeniden", "varyant"] as const)("sıradaki %s koşusunu iş kaydına dokunmadan iptal eder", async (tur) => {
  const kayit = isKur();
  let birak!: () => void;
  void sira.ekle("baska", () => new Promise<void>((coz) => { birak = coz; }));
  try {
    await kod(await (tur === "varyant" ? varyant() : yeniden()), 202);
    expect(sira.bekleyenler()).toEqual([tur === "varyant" ? "varyant:film:v-1" : "cekim-yeniden:film"]);
    await kod(await iste("/api/is/film/durdur", {}), 200);
    expect(sira.bekleyenler()).toEqual([]);
    expect((await varyantlar()).ogeler).toEqual([]);
  } finally {
    birak();
    await sira.bosalt();
  }
  expect(isOku(k, AD)).toEqual(kayit);
  expect(argv).toEqual([]);
  expect(ajanIstegi).toBeUndefined();
});

it("ücretli seslendirmeye başlayan varyantı durdurmaz ve yanıtta bildirir", async () => {
  const kayit = isKur();
  let birak!: () => void;
  let sesSinyali: AbortSignal | undefined;
  const bekleme = new Promise<void>((coz) => { birak = coz; });
  sesBekle = (sinyal) => {
    sesSinyali = sinyal;
    return bekleme;
  };
  try {
    await kod(await varyant(), 202);
    expect(argv).toEqual([["seslendir", "film-v-1"]]);
    const yanit = await iste("/api/is/film/durdur", {});
    expect(yanit.status).toBe(409);
    expect(await yanit.json()).toMatchObject({ kod: "varyant_calisiyor", hata: expect.stringContaining("ücret") });
    expect(sesSinyali?.aborted).toBe(false);
  } finally {
    birak();
    await sira.bosalt();
  }
  expect((await varyantlar()).ogeler[0].durum).toBe("bitti");
  expect(isOku(k, AD)).toEqual(kayit);
});

it("ana işin kelime zamanları geçersizse ücretli adıma başlamaz", async () => {
  isKur();
  yaz(isYolu("zaman/anlatim.json"), "{}");
  await kod(await varyant(), 422);
  await sira.bosalt();
  expect(argv).toEqual([]);
  expect((await varyantlar()).ogeler).toEqual([]);
});

it("varyant süreyi, çekim içi katmanı ve video saatiyle yazılan ayarı yeniden eşler", async () => {
  isKur();
  varyantSure = 4.2;
  const uzat = (t: number) => t <= 1.6 ? t : 1.6 + (t - 1.6) * 13 / 12;
  varyantZaman = { duration: 4.2, words: zamanlar(KANCA).words.map((k) => ({
    ...k, start: uzat(k.start), end: uzat(k.end),
  })) };
  await kod(await varyant(), 202);
  await sira.bosalt();
  const v = tabloOku("film-v-1");
  expect(v.cekimler[1].bas).toBeCloseTo(uzat(2));
  expect(v.cekimler[1].kt).toBe(2);
  expect(v.cekimler[1].isaret[0].bas).toBeCloseTo(uzat(2.4) - uzat(2));
  expect(v.ayar.sayac[0].t).toBeCloseTo(1);
  expect(v.ayar.flas[0].t).toBeCloseTo(uzat(2));
  expect(JSON.parse(oku("ara/varyantlar.json")).ogeler[0].cekimler_sha).toBe(sha(oku("cekimler.json", "film-v-1")));
});

it("kontrol düşen varyant raporu saklar ve paket videosu oluşturmaz", async () => {
  isKur();
  kontrolKodu = 1;
  await kod(await varyant(), 202);
  await sira.bosalt();
  expect(await varyantlar()).toMatchObject({ ogeler: [{ durum: "hata", medya: null, kontrol: { gecti: false, dusen: 1, uyari: 1 } }] });
  expect(fs.existsSync(path.join(paketYolu(), "kancalar", "v-1.mp4"))).toBe(false);
  expect(oku("KONTROL.md", "film-v-1")).toContain("HAYIR");
  varyantArtiklariniDogrula();
});

function varyantArtiklariniDogrula() {
  for (const alt of ["ara", "cikti", "ses/anlatim/gecici.wav"]) expect(fs.existsSync(isYolu(alt, "film-v-1"))).toBe(false);
  for (const alt of ["ham.mp3", "ham.json", "ham.kelimeler.json"]) expect(oku(`ses/anlatim/${alt}`, "film-v-1")).toBe(alt);
}

it("varyantın zamanlama kuralı düşerse render alınmaz", async () => {
  isKur();
  varyantSure = 10;
  await kod(await varyant(), 202);
  await sira.bosalt();
  expect(argv.map(([komut]) => komut)).toEqual(["seslendir", "sik", "zaman"]);
  expect(await varyantlar()).toMatchObject({ ogeler: [{ durum: "hata", hata: expect.stringContaining("4,0 sn") }] });
});

it("seslendirme hatasını yeniden denemez ve dördüncü isteği reddeder", async () => {
  isKur();
  sesKodu = 1;
  for (let i = 1; i <= 3; i++) {
    await kod(await varyant(), 202);
    await sira.bosalt();
  }
  expect(argv).toEqual([["seslendir", "film-v-1"], ["seslendir", "film-v-2"], ["seslendir", "film-v-3"]]);
  expect((await varyantlar()).ogeler).toEqual([1, 2, 3].map((i) => expect.objectContaining({
    kimlik: `v-${i}`, durum: "hata", hata: expect.stringContaining("seslendir"), medya: null,
  })));
  await kod(await varyant(), 409, "sinir");
});

it("kanca oranını ve eşleşen gövde sözcükleri arasındaki doğrusal eşlemeyi kullanır", () => {
  const kelimeler = (satirlar: [string, number, number][], duration: number) => ({
    duration, words: satirlar.map(([word, start, end]) => ({ word, start, end })),
  });
  const once = kelimeler([["Old.", 0, 1], ["FIRST", 1.2, 1.6], ["ekstra", 2, 2.1], ["Last!", 3, 3.5]], 4);
  const sonra = kelimeler([["New", 0, 0.8], ["hook!", 0.8, 2], ["first,", 2.4, 2.8], ["last", 4, 4.5]], 5);
  const esle = zamanEsle(once, sonra, "Old.", "New hook!", "First Last!");
  for (const [t, sonuc] of [[0, 0], [0.5, 1], [1, 2], [1.2, 2.4], [2.3, 3.4], [3.5, 4.5], [4, 5]] as const) {
    expect(Math.abs(esle(t) - sonuc)).toBeLessThanOrEqual(0.01);
  }
});
