import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { kanalKokleri, kanallariOku } from "../src/kanallar.js";
import { akisTuru } from "../src/animasyon/bolumler.js";
import { kanalYaz, KESIT } from "./yardimci/kanal.js";

const DEPO = fileURLToPath(new URL("../../", import.meta.url));
const LOGO = "marka/logo/son/easter_egg_lab_logo_800_avatar.png";
const BID_LOGO = "marka/logo/son/before_it_drops_logo_800_youtube_avatar.png";
const PA_LOGO = "marka/logo/plak-arkasi_profil.jpg";
let kok: string;
let depo: string;
let kanallar: string;
let u: Uygulama | undefined;
let cerez: string;

function ayarYaz(varsayilan_kanal?: string): void {
  fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({
    turler: {}, kara_liste: {}, varsayilan_kanal, youtube: { kota: { gunluk: 10000, yukleme_maliyeti: 1600 } },
  }));
}

function baslat(ortam: Record<string, string> = {}): void {
  u = uygulamaKur({
    env: { MOTOR_DEPO: depo, MOTOR_KANALLAR: kanallar, ARAYUZ_TEST: "1", MOTOR_MUZIK: path.join(kok, "muzik"),
      ANAHTAR_ZINCIRI: "bellek", ...ortam },
    ajan: { calistir: async () => { throw new Error("ajan çağrılmamalı"); } },
  });
  cerez = u.oturum.degistir(u.oturum.tekKullanimlik)!;
}

function istek(yol: string, kanal?: string, govde?: object): Promise<Response> {
  return Promise.resolve(u!.app.request(yol, {
    headers: { Host: `127.0.0.1:${u!.port}`, Cookie: `arayuz_oturum=${cerez}`,
      ...(kanal === undefined ? {} : { "X-Kanal": kanal }), "X-Arayuz": "1", "Content-Type": "application/json" },
    method: govde === undefined ? "GET" : "POST",
    ...(govde === undefined ? {} : { body: JSON.stringify(govde) }),
  }));
}

beforeEach(() => {
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kanallar-")));
  depo = path.join(kok, "depo");
  kanallar = path.join(kok, "kanal-tanimlari");
  fs.mkdirSync(depo);
  ayarYaz();
  kanalYaz(kanallar, KESIT.kimlik, { ...KESIT, marka: { logo: LOGO, renkler: {} } });
  for (const kimlik of ["before-it-drops", "plak-arkasi"]) {
    const hedef = path.join(kanallar, kimlik);
    fs.mkdirSync(hedef);
    fs.copyFileSync(path.join(DEPO, "kanallar", kimlik, "kanal.json"), path.join(hedef, "kanal.json"));
  }
  for (const [kimlik, logo] of [["before-it-drops", BID_LOGO], ["easter-egg-lab", LOGO], ["plak-arkasi", PA_LOGO]] as const) {
    const hedef = path.join(kanallar, kimlik, logo);
    fs.mkdirSync(path.dirname(hedef), { recursive: true });
    fs.copyFileSync(path.join(DEPO, "kanallar", kimlik, logo), hedef);
  }
});

afterEach(async () => {
  await u?.kapat();
  u = undefined;
  fs.rmSync(kok, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("§4.23 kanal seçimi", () => {
  it("depodaki EEL ve iki taslak kanalın üretim bilgilerini yükler", () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { kanallar: tanimlar, varsayilanKanal } = kanallariOku(DEPO, { MOTOR_KANALLAR: kanallar, ARAYUZ_TEST: "0" });
    expect(tanimlar).toEqual([
      expect.objectContaining({ kimlik: "before-it-drops", kullanici_adi: null,
        marka: expect.objectContaining({ logo: BID_LOGO }),
        animasyon: { akis: "bid", motor: "animasyon/lemo-opuscar", araclar: "animasyon/araclar", profil: "animasyon/profiller/shorts-reels.json",
          siniflar: expect.objectContaining({ "film-dizi": { program_adi: "Before the Premiere", acik: true } }) },
        yayin: expect.objectContaining({ instagram: "paket; paylaşımı kullanıcı yapar" }) }),
      expect.objectContaining({ kimlik: "easter-egg-lab", dil: "en",
        marka: { logo: LOGO, renkler: {} }, yayin: { youtube_kanal_kimligi: null, sabit_hashtag: [], kategori: "20", cocuklara_ozel: false } }),
      expect.objectContaining({ kimlik: "plak-arkasi",
        marka: expect.objectContaining({ logo: PA_LOGO }),
        animasyon: { akis: "pa", motor: "animasyon/lemo-opuscar", araclar: "animasyon/araclar/pa", profil: "animasyon/profiller/reels-tr.json" } }),
    ]);
    expect(uyari).not.toHaveBeenCalled();
    expect(varsayilanKanal?.kimlik).toBe("easter-egg-lab");
    if (varsayilanKanal?.uretim_turu !== "kesit") throw new Error("varsayılan kesit kanalı bulunamadı");
    const eel = path.join(DEPO, "kanallar", "easter-egg-lab");
    expect(kanalKokleri(varsayilanKanal, DEPO)).toEqual({
      depo: DEPO.replace(/\/$/, ""), isler: path.join(eel, "isler"), inceleme: path.join(eel, "inceleme"),
      kuyruk: path.join(eel, "kuyruk"), kesif: path.join(eel, "kesif"), islenen: path.join(eel, "islenen.jsonl"),
    });
  });

  it("sınıflı eski taslağı BID sayar ve akışsız sınıfsız tanımı atlar", async () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const kanal of ["before-it-drops", "plak-arkasi"]) {
      const yol = path.join(kanallar, kanal, "kanal.json");
      const taslak = JSON.parse(fs.readFileSync(yol, "utf8"));
      delete taslak.animasyon;
      fs.writeFileSync(yol, JSON.stringify(taslak));
    }
    const envanter = kanallariOku(depo, { MOTOR_KANALLAR: kanallar, ARAYUZ_TEST: "1" });
    const bid = envanter.kanallar.find(({ kimlik }) => kimlik === "before-it-drops");
    if (bid?.uretim_turu !== "animasyon") throw new Error("BID bulunamadı");
    expect(akisTuru(bid)).toBe("bid");
    expect(envanter.kanallar.some(({ kimlik }) => kimlik === "plak-arkasi")).toBe(false);
    expect(uyari).toHaveBeenCalledExactlyOnceWith("geçersiz kanal tanımı atlandı: plak-arkasi");
    baslat();
    expect((await istek("/api/animasyon/siniflar", "before-it-drops")).status).toBe(200);
    const { kanallar: satirlar } = await (await istek("/api/kanallar")).json();
    expect(satirlar.find(({ kimlik }: { kimlik: string }) => kimlik === "before-it-drops")?.akis).toBe("bid");
  });

  it("BID ve PA profil logolarını sunar", async () => {
    baslat();
    const bid = await istek("/api/kanal/before-it-drops/logo");
    expect(bid.status).toBe(200);
    expect(bid.headers.get("content-type")).toBe("image/png");
    expect((await bid.arrayBuffer()).byteLength).toBeGreaterThan(0);
    const pa = await istek("/api/kanal/plak-arkasi/logo");
    expect(pa.status).toBe(200);
    expect(pa.headers.get("content-type")).toBe("image/jpeg");
  });

  it("üç kanalın tanımını sunar, bozuk dosyayı uyarıyla atlar", async () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    const bozuk = path.join(kanallar, "bozuk");
    fs.mkdirSync(bozuk);
    fs.writeFileSync(path.join(bozuk, "kanal.json"), "{");
    baslat();
    const r = await istek("/api/kanallar", "../yok");
    expect(r.status).toBe(200);
    const ornek = JSON.parse(fs.readFileSync(new URL("../ornekler/v3/kanallar.json", import.meta.url), "utf8"));
    expect(await r.json()).toEqual(ornek);
    expect(uyari).toHaveBeenCalledWith(expect.stringContaining("bozuk"));
  });

  it("varsayılan kesit kanalı MOTOR_ISLER ile verilen açılış kökünde çalışır", async () => {
    ayarYaz("easter-egg-lab");
    const isler = path.join(kok, "harici-isler");
    baslat({ MOTOR_ISLER: isler });
    expect(u?.k.isler).toBe(fs.realpathSync(isler));
    for (const kanal of [undefined, "easter-egg-lab"]) {
      const r = await istek("/api/durum", kanal);
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ kanal: "easter-egg-lab", isler: [] });
    }
  });

  it("varsayılan animasyonken tek kesit kanalı MOTOR_ISLER açılış kökünde çalışır", async () => {
    ayarYaz("before-it-drops");
    const isler = path.join(kok, "harici-isler");
    baslat({ MOTOR_ISLER: isler });
    expect(u?.k.isler).toBe(fs.realpathSync(isler));
    expect(await (await istek("/api/kanallar")).json()).toMatchObject({ varsayilan: "before-it-drops" });
    expect((await istek("/api/durum")).status).toBe(409);
    const durum = await istek("/api/durum", "easter-egg-lab");
    expect(durum.status).toBe(200);
    expect(await durum.json()).toMatchObject({ kanal: "easter-egg-lab", isler: [] });
  });

  it("bilinmeyen varsayılan için uyarır ve ilk kesit kanalını seçer", () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    ayarYaz("yok");
    const bulunan = kanallariOku(depo, { MOTOR_KANALLAR: kanallar, ARAYUZ_TEST: "1" });
    expect(bulunan.varsayilanKanal?.kimlik).toBe("easter-egg-lab");
    expect(uyari).toHaveBeenCalledWith(expect.stringContaining("varsayılan"));
  });

  it("tam şemada geçersiz logo ve hashtag öğelerini uyarıyla atar", async () => {
    const uyari = vi.spyOn(console, "warn").mockImplementation(() => {});
    kanalYaz(kanallar, KESIT.kimlik, { ...KESIT, marka: { logo: "logo.webp", renkler: {} },
      yayin: { ...KESIT.yayin, sabit_hashtag: ["#Örnek1", "eksik", "#alt_cizgi", "#" + "a".repeat(40)] } });
    const bulunan = kanallariOku(depo, { MOTOR_KANALLAR: kanallar, ARAYUZ_TEST: "1" });
    expect(bulunan.varsayilanKanal).toMatchObject({ marka: { logo: null }, yayin: { sabit_hashtag: ["#Örnek1"] } });
    expect(uyari).toHaveBeenCalledWith(expect.stringContaining("logo"));
    expect(uyari).toHaveBeenCalledWith(expect.stringContaining("hashtag"));
  });

  it.each(["tanim", "dizin"])("bütünlük kapısı kanal envanterini korur (%s)", async (degisiklik) => {
    baslat();
    const bolumler = path.join(kanallar, "before-it-drops", "bolumler");
    fs.mkdirSync(bolumler);
    await expect(u!.butunluk.korumali([], async () => {
      fs.writeFileSync(path.join(bolumler, ".oner.json"), "{}");
    })).resolves.toBeUndefined();
    await expect(u!.butunluk.korumali([], async () => {
      if (degisiklik === "tanim") fs.appendFileSync(path.join(kanallar, "plak-arkasi", "kanal.json"), "\n");
      else fs.mkdirSync(path.join(kanallar, "yeni-kanal"));
    })).rejects.toMatchObject({ depoDuzeyi: true });
    expect(u!.butunluk.kilitli).toBe(true);
  });

  it("başlık yokken varsayılanı, geçersiz veya bilinmeyen başlıkta kanal_yok döndürür", async () => {
    baslat();
    expect(await (await istek("/api/durum")).json()).toMatchObject({ kanal: "easter-egg-lab", isler: [], kesifler: [] });
    for (const kanal of ["", "../easter-egg-lab", "EEL", "a".repeat(65), "yok"]) {
      const r = await istek("/api/is/ornek", kanal);
      expect(r.status).toBe(404);
      expect(await r.json()).toMatchObject({ kod: "kanal_yok" });
    }
  });

  it("geçerli varsayılan kalmadığında envanteri açık tutar", async () => {
    ayarYaz("yok");
    fs.rmSync(path.join(kanallar, "easter-egg-lab", "kanal.json"));
    baslat();
    expect(await (await istek("/api/kanallar")).json()).toMatchObject({ varsayilan: null });
    const r = await istek("/api/durum");
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ kod: "kanal_yok" });
  });

  it("başlangıç kökleriyle uyuşmayan kesit kanalını reddeder", async () => {
    kanalYaz(kanallar, "ayni", { ...KESIT, kimlik: "ayni" });
    kanalYaz(kanallar, "ikinci", { ...KESIT, kimlik: "ikinci", kesit: { kokler: { ...KESIT.kesit.kokler, isler: "baska/isler" } } });
    baslat();
    expect((await istek("/api/durum", "ayni")).status).toBe(200);
    const r = await istek("/api/is/ornek", "ikinci");
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ kod: "kanal_desteklenmiyor" });
  });

  it("animasyon kanalında kesit uçlarını kapatır ve ortak uçlarda başlığı yok sayar", async () => {
    ayarYaz("before-it-drops");
    baslat();
    expect(await (await istek("/api/kanallar")).json()).toMatchObject({ varsayilan: "before-it-drops" });
    for (const yol of ["/api/is/ornek", "/api/kesif/ornek", "/api/durum", "/api/paketler", "/api/stiller", "/api/marka", "/api/todolar", "/api/bakim", "/api/galeri"]) {
      const r = await istek(yol, "before-it-drops");
      expect(r.status, yol).toBe(409);
      expect(await r.json()).toMatchObject({ kod: "uretim_turu" });
    }
    expect((await istek("/api/durum")).status).toBe(409);
    expect((await istek("/api/durum", "easter-egg-lab")).status).toBe(200);
    for (const yol of ["/api/yetenekler", "/api/kanallar", "/api/oncelik", "/api/uretim", "/api/ajan/modeller", "/api/youtube", "/api/youtube/bagla"]) {
      expect((await istek(yol, "../yok")).status, yol).toBe(200);
    }
  });

  it("kuyruğu seçili kanala göre gösterir, başka kanalın sırasına yazmaz", async () => {
    baslat();
    const calisan = u!.sira.ekle("is:biri", (sinyal) => new Promise<void>((coz) => sinyal.addEventListener("abort", () => coz())));
    const bekleyen = u!.sira.ekle("is:digeri", async () => {});
    try {
      expect(await (await istek("/api/kuyruk")).json()).toMatchObject({
        calisan: { etiket: "is:biri", kanal: "easter-egg-lab" },
        bekleyenler: [{ etiket: "is:digeri", kanal: "easter-egg-lab" }],
      });
      expect(await (await istek("/api/kuyruk", "before-it-drops")).json()).toEqual({ calisan: null, calisanlar: [], bekleyenler: [] });
      const r = await istek("/api/kuyruk/sirala", "before-it-drops", { etiketler: ["is:digeri"] });
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ kod: "kuyruk_degisti" });
    } finally {
      u!.sira.iptal("is:biri");
      await Promise.all([calisan, bekleyen]);
    }
  });

  it("depo dışına çıkan kesit kökünü ve .. bileşenini atlar", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    fs.symlinkSync(kok, path.join(depo, "bag"));
    for (const [kimlik, isler] of [["dis", "bag/dis"], ["gecis", "alt/../isler"], ["mutlak", kok]]) {
      kanalYaz(kanallar, kimlik!, { ...KESIT, kimlik, kesit: { kokler: { ...KESIT.kesit.kokler, isler } } });
    }
    baslat();
    expect((await (await istek("/api/kanallar")).json()).kanallar.map((k: { kimlik: string }) => k.kimlik))
      .toEqual(["before-it-drops", "easter-egg-lab", "plak-arkasi"]);
  });
});

describe("EEL açılış koruması", () => {
  const eelKoku = "kanallar/easter-egg-lab";
  function veriYaz(goreli: string): void {
    const yol = path.join(depo, goreli);
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, "{}\n");
  }

  it.each([
    ["isler/deneme/is.json", "MOTOR_ISLER"],
    ["inceleme/deneme/paket.json", "MOTOR_INCELEME"],
    ["kesif/deneme.json", "MOTOR_KESIF"],
    ["kuyruk/rdr2/onaylanan.jsonl", "MOTOR_KUYRUK"],
    ["islenen.jsonl", "MOTOR_ISLENEN"],
    ["izin/izinler.jsonl", "MOTOR_IZIN"],
  ])("eski %s ile yazmadan durur, yalnız ilgili ortam ayarıyla açılır", (eski, ayar) => {
    veriYaz(eski);
    expect(() => baslat({ MOTOR_MARKA: path.join(kok, "marka") })).toThrow(/^EEL verisi eski konumda; önce python3 bin\/eel_tasi\.py --kuru, sonra --uygula/);
    expect(fs.existsSync(path.join(depo, eelKoku))).toBe(false);
    expect(() => baslat({ [ayar]: path.join(kok, "gecici-kok") })).not.toThrow();
  });

  it("boş eski islenen.jsonl veri sayılmaz (taşıma betiğiyle aynı kural)", () => {
    fs.writeFileSync(path.join(depo, "islenen.jsonl"), "");
    expect(() => baslat({ MOTOR_MARKA: path.join(kok, "marka") })).not.toThrow();
  });

  it("farklı köklerde olsa da iki konumdaki veriyi bildirir", () => {
    veriYaz("izin/izinler.jsonl");
    veriYaz(`${eelKoku}/kesif/deneme.json`);
    expect(() => baslat()).toThrow(/^EEL verisi iki konumda; eski ve yeni kökü elle karşılaştır/);
  });

  it.each(["uygulanıyor", "geri alınıyor"])("yarım taşıma (%s) veri bulunmasa bile açılışı engeller", (durum) => {
    const yol = path.join(depo, eelKoku, ".tasima.json");
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, JSON.stringify({ durum }));
    expect(() => baslat()).toThrow(expect.objectContaining({ message: expect.stringContaining(`Denetlenen depo (MOTOR_DEPO): ${depo}`) }));
    expect(() => baslat()).toThrow(/EEL taşıması yarım kaldı.*eel_tasi\.py --geri/);
    expect(() => baslat({ MOTOR_ISLER: path.join(kok, "i"), MOTOR_INCELEME: path.join(kok, "n"),
      MOTOR_KUYRUK: path.join(kok, "k"), MOTOR_KESIF: path.join(kok, "e"), MOTOR_ISLENEN: path.join(kok, "s"),
      MOTOR_IZIN: path.join(kok, "z") })).not.toThrow();
  });

  it("taşıma örnek kilidi alınırken başlarsa açılışı durdurur ve kilidi bırakır", () => {
    const yol = path.join(depo, eelKoku, ".tasima.json");
    const kilit = path.join(depo, eelKoku, "isler", ".arayuz.kilit");
    const bagla = fs.linkSync;
    vi.spyOn(fs, "linkSync").mockImplementation((kaynak, hedef) => {
      bagla(kaynak, hedef);
      if (hedef === kilit) fs.writeFileSync(yol, JSON.stringify({ durum: "uygulanıyor" }));
    });
    expect(() => baslat()).toThrow(/EEL taşıması yarım kaldı/);
    expect(fs.existsSync(kilit)).toBe(false);
  });

  it("eski izli şablonlar varken yeni yerleşimde açılır", () => {
    veriYaz("kuyruk/ONAY.md");
    veriYaz("izin/SABLON.md");
    veriYaz(`${eelKoku}/islenen.jsonl`);
    fs.writeFileSync(path.join(depo, eelKoku, ".tasima.json"), JSON.stringify({ durum: "tamamlandı" }));
    baslat();
    expect(u?.k.isler).toBe(path.join(depo, eelKoku, "isler"));
    expect(fs.existsSync(path.join(depo, "isler"))).toBe(false);
  });

  it("EEL kanal dizini sembolik bağsa bağın hedefinde iş dizini açmaz", () => {
    const hedef = path.join(kok, "baska-kanal");
    fs.mkdirSync(hedef);
    fs.mkdirSync(path.join(depo, "kanallar"));
    fs.symlinkSync(hedef, path.join(depo, eelKoku));
    expect(() => baslat()).toThrow(/EEL kökü sembolik bağ/);
    expect(fs.readdirSync(hedef)).toEqual([]);
  });
});

describe("kanal logosu", () => {
  it("EEL logo yolunu diğer kanallar gibi kendi klasöründen çözer", async () => {
    const logo = path.join(kanallar, "easter-egg-lab", LOGO);
    const bid = path.join(kanallar, "before-it-drops");
    const tanim = JSON.parse(fs.readFileSync(path.join(bid, "kanal.json"), "utf8"));
    kanalYaz(kanallar, "before-it-drops", { ...tanim, marka: { logo: "logo.svg" } });
    fs.writeFileSync(path.join(bid, "logo.svg"), "<svg/>");
    baslat();
    const envanter = await (await istek("/api/kanallar")).json();
    expect(envanter.kanallar).toEqual(expect.arrayContaining([
      expect.objectContaining({ kimlik: "easter-egg-lab", logo: "/api/kanal/easter-egg-lab/logo" }),
      expect.objectContaining({ kimlik: "plak-arkasi", logo: "/api/kanal/plak-arkasi/logo" }),
    ]));
    const r = await istek("/api/kanal/easter-egg-lab/logo", "bilinmeyen");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/png");
    expect(Buffer.from(await r.arrayBuffer())).toEqual(fs.readFileSync(logo));
    const svg = await istek("/api/kanal/before-it-drops/logo");
    expect(svg.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(await svg.text()).toBe("<svg/>");
  });

  it.each(["../depo.png", "logo.png", "bag/logo.png", "sert-bag.jpg", "logo.html", "yok.svg", null])("güvenli logo yoksa 404 (%s)", async (logo) => {
    const bid = path.join(kanallar, "before-it-drops");
    const tanim = JSON.parse(fs.readFileSync(path.join(bid, "kanal.json"), "utf8"));
    kanalYaz(kanallar, "before-it-drops", { ...tanim, marka: { logo } });
    fs.writeFileSync(path.join(kanallar, "depo.png"), "dış dosya");
    fs.writeFileSync(path.join(bid, "logo.html"), "<html/>");
    fs.symlinkSync("../depo.png", path.join(bid, "logo.png"));
    fs.symlinkSync("..", path.join(bid, "bag"));
    fs.linkSync(path.join(kanallar, "depo.png"), path.join(bid, "sert-bag.jpg"));
    baslat();
    expect((await istek("/api/kanal/before-it-drops/logo")).status).toBe(404);
    const envanter = await (await istek("/api/kanallar")).json();
    expect(envanter.kanallar).toContainEqual(expect.objectContaining({ kimlik: "before-it-drops", logo: null }));
    expect((await istek("/api/kanal/..%2Fbefore-it-drops/logo")).status).toBe(404);
  });
});
