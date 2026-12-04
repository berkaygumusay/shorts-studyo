import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { AjanModelleri } from "../src/ajan-modelleri.js";
import { Butunluk } from "../src/butunluk.js";
import { Motor } from "../src/motor.js";
import { Oturum } from "../src/oturum.js";
import { izinKayitlariOku, yayinAyristir } from "../src/paketler.js";
import { OlayYayini, Sira } from "../src/sira.js";
import { sunucuyuKur, type IsArayuzu, type KesifArayuzu } from "../src/sunucu.js";
import type { IsKaydi } from "../src/tipler.js";
import type { Kokler } from "../src/yollar.js";

const PORT = 4317;
const TOKEN = "a1".repeat(32);
const CEREZ = "b2".repeat(32);
const VIDEO = Buffer.from("0123456789abcdefghijklmnopqrstuvwxyz");

let t: string;
let k: Kokler;
let kilitli: boolean;
let butunluk: Butunluk | null;
let uygulamaIsleri: Record<string, Partial<IsKaydi>>;
let app: ReturnType<typeof sunucuyuKur>;

describe("EEL izin defteri", () => {
  const url = "https://example.test/klip";
  function izinYaz(dizin: string, cevap: string): void {
    fs.mkdirSync(dizin, { recursive: true });
    fs.writeFileSync(path.join(dizin, "izinler.jsonl"), JSON.stringify({ url, cevap }) + "\n");
  }

  it("izin kaydını kanal dizininden ve açıkça verilen kökten okur", () => {
    const eel = path.join(k.depo, "kanallar", "easter-egg-lab");
    const dis = path.join(t, "harici-izin");
    izinYaz(path.join(k.depo, "izin"), "hayır");
    izinYaz(path.join(eel, "izin"), "evet");
    izinYaz(dis, "bekliyor");
    expect(izinKayitlariOku(k).get(url)?.cevap).toBe("evet");
    expect(izinKayitlariOku({ ...k, izin: dis }).get(url)?.cevap).toBe("bekliyor");
  });

  it("EEL kanalına yerleştirilen sembolik bağı izlemez", () => {
    const dis = path.join(t, "harici-kanal");
    const eel = path.join(k.depo, "kanallar", "easter-egg-lab");
    izinYaz(path.join(dis, "izin"), "evet");
    fs.rmSync(eel, { recursive: true });
    fs.symlinkSync(dis, eel);
    expect(izinKayitlariOku(k).has(url)).toBe(false);
  });
});

/** paket.py'nin yazdığı biçim (YAYIN.md). */
const yayinMd = (ad: string, aciklama = "Açıklama satırı 1\n\nClips:\n- Kanal (etiket): https://example.test/v", ek = ""): string =>
  [
    `# YAYIN — ${ad} (YÜKLENMEDİ; kullanıcı onayı bekler)`,
    "",
    "- **İzin durumu:** Kanal: istenmedi",
    `- Video: \`${ad}.mp4\``,
    "",
    "## Başlık önerileri",
    "",
    "1. Birinci başlık",
    "2. İkinci başlık",
    "3. Üçüncü başlık",
    "",
    "## Açıklama taslağı",
    "",
    "```",
    aciklama,
    "```",
    "",
    "## Sabit yorum önerisi",
    "",
    "```",
    "Sabit yorum metni",
    "```",
    ek,
  ].join("\n") + "\n";

function paketYap(kimlik: string, secenek: { video?: boolean; yayin?: string | null; rapor?: string; ekler?: boolean } = {}): string {
  const dizin = path.join(k.inceleme, kimlik);
  fs.mkdirSync(path.join(dizin, "kontrol"), { recursive: true });
  const ad = kimlik.slice(11);
  if (secenek.video !== false) fs.writeFileSync(path.join(dizin, `${ad}.mp4`), VIDEO);
  if (secenek.yayin !== null) fs.writeFileSync(path.join(dizin, "YAYIN.md"), secenek.yayin ?? yayinMd(ad));
  if (secenek.rapor !== undefined) fs.writeFileSync(path.join(dizin, "KONTROL.md"), secenek.rapor);
  if (secenek.ekler) {
    fs.writeFileSync(path.join(dizin, `${ad}-paylas.mp4`), "paylas");
    fs.writeFileSync(path.join(dizin, "kontrol", "kareler.jpg"), "kareler-jpeg");
    fs.writeFileSync(path.join(dizin, "kontrol", "kanca-3sn.jpg"), "kanca-jpeg");
  }
  return dizin;
}

async function ist(yol: string, s: { cerez?: string | null; baslik?: Record<string, string>; method?: string } = {}): Promise<Response> {
  const baslik: Record<string, string> = { Host: `127.0.0.1:${PORT}`, ...s.baslik };
  if (s.cerez !== null) baslik.Cookie = `arayuz_oturum=${s.cerez ?? CEREZ}`;
  return Promise.resolve(app.request(`http://127.0.0.1:${PORT}${yol}`, { method: s.method ?? "GET", headers: baslik }));
}

/** Dizin ağacının özeti: ad, tür, boyut, mtime (yazma olmadığını göstermek için). */
function ozet(kok: string): string[] {
  const cikti: string[] = [];
  const yuru = (d: string): void => {
    for (const a of fs.readdirSync(d).sort()) {
      const y = path.join(d, a);
      const st = fs.lstatSync(y);
      cikti.push(`${path.relative(kok, y)}|${st.isDirectory() ? "d" : st.isSymbolicLink() ? "l" : "f"}|${st.size}|${st.mtimeMs}|${st.nlink}`);
      if (st.isDirectory()) yuru(y);
    }
  };
  yuru(kok);
  return cikti;
}

beforeEach(() => {
  t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "paketler-")));
  k = { depo: path.join(t, "depo"), isler: path.join(t, "depo", "isler"), kuyruk: path.join(t, "depo", "kuyruk"), inceleme: path.join(t, "depo", "inceleme"), kesif: path.join(t, "depo", "kesif"), islenen: path.join(t, "depo", "islenen.jsonl") };
  kesitKanaliYaz(k.depo);
  for (const d of [k.depo, k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(d, { recursive: true });
  kilitli = false;
  butunluk = null;
  uygulamaIsleri = {};
  const is = {
    listele: vi.fn(() => Object.keys(uygulamaIsleri)),
    oku: vi.fn((ad: string) => (ad in uygulamaIsleri ? ({ aday: ad, durum: "bitti", paket: null, ...uygulamaIsleri[ad] } as IsKaydi) : null)),
  };
  const sira = new Sira();
  const degerler = [TOKEN, CEREZ];
  const oturum = new Oturum(() => degerler.shift() ?? "d4".repeat(32));
  oturum.degistir(TOKEN);
  app = sunucuyuKur({
    k,
    kesif: { listele: () => [], oku: () => null } as unknown as KesifArayuzu,
    is: is as unknown as IsArayuzu,
    sira,
    modeller: new AjanModelleri({ isler: k.isler, sira }),
    motor: new Motor(k, vi.fn(), {}),
    yayin: new OlayYayini(),
    oturum,
    port: PORT,
    diskBosGb: () => 50,
    turler: {},
    butunluk: { get kilitli() { return butunluk?.kilitli ?? kilitli; }, get kilitNedeni() { return butunluk?.kilitNedeni ?? null; } },
  });
});
afterEach(() => {
  try {
    for (const a of fs.readdirSync(k.inceleme)) fs.chmodSync(path.join(k.inceleme, a), 0o755); // chmod 0 ile kilitlenen paketleri sil
  } catch {
    /* kök yok ya da bağ */
  }
  fs.rmSync(t, { recursive: true, force: true });
});

describe("GET /api/paketler", () => {
  it("siralama_ve_eleme", async () => {
    paketYap("2026-11-21-bigfoot");
    paketYap("2026-11-21-alfa");
    paketYap("2026-11-22-zeta");
    paketYap("2025-12-31-eski");
    // elenenler
    paketYap("2026-11-21-Buyuk"); // desen dışı (büyük harf)
    paketYap("bigfoot");
    paketYap("2026-11-21-");
    paketYap("2026-02-30-gecersiz"); // geçersiz takvim günü
    paketYap("2026-13-01-ay"); // geçersiz ay
    paketYap("2026-11-23-videosuz", { video: false });
    paketYap("2026-11-23-adsiz".replace("adsiz", "-x")); // ad tireyle başlayamaz
    fs.writeFileSync(path.join(k.inceleme, "2026-11-24-dosya"), "dizin değil");
    // bağ dizin
    const gercek = path.join(t, "baska-paket");
    fs.mkdirSync(gercek);
    fs.writeFileSync(path.join(gercek, "bag-dizin.mp4"), VIDEO);
    fs.symlinkSync(gercek, path.join(k.inceleme, "2026-11-24-bag-dizin"));
    // bağ video
    const d1 = paketYap("2026-11-24-bag-video", { video: false });
    fs.writeFileSync(path.join(t, "gizli.mp4"), VIDEO);
    fs.symlinkSync(path.join(t, "gizli.mp4"), path.join(d1, "bag-video.mp4"));
    // sert bağlı video
    const d2 = paketYap("2026-11-24-sert");
    fs.linkSync(path.join(d2, "sert.mp4"), path.join(t, "ikinci.mp4"));
    // uygulamanın kendi işi: paket alanı gerçek yolla aynı (bağ üzerinden)
    const kendi = paketYap("2026-11-25-kendi");
    const bag = path.join(t, "kendi-bag");
    fs.symlinkSync(kendi, bag);
    uygulamaIsleri = { kendi: { paket: bag }, digeri: { paket: null }, bozuk: { paket: "/yok/degil" } };

    const r = await ist("/api/paketler");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({
      paketler: [
        { kimlik: "2026-11-22-zeta", ad: "zeta", tarih: "2026-11-22" },
        { kimlik: "2026-11-21-alfa", ad: "alfa", tarih: "2026-11-21" },
        { kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21" },
        { kimlik: "2025-12-31-eski", ad: "eski", tarih: "2025-12-31" },
      ],
    });
  });

  it("gercek_butunluk_kilidi_ve_cerez", async () => {
    paketYap("2026-11-21-iyi", { ekler: true });
    butunluk = new Butunluk(k);
    butunluk.kilitle("deneme: elle kilit");
    expect(butunluk.kilitli).toBe(true);
    expect((await ist("/api/durum")).status).toBe(200);
    expect((await ist("/api/paketler")).status).toBe(200);
    expect((await ist("/api/paketler", { cerez: null })).status).toBe(403); // kilit çerez denetimini gevşetmez
    expect((await ist("/api/paket/2026-11-21-iyi", { cerez: null })).status).toBe(403);
    expect((await ist("/api/paket/2026-11-21-iyi/medya/video", { cerez: "yanlis" })).status).toBe(403);
    expect((await ist("/api/paket/2026-11-21-iyi")).status).toBe(200);
    expect((await ist("/api/paket/2026-11-21-iyi/medya/kareler")).status).toBe(200);
    expect((await ist("/api/kesif", { method: "POST", baslik: { "X-Arayuz": "1", "Content-Type": "application/json" } })).status).toBe(423); // yazma kilitli
  });

  it("kilitliyken_ayrinti_ve_medya_da_okunur", async () => {
    paketYap("2026-11-21-iyi", { ekler: true });
    kilitli = true;
    expect((await ist("/api/paket/2026-11-21-iyi")).status).toBe(200);
    const r = await ist("/api/paket/2026-11-21-iyi/medya/video", { baslik: { Range: "bytes=0-3" } });
    expect(r.status).toBe(206);
    expect((await ist("/api/paketler", { method: "POST", baslik: { "X-Arayuz": "1" } })).status).toBeGreaterThanOrEqual(400);
  });

  it("kok_yok_bos_liste_ve_kilitliyken_okunur", async () => {
    fs.rmSync(k.inceleme, { recursive: true });
    kilitli = true;
    const r = await ist("/api/paketler");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ paketler: [] });
  });

  it("en_cok_200_en_yeni_once", async () => {
    for (let i = 0; i < 205; i++) {
      const gun = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      paketYap(`${gun}-p${i}`);
    }
    const g = (await (await ist("/api/paketler")).json()) as { paketler: { kimlik: string }[] };
    expect(g.paketler).toHaveLength(200);
    expect(g.paketler[0]?.kimlik.endsWith("-p204")).toBe(true);
    expect(g.paketler[199]?.kimlik.endsWith("-p5")).toBe(true);
  });

  it("okunamayan_tek_paket_atlanir_liste_dusmez", async () => {
    paketYap("2026-11-21-iyi");
    const kotu = paketYap("2026-11-21-kotu");
    fs.chmodSync(kotu, 0);
    const r = await ist("/api/paketler");
    expect(r.status).toBe(200);
    expect(((await r.json()) as { paketler: { ad: string }[] }).paketler.map((p) => p.ad)).toEqual(["iyi"]);
  });

  it("cerezsiz_403", async () => {
    paketYap("2026-11-21-iyi");
    expect((await ist("/api/paketler", { cerez: null })).status).toBe(403);
    expect((await ist("/api/paket/2026-11-21-iyi", { cerez: null })).status).toBe(403);
    expect((await ist("/api/paket/2026-11-21-iyi/medya/video", { cerez: null })).status).toBe(403);
  });
});

const yerelOgle = (y: number, a: number, g: number): string => new Date(y, a - 1, g, 12, 0, 0).toISOString();

describe("yarım kalmış uygulama paketi", () => {
  const durumlar: [string, Partial<IsKaydi>][] = [
    ["uretimde", { durum: "calisiyor", asama: "uretim" } as Partial<IsKaydi>],
    ["hatali", { durum: "hata", asama: "uretim" } as Partial<IsKaydi>],
    ["durduruldu", { durum: "durduruldu", asama: "uretim" } as Partial<IsKaydi>],
  ];
  for (const [ad, ek] of durumlar) {
    it(`${ad}_liste_ayrinti_ve_medyada_yok`, async () => {
      paketYap(`2026-11-24-${ad}`, { ekler: true });
      paketYap("2026-11-24-baska", { ekler: true });
      // kayıt yerel 24 Kasım 12:00'de oluşturulmuş, paket günü 24 Kasım: eşit gün dışlanır
      uygulamaIsleri = { [ad]: { ...ek, paket: null, olusturma: yerelOgle(2026, 11, 24) } };
      const l = (await (await ist("/api/paketler")).json()) as { paketler: { ad: string }[] };
      expect(l.paketler.map((p) => p.ad)).toEqual(["baska"]);
      expect((await ist(`/api/paket/2026-11-24-${ad}`)).status).toBe(404);
      expect((await ist(`/api/paket/2026-11-24-${ad}/medya/video`)).status).toBe(404);
      expect((await ist(`/api/paket/2026-11-24-${ad}/medya/kareler`)).status).toBe(404);
    });
  }

  it("kayit_daha_eskiyse_dislanir_paket_daha_eskiyse_kalir", async () => {
    paketYap("2026-11-24-gece"); // iş 23'ünde başladı, paket 24'ünde yazıldı (gece yarısı geçti): dışlanır
    paketYap("2026-11-10-eski"); // aynı adlı eski komut satırı paketi, kayıt sonradan oluşmuş: kalır
    paketYap("2026-11-20-kayitsiz"); // uygulama kaydı yok: kalır
    uygulamaIsleri = {
      gece: { durum: "calisiyor", paket: null, olusturma: yerelOgle(2026, 11, 23) } as Partial<IsKaydi>,
      eski: { durum: "hata", paket: null, olusturma: yerelOgle(2026, 11, 24) } as Partial<IsKaydi>,
    };
    const l = (await (await ist("/api/paketler")).json()) as { paketler: { ad: string }[] };
    expect(l.paketler.map((p) => p.ad)).toEqual(["kayitsiz", "eski"]);
  });

  it("paketi_yazilmis_is_ad_kuraliyla_dislanmaz_okunamayan_kayit_dislamaz", async () => {
    paketYap("2026-11-24-bitmis");
    paketYap("2026-11-24-bozuk");
    uygulamaIsleri = { bitmis: { durum: "bitti", paket: path.join(t, "baska-yer"), olusturma: yerelOgle(2026, 11, 24) } as Partial<IsKaydi> };
    const l = (await (await ist("/api/paketler")).json()) as { paketler: { ad: string }[] };
    expect(l.paketler.map((p) => p.ad)).toEqual(["bitmis", "bozuk"]);
  });
});

describe("harf duyarlı ad, büyük dosya, bağ döngüsü", () => {
  it("video_adi_harfi_harfine_olmali", async () => {
    const d = path.join(k.inceleme, "2026-11-21-bigfoot");
    fs.mkdirSync(d);
    fs.writeFileSync(path.join(d, "Bigfoot.mp4"), VIDEO); // büyük/küçük harfi duyarsız diskte `bigfoot.mp4` olarak açılabilir
    expect((await (await ist("/api/paketler")).json()) as { paketler: unknown[] }).toEqual({ paketler: [] });
    expect((await ist("/api/paket/2026-11-21-bigfoot")).status).toBe(404);
  });

  it("diger_dosya_adlari_da_harfi_harfine", async () => {
    const d = paketYap("2026-11-21-iyi");
    fs.writeFileSync(path.join(d, "Iyi-paylas.mp4"), "x");
    fs.writeFileSync(path.join(d, "kontrol", "Kareler.jpg"), "x");
    const g = (await (await ist("/api/paket/2026-11-21-iyi")).json()) as { medya: unknown };
    expect(g.medya).toEqual({ video: true, paylas: false, kareler: false, kanca: false });
    expect((await ist("/api/paket/2026-11-21-iyi/medya/paylas")).status).toBe(404);
    expect((await ist("/api/paket/2026-11-21-iyi/medya/kareler")).status).toBe(404);
  });

  it("dev_yayin_okunmaz_dev_kontrol_ilk_64kb", async () => {
    const d = paketYap("2026-11-21-dev", { rapor: "r".repeat(3 * 1024 * 1024) });
    fs.writeFileSync(path.join(d, "YAYIN.md"), yayinMd("dev", "x".repeat(2 * 1024 * 1024)));
    const g = (await (await ist("/api/paket/2026-11-21-dev")).json()) as { yayin: unknown; kontrol_raporu: string };
    expect(g.yayin).toBeNull(); // 1 MB üstü: ayrıştırılmaz
    expect(Buffer.byteLength(g.kontrol_raporu)).toBe(64 * 1024);
  });

  it("baglanti_dongusu_422_sunucu_hatasi_degil", async () => {
    const d = paketYap("2026-11-21-iyi", { ekler: true });
    fs.rmSync(path.join(d, "kontrol"), { recursive: true });
    fs.symlinkSync(path.join(d, "kontrol"), path.join(d, "kontrol")); // kendine bağ: ELOOP
    expect((await ist("/api/paket/2026-11-21-iyi/medya/kareler")).status).toBe(422);
  });
});

describe("GET /api/paket/:kimlik", () => {
  it("ayrinti_gercek_bicim", async () => {
    const d = paketYap("2026-11-21-bigfoot", { rapor: "# Kontrol\nhepsi tamam", ekler: true });
    const r = await ist("/api/paket/2026-11-21-bigfoot");
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      kimlik: "2026-11-21-bigfoot",
      ad: "bigfoot",
      tarih: "2026-11-21",
      dizin: d,
      yayin: {
        basliklar: ["Birinci başlık", "İkinci başlık", "Üçüncü başlık"],
        aciklama: "Açıklama satırı 1\n\nClips:\n- Kanal (etiket): https://example.test/v",
        sabit_yorum: "Sabit yorum metni",
      },
      kontrol_raporu: "# Kontrol\nhepsi tamam",
      yukleme: null,
      medya: { video: true, paylas: true, kareler: true, kanca: true },
    });
  });

  it("eksikler_null_uydurma_yok", async () => {
    paketYap("2026-11-21-bos", { yayin: null });
    const g = (await (await ist("/api/paket/2026-11-21-bos")).json()) as Record<string, unknown>;
    expect(g.yayin).toBeNull();
    expect(g.kontrol_raporu).toBeNull();
    expect(g.medya).toEqual({ video: true, paylas: false, kareler: false, kanca: false });
  });

  it("bag_ve_sert_bagli_rapor_ve_medya_yok_sayilir", async () => {
    const d = paketYap("2026-11-21-bagli", { ekler: true });
    fs.writeFileSync(path.join(t, "gizli.md"), "GIZLI");
    fs.symlinkSync(path.join(t, "gizli.md"), path.join(d, "KONTROL.md"));
    fs.rmSync(path.join(d, "kontrol", "kareler.jpg"));
    fs.symlinkSync(path.join(t, "gizli.md"), path.join(d, "kontrol", "kareler.jpg"));
    fs.linkSync(path.join(d, "kontrol", "kanca-3sn.jpg"), path.join(t, "ikinci.jpg"));
    const g = (await (await ist("/api/paket/2026-11-21-bagli")).json()) as { kontrol_raporu: unknown; medya: unknown };
    expect(g.kontrol_raporu).toBeNull();
    expect(g.medya).toEqual({ video: true, paylas: true, kareler: false, kanca: false });
  });

  it("kontrol_raporu_64kb_kesilir", async () => {
    paketYap("2026-11-21-uzun", { rapor: "a".repeat(100 * 1024) });
    const g = (await (await ist("/api/paket/2026-11-21-uzun")).json()) as { kontrol_raporu: string };
    expect(Buffer.byteLength(g.kontrol_raporu)).toBe(64 * 1024);
  });

  it("kimlik_saldirilari_ve_listelenmeyenler_404", async () => {
    paketYap("2026-11-21-iyi", { ekler: true });
    paketYap("2026-11-21-videosuz", { video: false });
    paketYap("2026-02-30-takvim");
    fs.symlinkSync(path.join(k.inceleme, "2026-11-21-iyi"), path.join(k.inceleme, "2026-11-22-bag"));
    fs.writeFileSync(path.join(t, "gizli.json"), "{}");
    uygulamaIsleri = { kendi: { paket: path.join(k.inceleme, "2026-11-21-iyi") } };
    for (const kimlik of ["..", "%2e%2e", "%2e%2e%2fisler", "..%2f..%2fisler", "2026-11-21-iyi%2f..", "%2f", "2026-11-21-videosuz", "2026-02-30-takvim", "2026-11-22-bag", "2026-11-21-yok", "2026-11-21-IYI", "x"]) {
      expect((await ist(`/api/paket/${kimlik}`)).status, kimlik).toBe(404);
      expect((await ist(`/api/paket/${kimlik}/medya/video`)).status, `${kimlik}/medya`).toBe(404);
    }
    // uygulamanın kendi işi: aynı paket artık 404 (iş ekranı onu gösterir)
    expect((await ist("/api/paket/2026-11-21-iyi")).status).toBe(404);
  });
});

describe("GET /api/paket/:kimlik/medya/:anahtar", () => {
  beforeEach(() => {
    paketYap("2026-11-21-iyi", { ekler: true });
  });

  it("dort_anahtar_ve_range", async () => {
    const beklenen: [string, string, string][] = [
      ["video", "video/mp4", VIDEO.toString()],
      ["paylas", "video/mp4", "paylas"],
      ["kareler", "image/jpeg", "kareler-jpeg"],
      ["kanca", "image/jpeg", "kanca-jpeg"],
    ];
    for (const [a, tur, ic] of beklenen) {
      const r = await ist(`/api/paket/2026-11-21-iyi/medya/${a}`);
      expect(r.status, a).toBe(200);
      expect(r.headers.get("content-type")).toBe(tur);
      expect(await r.text()).toBe(ic);
    }
    const r = await ist("/api/paket/2026-11-21-iyi/medya/video", { baslik: { Range: "bytes=2-5" } });
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe(`bytes 2-5/${VIDEO.length}`);
    expect(await r.text()).toBe("2345");
    expect((await ist("/api/paket/2026-11-21-iyi/medya/video", { baslik: { Range: "bytes=999-" } })).status).toBe(416);
  });

  it("eksik_ve_bilinmeyen_anahtar_404", async () => {
    fs.rmSync(path.join(k.inceleme, "2026-11-21-iyi", "kontrol", "kareler.jpg"));
    expect((await ist("/api/paket/2026-11-21-iyi/medya/kareler")).status).toBe(404);
    for (const a of ["x", "..%2Fvideo", "iyi.mp4", "YAYIN.md", "%2e%2e"]) expect((await ist(`/api/paket/2026-11-21-iyi/medya/${a}`)).status, a).toBe(404);
  });

  it("bag_ve_kacis_reddedilir", async () => {
    const d = path.join(k.inceleme, "2026-11-21-iyi");
    fs.writeFileSync(path.join(t, "gizli.jpg"), "GIZLI-ICERIK");
    fs.rmSync(path.join(d, "kontrol", "kareler.jpg"));
    fs.symlinkSync(path.join(t, "gizli.jpg"), path.join(d, "kontrol", "kareler.jpg"));
    const r = await ist("/api/paket/2026-11-21-iyi/medya/kareler");
    expect(r.status).toBe(422);
    expect(await r.text()).not.toContain("GIZLI");
    // sert bağ
    fs.linkSync(path.join(d, "kontrol", "kanca-3sn.jpg"), path.join(t, "ikinci.jpg"));
    expect((await ist("/api/paket/2026-11-21-iyi/medya/kanca")).status).toBe(422);
    // ara dizin (kontrol/) bağ
    fs.mkdirSync(path.join(t, "baska"));
    fs.writeFileSync(path.join(t, "baska", "kareler.jpg"), "BASKA");
    fs.rmSync(path.join(d, "kontrol"), { recursive: true });
    fs.symlinkSync(path.join(t, "baska"), path.join(d, "kontrol"));
    const r2 = await ist("/api/paket/2026-11-21-iyi/medya/kareler");
    expect(r2.status).toBe(422);
    expect(await r2.text()).not.toContain("BASKA");
  });

  it("paket_dizini_sonradan_baga_cevrilirse_reddedilir_ya_da_404", async () => {
    const d = path.join(k.inceleme, "2026-11-21-iyi");
    fs.renameSync(d, path.join(t, "tasindi"));
    fs.symlinkSync(path.join(t, "tasindi"), d);
    const s = (await ist("/api/paket/2026-11-21-iyi/medya/video")).status;
    expect([404, 422]).toContain(s);
  });
});

describe("salt okuma", () => {
  it("hicbir_istek_dosya_yazmaz", async () => {
    paketYap("2026-11-21-iyi", { ekler: true, rapor: "r" });
    paketYap("2026-11-22-ikinci");
    fs.mkdirSync(path.join(k.isler, "x"));
    const once = [ozet(k.inceleme), ozet(k.isler), ozet(k.depo)];
    for (const y of ["/api/paketler", "/api/paket/2026-11-21-iyi", "/api/paket/2026-11-21-iyi/medya/video", "/api/paket/2026-11-21-iyi/medya/kareler", "/api/paket/2026-11-22-ikinci", "/api/paket/2026-11-22-ikinci/medya/paylas", "/api/paket/yok"]) await ist(y);
    expect([ozet(k.inceleme), ozet(k.isler), ozet(k.depo)]).toEqual(once);
    // yazma yöntemleri yok
    for (const m of ["POST", "PUT", "DELETE", "PATCH"]) expect((await ist("/api/paketler", { method: m, baslik: { "X-Arayuz": "1" } })).status, m).toBeGreaterThanOrEqual(400);
    expect(ozet(k.inceleme)).toEqual(once[0]);
  });
});

describe("yayinAyristir", () => {
  it("gercek_bicim", () => {
    expect(yayinAyristir(yayinMd("x"))).toEqual({ basliklar: ["Birinci başlık", "İkinci başlık", "Üçüncü başlık"], aciklama: "Açıklama satırı 1\n\nClips:\n- Kanal (etiket): https://example.test/v", sabit_yorum: "Sabit yorum metni" });
  });

  it("aciklamada_cit_gecerse_son_cit_kapanistir", () => {
    const ac = "Önce\n```js\nkod\n```\nSonra";
    expect(yayinAyristir(yayinMd("x", ac))?.aciklama).toBe(ac);
  });

  it("bilinen_bolumler_arasinda_bilinmeyen_baslik_null", () => {
    const tam = yayinMd("x");
    expect(yayinAyristir(tam.replace("## Sabit yorum önerisi", "## Araya giren\n\nmetin\n\n## Sabit yorum önerisi"))).toBeNull();
    expect(yayinAyristir(tam.replace("## Açıklama taslağı", "## Başka\n\n## Açıklama taslağı"))).toBeNull();
    expect(yayinAyristir("## Önce\n\ntext\n" + tam)?.sabit_yorum).toBe("Sabit yorum metni"); // bilinen bölümlerin dışında olan başlıklar serbest
  });

  it("son_bilinen_bolumden_sonra_yalniz_notlar", () => {
    const govde = (yorum: string): string => yayinMd("x").replace("Sabit yorum metni", yorum);
    expect(yayinAyristir(govde("A\n```\n## X\nB"))).toBeNull();
    expect(yayinAyristir(yayinMd("x", undefined, "\n## Başka\n\nmetin"))).toBeNull();
    expect(yayinAyristir(yayinMd("x", undefined, "\n## Notlar\n\nmetin"))?.sabit_yorum).toBe("Sabit yorum metni");
  });

  it("notlar_bolumu_ve_sonraki_baslik_sonlandirir", () => {
    const ek = "\n## Notlar\n\n- ```bir not```\n```\nnot çiti\n```";
    const y = yayinAyristir(yayinMd("x", undefined, ek));
    expect(y?.sabit_yorum).toBe("Sabit yorum metni");
  });

  it("crlf_ve_dosya_sonu_cit", () => {
    const y = yayinAyristir(yayinMd("x").replace(/\n/g, "\r\n"));
    expect(y?.basliklar).toEqual(["Birinci başlık", "İkinci başlık", "Üçüncü başlık"]);
    expect(yayinAyristir(yayinMd("x").trimEnd())?.sabit_yorum).toBe("Sabit yorum metni"); // sondaki satır sonu yok
  });

  it("eksik_ya_da_bozuk_null", () => {
    const tam = yayinMd("x");
    expect(yayinAyristir("")).toBeNull();
    expect(yayinAyristir("# YAYIN\n\nsadece metin\n")).toBeNull();
    expect(yayinAyristir(tam.replace("## Başlık önerileri", "## Baslik"))).toBeNull();
    expect(yayinAyristir(tam.replace("## Açıklama taslağı", "## Aciklama"))).toBeNull();
    expect(yayinAyristir(tam.replace("## Sabit yorum önerisi", "## Yorum"))).toBeNull();
    expect(yayinAyristir(tam.replace("1. Birinci başlık\n2. İkinci başlık\n3. Üçüncü başlık\n", ""))).toBeNull(); // boş liste
    expect(yayinAyristir(tam.replace("2. İkinci başlık", "bu numaralı değil"))).toBeNull(); // bozuk liste
    expect(yayinAyristir(tam.replace("2. İkinci", "5. İkinci"))).toBeNull(); // sıra bozuk
    expect(yayinAyristir(tam.replace(/```\nSabit yorum metni\n```/, "```\nSabit yorum metni\n"))).toBeNull(); // kapanmayan çit
    expect(yayinAyristir(tam + "\n## Sabit yorum önerisi\n\n```\nikinci\n```\n")).toBeNull(); // yinelenen bölüm
    expect(yayinAyristir(tam.replace("```\nSabit yorum metni\n```", "Sabit yorum metni"))).toBeNull(); // çitsiz
  });

  it("ajan_metni_oldugu_gibi_kalir_yorumlanmaz", () => {
    const kotu = "<script>alert(1)</script> [x](javascript:y) **kalın** {{ şablon }}";
    expect(yayinAyristir(yayinMd("x", kotu))?.aciklama).toBe(kotu);
  });

  it("alan_64kb_kesilir", () => {
    const y = yayinAyristir(yayinMd("x", "b".repeat(100 * 1024)));
    expect(Buffer.byteLength(y?.aciklama ?? "")).toBe(64 * 1024);
  });
});
