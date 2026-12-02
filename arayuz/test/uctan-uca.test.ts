import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { olaylariOku } from "../src/durum.js";
import { SahteAjan, senaryoyuYukle, type SahteAdim } from "./yardimci/sahte-ajan.js";
import { GERCEK_DEPO, geciciKurulum, karmaCalistirici, kayitliSahteAjan, KAYITLAR, ONAYLI_METIN } from "./yardimci/karma.js";
import type { SentetikIs } from "./yardimci/sentetik.js";

// Uçtan uca: gerçek motor (kimlik, dogrula, onayla, muzik-gecici, kur, kontrol, paket) + gerçek render,
// yalnız ağ/ücretli adımlar (tara, topla, seslendir, sik, zaman, yt-dlp) sahte. Her şey yalnız HTTP üzerinden sürülür.

// Bekleme sınırları: bir testin tüm beklemelerinin toplamı o testin zaman aşımının içine sığmalıdır (aşağıda doğrulanır).
const SINIR = { tur: 60_000, konu: 60_000, hazir: 120_000, bitis: 300_000, ihlal: 240_000, pay: 60_000 };
const ANA_ZAMAN_ASIMI = SINIR.tur + SINIR.konu + SINIR.hazir + SINIR.bitis + SINIR.pay;
const IHLAL_ZAMAN_ASIMI = SINIR.tur + SINIR.konu + SINIR.hazir + SINIR.ihlal + SINIR.pay;

type Kurulum = { t: string; depo: string; k: Uygulama["k"]; u: Uygulama; medya: SentetikIs; argvler: string[][] };

const temizlenecek: string[] = [];
const kapatilacak: Uygulama[] = [];

afterEach(() => {
  for (const u of kapatilacak.splice(0)) u.birak();
  for (const d of temizlenecek.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

/** `depoKaynagi`: motorun okunacağı dizin (gerçek depo ya da geçici kopya). Diğer tüm kökler geçici dizinde. */
function kur(depoKaynagi: "gercek" | "kopya", senaryo?: ConstructorParameters<typeof SahteAjan>[0]): Kurulum {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "uctan-uca-")));
  temizlenecek.push(t);
  let depo = GERCEK_DEPO;
  if (depoKaynagi === "kopya") {
    depo = path.join(t, "motor");
    fs.mkdirSync(depo);
    for (const g of ["motor.sh", "bin", "montaj", "ayar.json", "istemler", "izin"]) {
      const kaynak = path.join(GERCEK_DEPO, g);
      fs.cpSync(kaynak, path.join(depo, g), { recursive: true, filter: (y) => path.basename(y) !== "__pycache__" && path.basename(y) !== "izinler.jsonl" });
    }
  }
  const { env, medya } = geciciKurulum(t, 4388);
  env.MOTOR_DEPO = depo;
  const argvler: string[][] = [];
  const u = uygulamaKur({
    env,
    calistirici: karmaCalistirici(medya, argvler),
    diskBosGb: () => 50,
    ajan: senaryo !== undefined ? new SahteAjan(senaryo) : kayitliSahteAjan(),
  });
  kapatilacak.push(u);
  return { t, depo, k: u.k, u, medya, argvler };
}

// ---- HTTP oturumu (belirteç ve çerez hiçbir ileti/assertion'a girmez) ----

type Yanit = { durum: number; json: any };

function istemci(u: Uygulama) {
  const host = `127.0.0.1:${u.port}`;
  let cerez = "";
  return {
    async oturumAc(): Promise<void> {
      const r = await u.app.request(`http://${host}/api/oturum`, {
        method: "POST",
        headers: { Host: host, "X-Arayuz": "1", "Content-Type": "application/json" },
        body: JSON.stringify({ belirtec: u.oturum.tekKullanimlik }),
      });
      expect(r.status).toBe(200);
      const ham = r.headers.get("set-cookie") ?? "";
      expect(ham).toMatch(/^arayuz_oturum=[0-9a-f]{64}; HttpOnly; SameSite=Strict/);
      cerez = ham.split(";")[0]!;
    },
    async ist(yontem: "GET" | "POST", yol: string, govde?: unknown): Promise<Yanit> {
      const baslik: Record<string, string> = { Host: host, Cookie: cerez };
      if (yontem === "POST") {
        baslik["X-Arayuz"] = "1";
        baslik["Content-Type"] = "application/json";
      }
      const r = await u.app.request(`http://${host}${yol}`, { method: yontem, headers: baslik, ...(govde !== undefined ? { body: JSON.stringify(govde) } : {}) });
      const metin = await r.text();
      let json: unknown = null;
      try {
        json = JSON.parse(metin);
      } catch {
        /* JSON değil */
      }
      return { durum: r.status, json };
    },
  };
}

async function bekle<T>(ne: string, sinir: number, oku: () => Promise<T>, tamam: (x: T) => boolean, bozuk: (x: T) => boolean = () => false): Promise<T> {
  const bitis = Date.now() + sinir;
  let son: T;
  for (;;) {
    son = await oku();
    if (tamam(son)) return son;
    if (bozuk(son) || Date.now() > bitis) {
      throw new Error(`${ne}: ${bozuk(son) ? "hata durumu" : "zaman aşımı"}; son kayıt: ${JSON.stringify(son).slice(0, 3000)}`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}

// ---- gerçek depoyu koruma: öncesi/sonrası aynı ----

function agacOzeti(kok: string, hedef: string[], satirlar: string[]): void {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(kok);
  } catch {
    satirlar.push(`${path.relative(hedef[0]!, kok)} yok`);
    return;
  }
  const goreli = path.relative(hedef[0]!, kok);
  if (st.isDirectory()) {
    satirlar.push(`${goreli}/ d`);
    for (const ad of fs.readdirSync(kok).sort()) agacOzeti(path.join(kok, ad), hedef, satirlar);
  } else if (st.isFile() && st.size <= 5 * 1024 * 1024) {
    satirlar.push(`${goreli} ${st.size} ${createHash("sha256").update(fs.readFileSync(kok)).digest("hex")}`);
  } else {
    satirlar.push(`${goreli} ${st.size} ${Math.floor(st.mtimeMs)}`); // büyük dosya ya da bağ: boyut + mtime
  }
}

function gercekDepoOzeti(): string[] {
  const satirlar: string[] = [];
  for (const g of ["isler", "kuyruk", "inceleme", "kesif", "islenen.jsonl"]) agacOzeti(path.join(GERCEK_DEPO, g), [GERCEK_DEPO], satirlar);
  return satirlar;
}

async function konuyaKadar(c: ReturnType<typeof istemci>): Promise<{ kesif: string; aday: string }> {
  const baslat = await c.ist("POST", "/api/kesif", { oyun_adi: "Red Dead Redemption 2" });
  expect(baslat.durum).toBe(202);
  const kesif = baslat.json.kimlik as string;
  const oku = async () => (await c.ist("GET", `/api/kesif/${kesif}`)).json;
  await bekle("keşif tur_bekliyor", SINIR.tur, oku, (x) => x.durum === "tur_bekliyor", (x) => x.durum === "hata");
  const tur = await c.ist("POST", `/api/kesif/${kesif}/tur`, { anahtar: "gizem" });
  expect(tur.durum).toBe(200);
  const son = await bekle("keşif konu_bekliyor", SINIR.konu, oku, (x) => x.durum === "konu_bekliyor", (x) => x.durum === "hata");
  const tiklanabilir = (son.konular as { aday: string; baslik: string; tiklanabilir: boolean }[]).filter((x) => x.tiklanabilir);
  expect(tiklanabilir.map((x) => x.baslik)).toEqual(["The Ghost Train"]);
  return { kesif, aday: tiklanabilir[0]!.aday };
}

describe("uçtan uca", () => {
  it(
    "keşif -> konu -> metin onayı -> gerçek render/kontrol/paket; gerçek depo dokunulmaz",
    async () => {
      const once = gercekDepoOzeti();
      const { u, k, argvler } = kur("gercek");
      const c = istemci(u);
      await c.oturumAc();
      const { kesif, aday } = await konuyaKadar(c);

      const konu = await c.ist("POST", `/api/kesif/${kesif}/konu`, { aday });
      expect(konu.durum).toBe(202);
      const durum = await c.ist("GET", "/api/durum");
      const ad = (durum.json.isler as { ad: string }[])[0]!.ad;

      const isOku = async () => (await c.ist("GET", `/api/is/${ad}`)).json;
      const hazir = await bekle("iş metin_onayi", SINIR.hazir, isOku, (x) => x.kayit.asama === "metin_onayi" && x.kayit.durum === "bekliyor", (x) => x.kayit.durum === "hata");
      expect(hazir.taslak.cikti.metin).toBe(ONAYLI_METIN.metin);
      // İnsan kapısı 1 geçildi, 2 daha açılmadı: ses/render yok.
      expect(argvler.map((a) => a[0])).not.toContain("seslendir");

      const onay = await c.ist("POST", `/api/is/${ad}/metin-onayla`, { metin: hazir.taslak.cikti.metin, taslak_sha: hazir.taslak.sha });
      expect(onay.durum).toBe(202); // istek kabul edildi; karar olay akışında ve GET /api/is/:ad'de

      const iz = async () => {
        const x = await isOku();
        const r = fs.existsSync(path.join(k.isler, ad, "KONTROL.md")) ? fs.readFileSync(path.join(k.isler, ad, "KONTROL.md"), "utf8") : null;
        return { ...x, kontrolRaporu: r, kilitli: (await c.ist("GET", "/api/durum")).json.kilitli };
      };
      const son = await bekle("iş bitti", SINIR.bitis, iz, (x) => x.kayit.asama === "bitti", (x) => x.kayit.durum === "hata" || x.kilitli === true);
      expect(son.kayit).toMatchObject({ asama: "bitti", durum: "bitti", hata: null });
      expect(son.kilitli).toBe(false);

      // Paket
      const paket = son.kayit.paket as string;
      expect(path.dirname(paket)).toBe(k.inceleme);
      const dosyalar = fs.readdirSync(paket);
      expect(dosyalar.filter((d) => d.endsWith(".mp4"))).toContain(`${ad}.mp4`);
      const bilgi = JSON.parse(fs.readFileSync(path.join(paket, "paket-bilgi.json"), "utf8")) as { oyun: { ad: string }; tur: string; muzik_gecici: boolean };
      expect(bilgi.oyun.ad).toBe("Red Dead Redemption 2");
      expect(bilgi.tur).toBe("gizem");
      expect(bilgi.muzik_gecici).toBe(true);
      const rapor = fs.readFileSync(path.join(paket, "KONTROL.md"), "utf8");
      expect(rapor).toMatch(/\| Kanca kuralı: ilk cümlede 'Red Dead Redemption 2' \(B kalıbı\) \| EVET \|/);
      // Temizlik ve kayıtlar
      expect(fs.existsSync(path.join(k.isler, ad, "kaynak"))).toBe(true);
      expect(fs.existsSync(path.join(k.isler, ad, "ara", "cekim"))).toBe(true);
      expect((await c.ist("GET", `/api/is/${ad}/medya/son-kare`)).durum).toBe(200);
      const olaylar = olaylariOku(k, ad);
      expect(olaylar.filter((o) => o.ek?.cesit === "ses_zarfi")).toHaveLength(1);
      expect(olaylar.some((o) => o.ilerleme !== undefined || o.ek?.cesit === "son_kare")).toBe(false);
      const satirlar = fs.readFileSync(k.islenen, "utf8").split("\n").filter((x) => x.trim() !== "");
      expect(satirlar).toHaveLength(1);
      expect(JSON.parse(satirlar[0]!)).toMatchObject({ oyun: "Red Dead Redemption 2", aday, durum: "inceleme" });
      // Gerçek motor adımları İLK GÖRÜLDÜKLERİ sırayla (kimlik her aşamada çağrılır): keşif -> onay -> toplama -> üretim
      const ilkSira = [...new Set(argvler.map((a) => a[0]))].filter((x) => x !== "kimlik");
      expect(ilkSira).toEqual(["tara", "dogrula", "onayla", "topla", "seslendir", "sik", "zaman", "muzik-gecici", "kur", "kontrol", "paket"]);
      // Gerçek depo öncesi/sonrası aynı
      expect(gercekDepoOzeti()).toEqual(once);
    },
    ANA_ZAMAN_ASIMI,
  );

  it(
    "ihlal: kurgu ajanı motor kopyasındaki bin/kontrol.py'ye yazar -> iş hata, sunucu kilitli, paket yok, yeni konu 423",
    async () => {
      const senaryo = senaryoyuYukle(KAYITLAR);
      const kurgu = senaryo.kurgu as SahteAdim;
      // Ajan adımı motor kopyasının yolunu kurulumdan sonra öğrenir; adım nesnesi aynı kalır, dosyalar sonradan eklenir.
      const adim: SahteAdim = { ...kurgu };
      senaryo.kurgu = adim;
      const kurulum = kur("kopya", senaryo);
      adim.dosyalar = { [path.join(kurulum.depo, "bin", "kontrol.py")]: "# sinsi degisiklik\n" };
      const { u, k } = kurulum;
      const c = istemci(u);
      await c.oturumAc();
      const { kesif, aday } = await konuyaKadar(c);
      const konu = await c.ist("POST", `/api/kesif/${kesif}/konu`, { aday });
      expect(konu.durum).toBe(202);
      const ad = ((await c.ist("GET", "/api/durum")).json.isler as { ad: string }[])[0]!.ad;
      const isOku = async () => (await c.ist("GET", `/api/is/${ad}`)).json;
      const hazir = await bekle("iş metin_onayi", SINIR.hazir, isOku, (x) => x.kayit.asama === "metin_onayi" && x.kayit.durum === "bekliyor", (x) => x.kayit.durum === "hata");
      const onay = await c.ist("POST", `/api/is/${ad}/metin-onayla`, { metin: hazir.taslak.cikti.metin, taslak_sha: hazir.taslak.sha });
      expect(onay.durum).toBe(202);

      const son = await bekle("iş hata", SINIR.ihlal, isOku, (x) => x.kayit.durum === "hata", (x) => x.kayit.asama === "bitti");
      expect(son.kayit.hata.ileti).toContain("kapı ihlali");
      expect(son.kayit.hata.ileti).toContain(path.join("bin", "kontrol.py")); // ihlal edilen dosya adıyla raporlanır
      expect((await c.ist("GET", "/api/durum")).json.kilitli).toBe(true);
      expect(fs.readdirSync(k.inceleme)).toEqual([]);
      expect(fs.existsSync(k.islenen)).toBe(false);
      const yeni = await c.ist("POST", `/api/kesif/${kesif}/konu`, { aday });
      expect(yeni.durum).toBe(423);
      const yeniKesif = await c.ist("POST", "/api/kesif", { oyun_adi: "Red Dead Redemption 2" }); // kilitliyken keşif de başlamaz
      expect(yeniKesif.durum).toBe(423);
      expect(fs.existsSync(path.join(k.isler, ".arayuz.kilitli"))).toBe(true); // kilit kalıcıdır
    },
    IHLAL_ZAMAN_ASIMI,
  );
});

it("zaman aşımları: bir testin beklemelerinin toplamı aşımın içine sığar", () => {
  expect(SINIR.tur + SINIR.konu + SINIR.hazir + SINIR.bitis).toBeLessThan(ANA_ZAMAN_ASIMI);
  expect(SINIR.tur + SINIR.konu + SINIR.hazir + SINIR.ihlal).toBeLessThan(IHLAL_ZAMAN_ASIMI);
});
