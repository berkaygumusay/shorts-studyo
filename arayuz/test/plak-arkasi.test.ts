import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AjanIstegi } from "../src/ajan.js";
import type { PaDogrulama, PaMetin, PaOlgular } from "../src/animasyon/pa-semalar.js";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { kanallariOku } from "../src/kanallar.js";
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
let beklenenTahmin: number;
const OLGULAR: PaOlgular = [
  { id: "f1", claim: "Şarkı yavaş başlar.", kind: "song_content", sources: [], note: "Kayıt." },
  { id: "f2", claim: "Grup albümü yayımladı.", kind: "history", number: "1971",
    sources: ["https://a.example.com/a", "https://b.example.com/b", "http://example.org/c"], note: "Albüm kaydı." },
  { id: "f3", claim: "Grup ışığı simge olarak kullanır.", kind: "interpretation",
    sources: ["https://a.example.com/a", "https://b.example.com/b"], note: "Tek alan." },
  { id: "f4", claim: "Albüm daha sonra yeniden basıldı.", kind: "history",
    sources: ["https://example.com/a", "https://example.org/b"], note: "Ek bilgi." },
];
const STIL = {
  oneriler: ["art-deco", "blueprint", "engraving"].map((id, i) => ({
    id, ad: id, gerekce: "Şarkının renkleriyle uyumlu.", lemo_stil: id,
    yazi_tipi: ["Archivo", "Cinzel", "IM Fell English"][i],
    palet: { zemin: "#000000", murekkep: "#ffffff", vurgu: "#883322" },
  })),
};
const METIN: PaMetin = {
  baslik: "İlk ışık",
  ekranlar: (["baslik", "tarihce", "anlam", "anlam", "kapanis"] as const).map((bolum, i) => ({
    bolum, olcu_sayisi: 3,
    cumleler: [{ id: `s${i + 1}a`, text: bolum === "tarihce" ? "Albüm 1971’de çıktı." : "Müzik başlıyor.",
      ...(bolum === "tarihce" ? { say: "Albüm bin dokuz yüz yetmiş birde çıktı." } : {}),
      facts: [bolum === "tarihce" ? "f2" : "f1"] },
    ...(bolum === "kapanis" ? [] : [{ id: `s${i + 1}b`, text: "Ses yükseliyor.", facts: ["f1"] }])],
  })),
};
const denetim = ({ olgular, cumleler }: { olgular: { id: string }[]; cumleler: { id: string }[] }): PaDogrulama => ({
  olgular: olgular.map(({ id }) => ({ id, durum: "gecti" })),
  cumleler: cumleler.map(({ id }) => ({ id, durum: "gecti" })),
});
const SAHNE = {
  sahne_js: "export function drawScene(g, { frame, profile, palette, style }) {}",
  kapak_js: "export function drawCover(g, { profile, palette, style }) {}",
  notlar: [], aciklama: "Bir plak ve bir lamba görülüyor.",
};
const YAYIN = { biliyor: ["f2", "f4"], hashtagler: ["#rock", "#plakarkasi", "#müzik"], alt_metin: SAHNE.aciklama };
const stilMedya = (uc: string) => Object.fromEntries(STIL.oneriler.map(({ id }) => [`stil-${id}`, `${uc}/medya/stil-${id}`]));
const BITEN_ARASTIRMA = [{ asama: "arastirma", durum: "bitti" }, { asama: "stil", durum: "bitti" }];
const ajan = vi.fn(async (i: AjanIstegi<unknown>): Promise<unknown> => {
  switch (i.asama) {
    case "pa_arastirma": return OLGULAR;
    case "pa_stil": return STIL;
    case "pa_metin": return METIN;
    case "pa_dogrula": return denetim(i.girdi as Parameters<typeof denetim>[0]);
    case "pa_sahne": return SAHNE;
    case "pa_yayin": return YAYIN;
    default: throw new Error("beklenmeyen ajan");
  }
});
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
  for (const { lemo_stil } of STIL.oneriler) {
    const stil = path.join(depo, "animasyon/lemo-opuscar/styles", lemo_stil);
    fs.mkdirSync(stil, { recursive: true });
    fs.writeFileSync(path.join(stil, "STYLE.md"), "Stil kılavuzu");
  }
  for (const alt of ["animasyon/sablon", "animasyon/sablon-pa", "animasyon/profiller", `kanallar/${PA}/marka/kimlik`]) {
    fs.cpSync(new URL(`../../${alt}`, import.meta.url), path.join(depo, alt), { recursive: true });
  }
  const kilavuz = "beyin/kanallar/plak-arkasi/uretim-kilavuzu.md";
  fs.mkdirSync(path.dirname(path.join(depo, kilavuz)), { recursive: true });
  fs.copyFileSync(new URL(`../../${kilavuz}`, import.meta.url), path.join(depo, kilavuz));
  const python = path.join(depo, "animasyon/lemo-opuscar/.venv/bin/python");
  fs.mkdirSync(path.dirname(python), { recursive: true });
  fs.writeFileSync(python, "", { mode: 0o700 });
  ajan.mockReset();
  beklenenTahmin = 0;
  calistir.mockReset().mockImplementation(async (_komut, argv, options) => {
    if (argv[0]?.endsWith("/stil_oner.py")) {
      expect(argv.slice(2)).toEqual(["--akis", "pa"]);
      expect(options.env?.LEMO_KAFES).toBe("1");
      const review = path.join(argv[1]!, "review/stil");
      fs.mkdirSync(review, { recursive: true });
      for (const { id } of STIL.oneriler) fs.writeFileSync(path.join(review, `${id}.jpg`), id);
      return BASARILI;
    }
    if (argv[0]?.endsWith("/build.sh") && ["check", "proxy"].includes(argv[1] ?? "")) {
      expect(options.env).toMatchObject({ LEMO_KAFES: "1", PA_DEPO: depo });
      expect(fs.existsSync(path.join(options.cwd, ".ajan-kodu"))).toBe(true);
      return BASARILI;
    }
    if (argv[0]?.endsWith("/tts_cartesia.py") && beklenenTahmin > 0) {
      beklenenTahmin--;
      expect(argv.slice(1)).toEqual(["tahmin", expect.stringContaining(bolumler), "--voice", "taylan-test", "--lang", "tr"]);
      expect(options.env?.CARTESIA_API_KEY).toBeUndefined();
      return { ...BASARILI, out: "tahmin: 110 ücretli karakter (önbellekte 30) · Cartesia ≈ 1 kredi/karakter" };
    }
    throw new Error("beklenmeyen araç");
  });
});

afterEach(async () => {
  try {
    await u?.kapat();
  } finally {
    fs.rmSync(depo, { recursive: true, force: true });
    vi.restoreAllMocks();
  }
});

function baslat(acik?: boolean, ses?: string | null) {
  if (ses !== undefined) {
    const yol = path.join(depo, "kanallar", PA, "kanal.json");
    const kanal = JSON.parse(fs.readFileSync(yol, "utf8"));
    fs.writeFileSync(yol, JSON.stringify({ ...kanal, ses: { ...kanal.ses, cartesia_ses: ses } }));
  }
  fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({
    varsayilan_kanal: "easter-egg-lab", turler: {}, kara_liste: {}, animasyon: { plak_arkasi_acik: acik },
  }));
  u = uygulamaKur({
    env: { MOTOR_DEPO: depo, ARAYUZ_TEST: "1", MOTOR_MUZIK: path.join(depo, "muzik"), ANAHTAR_ZINCIRI: "bellek", UV_OFFLINE: "1" },
    ajan: { async calistir(i) { return { cikti: await ajan(i) as never, oturum: null }; } }, calistirici: calistir,
  });
  cerez = u.oturum.degistir(u.oturum.tekKullanimlik)!;
}

function istek(yol: string, govde?: unknown, kanal = PA, basliklar: Record<string, string> = {},
  method = govde === undefined ? "GET" : "POST") {
  return Promise.resolve(u.app.request(yol, {
    headers: { Host: `127.0.0.1:${u.port}`, Cookie: `arayuz_oturum=${cerez}`,
      "X-Kanal": kanal, "X-Arayuz": "1", "Content-Type": "application/json", ...basliklar },
    method, body: JSON.stringify(govde),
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
  await u.sira.bosalt();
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
  expect(ajan).not.toHaveBeenCalled();
});

it("bayrak açıkken /api/yetenekler plak_arkasi bildirir", async () => {
  baslat(true);
  expect((await durum("/api/yetenekler", 200)).ozellikler).toContain("plak_arkasi");
});

it("eski kimliklerden sonra atomik ve sınıfsız bölüm açar", async () => {
  baslat(true);
  const [ilk, ikinci] = await Promise.all([ac(), ac()]);
  expect([ilk.bolum, ikinci.bolum].sort()).toEqual(["s005-cagri-isik", "s006-cagri-isik"]);
  expect(JSON.parse(fs.readFileSync(path.join(ilk.ep, "bolum.json"), "utf8"))).toEqual({
    bolum: ilk.bolum, kanal: PA, olusturuldu: expect.any(String), profil: "animasyon/profiller/reels-tr.json",
    sarki: { ad: GIRDILER.sarki_adi, sanatci: GIRDILER.sanatci, yil: 1971 },
  });
  for (const alt of ["build.sh", "sahne.html", "bindirme.html", "src/logo.js", "script/series.json", "tools/gen_lines.mjs"]) {
    expect(fs.existsSync(path.join(ilk.ep, alt)), alt).toBe(true);
  }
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

it("künye önerisi eskileri ve yeni atamaları sayar, yapım öncesi aşama korunur", async () => {
  baslat(true);
  const ilk = await ac();
  const ikinci = await ac();
  const detay = await durum(ilk.uc, 200);
  expect(detay).toEqual({
    bolum: ilk.bolum, kanal: PA, akis: "pa", eski: false, sinif: null, asama: "stil", durum: "bekliyor",
    stil: { oneriler: STIL.oneriler.map((oneri) => ({ ...oneri, ornek: stilMedya(ilk.uc)[`stil-${oneri.id}`] })), secim: null }, adimlar: BITEN_ARASTIRMA,
    sarki: { ...SARKI, dosya: null },
    kunye: { yayin_no: null, onerilen: 4 }, vurus: null, olgular: expect.arrayContaining([
      expect.objectContaining({ id: "f2", tur: "tarihce", bagimsiz_kaynak: 2 }),
    ]), kontroller: bosKontroller(), paket: null,
    metin: null, medya: stilMedya(ilk.uc), yerel_medya: [],
  });
  expect(await durum(ilk.uc + "/kunye", 409, { yayin_no: 1 })).toMatchObject({ kod: "kunye_kullanimda" });
  fs.unlinkSync(path.join(bolumler, ESKILER[2]!, "publish/final.mp4"));
  expect(await durum(ilk.uc + "/kunye", 409, { yayin_no: 3 })).toMatchObject({ kod: "kunye_kullanimda" });
  expect(await durum(ilk.uc + "/kunye", 422, { yayin_no: 1000 })).toHaveProperty("hata");
  const atamalar = await Promise.all([istek(ilk.uc + "/kunye", { yayin_no: 4 }), istek(ikinci.uc + "/kunye", { yayin_no: 4 })]);
  expect(atamalar.map((r) => r.status).sort()).toEqual([200, 409]);
  const kazanan = atamalar[0]!.status === 200 ? ilk : ikinci;
  expect(await (atamalar.find((r) => r.status === 200)!).json()).toEqual({ kunye: { yayin_no: 4, onerilen: 5 } });
  await durum(kazanan.uc + "/kunye", 200, { yayin_no: 5 });
  expect(await durum(kazanan.uc, 200)).toMatchObject({ paket: null, adimlar: BITEN_ARASTIRMA });
  expect((await durum("/api/bolumler", 200)).bolumler.find(({ bolum }: { bolum: string }) => bolum === kazanan.bolum))
    .toEqual({ bolum: kazanan.bolum, asama: "stil", durum: "bekliyor", guncelleme: expect.any(String),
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
    { bolum: yeni.bolum, asama: "stil", durum: "bekliyor", guncelleme: expect.any(String),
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
    kunye: { yayin_no: 2, onerilen: 4 }, vurus: null, olgular: [], kontroller: [], metin: null, paket: null,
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
  for (const ek of ["stil", "metin-duzelt", "metin-onayla", "surdur", "muzik", "kunye", "sarki", "vurus", "yukle", "arastir", "dogrula", "oneri/s1a/uygula"]) {
    expect(await durum(`${uc}/${ek}`, 409, {})).toMatchObject({ kod: "eski_bolum" });
  }
  expect(fs.existsSync(path.join(bolumler, ESKILER[0]!, "bolum.json"))).toBe(false);
  expect(await durum(yeni.uc + "/yukle", 409, { onay: yeni.bolum })).toMatchObject({ kod: "platform_yok" });
  expect(await durum(yeni.uc + "/muzik", 409, {})).toMatchObject({ kod: "uretim_turu" });
  expect(await durum(yeni.uc + "/metin-onayla", 409, { metin_sha256: "" })).toMatchObject({ kod: "on_kosul" });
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
  expect(calistir.mock.calls.filter(([, argv]) => !argv[0]?.endsWith("/stil_oner.py"))).toHaveLength(0);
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
  expect(calistir.mock.calls.filter(([, argv]) => !argv[0]?.endsWith("/stil_oner.py"))).toHaveLength(0);
  expect(JSON.parse(fs.readFileSync(path.join(ep, "timeline.json"), "utf8"))).toMatchObject({
    provisional: true, bpm: 120, bars: 8, bar: 2, beat: 0.5, dur: 16, vocal_in: null,
    downbeats: [0, 2, 4, 6, 8, 10, 12, 14, 16], beats: Array.from({ length: 33 }, (_, i) => i / 2),
  });
  expect(await durum(uc, 200)).toMatchObject({ vurus: {
    gecici: true, tempo: "sabit", bpm: 120, olcu_sayisi: 8, vokal_giris_sn: null,
    segment: { bas_sn: 0, son_sn: 16, ad: "sözsüz giriş" },
    vuruslar: [{ t: 0, olcu_basi: true }, { t: 0.5, olcu_basi: false }, ...Array(31).fill(expect.any(Object))],
  }, adimlar: [...BITEN_ARASTIRMA, { asama: "vurus", durum: "bitti" }] });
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
  expect(medya).toEqual({ ...stilMedya(uc), "vurus-tik": tik });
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
  fs.mkdirSync(preview, { recursive: true });
  fs.symlinkSync(path.join(depo, "ayar.json"), path.join(preview, "sync_preview.mp4"));
  fs.symlinkSync(path.join(depo, "ayar.json"), dosya);
  expect((await durum(uc, 200)).medya).toEqual(stilMedya(uc));
  await durum(uc + "/medya/onizleme", 422);
  await durum(tik, 422);
  fs.unlinkSync(dosya);
  fs.linkSync(path.join(depo, "ayar.json"), dosya);
  await durum(tik, 422);
  fs.renameSync(preview, path.join(ep, "baska"));
  fs.symlinkSync(path.join(ep, "baska"), preview);
  const { medya, yerel_medya } = await durum(uc, 200);
  expect(medya).toEqual(stilMedya(uc));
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

function tahmin() {
  beklenenTahmin++;
}

async function gercekVurus(uc: string, ep: string, harita = FIKSTUR) {
  const yol = path.join(depo, "sentetik.wav");
  fs.writeFileSync(yol, "ses");
  probe();
  await durum(uc + "/sarki", 200, { yol });
  calistir.mockImplementationOnce(async (_komut, argv) => {
    const hedef = argv[14]!;
    fs.writeFileSync(path.join(hedef, "timeline.json"), harita);
    fs.mkdirSync(path.join(hedef, "preview"));
    fs.writeFileSync(path.join(hedef, "preview/beat_flash.wav"), "tik");
    return BASARILI;
  });
  if (fs.existsSync(path.join(ep, "script/narration.json"))) tahmin();
  await durum(uc + "/vurus", 202, {});
  await u.sira.bosalt();
}

async function stilSec(uc: string, tahminle = true) {
  if (tahminle) tahmin();
  const sonuc = await durum(uc + "/stil", 200, { id: "art-deco" });
  await u.sira.bosalt();
  return sonuc;
}

it("açılış araştırmayı kuyruğa alır, Kapı 2 metin ve doğrulama zincirini başlatır", async () => {
  baslat(true, "taylan-test");
  let bitir!: () => void;
  const durak = new Promise<void>((coz) => { bitir = coz; });
  ajan.mockImplementationOnce(async () => { await durak; return OLGULAR; });
  const { bolum } = await durum("/api/bolum", 201, GIRDILER);
  const uc = "/api/bolum/" + bolum;
  try {
    expect((await durum(uc, 200))).toMatchObject({ asama: "arastirma", durum: "calisiyor" });
    expect(u.sira.calisan()).toBe(`pa_arastirma:bolum:${PA}:${bolum}`);
    expect(await durum(uc + "/arastir", 409, {})).toMatchObject({ kod: "kullanimda" });
  } finally {
    bitir();
  }
  await u.sira.bosalt();
  const ep = path.join(bolumler, bolum);
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_arastirma", "pa_stil"]);
  expect(ajan.mock.calls[0]?.[0]).toMatchObject({ okunur: [], oturum: null, girdi: { sarki: SARKI, dil: "tr" } });
  expect(JSON.parse(fs.readFileSync(path.join(ep, "research/facts.json"), "utf8"))).toEqual(OLGULAR);
  expect((await durum(uc, 200)).medya).toEqual(stilMedya(uc));
  await durum(uc + "/vurus", 202, { gecici_bpm: 120, olcu: 16 });
  await u.sira.bosalt();
  expect(await stilSec(uc)).toMatchObject({ secim: { id: "art-deco", yazi_tipi: "Archivo", secen: "kullanici" } });
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_arastirma", "pa_stil", "pa_metin", "pa_dogrula"]);
  expect(ajan.mock.calls[2]?.[0]).toMatchObject({ okunur: [], oturum: null, girdi: {
    vurus: { olcu_sayisi: 16, segment_suresi_sn: 32, olcu_suresi_sn: 2 },
    okuma_kurali: { karakter_saniye: 12, ek_sn: 1 }, kelime_siniri: 16,
    olgular: [expect.objectContaining({ ekrana_uygun: true }), expect.objectContaining({ ekrana_uygun: true }),
      expect.objectContaining({ ekrana_uygun: false }), expect.objectContaining({ ekrana_uygun: true })],
    kurallar: Array(15).fill(expect.stringMatching(/^G\d+ /u)),
  } });
  expect(ajan.mock.calls[3]?.[0]).toMatchObject({ okunur: [], oturum: null, girdi: {
    olgular: OLGULAR, cumleler: expect.arrayContaining([expect.objectContaining({ id: "s2a", facts: ["f2"] })]),
  } });
  const { metin, olgular, asama, durum: sonDurum } = await durum(uc, 200);
  expect([asama, sonDurum]).toEqual(["ucret", "hazir"]);
  expect(metin.ucret).toEqual({ ucretli_karakter: 110, onbellek_karakter: 30, tahmini_tutar: null });
  expect(metin.ekranlar[0]).toMatchObject({ bolum: "baslik", ekran: 1, olcu_bas: 1, olcu_sayisi: 3,
    cumleler: [{ id: "s1a", sigiyor: true, dogrulama: { durum: "gecti" } }, { id: "s1b", sigiyor: true }] });
  expect(olgular).toMatchObject([
    { id: "f1", tur: "sarki_icerigi", bagimsiz_kaynak: 0, dogrulama: { durum: "gecti" } },
    { id: "f2", tur: "tarihce", bagimsiz_kaynak: 2, kaynaklar: [
      { alan: "example.com" }, { alan: "example.com" }, { alan: "example.org" },
    ], dogrulama: { durum: "gecti" } },
    { id: "f3", tur: "yorum", bagimsiz_kaynak: 1, dogrulama: { durum: "gecti" } },
    { id: "f4", tur: "tarihce", bagimsiz_kaynak: 2, dogrulama: { durum: "gecti" } },
  ]);
  expect(fs.existsSync(path.join(ep, "research/factcheck.json"))).toBe(true);
  expect(await durum(uc + "/metin-onayla", 409, { metin_sha256: metin.sha, ucretli_onay: true })).toMatchObject({ kod: "vurus_gecici" });
  expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
  await gercekVurus(uc, ep);
  const gercek = (await durum(uc, 200)).metin;
  expect(gercek.sha).not.toBe(metin.sha);
  expect(gercek.ekranlar.at(-1).cumleler[0].dogrulama.durum).toBe("gecti");
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_arastirma", "pa_stil", "pa_metin", "pa_dogrula", "pa_sahne"]);
});

it.each([
  ["pa_arastirma", "arastirma", [{ ...OLGULAR[0], sources: ["file:///tmp/a"] }], "research/facts.json"],
  ["pa_arastirma", "arastirma", [OLGULAR[0], OLGULAR[0]], "research/facts.json"],
  ["pa_arastirma", "arastirma", [{ ...OLGULAR[0], kind: "gossip" }], "research/facts.json"],
  ["pa_stil", "stil", { oneriler: STIL.oneriler.slice(1) }, "stil/oneriler.json"],
  ["pa_stil", "stil", { oneriler: [{ ...STIL.oneriler[0], yazi_tipi: "Comic Sans" }, ...STIL.oneriler.slice(1)] }, "stil/oneriler.json"],
  ["pa_stil", "stil", { oneriler: [{ ...STIL.oneriler[0], lemo_stil: "yok" }, ...STIL.oneriler.slice(1)] }, "stil/oneriler.json"],
  ["pa_metin", "metin", { baslik: "Eksik", ekranlar: METIN.ekranlar.slice(1) }, "script/narration.json"],
  ["pa_metin", "metin", { baslik: "Sırası yanlış", ekranlar: [...METIN.ekranlar].reverse() }, "script/narration.json"],
  ["pa_dogrula", "dogrulama", { olgular: [{ id: "f1", durum: "oneri" }], cumleler: [] }, "research/factcheck.json"],
  ["pa_dogrula", "dogrulama", { olgular: [], cumleler: [] }, "research/factcheck.json"],
] as const)("%s bozuk çıktıyı diske yazmaz (%#)", async (hedef, asama, cikti, dosya) => {
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation((i) => i.asama === hedef ? Promise.resolve(cikti) : normal(i));
  baslat(true, "taylan-test");
  const { uc, ep } = await ac();
  if (hedef === "pa_metin" || hedef === "pa_dogrula") await stilSec(uc, false);
  expect(await durum(uc, 200)).toMatchObject({ asama, durum: "hata" });
  expect(fs.existsSync(path.join(ep, dosya))).toBe(false);
  expect(calistir.mock.calls.filter(([, argv]) => !argv[0]?.endsWith("/stil_oner.py"))).toHaveLength(0);
});

it("Kapı 3 stil, gerçek vuruş, güncel SHA ve açık ücret onayı ister; onaydan sonra vuruş değişmez", async () => {
  baslat(true, "taylan-test");
  const { uc, ep } = await ac();
  const url = uc + "/metin-onayla";
  const onay = (metin_sha256: string, ucretli_onay = true) => ({ metin_sha256, ucretli_onay });
  expect(await durum(url, 409, onay(""))).toMatchObject({ kod: "on_kosul" });
  await stilSec(uc);
  expect(await durum(url, 409, onay(""))).toMatchObject({ kod: "vurus_gecici" });
  await gercekVurus(uc, ep);
  const { metin } = await durum(uc, 200);
  expect(metin.yerlesim_hatasi).toBeNull();
  expect(await durum(url, 409, onay("eski"))).toMatchObject({ kod: "metin_degisti" });
  expect(await durum(url, 422, onay(metin.sha, false))).toMatchObject({ kod: "ucretli_onay_gerekli" });
  const aracSayisi = calistir.mock.calls.length;
  expect(await durum(url, 409, onay(metin.sha))).toMatchObject({ kod: "kunye_yok" });
  expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(ep);
  await durum(url, 202, onay(metin.sha));
  await u.sira.bosalt();
  expect(JSON.parse(fs.readFileSync(path.join(ep, "script/onay.json"), "utf8"))).toEqual({
    metin_sha256: metin.sha, onaylayan: "kullanici", tarih: expect.any(String),
  });
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "bitti" });
  expect(await durum(uc + "/surdur", 409, {})).toMatchObject({ kod: "on_kosul" });
  expect(await durum(uc + "/vurus", 409, {})).toMatchObject({ kod: "onayli" });
  expect(calistir).toHaveBeenCalledTimes(aracSayisi + 5);
});

it.each(["sigmiyor", "segment", "olgusuz", "tek_kaynak", "olgu_ret", "sarki_ret", "cumle_ret"] as const)(
  "Kapı 3 sığmayan veya doğrulanmayan cümlenin kimliğini verir (%s)", async (vaka) => {
    const normal = ajan.getMockImplementation()!;
    const taslak = structuredClone(METIN);
    const cumle = taslak.ekranlar[1]!.cumleler[0]!;
    if (vaka === "sigmiyor") cumle.text = "çok uzun ".repeat(13).trim();
    if (vaka === "olgusuz") cumle.facts = [];
    if (vaka === "tek_kaynak") cumle.facts = ["f3"];
    ajan.mockImplementation(async (i) => {
      if (i.asama === "pa_metin") return taslak;
      if (i.asama !== "pa_dogrula") return normal(i);
      const sonuc = denetim(i.girdi as Parameters<typeof denetim>[0]);
      if (vaka === "olgu_ret") sonuc.olgular.find(({ id }) => id === "f2")!.durum = "ret";
      if (vaka === "sarki_ret") sonuc.olgular.find(({ id }) => id === "f1")!.durum = "ret";
      if (vaka === "cumle_ret") sonuc.cumleler.find(({ id }) => id === "s2a")!.durum = "ret";
      return sonuc;
    });
    baslat(true, "taylan-test");
    const { uc, ep } = await ac();
    const harita = vaka === "segment" ? JSON.stringify({ ...JSON.parse(FIKSTUR), vocal_in: { t: 22, bar: 8, beat: 1 } }) : FIKSTUR;
    await gercekVurus(uc, ep, harita);
    await stilSec(uc);
    const { metin } = await durum(uc, 200);
    if (vaka === "segment") expect(metin.yerlesim_hatasi).toMatch(/segment/u);
    const sigmiyor = vaka === "sigmiyor" || vaka === "segment";
    expect(await durum(uc + "/metin-onayla", 409, { metin_sha256: metin.sha, ucretli_onay: true }))
      .toMatchObject({ kod: sigmiyor ? "sigmiyor" : "olgu_dogrulanmadi", cumleler: expect.arrayContaining([vaka === "segment" ? "s5a" : vaka === "sarki_ret" ? "s1a" : "s2a"]) });
    expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
  },
);

it("Kapı 3 elle eklenen ve yerleşimde düşen satırı reddeder", async () => {
  baslat(true, "taylan-test");
  const { uc, ep } = await ac();
  await gercekVurus(uc, ep);
  await stilSec(uc);
  const dosya = path.join(ep, "script/narration.json");
  const anlatim = JSON.parse(fs.readFileSync(dosya, "utf8"));
  anlatim.lines.push({ ...anlatim.lines.at(-1), id: "s9z", card: 6, text: "Doğrulanmamış ek." });
  fs.writeFileSync(dosya, JSON.stringify(anlatim));
  const { metin } = await durum(uc, 200);
  expect(await durum(uc + "/metin-onayla", 409, { metin_sha256: metin.sha, ucretli_onay: true }))
    .toMatchObject({ kod: "sigmiyor" });
  expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
});

it("seslendirilecek say metni bağımsız doğrulamaya gider", async () => {
  baslat(true, "taylan-test");
  const { uc, ep } = await ac();
  await gercekVurus(uc, ep);
  await stilSec(uc);
  const girdi = ajan.mock.calls.find(([i]) => i.asama === "pa_dogrula")![0].girdi as { cumleler: { id: string; say?: string }[] };
  expect(girdi.cumleler.find(({ id }) => id === "s2a")).toMatchObject({ say: "Albüm bin dokuz yüz yetmiş birde çıktı." });
  expect(girdi.cumleler.find(({ id }) => id === "s1a")).not.toHaveProperty("say");
});

it("ses kimliği yoksa ücret onayı açılmaz", async () => {
  baslat(true, null);
  const { uc, ep } = await ac();
  await gercekVurus(uc, ep);
  await stilSec(uc, false);
  const { metin } = await durum(uc, 200);
  expect(metin.ucret).toBeNull();
  expect(await durum(uc + "/metin-onayla", 409, { metin_sha256: metin.sha, ucretli_onay: true })).toMatchObject({ kod: "on_kosul" });
  expect(calistir.mock.calls.every(([, argv]) => !argv.includes("tahmin"))).toBe(true);
});

it("öneri eşleşmesi birebir metni uygular, eski telaffuzu ve onayı siler, doğrulama ve değişen sahneyi yeniden çağırır", async () => {
  const normal = ajan.getMockImplementation()!;
  const oneri = "Albüm o yıl  yayımlandı.";
  let oner = true;
  ajan.mockImplementation(async (i) => {
    if (i.asama !== "pa_dogrula" || !oner) return normal(i);
    const sonuc = denetim(i.girdi as Parameters<typeof denetim>[0]);
    const sira = sonuc.cumleler.findIndex(({ id }) => id === "s2a");
    sonuc.cumleler[sira] = { id: "s2a", durum: "oneri", oneri };
    return sonuc;
  });
  baslat(true, "taylan-test");
  const { uc, ep } = await ac();
  await gercekVurus(uc, ep);
  await stilSec(uc);
  const onayYolu = path.join(ep, "script/onay.json");
  const sayYolu = path.join(ep, "script/say.json");
  const { metin } = await durum(uc, 200);
  // Eski dosyalardan kalan onay ve telaffuz öneri kabul edildiğinde atomik olarak geçersizleşir.
  fs.writeFileSync(onayYolu, "{}");
  fs.writeFileSync(sayYolu, JSON.stringify({ s2a: { say: "Önceki okunuş.", speed: 1 }, s1a: "Öbür satır." }));
  const sha = createHash("sha256").update(oneri, "utf8").digest("hex");
  expect(metin.ekranlar[1].cumleler[0].dogrulama).toEqual({ durum: "oneri", oneri, oneri_sha256: sha });
  const uygula = uc + "/oneri/s2a/uygula";
  expect(await durum(uygula, 409, { oneri_sha256: "eski" })).toMatchObject({ kod: "oneri_degisti" });
  expect(fs.existsSync(onayYolu)).toBe(true);
  oner = false;
  ajan.mockClear();
  tahmin();
  await durum(uygula, 202, { oneri_sha256: sha });
  await u.sira.bosalt();
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_dogrula", "pa_sahne"]);
  expect(fs.existsSync(onayYolu)).toBe(false);
  const yeni = (await durum(uc, 200)).metin;
  expect(yeni.ekranlar[1].cumleler[0]).toMatchObject({ metin: oneri, dogrulama: { durum: "gecti" } });
  expect(yeni.narration.lines.find(({ id }: { id: string }) => id === "s2a")).not.toHaveProperty("say");
  expect(yeni.okunus).toEqual({ s2a: { speed: 1 }, s1a: "Öbür satır." });
  expect(yeni.sha_girdileri).toEqual(["script/narration.json", "script/say.json"]);
  expect(await durum(uygula, 409, { oneri_sha256: sha })).toMatchObject({ kod: "oneri_degisti" });
});

it("metin-düzelt ve yeniden araştırma onayı düşürür, araştırma stil seçimini korur", async () => {
  baslat(true, "taylan-test");
  const { uc, ep } = await ac();
  await gercekVurus(uc, ep);
  const secim = (await stilSec(uc)).secim;
  const onayYolu = path.join(ep, "script/onay.json");
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(ep);
  async function onayla() {
    const { metin } = await durum(uc, 200);
    await durum(uc + "/metin-onayla", 202, { metin_sha256: metin.sha, ucretli_onay: true });
    await u.sira.bosalt();
  }
  await onayla();
  ajan.mockClear();
  tahmin();
  await durum(uc + "/metin-duzelt", 202, { not: "Girişi akıcı kıl." });
  await u.sira.bosalt();
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_metin", "pa_dogrula", "pa_sahne"]);
  expect(ajan.mock.calls[0]?.[0].girdi).toMatchObject({ duzeltme: { not: "Girişi akıcı kıl.", onceki: { template: "pa-studyo-1" } } });
  expect(fs.existsSync(onayYolu)).toBe(false);
  await onayla();
  ajan.mockClear();
  await durum(uc + "/dogrula", 202, {});
  await u.sira.bosalt();
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_dogrula"]);
  expect(fs.existsSync(onayYolu)).toBe(true);
  ajan.mockClear();
  tahmin();
  await durum(uc + "/arastir", 202, {});
  await u.sira.bosalt();
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_arastirma", "pa_metin", "pa_dogrula", "pa_sahne"]);
  expect(fs.existsSync(onayYolu)).toBe(false);
  expect((await durum(uc, 200)).stil.secim).toEqual(secim);
});

it("asenkron şarkı kopyası sürerken API yanıt verir ve ikinci yazmayı reddeder", async () => {
  baslat(true);
  const { uc, ep } = await ac();
  const yol = path.join(depo, "secili.wav");
  fs.writeFileSync(yol, "ses");
  let basladi!: () => void;
  let devam!: () => void;
  const baslangic = new Promise<void>((coz) => { basladi = coz; });
  const durak = new Promise<void>((coz) => { devam = coz; });
  const kopyala = fs.promises.copyFile.bind(fs.promises);
  vi.spyOn(fs.promises, "copyFile").mockImplementationOnce(async (kaynak, hedef, kip) => {
    basladi();
    await durak;
    await kopyala(kaynak, hedef, kip);
  });
  const ilk = durum(uc + "/sarki", 422, { yol });
  try {
    await baslangic;
    expect(await durum(uc, 200)).toMatchObject({ sarki: { dosya: null } });
    expect(await durum(uc + "/sarki", 409, { yol })).toMatchObject({ kod: "kullanimda" });
    fs.appendFileSync(yol, "değişti");
  } finally {
    devam();
  }
  expect(await ilk).toMatchObject({ kod: "sarki_gecersiz", hata: expect.stringContaining("kopyalama sırasında değişti") });
  expect(fs.existsSync(path.join(ep, "audio/song.wav"))).toBe(false);
});

it("PA stil örneklerini medya URL'si ve JPEG olarak yayımlar", async () => {
  baslat(true);
  const { uc } = await ac();
  const { stil, medya } = await durum(uc, 200);
  expect(medya).toEqual(stilMedya(uc));
  for (const { id, ornek } of stil.oneriler) {
    expect(ornek).toBe(medya[`stil-${id}`]);
    const yanit = await istek(ornek);
    expect(yanit.headers.get("content-type")).toBe("image/jpeg");
    expect(await yanit.text()).toBe(id);
  }
});

it.each(["yasak", "denetim", "ikinci-ret"] as const)("PA sahne için bir düzeltme hakkı verir (%s)", async (vaka) => {
  const normalAjan = ajan.getMockImplementation()!;
  const normalArac = calistir.getMockImplementation()!;
  const yasak = { ...SAHNE, sahne_js: SAHNE.sahne_js + "\nfetch('x');" };
  let tur = 0;
  ajan.mockImplementation(async (i) => {
    if (i.asama !== "pa_sahne") return normalAjan(i);
    tur++;
    expect(i).toMatchObject({ okunur: [], oturum: null, girdi: {
      sarki: SARKI, narration: { template: "pa-studyo-1" }, vurus: { olcu_sayisi: 22 },
      frame: { bar: expect.any(String), beat: expect.any(String) },
      goruntu_bandi: { y0: 180, y1: 1390 }, sag_alt_yasak: { x0: 958, y0: 1200 },
    } });
    if (tur === 2) expect(i.girdi).toHaveProperty("son_red", expect.stringMatching(/yasak|hareket/u));
    return vaka === "ikinci-ret" || (vaka === "yasak" && tur === 1) ? yasak : SAHNE;
  });
  calistir.mockImplementation(async (...args) => {
    if (vaka === "denetim" && tur === 1 && args[1][1] === "proxy") return { ...BASARILI, kod: 1, err: "hareket" };
    return normalArac(...args);
  });
  baslat(true);
  const { uc, ep } = await ac();
  const onceki = fs.readFileSync(path.join(ep, "src/sahne.js"), "utf8");
  await gercekVurus(uc, ep);
  await stilSec(uc, false);
  expect(tur).toBe(2);
  expect(fs.readFileSync(path.join(ep, "src/sahne.js"), "utf8")).toBe(vaka === "ikinci-ret" ? onceki : SAHNE.sahne_js);
  expect(fs.existsSync(path.join(ep, ".ajan-kodu"))).toBe(vaka !== "ikinci-ret");
  expect(fs.readFileSync(path.join(ep, "src/bindirme.js"), "utf8")).toBe(
    fs.readFileSync(path.join(depo, "animasyon/sablon-pa/src/bindirme.js"), "utf8"),
  );
});

it("PA sahne yazımında bağlantıyı izlemez", async () => {
  baslat(true);
  const { uc, ep } = await ac();
  const dosya = path.join(ep, "src/sahne.js");
  const hedef = path.join(ep, "src/yerel.js");
  fs.renameSync(dosya, hedef);
  fs.symlinkSync(hedef, dosya);
  const onceki = fs.readFileSync(hedef, "utf8");
  await gercekVurus(uc, ep);
  await stilSec(uc, false);
  expect(await durum(uc, 200)).toMatchObject({ asama: "sahne", durum: "hata" });
  expect(fs.readFileSync(hedef, "utf8")).toBe(onceki);
  expect(fs.existsSync(path.join(ep, ".ajan-kodu"))).toBe(false);
});


const KONTROLLER = ["check", "beatcheck", "factlint", "motioncheck", "voicecheck", "teslimcheck"];
const YAPIM = ["ses", "zamanlama", "kunye", "yapim", "kontroller", "seslendir", "paket"];
function bosKontroller() {
  return KONTROLLER.map((ad) => ({ ad, durum: "kosmadi", ileti: "" }));
}

async function onayaHazir() {
  baslat(true, "taylan-test");
  const bolum = await ac();
  await gercekVurus(bolum.uc, bolum.ep);
  await stilSec(bolum.uc);
  const { metin } = await durum(bolum.uc, 200);
  return { ...bolum, onay: { metin_sha256: metin.sha, ucretli_onay: true } };
}

function ciktiYaz(ep: string, alt: string, veri: string) {
  const yol = path.join(ep, alt);
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, veri);
}

function yapimiTaklitEt(ep: string, { uzunSes = false, kaldi = false, uyari = false } = {}) {
  const normal = calistir.getMockImplementation()!;
  calistir.mockImplementation(async (komut, argv, options) => {
    const [betik, hedef] = argv;
    if (betik?.endsWith("/tts_cartesia.py") && hedef !== "tahmin") {
      expect(argv.slice(1)).toEqual([ep, "--voice", "taylan-test", "--lang", "tr"]);
      const ids = METIN.ekranlar.flatMap(({ cumleler }) => cumleler.map(({ id }) => id));
      for (const id of ids) ciktiYaz(ep, `audio/voice/${id}.wav`, "sentetik wav");
      ciktiYaz(ep, "audio/voice/dur.json", JSON.stringify(Object.fromEntries(ids.map((id) => [id, uzunSes && id === "s2b" ? 9 : 1]))));
      ciktiYaz(ep, "audio/voice/words.json", JSON.stringify(Object.fromEntries(ids.map((id) => [id, [{ start: 0.04 }]]))));
      return BASARILI;
    }
    if (betik?.endsWith("/build.sh") && hedef === "zamanlama") {
      const lines = execFileSync(process.execPath, [path.join(options.cwd, "tools/gen_lines.mjs"), options.cwd]);
      return { ...BASARILI, out: lines.toString() };
    }
    if (betik?.endsWith("/build.sh") && hedef === undefined) {
      expect(fs.existsSync(path.join(options.cwd, "script/lines.json"))).toBe(true);
      const hareket = kaldi ? "kaldi" : uyari ? "uyari" : "gecti";
      const out = KONTROLLER.slice(0, 4).map((ad) =>
        `PA_KONTROL ${ad} ${ad === "motioncheck" ? hareket : "gecti"} test ${ad}`).join("\n");
      if (kaldi) return { kod: 1, out, err: "sahne durağan" };
      for (const alt of ["publish/final.mp4", "publish/cover.jpg", "review/contact.jpg"]) ciktiYaz(options.cwd, alt, "sessiz yapım");
      return { ...BASARILI, out };
    }
    if (betik?.endsWith("/pa/voice_mux.sh")) {
      expect(argv[2]).toBe(path.join(ep, "audio/song.wav"));
      const final = path.join(hedef!, "publish/final.mp4");
      expect(fs.readFileSync(final, "utf8")).toBe("sessiz yapım");
      fs.writeFileSync(final, "yalnız anlatım");
      ciktiYaz(hedef!, "preview/sync_preview.mp4", "yerel önizleme");
      return { ...BASARILI, out: "PA_KONTROL voicecheck gecti test voicecheck" };
    }
    if (betik?.endsWith("/teslimcheck.py")) {
      expect(fs.readFileSync(path.join(hedef!, "publish/final.mp4"), "utf8")).toBe("yalnız anlatım");
      expect(argv.slice(2)).toEqual(["publish/final.mp4", "--pa"]);
      return { ...BASARILI, out: "test teslimcheck" };
    }
    return normal(komut, argv, options);
  });
}

async function paketiHazirla() {
  const bolum = await onayaHazir();
  await durum(bolum.uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(bolum.ep);
  await durum(bolum.uc + "/metin-onayla", 202, bolum.onay);
  await u.sira.bosalt();
  return bolum;
}

it("doğrulama özeti değişmezse bitmiş paket güncel kalır", async () => {
  const { uc } = await paketiHazirla();
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "bitti", paket: { eski: false } });
  calistir.mockClear();
  ajan.mockClear();
  await durum(uc + "/dogrula", 202, {});
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "bitti", paket: { eski: false } });
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_dogrula"]);
  expect(calistir).not.toHaveBeenCalled();
});

it("caption olgusu ret alırsa geçerli onayla yalnız paket yenilenir", async () => {
  const { uc, ep } = await paketiHazirla();
  const onayYolu = path.join(ep, "script/onay.json");
  const onay = fs.readFileSync(onayYolu);
  expect((await durum(uc, 200)).paket.caption).toContain(OLGULAR[3]!.claim);
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation(async (i) => {
    if (i.asama === "pa_dogrula") {
      const sonuc = denetim(i.girdi as Parameters<typeof denetim>[0]);
      sonuc.olgular.find(({ id }) => id === "f4")!.durum = "ret";
      return sonuc;
    }
    if (i.asama === "pa_yayin") {
      expect(i.girdi).toMatchObject({ olgular: [{ id: "f2", claim: OLGULAR[1]!.claim }] });
      return { ...YAYIN, biliyor: ["f2"] };
    }
    return normal(i);
  });
  calistir.mockClear();
  ajan.mockClear();
  await durum(uc + "/dogrula", 202, {});
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "hata", paket: { eski: true } });
  expect(fs.readFileSync(onayYolu)).toEqual(onay);
  const kayit = JSON.parse(fs.readFileSync(path.join(ep, ".arayuz-uretim.json"), "utf8"));
  expect(kayit.olaylar.at(-1)).toMatchObject({ tur: "hata", ileti: "doğrulama değişti, paket yeniden kurulmalı" });
  const surdur = await istek(uc + "/surdur", undefined, PA, {}, "POST");
  expect(surdur.status).toBe(200);
  expect(await surdur.json()).toEqual({ kabul: true });
  await u.sira.bosalt();
  const biten = await durum(uc, 200);
  expect(biten).toMatchObject({ asama: "paket", durum: "bitti", paket: { eski: false, yayin_no: 4 } });
  expect(biten.paket.caption).not.toContain(OLGULAR[3]!.claim);
  expect(ajan.mock.calls.map(([i]) => i.asama)).toEqual(["pa_dogrula", "pa_yayin"]);
  expect(calistir).not.toHaveBeenCalled();
});

it("ekran cümlesi ret alırsa paket eskir ve Kapı 3 yeniden gerekir", async () => {
  const { uc, ep, onay } = await paketiHazirla();
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "bitti", paket: { eski: false } });
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation(async (i) => {
    if (i.asama !== "pa_dogrula") return normal(i);
    const sonuc = denetim(i.girdi as Parameters<typeof denetim>[0]);
    sonuc.cumleler.find(({ id }) => id === "s2a")!.durum = "ret";
    return sonuc;
  });
  tahmin();
  await durum(uc + "/dogrula", 202, {});
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ asama: "ucret", durum: "hazir", paket: { eski: true } });
  expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
  expect(await durum(uc + "/metin-onayla", 409, onay)).toMatchObject({ kod: "olgu_dogrulanmadi", cumleler: ["s2a"] });
});

it("bitmiş bölümün yayın numarası değişince kayıtlı sesle yeniden yapım başlar", async () => {
  const { uc, ep } = await paketiHazirla();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "bitti", paket: { eski: false, yayin_no: 4 } });
  await durum(uc + "/kunye", 200, { yayin_no: 5 });
  const eski = await durum(uc, 200);
  expect(eski).toMatchObject({ asama: "kunye", durum: "hata", paket: { eski: true, yayin_no: 4 } });
  expect(eski.adimlar.filter(({ asama }: { asama: string }) => YAPIM.includes(asama))).toEqual([
    { asama: "ses", durum: "bitti" }, { asama: "zamanlama", durum: "bitti" },
  ]);
  const kayit = JSON.parse(fs.readFileSync(path.join(ep, ".arayuz-uretim.json"), "utf8"));
  expect(kayit.olaylar.at(-1)).toMatchObject({ tur: "hata", ileti: "yayın numarası değişti, yeniden yapım gerekli" });
  await durum(uc + "/dogrula", 202, {});
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ asama: "kunye", durum: "hata", paket: { eski: true } });
  calistir.mockClear();
  const surdur = await istek(uc + "/surdur", undefined, PA, {}, "POST");
  expect(surdur.status).toBe(200);
  expect(await surdur.json()).toEqual({ kabul: true });
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "bitti", paket: { eski: false, yayin_no: 5 } });
  expect(JSON.parse(fs.readFileSync(path.join(ep, "script/kunye.json"), "utf8"))).toEqual({ yayin_no: 5 });
  expect(calistir.mock.calls.map(([, [betik]]) => path.basename(betik!))).toEqual(["build.sh", "voice_mux.sh", "teslimcheck.py"]);
});

it("satır sonu taşıyan iki kaynaklı olgu doğrulansa da yayın ajanından ve caption'dan çıkarılır", async () => {
  const claim = "Albüm yeniden basıldı.\nKoleksiyon satışa çıktı.";
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation(async (i) => {
    if (i.asama === "pa_arastirma") return OLGULAR.map((olgu) => olgu.id === "f4" ? { ...olgu, claim } : olgu);
    if (i.asama === "pa_yayin") {
      const { olgular } = i.girdi as { olgular: { id: string }[] };
      return { ...YAYIN, biliyor: olgular.map(({ id }) => id) };
    }
    return normal(i);
  });
  const { uc } = await paketiHazirla();
  const biten = await durum(uc, 200);
  expect(biten.olgular.find(({ id }: { id: string }) => id === "f4")).toMatchObject({
    metin: claim, bagimsiz_kaynak: 2, dogrulama: { durum: "gecti" },
  });
  expect(ajan.mock.calls.find(([i]) => i.asama === "pa_yayin")?.[0].girdi).toMatchObject({
    olgular: [{ id: "f2", claim: OLGULAR[1]!.claim }],
  });
  expect(biten).toMatchObject({ asama: "paket", durum: "bitti", paket: { eski: false } });
  expect(biten.paket.caption).not.toContain("Albüm yeniden basıldı.");
});

it("sürdür yalnız hata durumunda çalışır; ses tamamlanmadıysa açık onay ve güncel SHA ister", async () => {
  const { uc, ep, onay } = await onayaHazir();
  const surdur = uc + "/surdur";
  const onayla = uc + "/metin-onayla";
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  expect(await durum(surdur, 409, onay)).toMatchObject({ kod: "on_kosul" });
  yapimiTaklitEt(ep);
  let sirayiAc!: () => void;
  const engel = u.sira.ekle("test", () => new Promise<void>((coz) => { sirayiAc = coz; }));
  let sesiBitir!: () => void;
  let sesBasladi!: () => void;
  const sesBaslangici = new Promise<void>((coz) => { sesBasladi = coz; });
  const sesSonucu = new Promise<void>((coz) => { sesiBitir = coz; });
  calistir.mockImplementationOnce(async () => {
    sesBasladi();
    await sesSonucu;
    return { ...BASARILI, kod: 1, err: "test ses hatası" };
  });
  try {
    await durum(onayla, 202, onay);
    expect(await durum(uc, 200)).toMatchObject({ asama: "ses", durum: "sirada" });
    expect(await durum(surdur, 409, onay)).toMatchObject({ kod: "on_kosul" });
    sirayiAc();
    await Promise.race([sesBaslangici, u.sira.bosalt()]);
    expect(await durum(uc, 200)).toMatchObject({ asama: "ses", durum: "calisiyor" });
    expect(await durum(surdur, 409, onay)).toMatchObject({ kod: "on_kosul" });
  } finally {
    sirayiAc();
    sesiBitir();
    await engel;
    await u.sira.bosalt();
  }
  expect(await durum(uc, 200)).toMatchObject({ asama: "ses", durum: "hata" });
  expect(await durum(surdur, 422, {})).toMatchObject({ kod: "ucretli_onay_gerekli" });
  expect(await durum(surdur, 409, { ...onay, metin_sha256: "eski" })).toMatchObject({ kod: "metin_degisti" });
  const yer = path.join(ep, "src/sahne.js");
  const sahne = fs.readFileSync(yer);
  fs.appendFileSync(yer, "\n");
  expect(await durum(surdur, 409, onay)).toMatchObject({ kod: "on_kosul" });
  fs.writeFileSync(yer, sahne);
  await durum(surdur, 200, onay);
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "bitti" });
  expect(await durum(surdur, 409, {})).toMatchObject({ kod: "on_kosul" });
});

it("bağsız olgu değişince eski doğrulama Kapı 3 için geçersizleşir", async () => {
  const { uc, ep, onay } = await onayaHazir();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  ciktiYaz(ep, "research/facts.json", JSON.stringify(OLGULAR.map((olgu) =>
    olgu.id === "f4" ? { ...olgu, claim: "Ek olgu düzenlendi." } : olgu)));
  expect(await durum(uc + "/metin-onayla", 409, onay)).toMatchObject({ kod: "olgu_dogrulanmadi" });
  expect(fs.existsSync(path.join(ep, "script/onay.json"))).toBe(false);
});

it.each(["eksik", "yinelenen", "fazla"] as const)("bağsız olgu kimliği %s ise doğrulama kaydedilmez", async (vaka) => {
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation(async (i) => {
    if (i.asama !== "pa_dogrula") return normal(i);
    const sonuc = denetim(i.girdi as Parameters<typeof denetim>[0]);
    if (vaka === "eksik") sonuc.olgular = sonuc.olgular.filter(({ id }) => id !== "f4");
    if (vaka === "yinelenen") sonuc.olgular.push({ id: "f4", durum: "gecti" });
    if (vaka === "fazla") sonuc.olgular.push({ id: "f5", durum: "gecti" });
    return sonuc;
  });
  baslat(true);
  const { uc, ep } = await ac();
  await stilSec(uc, false);
  expect(await durum(uc, 200)).toMatchObject({ asama: "dogrulama", durum: "hata" });
  expect(fs.existsSync(path.join(ep, "research/factcheck.json"))).toBe(false);
});

it.each(["ret", "oneri", "bekliyor"] as const)("bağsız olgunun %s durumu yapımı engellemez", async (sonuc) => {
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation(async (i) => {
    if (i.asama === "pa_yayin") {
      expect(i.girdi).toMatchObject({ olgular: [{ id: "f2", claim: OLGULAR[1]!.claim }] });
      return { biliyor: ["f2"], hashtagler: ["#rock", "#müzik", "#albüm"], alt_metin: SAHNE.aciklama };
    }
    if (i.asama !== "pa_dogrula") return normal(i);
    const kontrol = denetim(i.girdi as Parameters<typeof denetim>[0]);
    kontrol.olgular = kontrol.olgular.map((olgu) => olgu.id === "f4" ? {
      id: olgu.id, durum: sonuc, ...(sonuc === "oneri" ? { oneri: "Albüm yeniden yayımlandı." } : {}),
    } : olgu);
    return kontrol;
  });
  const { uc, ep, onay } = await onayaHazir();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(ep);
  await durum(uc + "/metin-onayla", 202, onay);
  await u.sira.bosalt();
  const bolum = await durum(uc, 200);
  expect(bolum.olgular.find(({ id }: { id: string }) => id === "f4").dogrulama).toEqual({
    durum: sonuc, ...(sonuc === "oneri" ? { oneri: "Albüm yeniden yayımlandı." } : {}),
  });
  expect(bolum.durum).toBe("bitti");
  expect(bolum.paket.caption).toContain("• Grup albümü yayımladı.");
  expect(bolum.paket.caption).not.toContain(OLGULAR[3]!.claim);
});

it.each(["f1", "f3", "bilinmeyen"])("yayın ajanının uygunsuz olgu seçimi paketi engeller (%s)", async (id) => {
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation((i) => i.asama === "pa_yayin"
    ? Promise.resolve({ biliyor: [id], hashtagler: ["#rock", "#müzik", "#albüm"], alt_metin: SAHNE.aciklama })
    : normal(i));
  const { uc, ep, onay } = await onayaHazir();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(ep);
  await durum(uc + "/metin-onayla", 202, onay);
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ asama: "paket", durum: "hata", paket: null });
});

it("yayın için uygun olgu yoksa başlık ve maddeler yazılmaz", async () => {
  const normal = ajan.getMockImplementation()!;
  ajan.mockImplementation(async (i) => {
    if (i.asama === "pa_arastirma") {
      return OLGULAR.map((olgu) => ({ ...olgu, kind: "song_content", sources: [] }));
    }
    if (i.asama === "pa_yayin") {
      expect(i.girdi).toMatchObject({ olgular: [] });
      return { biliyor: [], hashtagler: ["#rock", "#müzik", "#albüm"], alt_metin: SAHNE.aciklama };
    }
    return normal(i);
  });
  const { uc, ep, onay } = await onayaHazir();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(ep);
  await durum(uc + "/metin-onayla", 202, onay);
  await u.sira.bosalt();
  expect((await durum(uc, 200)).paket.caption).toBe(
    "Müzik başlıyor.\n\n🎵 Örnek — Çağrı & Işık (1971)\n\n#plakarkasi #rock #müzik #albüm\n",
  );
});

it("ses ve zamanlamada Kapı 3 ile sahne kaydı korunur, yayın paketi ve yerel medya ayrılır", async () => {
  const { uc, ep } = await onayaHazir();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  ciktiYaz(ep, "script/say.json", '{"s2a":"Albüm bin dokuz yüz yetmiş birde çıktı."}\n');
  tahmin();
  await durum(uc + "/dogrula", 202, {});
  await u.sira.bosalt();
  const { metin } = await durum(uc, 200);
  const onay = { metin_sha256: metin.sha, ucretli_onay: true };
  const ornekEslesir = (ad: string, yanit: unknown) => {
    const yol = new URL(`../ornekler/v3/${ad}.json`, import.meta.url);
    expect(yanit).toEqual(JSON.parse(fs.readFileSync(yol, "utf8")));
  };
  const ornekle = (yanit: { stil: { secim: { tarih: string } } }) => ({ ...yanit, stil: { ...yanit.stil, secim: { ...yanit.stil.secim, tarih: "2026-12-04T00:00:00.000Z" } } });
  ornekEslesir("pa-bolum", ornekle(await durum(uc, 200)));
  const dosyalar = ["script/narration.json", "script/say.json", "script/sahne.json", "src/sahne.js", "src/kapak.js", ".ajan-kodu"];
  const baytlar = () => dosyalar.map((alt) => fs.existsSync(path.join(ep, alt)) ? fs.readFileSync(path.join(ep, alt)) : null);
  const sahneSha = () => JSON.parse(fs.readFileSync(path.join(ep, ".arayuz-uretim.json"), "utf8")).sahneSha;
  const onceki = baytlar();
  const sha = sahneSha();
  yapimiTaklitEt(ep);
  const normal = calistir.getMockImplementation()!;
  const onayYolu = path.join(ep, "script/onay.json");
  let onayBaytlari: Buffer | undefined;
  calistir.mockImplementation(async (...args) => {
    if (args[1][0]?.endsWith("/tts_cartesia.py")) onayBaytlari = fs.readFileSync(onayYolu);
    return normal(...args);
  });
  await durum(uc + "/metin-onayla", 202, onay);
  await u.sira.bosalt();
  expect(onayBaytlari).toBeDefined();
  expect(fs.readFileSync(onayYolu)).toEqual(onayBaytlari);
  expect(baytlar()).toEqual(onceki);
  expect(sahneSha()).toBe(sha);
  const biten = await durum(uc, 200);
  expect(biten.adimlar.filter(({ asama }: { asama: string }) => YAPIM.includes(asama)))
    .toEqual(YAPIM.map((asama) => ({ asama, durum: "bitti" })));
  ornekEslesir("pa-bolum-bitti", ornekle(biten));
  expect(biten.paket.caption).toBe("Müzik başlıyor.\n\nBiliyor muydunuz?\n• Albüm daha sonra yeniden basıldı.\n• Grup albümü yayımladı.\n\n🎵 Örnek — Çağrı & Işık (1971)\n\nKaynaklar: example.com, example.org\n\n#plakarkasi #rock #müzik\n");
  expect(biten.paket.alt_text).toBe(SAHNE.aciklama + " Altta Türkçe yazılar; ses yalnız Türkçe anlatım.");
  expect(JSON.parse(fs.readFileSync(path.join(ep, "publish/paket.json"), "utf8"))).toEqual({
    platformlar: { instagram: "final.mp4" }, kapak: "cover.jpg", caption: "caption.md", alt_text: "alt_text.txt", yayin_no: 4,
  });
  expect(fs.readdirSync(path.join(ep, "publish")).sort()).toEqual(["alt_text.txt", "caption.md", "cover.jpg", "final.mp4", "paket.json"]);
  expect(await (await istek(biten.medya.final)).text()).toBe("yalnız anlatım");
  const onizleme = await istek(biten.medya.onizleme, undefined, PA, { Range: "bytes=0-4" });
  expect(onizleme.status).toBe(206);
  expect(onizleme.headers.get("content-type")).toBe("video/mp4");
  await durum(uc + "/kunye", 200, { yayin_no: 5 });
  expect((await durum(uc, 200)).paket).toMatchObject({ eski: true, yayin_no: 4 });
  expect(await durum(uc + "/yukle", 409, {})).toMatchObject({ kod: "platform_yok" });
  expect(await durum(uc + "/muzik", 409, {})).toMatchObject({ kod: "uretim_turu" });
});

it("ses sığmazsa yapım durur ve tekrar sürdür taşan cümleyi bildirir", async () => {
  const { uc, ep, onay } = await onayaHazir();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(ep, { uzunSes: true });
  await durum(uc + "/metin-onayla", 202, onay);
  await u.sira.bosalt();
  const veri = await durum(uc, 200);
  expect(veri).toMatchObject({ asama: "zamanlama", durum: "hata", paket: null });
  expect(veri.metin.ekranlar[1].cumleler[1]).toMatchObject({ id: "s2b", ses_sn: 9, sigiyor: false });
  expect(await durum(uc + "/surdur", 409, {})).toMatchObject({ kod: "ses_sigmiyor", cumleler: ["s2b"] });
  expect(fs.existsSync(path.join(ep, "publish/final.mp4"))).toBe(false);
});

it("kalan kontrol paketlemeyi engeller, sürdür yapımdan devam eder", async () => {
  const { uc, ep, onay } = await onayaHazir();
  await durum(uc + "/kunye", 200, { yayin_no: 4 });
  yapimiTaklitEt(ep, { kaldi: true });
  await durum(uc + "/metin-onayla", 202, onay);
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ durum: "hata", paket: null, kontroller: expect.arrayContaining([
    { ad: "motioncheck", durum: "kaldi", ileti: "test motioncheck" },
  ]) });
  expect(await durum(uc + "/medya/final", 404)).toHaveProperty("hata");
  yapimiTaklitEt(ep, { uyari: true });
  const sonra = calistir.mock.calls.length;
  const surdur = await istek(uc + "/surdur", undefined, PA, {}, "POST");
  expect(surdur.status).toBe(200);
  expect(await surdur.json()).toEqual({ kabul: true });
  await u.sira.bosalt();
  expect(await durum(uc, 200)).toMatchObject({ durum: "bitti", kontroller: expect.arrayContaining([
    { ad: "motioncheck", durum: "uyari", ileti: "test motioncheck" },
  ]) });
  expect(calistir.mock.calls.slice(sonra).map(([, [betik]]) => path.basename(betik!))).toEqual(["build.sh", "voice_mux.sh", "teslimcheck.py"]);
});
