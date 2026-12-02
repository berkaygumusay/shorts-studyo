import { promises as dns } from "node:dns";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import type { Calistirici } from "../src/motor.js";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import { SahteAjan, type Senaryo } from "./yardimci/sahte-ajan.js";

const BID = "before-it-drops";
const TABAN = "/api/animasyon";
const FILM = { sinif: "film-dizi" };
const ISTEK = { ...FILM, etkinlik: "Örnek Prömiyer", kapsam: { "Hangi evren?": "Örnek evren" } };
const PLAN = { bolumler: [
  { sira: 1, karakter: "Çağla", onerilen_yayin_tarihi: "2027-01-02", dogrulanamayan: [] },
  { sira: 2, karakter: "Örnek", onerilen_yayin_tarihi: null, dogrulanamayan: ["Yayın tarihi"] },
] };
const SORULAR = { sorular: ["Hangi evren?"] };
const TARIH = "2026-12-02T00:00:00.000Z";

let kok: string;
let depo: string;
let bolumler: string;
let python: string;
let u: Uygulama | undefined;
let cerez: string;
let calistir: ReturnType<typeof vi.fn<Calistirici>>;

beforeEach(() => {
  vi.spyOn(dns, "lookup").mockRejectedValue(new Error("animasyon testlerinde DNS çağrısı yasak"));
  kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "bid-")));
  depo = path.join(kok, "depo");
  bolumler = path.join(depo, "kanallar", BID, "bolumler");
  fs.mkdirSync(bolumler, { recursive: true });
  fs.copyFileSync(new URL(`../../kanallar/${BID}/kanal.json`, import.meta.url), path.join(bolumler, "..", "kanal.json"));
  fs.writeFileSync(path.join(depo, "ayar.json"), JSON.stringify({ turler: {}, kara_liste: {}, varsayilan_kanal: "easter-egg-lab" }));
  kesitKanaliYaz(depo);
  python = path.join(depo, "animasyon", "lemo-opuscar", ".venv", "bin", "python");
  fs.mkdirSync(path.dirname(python), { recursive: true });
  fs.writeFileSync(python, "", { mode: 0o755 });
  calistir = vi.fn<Calistirici>(async (_komut, [, kanal, bolum, , sinif]) => {
    const hedef = path.join(bolumler, bolum!);
    fs.mkdirSync(hedef);
    fs.writeFileSync(path.join(hedef, "bolum.json"), JSON.stringify({ kanal, bolum, sinif, olusturuldu: TARIH }));
    return { kod: 0, out: hedef, err: "" };
  });
});

afterEach(async () => {
  try {
    await u?.kapat();
    expect(dns.lookup).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
    u = undefined;
    fs.rmSync(kok, { recursive: true, force: true });
  }
});

function baslat(senaryo: Senaryo = {}): SahteAjan {
  const ajan = new SahteAjan(senaryo);
  u = uygulamaKur({
    env: { MOTOR_DEPO: depo, ARAYUZ_TEST: "1", MOTOR_MUZIK: path.join(kok, "muzik"), ANAHTAR_ZINCIRI: "bellek" },
    ajan, calistirici: calistir, kalpAtisiMs: 5,
  });
  cerez = u.oturum.degistir(u.oturum.tekKullanimlik)!;
  return ajan;
}

function istek(yol: string, govde?: object, kanal = BID, baslik?: HeadersInit): Promise<Response> {
  const headers = new Headers(baslik);
  headers.set("Host", `127.0.0.1:${u!.port}`);
  headers.set("Cookie", `arayuz_oturum=${cerez}`);
  headers.set("X-Kanal", kanal);
  headers.set("X-Arayuz", "1");
  headers.set("Content-Type", "application/json");
  return Promise.resolve(u!.app.request(yol, { headers, method: govde === undefined ? "GET" : "POST", body: JSON.stringify(govde) }));
}

async function planIste(istekGovdesi = ISTEK): Promise<string> {
  expect((await istek(`${TABAN}/seri`, istekGovdesi)).status).toBe(202);
  await u!.sira.bosalt();
  const { durum, sorular, plan, seri } = await (await istek(`${TABAN}/seri`)).json();
  expect({ durum, sorular, plan }).toEqual({ durum: "hazir", sorular: [], plan: PLAN });
  return seri;
}

describe("§4.24 animasyon iskeleti", () => {
  it("sınıfları listeler ve kesit kanalında animasyon uçlarını reddeder", async () => {
    baslat();
    const siniflar = (await (await istek(`${TABAN}/siniflar`)).json()).siniflar;
    expect(siniflar).toHaveLength(6);
    expect(siniflar).toContainEqual({ kimlik: "film-dizi", ad: "Film ve Dizi", program_adi: "Before the Premiere", acik: true });
    expect(siniflar).toContainEqual(expect.objectContaining({ kimlik: "siyaset", acik: false }));
    for (const yol of [`${TABAN}/siniflar`, `${TABAN}/oner`, `${TABAN}/seri`, "/api/bolum/x", "/api/bolum/x/olaylar"]) {
      const yanit = await istek(yol, undefined, "easter-egg-lab");
      expect(yanit.status).toBe(409);
      expect(await yanit.json()).toMatchObject({ kod: "uretim_turu" });
    }
    expect((await (await istek("/api/yetenekler")).json()).ozellikler).not.toContain("animasyon_hatti");
  });

  it("Öner ortak sırada çalışır, öneriyi bölümler altında saklar ve zayıf tarihi kesin saymaz", async () => {
    const temel = { etkinlik: "Örnek", tarih: "2027-01-05", tarih_kesin: true, neden: "Takvim duyuruldu" };
    const oneriler = [
      { ...temel, kaynaklar: [{ url: "https://example.com/a" }, { url: "https://www.example.com/b" }] },
      { ...temel, kaynaklar: [{ url: "https://example.com/a" }, { url: "https://example.org/b" }] },
    ];
    const ajan = baslat({ bid_oner: { cikti: { oneriler } } });
    let bitir!: () => void;
    void u!.sira.ekle("test:beklet", () => new Promise<void>((coz) => { bitir = coz; }));
    try {
      expect((await istek(`${TABAN}/oner`, FILM)).status).toBe(202);
      expect(await (await istek(`${TABAN}/oner`)).json()).toMatchObject({ durum: "sirada", oneriler: [] });
      expect(ajan.cagrilar).toHaveLength(0);
      const kuyruk = await istek("/api/kuyruk", undefined, "easter-egg-lab");
      expect((await kuyruk.json()).bekleyenler).toEqual([]);
      expect((await istek("/api/kuyruk/sirala", { etiketler: [] }, "easter-egg-lab")).status).toBe(200);
      expect(fs.existsSync(path.join(bolumler, ".oner.json"))).toBe(false);
    } finally {
      bitir();
    }
    await u!.sira.bosalt();
    expect(await (await istek(`${TABAN}/oner`)).json()).toEqual({ durum: "hazir", oneriler: [
      { ...oneriler[0], tarih_kesin: false }, oneriler[1],
    ] });
    expect(fs.existsSync(path.join(bolumler, ".oner.json"))).toBe(true);
    expect(ajan.cagrilar.map((cagri) => cagri.asama)).toEqual(["bid_oner"]);
    expect(calistir).not.toHaveBeenCalled();
    await u!.kapat();
    baslat();
    expect(await (await istek(`${TABAN}/oner`)).json()).toMatchObject({ durum: "hazir", oneriler: expect.any(Array) });
  });

  it("Öner bütünlük ihlali sonrası sonuç yayımlamaz", async () => {
    baslat({ bid_oner: { cikti: { oneriler: [] }, dosyalar: { "kanallar/yeni/kanal.json": "{}" } } });
    expect((await istek(`${TABAN}/oner`, FILM)).status).toBe(202);
    await u!.sira.bosalt();
    expect(u!.butunluk.kilitli).toBe(true);
    expect(await (await istek(`${TABAN}/oner`)).json()).toEqual({
      durum: "hata", oneriler: [], hata: "ajan izinli alanın dışına dokundu",
    });
    expect(JSON.parse(fs.readFileSync(path.join(bolumler, ".oner.json"), "utf8"))).toMatchObject({ durum: "calisiyor", oneriler: [] });
  });

  it("Öner geçersiz kaynak adresinin nedenini yanıtta ve kalıcı kayıtta saklar", async () => {
    const oneriler = [{
      etkinlik: "Örnek", tarih: null, tarih_kesin: false, neden: "Tarih duyurulmadı",
      kaynaklar: [{ url: "http://example.com/a" }],
    }];
    baslat({ bid_oner: { cikti: { oneriler } } });
    expect((await istek(`${TABAN}/oner`, FILM)).status).toBe(202);
    await u!.sira.bosalt();

    const durum = await (await istek(`${TABAN}/oner`)).json();
    expect(durum).toEqual({
      durum: "hata", oneriler: [],
      hata: expect.stringMatching(/ajan çıktısı geçersiz.*oneriler\.0\.kaynaklar\.0\.url/),
    });

    await u!.kapat();
    baslat();
    expect(await (await istek(`${TABAN}/oner`)).json()).toEqual(durum);
  });

  it("kapsam sorularından plana gider, bölüm yalnız eşleşen onayla açılır ve SSE tekrar oynatılır", async () => {
    const ajan = baslat({ bid_seri: [{ cikti: SORULAR }, { cikti: PLAN }, { cikti: PLAN }] });
    expect((await istek(`${TABAN}/seri`, { ...ISTEK, kapsam: {} })).status).toBe(202);
    await u!.sira.bosalt();
    expect(await (await istek(`${TABAN}/seri`)).json()).toMatchObject({ durum: "soru_bekliyor", ...SORULAR, plan: null });
    const seri = await planIste();
    expect(seri).toBe("ornek-promiyer");
    const yol = `${TABAN}/seri/${seri}/onayla`;
    expect((await istek(yol, { onay: "yanlis" })).status).toBe(400);
    expect((await istek(yol, { onay: seri, cikarilan: [3] })).status).toBe(400);
    expect((await istek("/api/bolum/ornek-promiyer-1-cagla")).status).toBe(404);
    expect(calistir).not.toHaveBeenCalled();

    expect((await istek(yol, { onay: seri, cikarilan: [2] })).status).toBe(200);
    const bolum = "ornek-promiyer-1-cagla";
    expect(calistir.mock.calls.map(([komut, argv]) => [komut, argv])).toEqual([
      [python, [path.join(depo, "animasyon/araclar/yeni_bolum.py"), BID, bolum, "--sinif", "film-dizi"]],
    ]);
    expect(await (await istek(`/api/bolum/${bolum}`)).json()).toEqual({
      bolum, kanal: BID, sinif: "film-dizi", asama: "arastirma", durum: "bekliyor", adimlar: [],
    });
    expect((await istek("/api/bolum/ornek-promiyer-2-ornek")).status).toBe(404);

    const akisYolu = `/api/bolum/${bolum}/olaylar`;
    const akis = await istek(`${akisYolu}?sonra=9`, undefined, BID, { "Last-Event-ID": "0" });
    expect(akis.headers.get("Content-Type")).toContain("text/event-stream");
    const okuyucu = akis.body!.getReader();
    expect(new TextDecoder().decode((await okuyucu.read()).value)).toMatch(/^id: 1\nevent: olay\ndata: /);
    await okuyucu.cancel();
    const tekrar = await istek(`${akisYolu}?sonra=1`);
    const sonraki = tekrar.body!.getReader();
    expect(new TextDecoder().decode((await sonraki.read()).value)).toBe(": kalp atışı\n\n");
    await sonraki.cancel();

    expect(await planIste()).toBe("ornek-promiyer-2");
    expect(ajan.cagrilar.map((cagri) => cagri.asama)).toEqual(["bid_seri", "bid_seri", "bid_seri"]);
  });

  it("uzun etkinlik adlarında seri son ekini bölüm kimliğinde korur", async () => {
    baslat({ bid_seri: { cikti: PLAN } });
    const girdi = { ...ISTEK, etkinlik: "Çok uzun etkinlik ".repeat(8) };
    const birinci = await planIste(girdi);
    const ikinci = await planIste(girdi);
    expect(ikinci).toMatch(/-2$/);
    for (const seri of [birinci, ikinci]) {
      expect(seri).toMatch(/^[a-z0-9][a-z0-9-]{0,63}$/);
      const r = await istek(`${TABAN}/seri/${seri}/onayla`, { onay: seri, cikarilan: [2] });
      expect(r.status).toBe(200);
      const { bolumler: acilanlar } = await r.json();
      expect(acilanlar[0]).toMatch(new RegExp(`^${seri}-1-c`));
      expect(acilanlar[0].length).toBeLessThanOrEqual(61);
    }
  });

  it("kapalı sınıfı POST'larda ve önceden saklanmış kayıtlarda reddeder", async () => {
    baslat({ bid_seri: { cikti: PLAN }, bid_oner: { cikti: { oneriler: [] } } });
    const seri = await planIste();
    await istek(`${TABAN}/oner`, FILM);
    await u!.sira.bosalt();
    const bolum = "eski-bolum";
    fs.mkdirSync(path.join(bolumler, bolum));
    fs.writeFileSync(path.join(bolumler, bolum, "bolum.json"), JSON.stringify({ kanal: BID, bolum, sinif: "film-dizi", olusturuldu: TARIH }));

    await u!.kapat();
    const kanalYolu = path.join(bolumler, "..", "kanal.json");
    const kanal = JSON.parse(fs.readFileSync(kanalYolu, "utf8"));
    kanal.siniflar["film-dizi"].acik = false;
    fs.writeFileSync(kanalYolu, JSON.stringify(kanal));
    const ajan = baslat();
    for (const [yol, govde] of [
      [`${TABAN}/oner`, FILM], [`${TABAN}/seri`, ISTEK],
      [`${TABAN}/oner`, undefined], [`${TABAN}/seri`, undefined],
      [`${TABAN}/seri/${seri}/onayla`, { onay: seri }],
      [`/api/bolum/${bolum}`, undefined], [`/api/bolum/${bolum}/olaylar`, undefined],
    ] as const) {
      const yanit = await istek(yol, govde);
      expect(yanit.status, yol).toBe(409);
      expect(await yanit.json()).toMatchObject({ kod: "sinif_kapali" });
    }
    expect(ajan.cagrilar).toHaveLength(0);
    expect(calistir).not.toHaveBeenCalled();
  });

  it.each([[1, 409], [2, 500]] as const)("yeni_bolum.py çıkış %i hatasını HTTP %i ile açıklar", async (kod, durum) => {
    calistir.mockResolvedValueOnce({ kod, out: "", err: "betik hatası" });
    baslat({ bid_seri: { cikti: PLAN } });
    const seri = await planIste();
    const r = await istek(`${TABAN}/seri/${seri}/onayla`, { onay: seri });
    expect(r.status).toBe(durum);
    expect(await r.json()).toMatchObject({ hata: expect.stringContaining(`çıkış ${kod}`) });
    expect(calistir).toHaveBeenCalledTimes(1);
  });

  it("var olan bölümü korur, eksik Python için açık hata döndürür ve kısmi açılış sürdürülür", async () => {
    baslat({ bid_seri: { cikti: PLAN } });
    const seri = await planIste();
    const yol = `${TABAN}/seri/${seri}/onayla`;
    const varOlan = path.join(bolumler, `${seri}-2-ornek`);
    fs.mkdirSync(varOlan);
    fs.writeFileSync(path.join(varOlan, "koru.txt"), "önceden var");
    expect((await istek(yol, { onay: seri })).status).toBe(409);
    expect(fs.readFileSync(path.join(varOlan, "koru.txt"), "utf8")).toBe("önceden var");
    expect(calistir).not.toHaveBeenCalled();
    fs.rmSync(varOlan, { recursive: true });
    fs.unlinkSync(python);
    const eksik = await istek(yol, { onay: seri });
    expect(eksik.status).toBe(500);
    expect(await eksik.json()).toMatchObject({ hata: expect.stringContaining(".venv/bin/python") });
    fs.writeFileSync(python, "", { mode: 0o755 });

    const ac = calistir.getMockImplementation()!;
    calistir.mockImplementationOnce(ac).mockResolvedValueOnce({ kod: 2, out: "", err: "" });
    expect((await istek(yol, { onay: seri })).status).toBe(500);
    await u!.kapat();
    baslat();
    expect((await istek(yol, { onay: seri })).status).toBe(200);
    expect(calistir.mock.calls.map(([, argv]) => argv[2])).toEqual([`${seri}-1-cagla`, `${seri}-2-ornek`, `${seri}-2-ornek`]);
  });

  it("okunamayan bölümün künyesi düzeldiğinde yalnız aynı seri ve sınıftaki bölümü kayda alır", async () => {
    const kanalYolu = path.join(bolumler, "..", "kanal.json");
    const kanal = JSON.parse(fs.readFileSync(kanalYolu, "utf8"));
    kanal.siniflar.spor.acik = true;
    fs.writeFileSync(kanalYolu, JSON.stringify(kanal));
    baslat({ bid_seri: { cikti: PLAN } });
    const seri = await planIste();
    const bolum = `${seri}-1-cagla`;
    const hedef = path.join(bolumler, bolum);
    const kunyeYolu = path.join(hedef, "bolum.json");
    const onayYolu = `${TABAN}/seri/${seri}/onayla`;
    const kunye = { kanal: BID, bolum, sinif: FILM.sinif, olusturuldu: TARIH };
    const ac = calistir.getMockImplementation()!;
    calistir.mockImplementationOnce(async (...argumanlar) => {
      const sonuc = await ac(...argumanlar);
      fs.writeFileSync(kunyeYolu, "{");
      return sonuc;
    });
    const okunamadi = await istek(onayYolu, { onay: seri });
    expect(okunamadi.status).toBe(500);
    expect(await okunamadi.json()).toMatchObject({ hata: expect.stringContaining("geçerli bir bölüm kaydı") });

    for (const fark of [{ bolum: `diger-${bolum}` }, { sinif: "spor" }, { kanal: "diger-kanal" }]) {
      const baskaKunye = JSON.stringify({ ...kunye, ...fark });
      fs.writeFileSync(kunyeYolu, baskaKunye);
      const cakisma = await istek(onayYolu, { onay: seri });
      expect(cakisma.status).toBe(409);
      expect(await cakisma.json()).toMatchObject({ hata: `bölüm zaten var: ${bolum}` });
      expect(fs.readFileSync(kunyeYolu, "utf8")).toBe(baskaKunye);
      expect(calistir).toHaveBeenCalledTimes(1);
    }

    const duzelenKunye = JSON.stringify(kunye, null, 2);
    fs.writeFileSync(kunyeYolu, duzelenKunye);
    await u!.kapat();
    baslat();
    const onay = await istek(onayYolu, { onay: seri });
    expect(onay.status).toBe(200);
    expect(await onay.json()).toEqual({ seri, bolumler: [bolum, `${seri}-2-ornek`] });
    expect(calistir.mock.calls.map(([, argv]) => argv[2])).toEqual([bolum, `${seri}-2-ornek`]);
    expect(fs.readFileSync(kunyeYolu, "utf8")).toBe(duzelenKunye);
  });
});
