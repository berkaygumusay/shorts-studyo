import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { isOku, isYaz } from "../src/durum.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { IsKaydiSemasi, type IsKaydi } from "../src/tipler.js";

const AYAR = new URL("../../ayar.json", import.meta.url);
const ORNEK = new URL("../ornekler/v3/is.json", import.meta.url);
const PARCA = "m-abcdefghij";
const SFX = "m-jihgfedcba";
const CEREZ = "b".repeat(64);
const VARSAYILAN_MARKA = { stil: null, vurgu: null, acilis: null, not: "", sfx: { kimlik: null, db: -18 } };
const LISANS = { tur: "CC BY 4.0", kaynak: "https://example.test/track", not: "Credit: A & B" };
const OGE = { kimlik: PARCA, ad: "Parça", sanatci: "A & B", tur: "muzik", sure_sn: 128.4, lisans: LISANS, bpm: null, kullanim: 0, eklendi: "2026-11-25T18:00:00+00:00" };

let t: string;
let kitaplik: string;
let app: Uygulama;
let argvler: string[][];
let ortamlar: Record<string, string>[];
let yanitlar: Record<string, { kod: number; out: string; err: string }>;
let liste: { gelen_dizin: string; ogeler: unknown[]; gelen: { dosya: string; boyut: number }[] };

const basarili = (out: unknown) => ({ kod: 0, out: JSON.stringify(out), err: "" });
const calistirici: Calistirici = async (_komut, argv, o) => {
  argvler.push(argv);
  ortamlar.push(o.env);
  o.basladi?.(123);
  return yanitlar[argv[1]!] ?? basarili(liste);
};

function isKur(ek: Partial<IsKaydi> = {}): IsKaydi {
  const ornek = IsKaydiSemasi.parse(JSON.parse(fs.readFileSync(ORNEK, "utf8")).kayit);
  const adimlar = { ...ornek.adimlar, seslendir: "bekliyor", sik: "bekliyor", zaman: "bekliyor", muzik: "bekliyor", kurgu: "bekliyor",
    kur: "bekliyor", kontrol: "bekliyor", paket: "bekliyor", temizlik: "bekliyor" } as const;
  const kayit: IsKaydi = { ...ornek, asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null, cekimler_sha: null, paket: null, adimlar, ...ek };
  isYaz(app.k, "iyi", kayit);
  return kayit;
}

function ist(yol: string, govde?: unknown, ek: Record<string, string> = {}, oturum = true): Promise<Response> {
  const adres = `127.0.0.1:${app.port}`;
  return Promise.resolve(app.app.request(`http://${adres}${yol}`, {
    method: govde === undefined ? "GET" : "POST",
    headers: { Host: adres, ...(oturum ? { Cookie: `arayuz_oturum=${CEREZ}` } : {}),
      ...(govde === undefined ? {} : { "X-Arayuz": "1", "Content-Type": "application/json" }), ...ek },
    body: govde === undefined ? undefined : JSON.stringify(govde),
  }));
}

async function govde(yol: string, veri?: unknown): Promise<unknown> {
  const r = await ist(yol, veri);
  expect(r.status).toBe(200);
  return r.json();
}

function engel() {
  let birak!: () => void;
  const bekleme = new Promise<void>((coz) => { birak = coz; });
  return { bekleme, birak };
}

beforeEach(() => {
  t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "stil-muzik-")));
  kitaplik = path.join(t, "kitaplık");
  fs.mkdirSync(path.join(kitaplik, "parcalar"), { recursive: true });
  fs.copyFileSync(AYAR, path.join(t, "ayar.json"));
  kesitKanaliYaz(t);
  argvler = [];
  ortamlar = [];
  yanitlar = {};
  liste = { gelen_dizin: path.join(t, "baska", "gelen"), ogeler: [{ ...OGE, dosya: "motor/ozel.wav", sha256: "sha" }, { ...OGE, kimlik: SFX, tur: "sfx" }], gelen: [{ dosya: "x.wav", boyut: 1024 }] };
  app = uygulamaKur({
    env: { ARAYUZ_TEST: "1", UV_OFFLINE: "1", MOTOR_DEPO: t, MOTOR_MUZIK: "kitaplık" },
    calistirici,
    ajan: { calistir: async () => { throw new Error("ajan çalışmamalı"); } },
    rastgele: () => CEREZ,
  });
  app.oturum.degistir(CEREZ);
});

afterEach(async () => {
  await app.kapat();
  fs.rmSync(t, { recursive: true, force: true });
});

describe("stil ve marka", () => {
  it("hazırları ayar sırasıyla, birleştirilmiş RGB ve altyazıyla döner; bozuk/aşırı büyük dosya boş liste verir", async () => {
    const { ogeler } = await govde("/api/stiller") as { ogeler: { kimlik: string; hazir: boolean; varsayilan: boolean; renkler: Record<string, string> }[] };
    expect(ogeler.map((o) => o.kimlik)).toEqual(["klasik", "temiz", "sinema", "vurgulu"]);
    expect(ogeler.filter((o) => o.varsayilan).map((o) => o.kimlik)).toEqual(["klasik"]);
    for (const o of ogeler) {
      expect(o.hazir).toBe(true);
      for (const renk of Object.values(o.renkler)) expect(renk).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    expect(ogeler[1]).toMatchObject({ renkler: { vurgu: "#FFD400" }, altyazi: { boyut: 80, buyuk_harf: false, agirlik: "ExtraBold", etkin_renk: "vurgu" } });
    const ayar = JSON.parse(fs.readFileSync(AYAR, "utf8"));
    ayar.stil.hazirlar.temiz.degisiklik.renkler = { vurgu: [1, 2, 3] };
    fs.writeFileSync(path.join(t, "ayar.json"), JSON.stringify(ayar));
    expect(await govde("/api/stiller")).toMatchObject({ ogeler: [expect.anything(), { renkler: { vurgu: "#010203", beyaz: "#FFFFFF" } }, expect.anything(), expect.anything()] });
    for (const icerik of ["{", "{}", JSON.stringify(ayar) + " ".repeat(1024 * 1024)]) {
      fs.writeFileSync(path.join(t, "ayar.json"), icerik);
      expect(await govde("/api/stiller")).toEqual({ ogeler: [] });
    }
  });

  it("varsayılanları, katı gövdeyi ve hazır/açılış kimliği doğrulamasını uygular", async () => {
    expect(await govde("/api/marka")).toEqual(VARSAYILAN_MARKA);
    for (const veri of [{ stil: "yok" }, { acilis: "yok" }]) expect((await ist("/api/marka", veri)).status).toBe(422);
    for (const veri of [{ x: "y" }, { vurgu: "#000" }, { not: "a".repeat(501) }]) expect((await ist("/api/marka", veri)).status).toBe(400);
    fs.writeFileSync(path.join(t, "ayar.json"), JSON.stringify({ stil: JSON.parse(fs.readFileSync(AYAR, "utf8")).stil }));
    expect((await ist("/api/marka", { acilis: "soru-karti" })).status).toBe(422);
    expect(await govde("/api/marka", { acilis: null })).toEqual(VARSAYILAN_MARKA);
  });

  it("sıra meşgulken değişiklikleri birleştirir ve boşalınca diske yazar", async () => {
    const { bekleme, birak } = engel();
    void app.sira.ekle("kapı", () => bekleme);
    const yol = path.join(app.k.isler, ".arayuz-marka.json");
    const yeni = { stil: "temiz", vurgu: "#0a10ff", acilis: "soru-karti", not: "Metin", sfx: VARSAYILAN_MARKA.sfx };
    try {
      await govde("/api/marka", { stil: yeni.stil, acilis: yeni.acilis });
      expect(await govde("/api/marka", { vurgu: yeni.vurgu, not: yeni.not })).toEqual(yeni);
      expect(await govde("/api/marka")).toEqual(yeni);
      expect(fs.existsSync(yol)).toBe(false);
    } finally {
      birak();
    }
    await app.sira.bosalt();
    expect(JSON.parse(fs.readFileSync(yol, "utf8"))).toEqual(yeni);
  });

  it("iş stilini çalışırken belleğe kabul eder ve donmuş tabloda reddeder", async () => {
    const kayit = isKur({ asama: "uretim", durum: "calisiyor" });
    const { bekleme, birak } = engel();
    void app.sira.ekle("is:iyi", () => bekleme);
    try {
      expect((await ist("/api/is/iyi/stil", { stil: "yok" })).status).toBe(422);
      expect(await govde("/api/is/iyi/stil", { stil: "sinema" })).toMatchObject({ stil: "sinema", durum: "calisiyor" });
      expect(await govde("/api/is/iyi")).toMatchObject({ stil: "sinema", muzik: null });
      expect(isOku(app.k, "iyi")).not.toHaveProperty("stil");
    } finally {
      birak();
    }
    await app.sira.bosalt();
    expect(isOku(app.k, "iyi")?.stil).toBe("sinema");
    for (const ek of [{ asama: "bitti" as const }, { adimlar: { ...kayit.adimlar, kurgu: "bitti" as const } }]) {
      isKur(ek);
      const r = await ist("/api/is/iyi/stil", { stil: null });
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ kod: "is_bitti" });
    }
  });
});

describe("müzik", () => {
  const al = { dosya: "parça & ses.wav", ad: "Bir parça", sanatci: "A & B", lisans: LISANS, tur: "sfx" };
  const listeGovdesi = () => ({ ...liste, ogeler: [OGE, { ...OGE, kimlik: SFX, tur: "sfx" }] });

  it("listeyi sıra dışında şemayla okur, iç alanları atar ve süreç kaydına girmez", async () => {
    expect(fs.statSync(path.join(kitaplik, "gelen")).isDirectory()).toBe(true);
    expect(fs.statSync(path.join(kitaplik, ".kilit")).isFile()).toBe(true);
    expect(argvler).toEqual([]);
    const kayit = { basladi: vi.fn(), bitti: vi.fn() };
    const motor = new Motor(app.k, calistirici, {}, undefined, { surecKaydi: kayit });
    const { bekleme, birak } = engel();
    void app.sira.ekle("kapı", () => bekleme);
    try {
      expect(await govde("/api/muzik")).toEqual(listeGovdesi());
      await motor.muzikListe();
      expect(argvler).toEqual([["muzik", "liste"], ["muzik", "liste"]]);
      expect(kayit.basladi).not.toHaveBeenCalled();
      expect(kayit.bitti).not.toHaveBeenCalled();
      yanitlar.liste = basarili({ ...liste, ogeler: [{ ...OGE, sure_sn: "uzun" }] });
      expect((await ist("/api/muzik")).status).toBe(500);
    } finally {
      birak();
    }
  });

  it("al ve sil sırada çalışır; tam argv, doğrulama ve motor çıkış kodları", async () => {
    const { bekleme, birak } = engel();
    void app.sira.ekle("kapı", () => bekleme);
    const alIstegi = ist("/api/muzik/al", al);
    try {
      await vi.waitFor(() => expect(app.sira.bekleyenler()).toHaveLength(1));
      expect(argvler).toEqual([]);
    } finally {
      birak();
    }
    const alSonucu = await alIstegi;
    expect(alSonucu.status).toBe(200);
    expect(await alSonucu.json()).toEqual(listeGovdesi());
    expect(argvler[0]).toEqual(["muzik", "al", al.dosya, "--ad", al.ad, "--sanatci", al.sanatci, "--lisans-tur", LISANS.tur,
      "--lisans-kaynak", LISANS.kaynak, "--lisans-not", LISANS.not, "--tur", "sfx"]);
    expect(ortamlar[0]?.MOTOR_MUZIK).toBe(kitaplik);

    for (const dosya of ["../a.wav", ".gizli.wav", "x\\y.wav", "a".repeat(201)]) {
      expect((await ist("/api/muzik/al", { ...al, dosya })).status).toBe(400);
    }
    expect((await ist("/api/muzik/al", { ...al, lisans: { ...LISANS, tur: " " } })).status).toBe(422);
    yanitlar.al = { kod: 2, err: "muzik: geçersiz lisans\n", out: "" };
    const red = await ist("/api/muzik/al", al);
    expect(red.status).toBe(422);
    expect(await red.json()).toEqual({ hata: "muzik: geçersiz lisans" });
    expect((await ist("/api/muzik/KOtu/sil", {})).status).toBe(400);
    expect((await ist(`/api/muzik/${PARCA}/sil`, { x: 1 })).status).toBe(400);
    expect(await govde(`/api/muzik/${PARCA}/sil`, {})).toEqual(listeGovdesi());
    expect(argvler.at(-1)).toEqual(["muzik", "sil", PARCA]);
    yanitlar.sil = { kod: 3, err: "muzik: parca kullanimda", out: "" };
    const cakisma = await ist(`/api/muzik/${PARCA}/sil`, {});
    expect(cakisma.status).toBe(409);
    expect(await cakisma.json()).toMatchObject({ kod: "kullanimda" });
  });

  it("katalogdaki WAV dosyasını açık kitaplık kökünden ve Range ile verir; bağları reddeder", async () => {
    const dizin = path.join(kitaplik, "parcalar");
    const yol = path.join(dizin, `${PARCA}.wav`);
    fs.writeFileSync(yol, "012345");
    fs.writeFileSync(path.join(dizin, "m-9999999999.wav"), "gizli");
    expect((await ist("/api/muzik/m-9999999999/medya")).status).toBe(404);
    expect((await ist("/api/muzik/KOtu/medya")).status).toBe(400);
    const tam = await ist(`/api/muzik/${PARCA}/medya`);
    expect(tam.status).toBe(200);
    expect(tam.headers.get("Content-Type")).toBe("audio/wav");
    expect(await tam.text()).toBe("012345");
    const kismi = await ist(`/api/muzik/${PARCA}/medya`, undefined, { Range: "bytes=1-3" });
    expect(kismi.status).toBe(206);
    expect(kismi.headers.get("Content-Range")).toBe("bytes 1-3/6");
    expect(await kismi.text()).toBe("123");
    const dis = path.join(t, "dis.wav");
    fs.renameSync(yol, dis);
    fs.symlinkSync(dis, yol);
    expect((await ist(`/api/muzik/${PARCA}/medya`)).status).toBe(422);
    fs.unlinkSync(yol);
    fs.linkSync(dis, yol);
    expect((await ist(`/api/muzik/${PARCA}/medya`)).status).toBe(422);
    fs.unlinkSync(yol);
    fs.renameSync(dizin, path.join(t, "dis"));
    fs.renameSync(dis, path.join(t, "dis", `${PARCA}.wav`));
    fs.symlinkSync(path.join(t, "dis"), dizin);
    expect((await ist(`/api/muzik/${PARCA}/medya`)).status).toBe(422);
  });

  it("işe yalnız müzik seçer, aralıkları doğrular ve bitmiş render'ı reddeder", async () => {
    const kayit = isKur();
    for (const muzik of [SFX, "m-9999999999"]) expect((await ist("/api/is/iyi/muzik", { muzik })).status).toBe(422);
    for (const veri of [{ muzik: null, db: -31 }, { muzik: null, ofset: 601 }]) expect((await ist("/api/is/iyi/muzik", veri)).status).toBe(400);
    const secim = await ist("/api/is/iyi/muzik", { muzik: PARCA, db: -15, ofset: 7 });
    expect(secim.status).toBe(202);
    expect(await secim.json()).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", muzik_secim: { kimlik: PARCA, db: -15, ofset: 7 } });
    expect(argvler.every((argv) => argv[1] === "liste")).toBe(true);
    expect(await govde("/api/is/iyi")).toMatchObject({ muzik: null });
    const ses = path.join(app.k.isler, "iyi", "ses");
    fs.mkdirSync(ses);
    fs.writeFileSync(path.join(ses, "muzik.json"), JSON.stringify({ ...OGE, gecici: false }));
    expect(await govde("/api/is/iyi")).toMatchObject({ muzik: { kimlik: PARCA, ad: OGE.ad, gecici: false } });
    fs.writeFileSync(path.join(ses, "muzik.json"), JSON.stringify({ gecici: true }));
    expect(await govde("/api/is/iyi")).toMatchObject({ muzik: { kimlik: null, ad: null, gecici: true } });
    for (const ek of [{ asama: "bitti" as const }, { adimlar: { ...kayit.adimlar, kur: "bitti" as const } }]) {
      isKur(ek);
      const r = await ist("/api/is/iyi/muzik", { muzik: null });
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ kod: "is_bitti" });
    }
  });
});

it("tüm yeni uçlarda oturum, POST'larda X-Arayuz ve bütünlük kilidi aranır", async () => {
  for (const yol of ["/api/stiller", "/api/marka", "/api/muzik", `/api/muzik/${PARCA}/medya`]) {
    expect((await ist(yol, undefined, {}, false)).status).toBe(403);
  }
  app.butunluk.kilitle("test");
  for (const [yol, veri] of [
    ["/api/marka", {}], ["/api/is/iyi/stil", { stil: null }], ["/api/muzik/al", {}],
    [`/api/muzik/${PARCA}/sil`, {}], ["/api/is/iyi/muzik", { muzik: null }],
  ] as const) {
    expect((await ist(yol, veri, {}, false)).status).toBe(403);
    expect((await ist(yol, veri, { "X-Arayuz": "0" })).status).toBe(403);
    expect((await ist(yol, veri)).status).toBe(423);
  }
  expect((await ist("/api/muzik")).status).toBe(423);
});

it("marka ve iş SFX seçimlerini katalog türü ve dB aralığıyla doğrular", async () => {
  const kayit = isKur();
  for (const [url, govdeEki] of [["/api/marka", {}], ["/api/is/iyi/stil", { stil: null }]] as const) {
    for (const kimlik of [PARCA, "m-yok0000000", "../dis"]) {
      expect((await ist(url, { ...govdeEki, sfx: { kimlik, db: -18 } })).status).toBe(422);
    }
    expect((await ist(url, { ...govdeEki, sfx: { kimlik: SFX, db: -5 } })).status).toBe(400);
  }
  const sfx = { kimlik: SFX, db: -30 };
  expect(await govde("/api/marka", { sfx })).toEqual({ ...VARSAYILAN_MARKA, sfx });
  expect(await govde("/api/is/iyi/stil", { stil: null, sfx: { kimlik: SFX } })).toMatchObject({ sfx_secim: { kimlik: SFX } });
  expect(await govde("/api/is/iyi/stil", { stil: null, sfx: { kimlik: null } })).toMatchObject({ sfx_secim: { kimlik: null } });
  isKur({ adimlar: { ...kayit.adimlar, kurgu: "bitti" } });
  expect((await ist("/api/is/iyi/stil", { stil: null, sfx: { kimlik: SFX } })).status).toBe(409);
});
