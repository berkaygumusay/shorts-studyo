import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, it, vi } from "vitest";
import { kesitKanaliYaz } from "./yardimci/kanal.js";
import type { Ajan } from "../src/ajan.js";
import { uygulamaKur } from "../src/ana.js";
import { KILIT_ISARETI_ADI } from "../src/butunluk.js";
import { metniDondur } from "../src/dondur.js";
import { isOku, isYaz, olayEkle, olaylariOku } from "../src/durum.js";
import type { Calistirici } from "../src/motor.js";
import { isKanali } from "../src/sira.js";
import { ADIMLAR, type Adim, type IsKaydi } from "../src/tipler.js";
import { SahteAjan, senaryoyuYukle } from "./yardimci/sahte-ajan.js";
import { kelimeZamanlari } from "./yardimci/sentetik.js";

const A = "rdr2-a";
const B = "rdr2-b";
const OYUN = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: [], yayinci: null };
const METIN = "There's a ghost train in RDR2, and it only shows up at night. Nobody knows why it is there.";
const VIDEOLAR = ["AAAAAAAAAAA", "BBBBBBBBBBB"].map((id) => ({ id, url: `https://www.youtube.com/watch?v=${id}` }));
const SENARYO = senaryoyuYukle(fileURLToPath(new URL("./kayitlar", import.meta.url)));
const SES_ADIMLARI = ["sik", "zaman", "muzik-gecici"];

function yaz(yol: string, icerik: string): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  fs.writeFileSync(yol, icerik);
}

function klonMumkun(): boolean {
  if (process.platform !== "darwin") return false;
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), "paralel-klon-"));
  try {
    yaz(path.join(kok, "kaynak", "dosya"), "klon denemesi");
    return spawnSync("/bin/cp", ["-c", "-R", path.join(kok, "kaynak"), path.join(kok, "kopya")], { stdio: "ignore" }).status === 0;
  } finally {
    fs.rmSync(kok, { recursive: true, force: true });
  }
}

function kaynaklariYaz(is: string): void {
  const kaynaklar = Object.fromEntries(VIDEOLAR.map((v, i) => {
    const harf = i === 0 ? "A" : "B";
    const dosya = `kaynak/${harf}.mp4`;
    yaz(path.join(is, dosya), "mp4");
    return [harf, { ...v, dosya, kanal: `Kanal ${harf}`, etiket: `@kanal${harf}` }];
  }));
  yaz(path.join(is, "kaynaklar.json"), JSON.stringify(kaynaklar));
}

function kayit(ad: string, asama: "hazirlik" | "uretim", bitenler: Adim[], sha: string | null = null): IsKaydi {
  const zaman = "2026-12-02T00:00:00.000Z";
  return {
    aday: `rdr2--${ad}`, oyun: OYUN, tur: "gizem", baslik: ad, kesif: "k-abcdefghij",
    kart_videolari: VIDEOLAR.map(({ id }) => id), asama, durum: "durduruldu",
    adimlar: Object.fromEntries(ADIMLAR.map((a) => [a, bitenler.includes(a) ? "bitti" : "bekliyor"])) as IsKaydi["adimlar"],
    onayli_metin_sha: sha, cekimler_sha: null, metin_uyarilari: [], geri_donus_nedeni: null, kare_uyarilari: [],
    oturum: null, kontrol_turu: 0, hata: null, olusturma: zaman, guncelleme: zaman, paket: null, kurcalandi: false,
  };
}

function beklet() {
  let birak!: () => void;
  const soz = new Promise<void>((coz) => { birak = coz; });
  return { soz, birak };
}

const gecit = () => ({ basladi: beklet(), bitir: beklet() });

async function kos(kok: string, paralel: boolean): Promise<string[]> {
  const depo = path.join(kok, "depo");
  const hazirlik = path.join(kok, "hazirlik");
  const cagrilar: { komut: string; ad: string; isler: string }[] = [];
  let ajanEngeli = gecit();
  let motorEngeli = gecit();
  let beklenenKomut = "";
  const sahte = new SahteAjan({
    kurgu: SENARYO.kurgu,
    metin: { cikti: { metin: METIN, goruntu_yetersiz: null, iddialar: [], kanca_varyantlari: ["Bir.", "İki.", "Üç."] } },
    kurgu_bak: { cikti: { sorun: null, emin_olunmayan_kareler: [] } },
  });
  const ajan: Ajan = {
    async calistir(i) {
      if (i.asama === "kurgu" && path.basename(i.calismaDizini) === A) {
        ajanEngeli.basladi.birak();
        await ajanEngeli.bitir.soz;
      }
      return sahte.calistir(i);
    },
  };
  const calistirici: Calistirici = async (_komut, [komut, ad], { env }) => {
    const sonuc = { kod: 0, out: "", err: "" };
    if (komut === "kimlik") {
      cagrilar.push({ komut, ad: B, isler: env.MOTOR_ISLER! });
      return { ...sonuc, out: JSON.stringify({ oyun_slug: "rdr2", kuyruk_dizini: path.join(env.MOTOR_KUYRUK!, "rdr2"), varsayilan: false }) };
    }
    if (!komut || !ad) throw new Error("sahte motor komutu eksik");
    const isler = env.MOTOR_ISLER!;
    cagrilar.push({ komut, ad, isler });
    if (ad === B && komut === beklenenKomut && isler.startsWith(hazirlik + path.sep)) {
      motorEngeli.basladi.birak();
      await motorEngeli.bitir.soz;
    }
    const is = path.join(isler, ad);
    switch (komut) {
      case "topla": kaynaklariYaz(is); break;
      case "seslendir": yaz(path.join(is, "ses", "anlatim", "ham.mp3"), "mp3"); break;
      case "sik": yaz(path.join(is, "ses", "anlatim.wav"), "wav"); break;
      case "zaman": yaz(path.join(is, "zaman", "anlatim.json"), JSON.stringify({ words: kelimeZamanlari(METIN) })); break;
      case "muzik-gecici": yaz(path.join(is, "ses", "muzik.wav"), "wav"); break;
      case "kur": yaz(path.join(is, "cikti", `${ad}.mp4`), "mp4"); break;
      case "kontrol": yaz(path.join(is, "KONTROL.md"), "# Kontrol\ngeçti\n"); break;
      case "paket": {
        const paket = path.join(env.MOTOR_INCELEME!, ad);
        yaz(path.join(paket, "paket.json"), "{}");
        return { ...sonuc, out: paket };
      }
      default: throw new Error(`beklenmeyen sahte motor çağrısı: ${komut}`);
    }
    return sonuc;
  };

  yaz(path.join(depo, "ayar.json"), JSON.stringify({ turler: {}, kara_liste: {} }));
  kesitKanaliYaz(depo);
  const u = uygulamaKur({
    env: { ARAYUZ_TEST: "1", MOTOR_DEPO: depo, SHORTS_HAZIRLIK: hazirlik, MOTOR_MUZIK: path.join(kok, "muzik") },
    ajan, calistirici, diskBosGb: () => 10, sureOlcer: () => 6,
    boyutOlcer: () => ({ w: 1920, h: 1080, sure: 60 }),
  });
  const { k, sira, butunluk } = u;
  const cerez = u.oturum.degistir(u.oturum.tekKullanimlik);
  async function istek(yol: string, girdi?: object, durum = 200): Promise<Response> {
    const headers = { Host: `127.0.0.1:${u.port}`, Cookie: `arayuz_oturum=${cerez}` };
    const r = await u.app.request(yol, girdi === undefined ? { headers } : {
      method: "POST", headers: { ...headers, "X-Arayuz": "1", "Content-Type": "application/json" }, body: JSON.stringify(girdi),
    });
    expect(r.status, await r.clone().text()).toBe(durum);
    return r;
  }
  const komutlar = (ad: string) => cagrilar.filter((c) => c.ad === ad);
  const ajanSeridi = { etiket: `is:${A}`, serit: "ajan" };
  const motorSeridi = { etiket: `is:${B}`, serit: "motor" };

  function bAdimdaDursun(adim: Adim): () => void {
    return u.yayin.abone(isKanali(B), (olay) => {
      if (olay.adim === adim && olay.ileti === `${adim} bitti`) u.is.durdur(B);
    });
  }

  async function pencere(adimlar: string[], dosya: string, aDursun: boolean): Promise<void> {
    ajanEngeli = gecit();
    motorEngeli = gecit();
    beklenenKomut = adimlar[0]!;
    const oncekiCagriSayisi = komutlar(B).length;
    const oncekiGunluk = olaylariOku(k, B);
    const oncekiKayit = isOku(k, B);
    await istek(`/api/is/${A}/surdur`, {});
    await Promise.race([ajanEngeli.basladi.soz, sira.bosalt()]);
    expect(sira.calisanlar()).toEqual([ajanSeridi]);
    await istek(`/api/is/${B}/surdur`, {});

    let tasinacakInode: number | undefined;
    if (paralel) {
      await motorEngeli.basladi.soz;
      expect(komutlar(B).slice(oncekiCagriSayisi).map(({ komut }) => komut)).toEqual([beklenenKomut]);
      expect(await (await istek("/api/durum")).json()).toMatchObject({ sira: { calisanlar: [ajanSeridi, motorSeridi] }, kilitli: false });
      const onKosu = sira.ajanda(false);
      expect(onKosu).toBeDefined();
      motorEngeli.bitir.birak();
      await onKosu;
      expect(sira.onKosuDurumu(motorSeridi.etiket)).toBe("sirada");
      const onCagrilar = komutlar(B).slice(oncekiCagriSayisi);
      expect(onCagrilar.map(({ komut }) => komut)).toEqual(adimlar);
      const klonIsler = onCagrilar[0]!.isler;
      expect(path.relative(hazirlik, klonIsler)).toMatch(/^[^/]+\/isler$/u);
      expect(onCagrilar.every(({ isler }) => isler === klonIsler)).toBe(true);
      tasinacakInode = fs.statSync(path.join(klonIsler, B, dosya)).ino;
      expect(olaylariOku(k, B)).toEqual(oncekiGunluk);
      expect(isOku(k, B)).toEqual(oncekiKayit);
    } else {
      expect(await (await istek("/api/durum")).json()).toMatchObject({ sira: { calisanlar: [ajanSeridi] }, kilitli: false });
      expect(sira.bekleyenler()).toContain(motorSeridi.etiket);
      expect(komutlar(B)).toHaveLength(oncekiCagriSayisi);
      expect(fs.existsSync(hazirlik)).toBe(false);
    }

    if (aDursun) await istek(`/api/is/${A}/durdur`, {});
    ajanEngeli.bitir.birak();
    await sira.bosalt();
    expect(butunluk.kilitli).toBe(false);
    expect(isOku(k, A)).toMatchObject({ durum: aDursun ? "durduruldu" : "bitti", kurcalandi: false, hata: null });
    expect(olaylariOku(k, B).slice(0, oncekiGunluk.length)).toEqual(oncekiGunluk);
    if (tasinacakInode !== undefined) expect(fs.statSync(path.join(k.isler, B, dosya)).ino).toBe(tasinacakInode);
    if (paralel) expect(fs.readdirSync(hazirlik)).toEqual([]);
  }

  try {
    expect(await (await istek("/api/uretim", { paralel })).json()).toEqual({ ayni_konu_en_cok: 1, paralel });
    const a = path.join(k.isler, A);
    kaynaklariYaz(a);
    yaz(path.join(a, "ses", "anlatim.wav"), "wav");
    yaz(path.join(a, "ses", "muzik.wav"), "wav");
    yaz(path.join(a, "zaman", "anlatim.json"), JSON.stringify({ words: kelimeZamanlari(METIN) }));
    isYaz(k, A, kayit(A, "uretim", ["onay", "topla", "metin", "seslendir", "sik", "zaman", "muzik"], metniDondur(k, A, METIN, [])));
    const b = kayit(B, "hazirlik", ["onay"]);
    isYaz(k, B, b);
    yaz(path.join(k.kuyruk, "rdr2", "onaylanan.jsonl"), JSON.stringify({ id: b.aday, videolar: VIDEOLAR }) + "\n");
    for (const ad of [A, B]) olayEkle(k, ad, { tur: "durum", ileti: "önceki koşu" });

    // Konu toplandıktan sonra B metin onayını bekler. Seslendirme ve kurgu ana
    // sırada tamamlanır; bir sonraki motor grubu için B o adımda durdurulur.
    await pencere(["topla"], "kaynaklar.json", true);
    expect(isOku(k, B)).toMatchObject({ asama: "metin_onayi", durum: "bekliyor", onayli_metin_sha: null });
    expect(komutlar(B).map(({ komut }) => komut).sort()).toEqual(["kimlik", "topla"]);

    const sestenSonra = bAdimdaDursun("seslendir");
    await istek(`/api/is/${B}/metin-onayla`, { metin: METIN, taslak_sha: u.is.taslakOku(B)!.sha }, 202);
    await sira.bosalt();
    sestenSonra();
    expect(isOku(k, B)).toMatchObject({ durum: "durduruldu", onayli_metin_sha: expect.any(String), adimlar: { seslendir: "bitti", sik: "bekliyor" } });

    const kurgudanSonra = bAdimdaDursun("kurgu");
    await pencere(SES_ADIMLARI, "zaman/anlatim.json", true);
    kurgudanSonra();
    expect(isOku(k, B)).toMatchObject({ durum: "durduruldu", adimlar: { kurgu: "bitti", kur: "bekliyor" } });

    await pencere(["kur", "kontrol"], "KONTROL.md", false);
    for (const ad of [A, B]) {
      expect(isOku(k, ad)).toMatchObject({ asama: "bitti", durum: "bitti", kurcalandi: false, hata: null });
      const gunluk = olaylariOku(k, ad);
      expect(gunluk[0]?.ileti).toBe("önceki koşu");
      expect(gunluk.at(-1)?.ileti).toBe("iş bitti: paket incelemede");
      expect(gunluk.map(({ sira }) => sira)).toEqual(gunluk.map((_, i) => i + 1));
    }
    expect(komutlar(B).map(({ komut }) => komut).filter((komut) => komut !== "kimlik")).toEqual(
      ["topla", "seslendir", ...SES_ADIMLARI, "kur", "kontrol", "paket"],
    );
    expect(cagrilar.filter(({ komut }) => komut === "seslendir")).toEqual([{ komut: "seslendir", ad: B, isler: k.isler }]);
    expect(fs.readdirSync(k.isler).filter((ad) => ad.startsWith(".tasima-") || ad.startsWith(".tasinan-"))).toEqual([]);
    expect(fs.existsSync(path.join(k.isler, KILIT_ISARETI_ADI))).toBe(false);
    return cagrilar.map(({ ad, komut }) => `${ad}:${komut}`).sort();
  } finally {
    ajanEngeli.bitir.birak();
    motorEngeli.bitir.birak();
    await u.kapat();
  }
}

afterEach(() => vi.unstubAllEnvs());

it.skipIf(!klonMumkun())("paralel şeritler iki işi kapı ihlali ve yinelenen motor çağrısı olmadan bitirir", { timeout: 60_000 }, async () => {
  vi.stubEnv("ARAYUZ_TEST", "1");
  const kok = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "paralel-uctan-uca-")));
  try {
    const paralel = await kos(path.join(kok, "paralel"), true);
    expect(await kos(path.join(kok, "seri"), false)).toEqual(paralel);
  } finally {
    fs.rmSync(kok, { recursive: true, force: true });
  }
});
