import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AjanIstegi } from "../src/ajan.js";
import type { PaDogrulama, PaMetin, PaOlgular } from "../src/animasyon/pa-semalar.js";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { PaBolumUretimi } from "../src/animasyon/pa-bolum-uretimi.js";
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
  notlar: [],
};
const stilMedya = (uc: string) => Object.fromEntries(STIL.oneriler.map(({ id }) => [`stil-${id}`, `${uc}/medya/stil-${id}`]));
const BITEN_ARASTIRMA = [{ asama: "arastirma", durum: "bitti" }, { asama: "stil", durum: "bitti" }];
const ajan = vi.fn(async (i: AjanIstegi<unknown>): Promise<unknown> => {
  switch (i.asama) {
    case "pa_arastirma": return OLGULAR;
    case "pa_stil": return STIL;
    case "pa_metin": return METIN;
    case "pa_dogrula": return denetim(i.girdi as Parameters<typeof denetim>[0]);
    case "pa_sahne": return SAHNE;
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

it("künye önerisi eskileri ve yeni atamaları sayar, bitmiş paket eskir", async () => {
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
    ]), kontroller: [],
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
  fs.writeFileSync(path.join(preview, "sync_preview.mp4"), "gelecek");
  fs.symlinkSync(path.join(depo, "ayar.json"), dosya);
  expect((await durum(uc, 200)).medya).toEqual(stilMedya(uc));
  await durum(uc + "/medya/onizleme", 404);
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
      expect.objectContaining({ ekrana_uygun: false })], kurallar: Array(15).fill(expect.stringMatching(/^G\d+ /u)),
  } });
  expect(ajan.mock.calls[3]?.[0]).toMatchObject({ okunur: [], oturum: null, girdi: {
    olgular: OLGULAR.slice(0, 2), cumleler: expect.arrayContaining([expect.objectContaining({ id: "s2a", facts: ["f2"] })]),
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
    { id: "f3", tur: "yorum", bagimsiz_kaynak: 1, dogrulama: { durum: "bekliyor" } },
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
  await durum(url, 202, onay(metin.sha));
  expect(JSON.parse(fs.readFileSync(path.join(ep, "script/onay.json"), "utf8"))).toEqual({
    metin_sha256: metin.sha, onaylayan: "kullanici", tarih: expect.any(String),
  });
  expect(await durum(uc, 200)).toMatchObject({ asama: "ucret", durum: "onayli" });
  expect(await durum(uc + "/surdur", 409, {})).toMatchObject({ kod: "on_kosul" });
  expect(await durum(uc + "/vurus", 409, {})).toMatchObject({ kod: "onayli" });
  expect(calistir).toHaveBeenCalledTimes(aracSayisi);
});

it.each(["sigmiyor", "segment", "olgusuz", "tek_kaynak", "olgu_ret", "cumle_ret"] as const)(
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
      .toMatchObject({ kod: sigmiyor ? "sigmiyor" : "olgu_dogrulanmadi", cumleler: expect.arrayContaining([vaka === "segment" ? "s5a" : "s2a"]) });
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
  async function onayla() {
    const { metin } = await durum(uc, 200);
    await durum(uc + "/metin-onayla", 202, { metin_sha256: metin.sha, ucretli_onay: true });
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
  tahmin();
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

it("sessiz yapım onay, künye ve denetlenmiş sahne ister; sürdür PA-4 ön koşulunda kalır", async () => {
  baslat(true, "taylan-test");
  const { uc, ep, bolum } = await ac();
  const kanal = kanallariOku(depo).kanallar.find((k) => k.kimlik === PA)!;
  if (kanal.uretim_turu !== "animasyon") throw new Error("PA kanalı bulunamadı");
  const pa = new PaBolumUretimi({
    depo, kanallarKoku: path.join(depo, "kanallar"), calistirici: calistir, ortam: {},
    ajan: { async calistir() { throw new Error("yapım ajan çağırmaz"); } },
    sira: u.sira, yayin: u.yayin, butunluk: u.butunluk,
  });
  await expect(pa.sessizYap(kanal, bolum)).rejects.toMatchObject({ kod: "on_kosul" });
  await gercekVurus(uc, ep);
  await stilSec(uc);
  const { metin } = await durum(uc, 200);
  await durum(uc + "/metin-onayla", 202, { metin_sha256: metin.sha, ucretli_onay: true });
  await expect(pa.sessizYap(kanal, bolum)).rejects.toMatchObject({ kod: "kunye_yok" });
  await durum(uc + "/kunye", 200, { yayin_no: 999 });
  const sahne = path.join(ep, "src/sahne.js");
  fs.appendFileSync(sahne, "\n");
  await expect(pa.sessizYap(kanal, bolum)).rejects.toMatchObject({ kod: "on_kosul" });
  fs.writeFileSync(sahne, SAHNE.sahne_js);
  await durum(uc + "/surdur", 409, {});
  calistir.mockImplementationOnce(async (_komut, argv, options) => {
    expect(argv[1]).toBe("zamanlama");
    expect(fs.existsSync(path.join(options.cwd, "script/kunye.json"))).toBe(false);
    fs.writeFileSync(path.join(options.cwd, "script/lines.json"), "{}");
    return BASARILI;
  }).mockImplementationOnce(async (_komut, argv, options) => {
    expect(argv).toEqual([path.join(options.cwd, "build.sh")]);
    expect(options.env).toMatchObject({ LEMO_KAFES: "1", DENEME: "0" });
    expect(JSON.parse(fs.readFileSync(path.join(options.cwd, "script/kunye.json"), "utf8"))).toEqual({ yayin_no: 999 });
    for (const alt of ["publish/final.mp4", "publish/cover.jpg", "review/contact.jpg"]) {
      fs.mkdirSync(path.dirname(path.join(options.cwd, alt)), { recursive: true });
      fs.writeFileSync(path.join(options.cwd, alt), "çıktı");
    }
    return BASARILI;
  });
  await pa.sessizYap(kanal, bolum);
  expect(fs.readFileSync(path.join(ep, "publish/final.mp4"), "utf8")).toBe("çıktı");
  expect(fs.readFileSync(path.join(ep, "script/kunye.json"), "utf8")).toBe('{"yayin_no":999}\n');
  expect(await durum(uc, 200)).toMatchObject({ asama: "yapim", durum: "bitti" });
  await durum(uc + "/medya/final", 404);
});
