import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { AjanModelleri } from "../src/ajan-modelleri.js";
import { Motor } from "../src/motor.js";
import { Oturum } from "../src/oturum.js";
import { OlayYayini, Sira } from "../src/sira.js";
import { sunucuyuKur, type IsArayuzu, type KesifArayuzu } from "../src/sunucu.js";
import { IsKaydiSemasi, type IsKaydi } from "../src/tipler.js";
import { izinKoku, type Kokler } from "../src/yollar.js";

const ORNEK = new URL("../ornekler/v3/is.json", import.meta.url);
const ORNEK_KAYIT = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(ORNEK, "utf8")).kayit);
const PORT = 4318;
const TOKEN = "a1".repeat(32);
const CEREZ = "b2".repeat(32);
const TARIH = "2026-11-27";
let kok: string;
let k: Kokler;
let sira: Sira;
let kilitli: boolean;
let app: ReturnType<typeof sunucuyuKur>;
let kayitlar: Map<string, IsKaydi>;

function kur() {
  const degerler = [TOKEN, CEREZ];
  const oturum = new Oturum(() => degerler.shift()!);
  oturum.degistir(TOKEN);
  app = sunucuyuKur({
    k, sira, oturum, port: PORT,
    is: { listele: () => [...kayitlar.keys()], oku: (ad: string) => kayitlar.get(ad) ?? null } as IsArayuzu,
    kesif: { listele: () => [], oku: () => null } as unknown as KesifArayuzu,
    modeller: new AjanModelleri({ isler: k.isler, sira }),
    motor: new Motor(k, async () => { throw new Error("motor çağrılmamalı"); }, {}),
    yayin: new OlayYayini(), turler: {}, diskBosGb: () => 10,
    butunluk: { get kilitli() { return kilitli; }, kilitNedeni: null },
  });
}

function istek(url: string, veri?: unknown) {
  const headers = { Host: `127.0.0.1:${PORT}`, Cookie: `arayuz_oturum=${CEREZ}`, "X-Arayuz": "1", "Content-Type": "application/json" };
  return app.request(`http://127.0.0.1:${PORT}${url}`, { headers, method: veri === undefined ? "GET" : "POST", body: JSON.stringify(veri) });
}

async function json(url: string, veri?: unknown) {
  const r = await istek(url, veri);
  expect(r.status).toBe(200);
  return r.json();
}

function yaz(yol: string, icerik: string) {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, icerik);
}

function bitmis(ad: string, ek: Partial<IsKaydi> = {}) {
  const paket = path.join(k.inceleme, `${TARIH}-${ad}`);
  fs.mkdirSync(paket, { recursive: true });
  kayitlar.set(ad, { ...ORNEK_KAYIT, paket, kare_uyarilari: [], ...ek });
  return paket;
}

function ertelenmis() {
  let coz!: () => void;
  const soz = new Promise<void>((c) => { coz = c; });
  return { soz, coz };
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "b4-t1-")));
  k = { depo: kok, isler: path.join(kok, "isler"), inceleme: path.join(kok, "inceleme"), kuyruk: path.join(kok, "kuyruk"), kesif: path.join(kok, "kesif"), islenen: path.join(kok, "islenen.jsonl") };
  kesitKanaliYaz(k.depo);
  fs.mkdirSync(k.isler);
  sira = new Sira();
  kayitlar = new Map();
  kilitli = false;
  kur();
});
afterEach(() => fs.rmSync(kok, { recursive: true, force: true }));

describe("yayın paketi", () => {
  it("paketi olan bitmiş işi gerektirir", async () => {
    bitmis("suruyor", { asama: "uretim" });
    bitmis("paketsiz", { paket: null });
    for (const ad of ["suruyor", "paketsiz"]) {
      const r = await istek(`/api/is/${ad}/yayin`);
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ kod: "is_bitmedi" });
    }
    expect((await istek("/api/is/yok/yayin")).status).toBe(404);
    const oneri = await istek("/api/is/suruyor/yayin/oner", {});
    expect(oneri.status).toBe(409);
    expect(await oneri.json()).toMatchObject({ kod: "is_bitmedi" });
  });

  it("paketin metnini, işin hashtaglerini ve en güncel izin durumlarını döndürür", async () => {
    const p = bitmis("hazir");
    const alt = "1\n00:00:00,100 --> 00:00:00,800\nHELLO\n";
    yaz(path.join(p, "YAYIN.md"), "# YAYIN\n\n## Başlık önerileri\n\n1. Bir\n2. İki\n3. Üç\n\n## Açıklama taslağı\n\n```\nPaket açıklaması\n```\n\n## Sabit yorum önerisi\n\n```\nYorum\n```\n");
    yaz(path.join(p, "hazir.srt"), alt);
    yaz(path.join(p, "kapak", "kapak.json"), JSON.stringify({ adaylar: [{ sira: 1, zaman: 2, netlik: 183.2, dosya: "kapak-1.jpg" }] }));
    yaz(path.join(k.isler, "hazir", "paket.json"), JSON.stringify({ basliklar: ["işteki başlık"], hashtag: ["#RDR2"] }));
    const kaynaklar = ["A", "B", "C", "D", "E", "F", "G"].map((kanal) => ({ kanal, url: `https://example.invalid/${kanal}` }));
    yaz(path.join(k.isler, "hazir", "kaynaklar.json"), JSON.stringify(Object.fromEntries(kaynaklar.map((x) => [x.kanal, x]))));
    const cevaplar = ["bekleniyor", "EVET", "hayır", "izin", "ret", "hayir"];
    yaz(path.join(izinKoku(k), "izinler.jsonl"), [
      JSON.stringify({ url: kaynaklar[1]!.url, istek_tarihi: "eski", cevap: "ret" }),
      ...cevaplar.map((cevap, i) => JSON.stringify({ url: kaynaklar[i + 1]!.url, istek_tarihi: TARIH, cevap })),
    ].join("\n"));
    expect(await json("/api/is/hazir/yayin")).toEqual({
      basliklar: ["Bir", "İki", "Üç"], aciklama: "Paket açıklaması", sabit_yorum: "Yorum", hashtag: ["#RDR2"], altyazi_srt: alt,
      kapak_adaylari: [{ zaman: 2, medya: "/api/is/hazir/medya/kapak-1", netlik: 183.2 }],
      varyasyonlar: { basliklar: ["Bir", "İki", "Üç"], aciklamalar: ["Paket açıklaması"], hashtag: [{ etiket: "#RDR2", neden: "", kaynak: "konu" }] },
      secim: { baslik: "Bir", aciklama: "Paket açıklaması", hashtag: ["#RDR2"], kapak: 1 },
      izinler: kaynaklar.map((x, i) => ({ ...x, durum: ["istenmedi", "istendi", "izin", "ret", "izin", "ret", "ret"][i], istek_tarihi: i ? TARIH : null, cevap: cevaplar[i - 1] ?? null })),
    });
    yaz(path.join(p, "hazir.srt"), "X".repeat(256 * 1024));
    expect((await json("/api/is/hazir/yayin")).altyazi_srt).toHaveLength(256 * 1024);
    fs.appendFileSync(path.join(p, "hazir.srt"), "X");
    expect((await json("/api/is/hazir/yayin")).altyazi_srt).toBeNull();
  });

  it("seçimi bellekte birleştirir, sonra YAYIN.md ve iş seçimini günceller", async () => {
    const p = bitmis("hazir");
    const dizin = path.join(k.isler, "hazir");
    const yayinMd = path.join(p, "YAYIN.md");
    yaz(yayinMd, [
      "# YAYIN", "", "## Başlık önerileri", "", "1. Bir", "2. İki", "3. Üç", "",
      "## Açıklama taslağı", "", "```", "Paket açıklaması", "", "Clips:",
      "- A: https://example.invalid/a", "", "Not affiliated with Yayıncı. Gameplay clips belong to their creators and are used in short excerpts with credit.",
      "", "#Eski", "```", "", "## Sabit yorum önerisi", "", "```", "Yorum", "```", "", "## Notlar", "", "- Not", "",
    ].join("\n"));
    yaz(path.join(dizin, "paket.json"), JSON.stringify({ basliklar: ["Bir", "İki", "Üç"], aciklama: "Asıl açıklama", sabit_yorum: "Yorum", hashtag: ["#Eski", "#GTA_6", "#" + "x".repeat(40)] }));
    const sec = "/api/is/hazir/yayin/secim";
    for (const hatali of [
      { baslik: "x".repeat(101) }, { baslik: "baş\nlık" }, { aciklama: "x".repeat(5001) }, { aciklama: "```" },
      { hashtag: ["#Alt_Çizgi"] }, { hashtag: ["#" + "x".repeat(40)] },
      { hashtag: Array(16).fill("#a") }, { kapak: 0 }, { kapak: 7 }, { kapak: 1.5 },
    ]) expect((await istek(sec, hatali)).status).toBe(400);
    const blok = ertelenmis();
    const kosu = sira.ekle("is:bir-baska-is", () => blok.soz);
    try {
      expect(await json(sec, { baslik: "İki", kapak: 2 })).toMatchObject({ baslik: "İki", aciklama: "Asıl açıklama", kapak: 2, hashtag: ["#Eski"] });
      expect(await json(sec, { aciklama: "Yeni\n## Ayrıntı", hashtag: ["#Türkçe42"] })).toEqual({
        baslik: "İki", aciklama: "Yeni\n## Ayrıntı", hashtag: ["#Türkçe42"], kapak: 2,
      });
      expect((await json("/api/is/hazir/yayin")).secim).toMatchObject({ baslik: "İki", kapak: 2, hashtag: ["#Türkçe42"] });
      expect(fs.existsSync(path.join(dizin, "yayin-secim.json"))).toBe(false);
      expect(fs.readFileSync(yayinMd, "utf8")).toContain("1. Bir");
    } finally {
      blok.coz();
      await kosu;
      await sira.bosalt();
    }
    expect(JSON.parse(fs.readFileSync(path.join(dizin, "yayin-secim.json"), "utf8"))).toMatchObject({ kapak: 2 });
    const yayin = await json("/api/is/hazir/yayin");
    expect(yayin.basliklar).toEqual(["İki", "Bir", "Üç"]);
    expect(yayin.varyasyonlar.basliklar).toEqual(["Bir", "İki", "Üç"]);
    expect(yayin.varyasyonlar.aciklamalar).toEqual(["Asıl açıklama"]);
    expect(yayin.aciklama).toContain("Yeni\n## Ayrıntı\n\nClips:");
    expect(yayin.aciklama).toContain("#Türkçe42");
    expect(yayin.aciklama).not.toContain("#Eski");
    expect(yayin.sabit_yorum).toBe("Yorum");
    expect(fs.readFileSync(yayinMd, "utf8")).toContain("## Notlar\n\n- Not");
  });

  it("paket.json olmayan eski pakette YAYIN.md sonundaki geçerli etiketleri korur", async () => {
    const paket = bitmis("hazir");
    fs.mkdirSync(path.join(k.isler, "hazir"));
    const md = path.join(paket, "YAYIN.md");
    yaz(md, ["## Başlık önerileri", "", "1. Bir", "2. İki", "3. Üç", "",
      "## Açıklama taslağı", "", "```", "Açıklama", "", "Clips:", "- Kanal (@kanal): https://example.invalid/a", "",
      "Not affiliated with Yayıncı. Gameplay clips belong to their creators and are used in short excerpts with credit.",
      "", "#Kalsın #GTA_6", "```", "", "## Sabit yorum önerisi", "", "```", "Yorum", "```", ""].join("\n"));
    const secim = await json("/api/is/hazir/yayin/secim", { baslik: "İki" });
    expect(secim).toMatchObject({ aciklama: "Açıklama", hashtag: ["#Kalsın"] });
    const metin = fs.readFileSync(md, "utf8");
    expect(metin).toContain("\n\n#Kalsın\n");
    expect(metin).not.toContain("#GTA_6");
  });

  it("eksik YAYIN.md'yi motor biçiminde klip, yayıncı ve ses künyeleriyle kurar", async () => {
    const muzik = "m-abcdefghij", sfx = "m-klmnopqrst";
    const tablo = JSON.stringify({ kaynaklar: {}, cekimler: [], sfx: [{ dosya: `ses/sfx/${sfx}.wav` }, { dosya: `ses/sfx/${sfx}.wav` }] });
    const paket = bitmis("hazir", { muzik_secim: { kimlik: muzik }, sfx_secim: { kimlik: sfx },
      cekimler_sha: createHash("sha256").update(tablo).digest("hex") });
    const dizin = path.join(k.isler, "hazir");
    yaz(path.join(dizin, "paket.json"), JSON.stringify({ basliklar: ["Bir", "İki", "Üç"], aciklama: "Açıklama", sabit_yorum: "Yorum", hashtag: ["#Oyun"] }));
    yaz(path.join(dizin, "kaynaklar.json"), JSON.stringify({
      A: { kanal: "Birinci", etiket: "@birinci", url: "https://example.invalid/a" },
      B: { kanal: "İkinci", etiket: "@ikinci", url: "https://example.invalid/b" },
    }));
    const lisans = { tur: "CC BY", kaynak: "https://example.invalid/lisans" };
    yaz(path.join(dizin, "ses", "muzik.wav"), "ses");
    yaz(path.join(dizin, "ses", "muzik.json"), JSON.stringify({ kimlik: muzik, ad: "Parça", sanatci: "Ada", lisans,
      gecici: false, boyut: 3, sha256: createHash("sha256").update("ses").digest("hex") }));
    yaz(path.join(dizin, "ses", "sfx", `${sfx}.wav`), "ses");
    yaz(path.join(dizin, "ses", "sfx", `${sfx}.json`), JSON.stringify({ kimlik: sfx, ad: "Efekt", sanatci: "Ece", lisans }));
    yaz(path.join(dizin, "cekimler.json"), tablo);

    await json("/api/is/hazir/yayin/secim", { aciklama: "Yeni açıklama" });
    const md = fs.readFileSync(path.join(paket, "YAYIN.md"), "utf8");
    expect(md).toContain("- **Müzik:** Parça — Ada (lisans: CC BY, kaynak: https://example.invalid/lisans)");
    expect(md.match(/^- \*\*SFX:\*\* Efekt — Ece \(lisans: CC BY, kaynak: https:\/\/example\.invalid\/lisans\)$/gm)).toHaveLength(1);
    const kunye = ["Yeni açıklama", "", "Clips:", "- Birinci (@birinci): https://example.invalid/a", "- İkinci (@ikinci): https://example.invalid/b", "",
      `Not affiliated with ${ORNEK_KAYIT.oyun.yayinci}. Gameplay clips belong to their creators and are used in short excerpts with credit.`].join("\n");
    expect(md).toContain(kunye + "\n\n#Oyun\n");
    expect((await json("/api/is/hazir/yayin")).aciklama).toContain(kunye);
  });

  it.each([false, true])("künye kurulamadığında seçim 409 döner (sıra dolu: %s)", async (mesgul) => {
    const paket = bitmis("hazir");
    const dizin = path.join(k.isler, "hazir");
    yaz(path.join(dizin, "paket.json"), JSON.stringify({ basliklar: ["Bir", "İki", "Üç"], aciklama: "Açıklama", sabit_yorum: "Yorum" }));
    const blok = ertelenmis();
    const kosu = mesgul ? sira.ekle("is:baska", () => blok.soz) : undefined;
    try {
      const r = await istek("/api/is/hazir/yayin/secim", { baslik: "İki" });
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ kod: "kunye_yok" });
      expect(fs.existsSync(path.join(paket, "YAYIN.md"))).toBe(false);
      expect(fs.existsSync(path.join(dizin, "yayin-secim.json"))).toBe(false);
    } finally {
      blok.coz();
      await kosu;
      await sira.bosalt();
    }
  });

  it("kurcalanmış bitmiş işte yayın seçimini reddeder", async () => {
    const paket = bitmis("hazir", { kurcalandi: true });
    yaz(path.join(k.isler, "hazir", "paket.json"), JSON.stringify({ basliklar: ["Bir", "İki", "Üç"], sabit_yorum: "Yorum" }));
    const r = await istek("/api/is/hazir/yayin/secim", { baslik: "İki" });
    expect(r.status).toBe(409);
    expect(fs.existsSync(path.join(paket, "YAYIN.md"))).toBe(false);
  });

  it("işin doğrulanabilir çekim tablosu yoksa olası varsayılan SFX künyesini atlamaz", async () => {
    const paket = bitmis("hazir");
    const dizin = path.join(k.isler, "hazir");
    yaz(path.join(dizin, "paket.json"), JSON.stringify({ basliklar: ["Bir", "İki", "Üç"], sabit_yorum: "Yorum" }));
    yaz(path.join(dizin, "kaynaklar.json"), JSON.stringify({ A: { kanal: "Kanal", etiket: "@kanal", url: "https://example.invalid/a" } }));
    const r = await istek("/api/is/hazir/yayin/secim", { baslik: "İki" });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ kod: "kunye_yok" });
    expect(fs.existsSync(path.join(paket, "YAYIN.md"))).toBe(false);
  });

  it("işte ve arşivde JPEG sunar, dosya ve ara dizin bağlarını reddeder", async () => {
    const paket = bitmis("hazir");
    const arsiv = path.join(k.inceleme, `${TARIH}-arsiv`);
    yaz(path.join(arsiv, "arsiv.mp4"), "video");
    for (const [p, url] of [[paket, "/api/is/hazir/medya"], [arsiv, `/api/paket/${TARIH}-arsiv/medya`]] as const) {
      const kapak = path.join(p, "kapak");
      const dis = path.join(kok, "dis.jpg");
      yaz(dis, "özel");
      yaz(path.join(kapak, "kapak-1.jpg"), "jpeg");
      yaz(path.join(kapak, "kapak-6.jpg"), "son jpeg");
      for (const [anahtar, metin] of [["kapak", "jpeg"], ["kapak-1", "jpeg"], ["kapak-6", "son jpeg"]]) {
        const r = await istek(`${url}/${anahtar}`);
        expect(r.status).toBe(200);
        expect(r.headers.get("content-type")).toBe("image/jpeg");
        expect(await r.text()).toBe(metin);
      }
      expect((await istek(`${url}/kapak-7`)).status).toBe(404);
      fs.symlinkSync(dis, path.join(kapak, "kapak-2.jpg"));
      fs.linkSync(dis, path.join(kapak, "kapak-3.jpg"));
      expect((await istek(`${url}/kapak-2`)).status).toBe(422);
      expect((await istek(`${url}/kapak-3`)).status).toBe(422);
      fs.renameSync(kapak, `${kapak}-asil`);
      fs.symlinkSync(`${kapak}-asil`, kapak);
      expect((await istek(`${url}/kapak`)).status).toBe(422);
    }
  });
});

describe("yapılacaklar", () => {
  const url = "/api/todolar";
  const yol = () => path.join(k.isler, ".arayuz-todo.json");

  it("ekler, taşır, günceller, siler ve yeni sunucudan aynı listeyi okur", async () => {
    expect(await json(url)).toEqual({ ogeler: [], oneriler: [] });
    const { ogeler: [a] } = await json(url, { metin: "Bir" });
    const { ogeler: [, b] } = await json(url, { metin: "İki", is: "ornek-is" });
    expect(a).toMatchObject({ metin: "Bir", bitti: false, is: null, sira: 0 });
    expect(a.kimlik).toMatch(/^t-[a-z0-9]{10}$/);
    expect(Number.isFinite(Date.parse(a.olusturma))).toBe(true);
    expect(a.guncelleme).toBe(a.olusturma);
    expect((await json(`${url}/${b.kimlik}`, { sira: 0, metin: "Yeni", bitti: true })).ogeler).toMatchObject([
      { kimlik: b.kimlik, sira: 0, metin: "Yeni", bitti: true, is: "ornek-is" }, { kimlik: a.kimlik, sira: 1 },
    ]);
    const kalan = await json(`${url}/${b.kimlik}/sil`, {});
    expect(kalan.ogeler).toEqual([a]);
    kur();
    expect(await json(url)).toEqual(kalan);
    expect((await istek(`${url}/${b.kimlik}`, { bitti: true })).status).toBe(404);
    expect((await istek(`${url}/${b.kimlik}/sil`, {})).status).toBe(404);
  });

  it("geçersiz girdiyi reddeder ve 500 öğeden fazlasına izin vermez", async () => {
    const zaman = new Date(0).toISOString();
    yaz(yol(), JSON.stringify(Array.from({ length: 500 }, (_, sira) => ({
      kimlik: `t-${String(sira).padStart(10, "0")}`, sira, metin: "Yap", bitti: false, is: null, olusturma: zaman, guncelleme: zaman,
    }))));
    kur();
    for (const g of [{ metin: "" }, { metin: "a".repeat(501) }, { metin: "gi\u200bzli" }, { metin: "var", is: "../yok" }]) {
      expect((await istek(url, g)).status).toBe(400);
    }
    const r = await istek(url, { metin: "Bir tane daha" });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ kod: "sinir" });
    expect((await json(url)).ogeler).toHaveLength(500);
  });

  it("beş öneri türünü güncel kayıtlardan türetir ve tür/iş çiftini tekrarlamaz", async () => {
    const p = bitmis("hazir", { kare_uyarilari: [{ zaman: 0.4, neden: "Kesik" }] });
    kayitlar.set("metin", { ...ORNEK_KAYIT, asama: "metin_onayi", durum: "bekliyor", paket: null, kare_uyarilari: [] });
    yaz(path.join(p, "paket-bilgi.json"), JSON.stringify({ muzik_gecici: true }));
    yaz(path.join(p, "KONTROL.md"), "# KONTROL — hazir.mp4\n\n| Madde | Sonuç | Ayrıntı |\n|---|---|---|\n| Süre | UYARI | Uzun |\n");
    const kaynaklar = { a: { kanal: "A", url: "https://example.invalid/a" }, b: { kanal: "B", url: "https://example.invalid/b" } };
    yaz(path.join(k.isler, "hazir", "kaynaklar.json"), JSON.stringify(kaynaklar));
    const beklenen = [["metin_onayi", "metin"], ["gecici_muzik", "hazir"], ["izin_istenmedi", "hazir"], ["kontrol_uyari", "hazir"], ["kare_uyarisi", "hazir"]];
    const ilk = (await json(url)).oneriler.map((x: { tur: string; is: string }) => [x.tur, x.is]);
    expect(ilk).toHaveLength(5);
    expect(ilk).toEqual(expect.arrayContaining(beklenen));
    yaz(path.join(izinKoku(k), "izinler.jsonl"), Object.values(kaynaklar).map(({ url }) => JSON.stringify({ url, istek_tarihi: TARIH })).join("\n"));
    expect((await json(url)).oneriler).toHaveLength(4);
    for (let i = 0; i < 51; i++) kayitlar.set(`metin-${i}`, kayitlar.get("metin")!);
    expect((await json(url)).oneriler).toHaveLength(50);
  });

  it("kilitli POST 423 verir ve kabul edilen bellekteki değişiklikleri sıra boşalınca yazar", async () => {
    kilitli = true;
    expect((await istek(url, { metin: "Kilitli" })).status).toBe(423);
    expect((await istek(url)).status).toBe(200);
    kilitli = false;
    const ajan = ertelenmis();
    const diger = ertelenmis();
    const a = sira.ekle("is:ajan", () => ajan.soz);
    try {
      const { ogeler: [oge] } = await json(url, { metin: "Bellekte" });
      void sira.ekle("is:sonraki", () => diger.soz);
      const guncel = await json(`${url}/${oge.kimlik}`, { bitti: true });
      expect(await json(url)).toEqual(guncel);
      expect(fs.existsSync(yol())).toBe(false);
      ajan.coz();
      await a;
      expect(sira.calisan()).toBe("is:sonraki");
      expect(fs.existsSync(yol())).toBe(false);
      diger.coz();
      await sira.bosalt();
      kur();
      expect(await json(url)).toEqual(guncel);
    } finally {
      ajan.coz();
      diger.coz();
      await sira.bosalt();
    }
  });

  it("sıra boşalmadan bütünlük kilitlenirse ertelenen todo yalnız bellekte kalır", async () => {
    const ajan = ertelenmis();
    void sira.ekle("is:ajan", () => ajan.soz);
    try {
      const beklenen = await json(url, { metin: "Bellekte kalmalı" });
      kilitli = true;
      ajan.coz();
      await sira.bosalt();
      expect(fs.existsSync(yol())).toBe(false);
      expect(await json(url)).toEqual(beklenen);
    } finally {
      ajan.coz();
      await sira.bosalt();
    }
  });
});

describe("kuyruk", () => {
  it("etiketleri çözer, kalan aşamaları tahmin eder ve yalnız bekleyenleri taşır", async () => {
    const adimlar = { ...ORNEK_KAYIT.adimlar, kur: "suruyor", kontrol: "bekliyor", paket: "bekliyor" } as const;
    bitmis("film", { asama: "uretim", durum: "calisiyor", adimlar });
    const olcum = (adim: "kur" | "kontrol" | "metin", sure_ms: number) => ({ adim, sure_ms, baslangic: TARIH, bitis: TARIH, sonuc: "bitti" });
    bitmis("gecmis-a", { adim_sureleri: [olcum("kur", 10), olcum("kontrol", 5), olcum("metin", 1000)] });
    bitmis("gecmis-b", { adim_sureleri: [olcum("kur", 30)] });
    const blok = ertelenmis();
    const a = sira.ekle("is:film", () => blok.soz);
    const etiketler = ["kesif:k-1", "taslak:film", "muzik:al", "varyant:film:v-1", "baska", "muzik-degisim:film", "cekim-yeniden:film"];
    const kosular = etiketler.map((etiket) => sira.ekle(etiket, async () => undefined));
    try {
      const ilk = await json("/api/kuyruk");
      expect(ilk.calisan).toEqual({ etiket: "is:film", kanal: "easter-egg-lab", tur: "is", ad: "film", baslik: ORNEK_KAYIT.baslik, sira: 0, serit: "motor", asama: "uretim", tahmin_ms: 25 });
      expect(ilk.calisanlar).toEqual([ilk.calisan]);
      expect(ilk.bekleyenler).toEqual([
        { etiket: etiketler[0], kanal: "easter-egg-lab", tur: "kesif", ad: "k-1", baslik: null, sira: 1, serit: null, asama: null, tahmin_ms: null },
        { etiket: etiketler[1], kanal: "easter-egg-lab", tur: "taslak", ad: "film", baslik: ORNEK_KAYIT.baslik, sira: 2, serit: null, asama: null, tahmin_ms: null },
        { etiket: etiketler[2], kanal: "easter-egg-lab", tur: "muzik", ad: "al", baslik: null, sira: 3, serit: null, asama: null, tahmin_ms: null },
        { etiket: etiketler[3], kanal: "easter-egg-lab", tur: "varyant", ad: "film", baslik: ORNEK_KAYIT.baslik, sira: 4, serit: null, asama: null, tahmin_ms: null },
        { etiket: etiketler[4], kanal: "easter-egg-lab", tur: "diger", ad: null, baslik: null, sira: 5, serit: null, asama: null, tahmin_ms: null },
        { etiket: etiketler[5], kanal: "easter-egg-lab", tur: "muzik-degisim", ad: "film", baslik: ORNEK_KAYIT.baslik, sira: 6, serit: null, asama: null, tahmin_ms: null },
        { etiket: etiketler[6], kanal: "easter-egg-lab", tur: "cekim-yeniden", ad: "film", baslik: ORNEK_KAYIT.baslik, sira: 7, serit: null, asama: null, tahmin_ms: null },
      ]);
      for (const liste of [etiketler.slice(1), [...etiketler, "is:film"], [etiketler[1], ...etiketler.slice(1)]]) {
        const r = await istek("/api/kuyruk/sirala", { etiketler: liste });
        expect(r.status).toBe(409);
        expect(await r.json()).toMatchObject({ kod: "kuyruk_degisti" });
      }
      const ters = [...etiketler].reverse();
      const yeni = await json("/api/kuyruk/sirala", { etiketler: ters });
      expect(yeni.calisan).toEqual(ilk.calisan);
      expect(yeni.bekleyenler.map((x: { etiket: string }) => x.etiket)).toEqual(ters);
    } finally {
      blok.coz();
      await Promise.all([a, ...kosular]);
    }
  });
});
