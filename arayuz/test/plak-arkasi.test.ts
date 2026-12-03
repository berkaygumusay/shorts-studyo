import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { paVurusOku } from "../src/animasyon/pa-vurus.js";
import { gercekCalistirici, type Calistirici } from "../src/motor.js";
import { kesitKanaliYaz } from "./yardimci/kanal.js";

const PA = "plak-arkasi";
const BID = "before-it-drops";
const GIRDILER = { sarki_adi: "Çağrı & Işık", sanatci: "Örnek", yil: 1971 };
const SARKI = { ad: "Çağrı & Işık", sanatci: "Örnek", yil: 1971 };
const ESKILER = ["s002-bohemian-rhapsody", "s003-hotel-california", "s004-stairway-to-heaven"];
const FIKSTUR = fs.readFileSync(new URL("./fikstur/pa-s004-timeline.json", import.meta.url), "utf8");
const BASARILI = { kod: 0, out: "", err: "" };
let depo: string;
let bolumler: string;
let u: Uygulama;
let cerez: string;
const ajan = vi.fn(async () => { throw new Error("PA-1'de ajan çağrılmaz"); });
const calistir = vi.fn<Calistirici>();

beforeEach(() => {
  depo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "pa-")));
  bolumler = path.join(depo, "kanallar", PA, "bolumler");
  fs.mkdirSync(bolumler, { recursive: true });
  kesitKanaliYaz(depo);
  for (const kanal of [BID, PA]) {
    const hedef = path.join(depo, "kanallar", kanal);
    fs.mkdirSync(hedef, { recursive: true });
    fs.copyFileSync(new URL(`../../kanallar/${kanal}/kanal.json`, import.meta.url), path.join(hedef, "kanal.json"));
  }
  for (const bolum of ESKILER) {
    const ep = path.join(bolumler, bolum);
    for (const alt of ["publish", "script", "review"]) fs.mkdirSync(path.join(ep, alt), { recursive: true });
    fs.copyFileSync(new URL(`../../kanallar/${PA}/bolumler/${bolum}/publish/YAYIN.md`, import.meta.url), path.join(ep, "publish/YAYIN.md"));
    fs.writeFileSync(path.join(ep, "publish/final.mp4"), "final");
    fs.writeFileSync(path.join(ep, "publish/cover.jpg"), "kapak");
    fs.writeFileSync(path.join(ep, "review/contact.jpg"), "contact");
    fs.writeFileSync(path.join(ep, "script/narration.json"), "{}");
  }
  ajan.mockClear();
  calistir.mockReset().mockImplementation(async () => { throw new Error("beklenmeyen araç"); });
});

afterEach(async () => {
  try {
    await u?.kapat();
    expect(ajan).not.toHaveBeenCalled();
  } finally {
    fs.rmSync(depo, { recursive: true, force: true });
    vi.restoreAllMocks();
  }
});

function baslat(acik?: boolean) {
  fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({
    varsayilan_kanal: "easter-egg-lab", turler: {}, kara_liste: {}, animasyon: { plak_arkasi_acik: acik },
  }));
  u = uygulamaKur({
    env: { MOTOR_DEPO: depo, ARAYUZ_TEST: "1", MOTOR_MUZIK: path.join(depo, "muzik"), ANAHTAR_ZINCIRI: "bellek", UV_OFFLINE: "1" },
    ajan: { calistir: ajan }, calistirici: calistir,
  });
  cerez = u.oturum.degistir(u.oturum.tekKullanimlik)!;
}

function istek(yol: string, govde?: unknown, kanal = PA, basliklar: Record<string, string> = {}) {
  return Promise.resolve(u.app.request(yol, {
    headers: { Host: `127.0.0.1:${u.port}`, Cookie: `arayuz_oturum=${cerez}`,
      "X-Kanal": kanal, "X-Arayuz": "1", "Content-Type": "application/json", ...basliklar },
    method: govde === undefined ? "GET" : "POST", body: JSON.stringify(govde),
  }));
}

async function durum(yol: string, kod: number, govde?: unknown, kanal?: string) {
  const r = await istek(yol, govde, kanal);
  const veri = await r.json();
  expect(r.status, JSON.stringify(veri)).toBe(kod);
  return veri;
}

async function ac(girdi = GIRDILER) {
  const { bolum } = await durum("/api/bolum", 201, girdi);
  return { bolum, uc: `/api/bolum/${bolum}`, ep: path.join(bolumler, bolum) };
}

function probe(sure = 35, iz = true) {
  const streams = iz ? [{ codec_type: "audio", sample_rate: "8000", channels: 1 }] : [{ codec_type: "video" }];
  calistir.mockResolvedValueOnce({ ...BASARILI, out: JSON.stringify({ streams, format: { duration: String(sure) } }) });
}

it.each([undefined, false])("PA uçları kapalıdır (%s)", async (bayrak) => {
  baslat(bayrak);
  await durum("/api/bolum", 404, GIRDILER);
  await durum("/api/bolumler", 404);
  await durum(`/api/bolum/${ESKILER[0]}`, 404);
  for (const uc of ["sarki", "vurus", "kunye", "yukle", "stil"]) await durum(`/api/bolum/${ESKILER[0]}/${uc}`, 404, {});
  expect((await durum("/api/yetenekler", 200)).ozellikler).not.toContain("plak_arkasi");
});

it("eski kimliklerden sonra atomik ve sınıfsız bölüm açar", async () => {
  baslat(true);
  const [ilk, ikinci] = await Promise.all([ac(), ac()]);
  expect([ilk.bolum, ikinci.bolum].sort()).toEqual(["s005-cagri-isik", "s006-cagri-isik"]);
  expect(JSON.parse(fs.readFileSync(path.join(ilk.ep, "bolum.json"), "utf8"))).toEqual({
    bolum: ilk.bolum, kanal: PA, olusturuldu: expect.any(String),
    sarki: { ad: GIRDILER.sarki_adi, sanatci: GIRDILER.sanatci, yil: 1971 },
  });
  expect((await ac({ ...GIRDILER, sarki_adi: "A".repeat(100) })).bolum).toBe("s007-" + "a".repeat(59));
  expect((await ac({ ...GIRDILER, sarki_adi: "A".repeat(58) + " - " + "B".repeat(39) })).bolum).toBe("s008-" + "a".repeat(58));
  expect((await ac({ ...GIRDILER, sarki_adi: "🎵" })).bolum).toBe("s009-sarki");
  fs.mkdirSync(path.join(bolumler, "s999-son"));
  expect(await durum("/api/bolum", 409, GIRDILER)).toMatchObject({ kod: "sinir" });
  expect((await istek("/api/bolum", GIRDILER, BID)).status).toBe(409);
});

it.each([
  {}, { sarki_adi: " " }, { sarki_adi: "a".repeat(101) }, { sanatci: "" }, { yil: 1899 },
  { yil: new Date().getFullYear() + 1 }, { yil: 1971.5 }, { sinif: "film-dizi" },
])("geçersiz bölüm gövdesi 422 döner (%j)", async (degisim) => {
  baslat(true);
  await durum("/api/bolum", 422, { ...GIRDILER, ...(Object.keys(degisim).length ? degisim : { sarki_adi: undefined }) });
});

it("künye önerisi eskileri ve yeni atamaları sayar, bitmiş paket eskir", async () => {
  baslat(true);
  const ilk = await ac();
  const ikinci = await ac();
  const detay = await durum(ilk.uc, 200);
  expect(detay).toEqual({
    bolum: ilk.bolum, kanal: PA, akis: "pa", eski: false, sinif: null, asama: "sarki", durum: "bekliyor",
    stil: { oneriler: [], secim: null }, adimlar: [], sarki: { ...SARKI, dosya: null },
    kunye: { yayin_no: null, onerilen: 4 }, vurus: null, olgular: [], kontroller: [],
    metin: null, medya: {}, yerel_medya: [],
  });
  expect(await durum(ilk.uc + "/kunye", 409, { yayin_no: 1 })).toMatchObject({ kod: "kunye_kullanimda" });
  fs.unlinkSync(path.join(bolumler, ESKILER[2]!, "publish/final.mp4"));
  expect(await durum(ilk.uc + "/kunye", 409, { yayin_no: 3 })).toMatchObject({ kod: "kunye_kullanimda" });
  expect(await durum(ilk.uc + "/kunye", 422, { yayin_no: 1000 })).toHaveProperty("hata");
  const atamalar = await Promise.all([istek(ilk.uc + "/kunye", { yayin_no: 4 }), istek(ikinci.uc + "/kunye", { yayin_no: 4 })]);
  expect(atamalar.map((r) => r.status).sort()).toEqual([200, 409]);
  const kazanan = atamalar[0]!.status === 200 ? ilk : ikinci;
  expect(await (atamalar.find((r) => r.status === 200)!).json()).toEqual({ kunye: { yayin_no: 4, onerilen: 5 } });
  const kayitYolu = path.join(kazanan.ep, ".arayuz-uretim.json");
  const kayit = JSON.parse(fs.readFileSync(kayitYolu, "utf8"));
  fs.writeFileSync(kayitYolu, JSON.stringify({ ...kayit, asama: "paket", durum: "bitti" }));
  await durum(kazanan.uc + "/kunye", 200, { yayin_no: 5 });
  expect(JSON.parse(fs.readFileSync(kayitYolu, "utf8"))).toMatchObject({ paket_eski: true, kunye: { yayin_no: 5 } });
  expect((await durum("/api/bolumler", 200)).bolumler.find(({ bolum }: { bolum: string }) => bolum === kazanan.bolum))
    .toEqual({ bolum: kazanan.bolum, asama: "paket", durum: "bitti", guncelleme: expect.any(String),
      eski: false, sarki: SARKI, yayin_no: 5 });
});

it("eski bölümler salt okunur kalır, bağlar bölüm veya medya oluşturmaz", async () => {
  baslat(true);
  const yeni = await ac();
  fs.symlinkSync(path.join(bolumler, ESKILER[0]!), path.join(bolumler, "s001-bag"));
  const eksik = path.join(bolumler, "s001-eksik");
  fs.mkdirSync(eksik);
  fs.symlinkSync(path.join(bolumler, ESKILER[0]!, "script"), path.join(eksik, "script"));
  const { bolumler: liste } = await durum("/api/bolumler", 200);
  expect(liste).toHaveLength(4);
  const eskiSarkilar = [
    { ad: "Bohemian Rhapsody", sanatci: "Queen", yil: 1975 },
    { ad: "Hotel California", sanatci: "Eagles", yil: 1976 },
    { ad: "Stairway to Heaven", sanatci: "Led Zeppelin", yil: 1971 },
  ];
  expect(liste).toEqual(expect.arrayContaining([
    { bolum: yeni.bolum, asama: "sarki", durum: "bekliyor", guncelleme: expect.any(String),
      eski: false, sarki: SARKI, yayin_no: null },
    ...ESKILER.map((bolum, i) => ({ bolum, asama: "paket", durum: "bitti", guncelleme: expect.any(String),
      eski: true, sarki: eskiSarkilar[i], yayin_no: [2, 1, 3][i] })),
  ]));
  const uc = `/api/bolum/${ESKILER[0]}`;
  const eskiEp = path.join(bolumler, ESKILER[0]!);
  fs.mkdirSync(path.join(eskiEp, "preview"));
  fs.writeFileSync(path.join(eskiEp, "preview/beat_flash.wav"), "tik");
  expect(await durum(uc, 200)).toEqual({
    bolum: ESKILER[0], kanal: PA, akis: "pa", eski: true, sinif: null, asama: "paket", durum: "bitti",
    stil: { oneriler: [], secim: null }, adimlar: [], sarki: { ...eskiSarkilar[0], dosya: null },
    kunye: { yayin_no: 2, onerilen: 4 }, vurus: null, olgular: [], kontroller: [], metin: null,
    medya: { final: uc + "/medya/final", kapak: uc + "/medya/kapak", contact: uc + "/medya/contact" }, yerel_medya: [],
  });
  for (const medya of ["final", "kapak", "contact"]) {
    expect(await (await istek(uc + "/medya/" + medya)).text()).toBe(medya);
  }
  await durum(uc + "/medya/instagram", 404);
  await durum(uc + "/medya/vurus-tik", 404);
  fs.unlinkSync(path.join(bolumler, ESKILER[0]!, "review/contact.jpg"));
  await durum(uc + "/medya/contact", 404);
  fs.symlinkSync(path.join(depo, "ayar.json"), path.join(bolumler, ESKILER[0]!, "review/contact.jpg"));
  await durum(uc + "/medya/contact", 422);
  for (const ek of ["stil", "metin-duzelt", "metin-onayla", "surdur", "muzik", "kunye", "sarki", "vurus", "yukle"]) {
    expect(await durum(`${uc}/${ek}`, 409, {})).toMatchObject({ kod: "eski_bolum" });
  }
  expect(fs.existsSync(path.join(bolumler, ESKILER[0]!, "bolum.json"))).toBe(false);
  expect(await durum(yeni.uc + "/yukle", 409, { onay: yeni.bolum })).toMatchObject({ kod: "platform_yok" });
  expect(await durum(yeni.uc + "/muzik", 409, {})).toMatchObject({ kod: "uretim_turu" });
  expect(await durum(yeni.uc + "/metin-onayla", 409, {})).toMatchObject({ kod: "on_kosul" });
  expect((await istek("/api/animasyon/siniflar")).status).toBe(409);
});

it("eski şarkı künyesi için ekran kayıtlarını kullanır, kaynak yoksa null döner", async () => {
  baslat(true);
  const sarkilar = [
    { ad: "BOHEMIAN RHAPSODY", sanatci: "QUEEN", yil: 1975 },
    { ad: "HOTEL CALIFORNIA", sanatci: "EAGLES", yil: 1976 },
    null,
  ];
  for (const [i, bolum] of ESKILER.entries()) {
    const ep = path.join(bolumler, bolum);
    fs.unlinkSync(path.join(ep, "publish/YAYIN.md"));
    if (sarkilar[i] !== null) {
      fs.copyFileSync(new URL(`../../kanallar/${PA}/bolumler/${bolum}/script/texts.json`, import.meta.url), path.join(ep, "script/texts.json"));
    }
    expect((await durum(`/api/bolum/${bolum}`, 200)).sarki).toEqual(sarkilar[i] === null ? null : { ...sarkilar[i], dosya: null });
  }
  expect((await durum("/api/bolumler", 200)).bolumler).toEqual(expect.arrayContaining(ESKILER.map((bolum, i) =>
    expect.objectContaining({ bolum, sarki: sarkilar[i] }))));
});

it("PA metnini yeni ve eski bölümde BID zarfı ve özetiyle okur", async () => {
  baslat(true);
  const yeni = await ac();
  const eski = ESKILER[0]!;
  const eskiAnlatim = fs.readFileSync(new URL(`../../kanallar/${PA}/bolumler/${eski}/script/narration.json`, import.meta.url), "utf8");
  for (const [bolum, ep, ham, say] of [
    [yeni.bolum, yeni.ep, JSON.stringify({ baslik: "Örnek", lines: [{ id: "s1", text: "Bir cümle.", facts: [] }] }), '{"s1":"Bir cümle."}'],
    [eski, path.join(bolumler, eski), eskiAnlatim, ""],
  ] as const) {
    fs.mkdirSync(path.join(ep, "script"), { recursive: true });
    fs.writeFileSync(path.join(ep, "script/narration.json"), ham);
    if (say) fs.writeFileSync(path.join(ep, "script/say.json"), say);
    expect((await durum(`/api/bolum/${bolum}`, 200)).metin).toEqual({
      narration: JSON.parse(ham), okunus: say ? JSON.parse(say) : null,
      sha: createHash("sha256").update(ham + "\0" + say).digest("hex"),
      sha_girdileri: say ? ["script/narration.json", "script/say.json"] : ["script/narration.json"], ucret: null,
    });
  }
});

it.each([
  ["göreli", "mutlak"], ["dizin", "düzenli"], ["sembolik", "sembolik"], ["sert", "sert"], ["uzantı", "uzantı"],
  ["büyük harf", "uzantı"], ["boyut", "300"], ["kısa", "süre"], ["uzun", "süre"], ["izsiz", "ses izi"], ["eksik", "bulunamadı"],
])("şarkı reddi: %s", async (tur, neden) => {
  baslat(true);
  const { uc } = await ac();
  const duz = path.join(depo, "girdi.wav");
  fs.writeFileSync(duz, "ses");
  let yol = duz;
  if (tur === "göreli") yol = "girdi.wav";
  if (tur === "dizin") yol = depo;
  if (tur === "eksik") yol = path.join(depo, "yok.wav");
  if (tur === "uzantı" || tur === "büyük harf") {
    yol = path.join(depo, tur === "uzantı" ? "girdi.txt" : "girdi.WAV");
    fs.renameSync(duz, yol);
  }
  if (tur === "sembolik" || tur === "sert") {
    yol = path.join(depo, "bag.txt"); // Dosya türü uzantıdan önce denetlenir.
    (tur === "sembolik" ? fs.symlinkSync : fs.linkSync)(duz, yol);
  }
  if (tur === "boyut") fs.truncateSync(duz, 315 * 1024 * 1024);
  if (tur === "kısa") probe(29);
  if (tur === "uzun") probe(901);
  if (tur === "izsiz") probe(35, false);
  expect(await durum(uc + "/sarki", 422, { yol })).toMatchObject({ kod: "sarki_gecersiz", hata: expect.stringContaining(neden) });
  expect((await durum(uc, 200)).sarki).toEqual({ ...SARKI, dosya: null });
});

it("gerçek ffprobe ile şarkıyı alır, haritayı silerek değiştirir ve onaydan sonra reddeder", async () => {
  baslat(true);
  const { uc, ep } = await ac();
  await durum(uc + "/vurus", 202, { gecici_bpm: 120, olcu: 8 });
  await u.sira.bosalt();
  const yol = path.join(depo, "Örnek.wav");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=sample_rate=8000:duration=35", yol]);
  calistir.mockImplementationOnce(gercekCalistirici);
  const dosya = { ad: "Örnek.wav", tur: "wav", sure_sn: 35, ornekleme_hz: 8000, kanal_sayisi: 1, boyut_bayt: fs.statSync(yol).size };
  const sarki = { ...SARKI, dosya };
  expect(await durum(uc + "/sarki", 200, { yol })).toEqual({ sarki });
  expect((await durum(uc, 200)).sarki).toEqual(sarki);
  expect(fs.readFileSync(path.join(ep, "audio/song.wav"))).toEqual(fs.readFileSync(yol));
  expect((await durum(uc, 200)).vurus).toBeNull();
  expect(fs.existsSync(path.join(ep, "timeline.json"))).toBe(false);
  const m4a = path.join(depo, "baska.m4a");
  fs.writeFileSync(m4a, "yeni");
  probe();
  await durum(uc + "/sarki", 200, { yol: m4a });
  expect(fs.readdirSync(path.join(ep, "audio"))).toEqual(["song.m4a"]);
  fs.mkdirSync(path.join(ep, "script"));
  fs.writeFileSync(path.join(ep, "script/onay.json"), "{}");
  expect(await durum(uc + "/sarki", 409, { yol })).toMatchObject({ kod: "onayli" });
  expect(await durum(uc + "/vurus", 409, {})).toMatchObject({ kod: "onayli" });
});

it("lstat ile open arasında değiştirilen girdi işlenmez", async () => {
  baslat(true);
  const { uc, ep } = await ac();
  const yol = path.join(depo, "secili.wav");
  fs.writeFileSync(yol, "ses");
  const gercekAc = fs.openSync.bind(fs);
  vi.spyOn(fs, "openSync").mockImplementation((dosya, kip, mod) => {
    if (dosya === yol) {
      fs.renameSync(yol, path.join(depo, "ilk.wav"));
      fs.writeFileSync(yol, "yen");
    }
    return gercekAc(dosya, kip, mod);
  });
  expect(await durum(uc + "/sarki", 422, { yol })).toMatchObject({
    kod: "sarki_gecersiz", hata: expect.stringContaining("doğrulama sırasında değişti"),
  });
  expect(calistir).not.toHaveBeenCalled();
  expect(fs.existsSync(path.join(ep, "audio/song.wav"))).toBe(false);
});

it("geçersiz şarkı yenilemesi kabul edilen girdiyi korur", async () => {
  baslat(true);
  const { uc, ep } = await ac();
  const ilk = path.join(depo, "ilk.wav");
  const ikinci = path.join(depo, "ikinci.flac");
  fs.writeFileSync(ilk, "ilk");
  fs.writeFileSync(ikinci, "ikinci");
  probe();
  const { sarki } = await durum(uc + "/sarki", 200, { yol: ilk });
  probe(20);
  await durum(uc + "/sarki", 422, { yol: ikinci });
  expect((await durum(uc, 200)).sarki).toEqual(sarki);
  expect(fs.readdirSync(path.join(ep, "audio"))).toEqual(["song.wav"]);
  expect(fs.readFileSync(path.join(ep, "audio/song.wav"), "utf8")).toBe("ilk");
});

it("geçici harita kuyruğa girer ve songsync biçiminde yazılır", async () => {
  baslat(true);
  const { ep, uc } = await ac();
  await durum(uc + "/vurus", 422, { gecici_bpm: 39, olcu: 8 });
  await durum(uc + "/vurus", 422, { gecici_bpm: 120 });
  await durum(uc + "/vurus", 202, { gecici_bpm: 120, olcu: 8 });
  await u.sira.bosalt();
  expect(calistir).not.toHaveBeenCalled();
  expect(JSON.parse(fs.readFileSync(path.join(ep, "timeline.json"), "utf8"))).toMatchObject({
    provisional: true, bpm: 120, bars: 8, bar: 2, beat: 0.5, dur: 16, vocal_in: null,
    downbeats: [0, 2, 4, 6, 8, 10, 12, 14, 16], beats: Array.from({ length: 33 }, (_, i) => i / 2),
  });
  expect(await durum(uc, 200)).toMatchObject({ vurus: {
    gecici: true, tempo: "sabit", bpm: 120, olcu_sayisi: 8, vokal_giris_sn: null,
    segment: { bas_sn: 0, son_sn: 16, ad: "sözsüz giriş" },
    vuruslar: [{ t: 0, olcu_basi: true }, { t: 0.5, olcu_basi: false }, ...Array(31).fill(expect.any(Object))],
  }, adimlar: [{ asama: "vurus", durum: "bitti" }] });
});

it("songsync emrini kuyrukta çalıştırır ve s004 haritasını ayrıştırır", async () => {
  baslat(true);
  const { uc, ep } = await ac();
  const yol = path.join(depo, "test.flac");
  fs.writeFileSync(yol, "flac");
  probe();
  await durum(uc + "/sarki", 200, { yol });
  await durum(uc + "/vurus", 422, { gecici_bpm: 120, olcu: 8 });
  await durum(uc + "/vurus", 422, { baslangic: -1 });
  calistir.mockImplementationOnce(async (komut, argv, secenekler) => {
    expect(komut).toBe("nice");
    expect(argv.slice(0, 13)).toEqual([
      "-n", "15", "uv", "run", "--python", "3.12", "--with", "librosa", "--with", "numpy", "--with", "soundfile", "python",
    ]);
    expect(argv[13]).toBe(path.join(depo, "animasyon/araclar/pa/songsync.py"));
    expect(argv.slice(15)).toEqual(["--audio", "audio/song.flac", "--bars", "22", "--start", "auto", "--flash", "12"]);
    expect(secenekler.iptaldeGrubuKapat).toBe(true);
    const hedef = argv[14]!;
    fs.writeFileSync(path.join(hedef, "timeline.json"), FIKSTUR);
    fs.mkdirSync(path.join(hedef, "preview"));
    fs.writeFileSync(path.join(hedef, "preview/beat_flash.wav"), "tik");
    return BASARILI;
  });
  await durum(uc + "/vurus", 202, { olcu: 22, baslangic: "auto" });
  await u.sira.bosalt();
  const { vurus } = await durum(uc, 200);
  expect(vurus).toMatchObject({ gecici: false, tempo: "degisken", bpm: null, olcu_sayisi: 22, vokal_giris_sn: 52.884,
    segment: { bas_sn: 0, son_sn: 52.884, ad: "sözsüz giriş" } });
  expect(vurus.vuruslar[0]).toEqual({ t: 0, olcu_basi: true });
  expect(fs.readFileSync(path.join(ep, "preview/beat_flash.wav"), "utf8")).toBe("tik");
  expect(fs.readFileSync(path.join(ep, "timeline.json"), "utf8")).toBe(FIKSTUR);
  const tik = uc + "/medya/vurus-tik";
  const { medya, yerel_medya } = await durum(uc, 200);
  expect(medya).toEqual({ "vurus-tik": tik });
  expect(yerel_medya).toEqual(["vurus-tik"]);
  const tam = await istek(tik);
  expect(tam.status).toBe(200);
  expect(tam.headers.get("content-type")).toBe("audio/wav");
  expect(tam.headers.get("accept-ranges")).toBe("bytes");
  expect(await tam.text()).toBe("tik");
  const aralik = await istek(tik, undefined, PA, { Range: "bytes=1-2" });
  expect(aralik.status).toBe(206);
  expect(aralik.headers.get("content-range")).toBe("bytes 1-2/3");
  expect(await aralik.text()).toBe("ik");
  const sinirDisi = await istek(tik, undefined, PA, { Range: "bytes=3-" });
  expect(sinirDisi.status).toBe(416);
  expect(sinirDisi.headers.get("content-range")).toBe("bytes */3");

  calistir.mockResolvedValueOnce({ ...BASARILI, kod: 1, err: "ölçü bulunamadı" });
  await durum(uc + "/vurus", 202, {});
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ durum: "hata", vurus });
  expect(fs.readFileSync(path.join(ep, "timeline.json"), "utf8")).toBe(FIKSTUR);
});

it("eksik ve güvensiz vuruş sesini listelemez veya sunmaz", async () => {
  baslat(true);
  const { uc, ep } = await ac();
  const tik = uc + "/medya/vurus-tik";
  const preview = path.join(ep, "preview");
  const dosya = path.join(preview, "beat_flash.wav");
  await durum(tik, 404);
  expect((await durum(uc, 200)).yerel_medya).toEqual([]);
  fs.mkdirSync(preview);
  fs.writeFileSync(path.join(preview, "sync_preview.mp4"), "gelecek");
  fs.symlinkSync(path.join(depo, "ayar.json"), dosya);
  expect((await durum(uc, 200)).medya).toEqual({});
  await durum(uc + "/medya/onizleme", 404);
  await durum(tik, 422);
  fs.unlinkSync(dosya);
  fs.linkSync(path.join(depo, "ayar.json"), dosya);
  await durum(tik, 422);
  fs.renameSync(preview, path.join(ep, "baska"));
  fs.symlinkSync(path.join(ep, "baska"), preview);
  const { medya, yerel_medya } = await durum(uc, 200);
  expect(medya).toEqual({});
  expect(yerel_medya).toEqual([]);
  await durum(tik, 422);
});

it("uzun haritada en çok 400 segment içi vuruş verir ve sabit BPM'i girişten ölçer", () => {
  const beats = Array.from({ length: 600 }, (_, i) => i / 2);
  const tl = { provisional: false, song_start: 10, bpm: 121, meter: "4/4", beat: 0.5, bar: 2,
    bars: 20, dur: 40, beats, downbeats: beats.filter((_, i) => i % 4 === 0), vocal_in: { t: 32, bar: 17, beat: 1 } };
  const vurus = paVurusOku(tl);
  expect(vurus).toMatchObject({ gecici: false, bpm: 120, tempo: "sabit", segment: { bas_sn: 0, son_sn: 32 } });
  expect(vurus.vuruslar).toHaveLength(65);
  expect(vurus.vuruslar.at(-1)).toEqual({ t: 32, olcu_basi: true });
  const yogun = { ...tl, beats: [...Array.from({ length: 410 }, (_, i) => i / 100), ...beats.filter((t) => t >= 4.5)] };
  expect(paVurusOku(yogun).vuruslar).toHaveLength(400);
});
