import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { uygulamaKur } from "../src/ana.js";
import { isYaz } from "../src/durum.js";
import { YAZ_ONEKI } from "../src/sira.js";
import { IsKaydiSemasi, type IsKaydi } from "../src/tipler.js";

const AD = "film";
const KIMLIK = "2026-11-30-film";
const IS_UCU = "/api/is/film";
const PAKET_UCU = "/api/paket/2026-11-30-film";
const YOUTUBE_UYARISI = "YouTube'a yüklenmiş videolar silinmez; yalnız bu bilgisayardaki kopyalar silinir";
const ORNEK = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(new URL("../ornekler/v3/is.json", import.meta.url), "utf8")).kayit);

let kok: string;
let u: ReturnType<typeof uygulamaKur>;
let cerez: string;

function yaz(yol: string, icerik: string) {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, icerik);
}

function kur() {
  const depo = path.join(kok, "depo");
  yaz(path.join(depo, "ayar.json"), '{"turler":{},"kara_liste":{}}');
  u = uygulamaKur({
    env: {
      ARAYUZ_TEST: "1", MOTOR_DEPO: depo, MOTOR_ISLER: path.join(kok, "isler"),
      MOTOR_INCELEME: path.join(kok, "inceleme"), MOTOR_MUZIK: path.join(kok, "muzik"),
    },
    ajan: { async calistir() { throw new Error("silme ve adlandırma ajan çağırmaz"); } },
    calistirici: async () => { throw new Error("silme ve adlandırma motor çağırmaz"); },
  });
  cerez = u.oturum.degistir(u.oturum.tekKullanimlik)!;
}

function iste(yol: string, govde?: unknown) {
  const host = `127.0.0.1:${u.port}`;
  const headers = { Host: host, Cookie: `arayuz_oturum=${cerez}`, "X-Arayuz": "1", "Content-Type": "application/json" };
  return u.app.request(`http://${host}${yol}`, { headers, method: govde === undefined ? "GET" : "POST", body: JSON.stringify(govde) });
}

const isYolu = (alt = "") => path.join(u.k.isler, AD, alt);
const paketYolu = (kimlik = KIMLIK) => path.join(u.k.inceleme, kimlik);
const gunlukYolu = () => path.join(u.k.isler, ".silme-film.json");
const dosyaOku = (yol: string) => fs.readFileSync(yol);
const kayitOku = () => JSON.parse(fs.readFileSync(isYolu("is.json"), "utf8"));

function isKur(ek: Partial<IsKaydi> = {}) {
  isYaz(u.k, AD, { ...ORNEK, baslik: "Eski başlık", paket: null, ...ek });
}

function paketKur(kimlik = KIMLIK) {
  yaz(path.join(paketYolu(kimlik), "film.mp4"), "paket");
}

function sil() {
  return iste(IS_UCU + "/sil", { onay: AD });
}

async function hata(r: Response, durum: number, kod?: string, ileti?: string) {
  expect(r.status).toBe(durum);
  expect(await r.json()).toMatchObject({ hata: ileti ?? expect.any(String), ...(kod ? { kod } : {}) });
}

function dosyalar(dizin: string): unknown[] {
  return fs.readdirSync(dizin).sort().map((ad) => {
    const yol = path.join(dizin, ad);
    const st = fs.lstatSync(yol);
    const icerik = st.isSymbolicLink() ? fs.readlinkSync(yol) : st.isDirectory() ? dosyalar(yol) : dosyaOku(yol);
    return [ad, st.mtimeMs, icerik];
  });
}

async function sirayiTut(etiket: string, kos: () => Promise<void>) {
  let birak!: () => void;
  const engel = new Promise<void>((coz) => { birak = coz; });
  const kosu = u.sira.ekle(etiket, () => engel);
  try {
    await kos();
  } finally {
    birak();
    await kosu;
    await u.sira.bosalt();
  }
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "is-sil-")));
  kur();
});

afterEach(async () => {
  try {
    await u?.kapat();
  } finally {
    vi.restoreAllMocks();
    fs.rmSync(kok, { recursive: true, force: true });
  }
});

it("başlığı kırpar, yalnız başlık alanını değiştirir ve klasörü korur", async () => {
  paketKur();
  isKur({ paket: paketYolu() });
  const once = kayitOku();
  const paket = dosyalar(paketYolu());
  const yeni = "🎬".repeat(120);
  const r = await iste(IS_UCU + "/ad", { baslik: `  ${yeni}  ` });
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ ad: AD, baslik: yeni });
  expect(kayitOku()).toEqual({ ...once, baslik: yeni });
  expect(fs.readdirSync(u.k.isler)).toContain(AD);
  expect(dosyalar(paketYolu())).toEqual(paket);
});

it.each(["  ", "a".repeat(121), "bir\niki", "bir\riki", "bir\u0000iki", "bir\u007fiki", "bir\tiki"])(
  "geçersiz başlığı reddeder (%j)", async (baslik) => {
    isKur();
    await hata(await iste(IS_UCU + "/ad", { baslik }), 400);
    expect(kayitOku().baslik).toBe("Eski başlık");
  },
);

it("adlandırmada bilinmeyen alanı, olmayan işi ve kilidi denetler", async () => {
  await hata(await iste(IS_UCU + "/ad", { baslik: "Yeni" }), 404);
  isKur();
  await hata(await iste(IS_UCU + "/ad", { baslik: "Yeni", ad: "baska" }), 400);
  u.butunluk.kilitle("test kilidi");
  await hata(await iste(IS_UCU + "/ad", { baslik: "Yeni" }), 423);
});

it("koşu sürerken başlığı bellekte gösterir ve sıra boşalınca yazar", async () => {
  isKur();
  const once = kayitOku();
  await sirayiTut("is:film", async () => {
    const r = await iste(IS_UCU + "/ad", { baslik: "Yeni" });
    expect(r.status).toBe(200);
    expect(kayitOku()).toEqual(once);
    expect((await (await iste(IS_UCU)).json()).kayit.baslik).toBe("Yeni");
  });
  expect(kayitOku()).toEqual({ ...once, baslik: "Yeni" });
});

it("bekleyen başlık yazımı koşunun son iş kaydındaki alanları korur", async () => {
  isKur({ bakis: null });
  await sirayiTut("is:film", async () => {
    expect((await iste(IS_UCU + "/ad", { baslik: "Yeni" })).status).toBe(200);
    isYaz(u.k, AD, { ...kayitOku(), bakis: "koşunun son kaydı" });
  });
  expect(kayitOku()).toMatchObject({ baslik: "Yeni", bakis: "koşunun son kaydı" });
});

it("iş önizlemesi yalnız mevcut dizinleri ölçer ve kilitliyken de hiçbir şey yazmaz", async () => {
  paketKur();
  paketKur("2026-11-29-film");
  paketKur("2026-02-31-film");
  isKur({ asama: "bitti", paket: paketYolu() });
  yaz(isYolu("ara/video.mp4"), "123");
  yaz(path.join(u.k.isler, "film-v-1", "ham"), "1234");
  yaz(path.join(kok, "dis", "veri"), "bu sayılmaz");
  fs.symlinkSync(path.join(kok, "dis"), isYolu("bag"));
  u.butunluk.kilitle("test kilidi");
  const once = dosyalar(kok);
  const isBoyutu = dosyaOku(isYolu("is.json")).length + 3;
  const r = await iste(IS_UCU + "/silme-onizleme");
  expect(r.status).toBe(200);
  const g = await r.json();
  expect(g).toEqual({
    ad: AD, baslik: "Eski başlık",
    ogeler: expect.arrayContaining([
      { yol: "isler/film", tur: "dizin", boyut: isBoyutu },
      { yol: "isler/film-v-1", tur: "dizin", boyut: 4 },
      { yol: "inceleme/2026-11-30-film", tur: "dizin", boyut: 5 },
      { yol: "inceleme/2026-11-29-film", tur: "dizin", boyut: 5 },
    ]),
    toplam_bayt: isBoyutu + 14, paket_var: true,
    uyari: [YOUTUBE_UYARISI, "Keşif kaydı silinmez", "Bu konu taramada yeniden önerilmez (bitmiş iş)"],
  });
  expect(g.ogeler).toHaveLength(4);
  expect(dosyalar(kok)).toEqual(once);
  expect(u.sira.calisan()).toBeNull();
});

it("bitmemiş işin önizlemesinde bitmiş iş uyarısı ve olmayan paket yer almaz", async () => {
  await hata(await iste(IS_UCU + "/silme-onizleme"), 404);
  isKur({ asama: "metin_onayi" });
  const r = await iste(IS_UCU + "/silme-onizleme");
  expect(r.status).toBe(200);
  expect(await r.json()).toMatchObject({ paket_var: false, uyari: [YOUTUBE_UYARISI, "Keşif kaydı silinmez"] });
});

it.each(["FILM", "Eski başlık", "film "])("birebir eşleşmeyen iş onayı dosyaları korur (%j)", async (onay) => {
  paketKur();
  isKur({ paket: paketYolu() });
  const once = dosyalar(kok);
  await hata(await iste(IS_UCU + "/sil", { onay }), 400, "onay_tutmadi");
  expect(dosyalar(kok)).toEqual(once);
});

it("işi, varyantı, paketi ve yalnız işe bağlı todoyu siler", async () => {
  paketKur();
  isKur({ paket: paketYolu() });
  const varyant = path.join(u.k.isler, "film-v-1");
  yaz(path.join(varyant, "ham"), "varyant");
  const kesif = path.join(u.k.kesif, "deneme.json");
  yaz(kesif, '{"adaylar":[]}\n');
  yaz(u.k.islenen, '{"aday":"film"}\r\n');
  const kitaplik = path.join(kok, "muzik", "altyapi.mp3");
  yaz(kitaplik, "müzik");
  const korunan = [u.k.islenen, kesif, kitaplik];
  const once = korunan.map(dosyaOku);
  expect((await iste("/api/todolar", { is: AD, metin: "silinecek" })).status).toBe(200);
  expect((await iste("/api/todolar", { is: "baska", metin: "kalacak" })).status).toBe(200);

  const r = await sil();
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({ silindi: true, ad: AD });
  for (const yol of [isYolu(), varyant, paketYolu(), gunlukYolu()]) expect(fs.existsSync(yol)).toBe(false);
  expect(korunan.map(dosyaOku)).toEqual(once);
  const { ogeler } = await (await iste("/api/todolar")).json();
  expect(ogeler).toMatchObject([{ is: "baska", metin: "kalacak" }]);
  expect(JSON.parse(fs.readFileSync(path.join(u.k.isler, ".arayuz-todo.json"), "utf8"))).toEqual(ogeler);
  await hata(await iste(IS_UCU), 404);
  expect((await (await iste("/api/durum")).json()).isler).toEqual([]);
});

it("iş silmede yokluk, kilit ve onay denetimi sıra çakışmasından önce gelir", async () => {
  await hata(await sil(), 404);
  isKur();
  await sirayiTut("is:film", async () => {
    await hata(await iste(IS_UCU + "/sil", { onay: "yanlis" }), 400, "onay_tutmadi");
    u.butunluk.kilitle("test kilidi");
    await hata(await sil(), 423);
    await hata(await iste("/api/is/yok/sil", { onay: "yok" }), 404);
    await hata(await iste(IS_UCU + "/sil", {}), 423);
    await hata(await iste("/api/is/yok/sil", {}), 404);
  });
});

it("çalışan işin yan koşusu silmeyi engeller", async () => {
  isKur();
  await sirayiTut("varyant:film:v-1", async () => {
    await hata(await sil(), 409, "calisiyor");
  });
});

it("bekleyen iş başka bir iş çalışsa bile sirada kodunu verir", async () => {
  isKur();
  await sirayiTut("is:baska", async () => {
    void u.sira.ekle("taslak:film", async () => {});
    await hata(await sil(), 409, "sirada");
  });
});

it.each([[false, false], [true, false], [false, true]])("ertelenmiş taşıma günlüğü silmeyi engeller (iş dizini: %s, silme günlüğü: %s)", async (mevcut, silmeGunlugu) => {
  if (mevcut) isKur();
  const gunluk = path.join(u.k.isler, `.tasima-${AD}.json`);
  yaz(gunluk, JSON.stringify({ ad: AD, hazirlik: path.join(kok, "hazirlik"), eski: `isler/.tasinan-${AD}-123`, zaman: 123 }));
  if (silmeGunlugu) yaz(gunlukYolu(), JSON.stringify({ ad: AD, hedefler: [], zaman: 123 }));

  await hata(await sil(), 409, "sirada");
  expect(fs.existsSync(gunluk)).toBe(true);
  expect(fs.existsSync(isYolu())).toBe(mevcut);
  expect(fs.existsSync(gunlukYolu())).toBe(silmeGunlugu);
});

it("başka bir koşu sürerken silme beklemeden sira_mesgul verir", async () => {
  isKur();
  await sirayiTut("is:baska", async () => {
    await hata(await sil(), 409, "sira_mesgul", "başka bir iş sürüyor; bitince yeniden deneyin");
  });
});

it("silme başlarken sıradaki kayıt yazımını düşürür", async () => {
  isKur();
  const silme = u.sira.ekle.bind(u.sira);
  const gec = vi.spyOn(u.sira, "ekle").mockImplementationOnce((etiket, kos) => {
    const sonuc = silme(etiket, kos);
    const yazim = silme(YAZ_ONEKI + AD, async () => { isKur(); });
    void yazim.catch(() => {});
    return sonuc;
  });
  try {
    expect((await sil()).status).toBe(200);
    await u.sira.bosalt();
    expect(fs.existsSync(isYolu())).toBe(false);
  } finally {
    gec.mockRestore();
  }
});

it.each(["varyant", "paket"])("bağ olan %s hedefi ve kök dışındaki verisi korunur", async (tur) => {
  const dis = path.join(kok, "dis");
  yaz(path.join(dis, "film.mp4"), "korunan");
  const bag = tur === "varyant" ? path.join(u.k.isler, "film-v-1") : paketYolu();
  fs.mkdirSync(path.dirname(bag), { recursive: true });
  fs.symlinkSync(dis, bag);
  isKur(tur === "paket" ? { paket: bag } : {});
  if (tur === "paket") await hata(await iste(PAKET_UCU + "/sil", { onay: KIMLIK }), 404);
  await hata(await sil(), 500);
  expect(fs.lstatSync(bag).isSymbolicLink()).toBe(true);
  expect(fs.readFileSync(path.join(dis, "film.mp4"), "utf8")).toBe("korunan");
  // Güvensiz hedef atlanır, öteki hedefler yine silinir; günlük kalmaz.
  expect(fs.existsSync(isYolu())).toBe(false);
  expect(fs.existsSync(gunlukYolu())).toBe(false);
});

it("silme günlüğü olan iş durum ve iş uçlarında görünmez", async () => {
  isKur();
  yaz(gunlukYolu(), JSON.stringify({ ad: AD, hedefler: [isYolu()], zaman: "2026-11-30T00:00:00Z" }));
  expect(u.is.listele()).toEqual([]);
  expect((await (await iste("/api/durum")).json()).isler).toEqual([]);
  await hata(await iste(IS_UCU), 404);
  await hata(await iste(IS_UCU + "/silme-onizleme"), 404);
  await hata(await iste(IS_UCU + "/varyant", { kanca: "Örnek" }), 404);
  await hata(await iste(IS_UCU + "/ad", { baslik: "Örnek" }), 404);
  u.butunluk.kilitle("test kilidi");
  await hata(await iste(IS_UCU + "/ad", { baslik: "Örnek" }), 404);
});

it("açılış iş/paket günlüklerini ve yarım kaldırılmış dizinleri tamamlar, bozuk günlüğü atlar", async () => {
  isKur();
  paketKur();
  const zaman = "2026-11-30T00:00:00Z";
  const bozuk = path.join(u.k.isler, ".silme-bozuk.json");
  const paketGunlugu = path.join(u.k.inceleme, `.silme-paket-${KIMLIK}.json`);
  const artiklar = [path.join(u.k.isler, ".silinen-film-v-1-123"), path.join(u.k.inceleme, ".silinen-onceki-123")];
  expect((await iste("/api/todolar", { is: AD, metin: "silinecek" })).status).toBe(200);
  expect((await iste("/api/todolar", { is: "baska", metin: "kalacak" })).status).toBe(200);
  await u.kapat();

  yaz(gunlukYolu(), JSON.stringify({ ad: AD, hedefler: [isYolu(), path.join(u.k.isler, "film-v-1")], zaman }));
  yaz(paketGunlugu, JSON.stringify({ kimlik: KIMLIK, hedefler: [paketYolu()], zaman }));
  yaz(bozuk, "{");
  for (const yol of artiklar) yaz(path.join(yol, "yarim"), "veri");
  const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
  kur();

  for (const yol of [isYolu(), paketYolu(), gunlukYolu(), paketGunlugu, ...artiklar]) expect(fs.existsSync(yol)).toBe(false);
  expect(fs.readFileSync(bozuk, "utf8")).toBe("{");
  expect(uyari).toHaveBeenCalledWith(expect.stringContaining("silme"));
  expect((await (await iste("/api/todolar")).json()).ogeler).toMatchObject([{ is: "baska", metin: "kalacak" }]);
});

it("bağımsız paketin önizlemesi ve silinmesi çalışır", async () => {
  paketKur();
  const r = await iste(PAKET_UCU + "/silme-onizleme");
  expect(r.status).toBe(200);
  expect(await r.json()).toEqual({
    kimlik: KIMLIK, ad: AD, ogeler: [{ yol: `inceleme/${KIMLIK}`, tur: "dizin", boyut: 5 }],
    toplam_bayt: 5, uyari: [YOUTUBE_UYARISI],
  });
  await hata(await iste(PAKET_UCU + "/sil", { onay: KIMLIK + " " }), 400, "onay_tutmadi");
  expect(fs.existsSync(paketYolu())).toBe(true);
  await sirayiTut("is:baska", async () => {
    await hata(await iste(PAKET_UCU + "/sil", { onay: KIMLIK }), 409, "sira_mesgul");
  });
  const silme = await iste(PAKET_UCU + "/sil", { onay: KIMLIK });
  expect(silme.status).toBe(200);
  expect(await silme.json()).toEqual({ silindi: true, kimlik: KIMLIK });
  expect(fs.existsSync(paketYolu())).toBe(false);
  expect(fs.readdirSync(u.k.inceleme)).toEqual([]);
  await hata(await iste(PAKET_UCU + "/silme-onizleme"), 404);
});

it("işe bağlı paket her iki silme ucunda is_paketi kodunu verir", async () => {
  paketKur();
  isKur({ paket: paketYolu() });
  const ileti = "bu paket bir işe ait; işi silin";
  await hata(await iste(PAKET_UCU + "/silme-onizleme"), 409, "is_paketi", ileti);
  await hata(await iste(PAKET_UCU + "/sil", { onay: KIMLIK }), 409, "is_paketi", ileti);
  expect(fs.existsSync(paketYolu())).toBe(true);
});

it("yetenekler son eklenen anahtarları sırayla bildirir", async () => {
  const r = await iste("/api/yetenekler");
  expect((await r.json()).ozellikler.slice(-11)).toEqual(["is_sil", "is_yeniden_adlandir", "paket_sil", "oncelik", "yukleme_kaydi", "ayni_konu_coklu", "paralel_uretim", "uygulamadan_yukle", "canli_surec", "yayin_varyasyonlari", "oyun_kucuk_resmi"]);
});

it("is.json'u olan <ad>-v-N gerçek iştir ve silinmez; işten önceki tarihli aynı adlı paket silinmez", async () => {
  isKur({ olusturma: "2026-11-30T10:00:00.000Z" });
  isYaz(u.k, "film-v-1", { ...ORNEK, baslik: "Başka iş", paket: null });
  paketKur();
  paketKur("2026-10-01-film");
  expect((await sil()).status).toBe(200);
  expect(fs.existsSync(path.join(u.k.isler, "film-v-1", "is.json"))).toBe(true);
  expect(fs.existsSync(paketYolu("2026-10-01-film"))).toBe(true);
  expect(fs.existsSync(paketYolu())).toBe(false);
});
