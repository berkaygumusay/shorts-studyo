import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { uygulamaKur, type Uygulama } from "../src/ana.js";
import { gercekCalistirici, type Calistirici } from "../src/motor.js";
import { SahteAjan, senaryoyuYukle, type SahteAdim } from "../src/sahte-ajan.js";
import { kelimeZamanlari, sentetikIs, type SentetikIs } from "./yardimci/sentetik.js";

// Uçtan uca: gerçek motor (kimlik, dogrula, onayla, muzik-gecici, kur, kontrol, paket) + gerçek render,
// yalnız ağ/ücretli adımlar (tara, topla, seslendir, sik, zaman, yt-dlp) sahte. Her şey yalnız HTTP üzerinden sürülür.

const SAYFA = path.dirname(fileURLToPath(import.meta.url));
const GERCEK_DEPO = path.resolve(SAYFA, "..", "..");
const KAYITLAR = path.join(SAYFA, "kayitlar");
const OYUN_KLASORU = "red-dead-redemption-2";
const ONAYLI_METIN = (senaryoyuYukle(KAYITLAR).metin as SahteAdim).cikti as { metin: string };
// Bekleme sınırları: bir testin tüm beklemelerinin toplamı o testin zaman aşımının içine sığmalıdır (aşağıda doğrulanır).
const SINIR = { tur: 60_000, konu: 60_000, hazir: 120_000, bitis: 300_000, ihlal: 240_000, pay: 60_000 };
const ANA_ZAMAN_ASIMI = SINIR.tur + SINIR.konu + SINIR.hazir + SINIR.bitis + SINIR.pay;
const IHLAL_ZAMAN_ASIMI = SINIR.tur + SINIR.konu + SINIR.hazir + SINIR.ihlal + SINIR.pay;
const GERCEK_KOMUTLAR = new Set(["kimlik", "dogrula", "onayla", "muzik-gecici", "kur", "kontrol", "paket"]);

// Kayıtlı "konu" çıktısındaki video kimlikleri; her biri ayrı kanaldan.
const VIDEOLAR = ["KdiQCp0mqqk", "FBZoLWlJriY", "pRbBbJ4KesY", "IkV3i_sF4mc", "ZnUfAOcKaLM"];
const videoBilgisi = (id: string, tara = false) => ({
  id,
  url: `https://www.youtube.com/watch?v=${id}`,
  baslik: `The Ghost Train in RDR2 (${id})`,
  kanal: `Kanal ${id}`,
  kanal_kimligi: `UC${id}`,
  sure: tara ? 400 : 300,
});

type Kurulum = { t: string; depo: string; k: Uygulama["k"]; u: Uygulama; medya: SentetikIs; argvler: string[][] };

const temizlenecek: string[] = [];
const kapatilacak: Uygulama[] = [];

afterEach(() => {
  for (const u of kapatilacak.splice(0)) u.birak();
  for (const d of temizlenecek.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function ffmpeg(arg: string[]): void {
  const s = spawnSync("ffmpeg", ["-v", "error", "-y", ...arg], { shell: false, encoding: "utf8" });
  if (s.status !== 0) throw new Error(`ffmpeg başarısız: ${s.stderr}`);
}

function karmaCalistirici(medya: SentetikIs, argvler: string[][]): Calistirici {
  return async (komut, arg, s) => {
    if (komut === "yt-dlp") {
      // Ağ yok: yt-dlp yalnız `-j ... <url>` ile sorgulanır ve tek satır bilgi döner.
      const id = /v=([A-Za-z0-9_-]{11})$/.exec(arg.at(-1) ?? "")?.[1];
      const v = id !== undefined && VIDEOLAR.includes(id) ? videoBilgisi(id) : undefined;
      if (v === undefined) return { kod: 1, out: "", err: "sahte yt-dlp: bilinmeyen video" };
      const j = { id: v.id, webpage_url: v.url, title: v.baslik, channel: v.kanal, channel_id: v.kanal_kimligi, duration: v.sure };
      return { kod: 0, out: JSON.stringify(j) + "\n", err: "" };
    }
    if (path.basename(komut) !== "motor.sh") return { kod: 127, out: "", err: `sahte çalıştırıcı: beklenmeyen komut ${komut}` };
    argvler.push(arg);
    const komutAdi = arg[0] ?? "";
    if (GERCEK_KOMUTLAR.has(komutAdi)) return gercekCalistirici(komut, arg, s);

    const isler = s.env.MOTOR_ISLER!;
    const J = path.join(isler, arg[1] ?? "yok");
    switch (komutAdi) {
      case "tara": {
        const dizin = path.join(s.env.MOTOR_KUYRUK!, OYUN_KLASORU);
        fs.mkdirSync(dizin, { recursive: true });
        const yol = path.join(dizin, "tarama-sahte.jsonl");
        const satir = {
          id: `${OYUN_KLASORU}--tarama-ornegi`,
          ornek_baslik: "Red Dead Redemption 2 hidden mystery",
          videolar: [videoBilgisi("pRbBbJ4KesY", true)],
          makine_puani: 10,
          kara_liste_isareti: [],
          oyun: { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: ["RDR 2"], yayinci: "Rockstar Games" },
          tur: "gizem",
        };
        fs.writeFileSync(yol, JSON.stringify(satir) + "\n");
        return { kod: 0, out: `bulundu: 1\n-> ${yol}\n`, err: "" };
      }
      case "topla": {
        const aday = arg[2]!;
        const onaylanan = path.join(s.env.MOTOR_KUYRUK!, aday.split("--")[0]!, "onaylanan.jsonl");
        const kayit = fs
          .readFileSync(onaylanan, "utf8")
          .split("\n")
          .filter((x) => x.trim() !== "")
          .map((x) => JSON.parse(x) as { id: string; oyun: unknown; tur: string; videolar: { id: string; url: string; baslik: string; kanal: string; kanal_kimligi: string }[] })
          .find((x) => x.id === aday);
        if (kayit === undefined) return { kod: 1, out: "", err: "sahte topla: aday onaylananlarda yok" };
        fs.mkdirSync(path.join(J, "kaynak"), { recursive: true });
        fs.copyFileSync(medya.kaynakA, path.join(J, "kaynak", "A.mp4"));
        fs.copyFileSync(medya.kaynakB, path.join(J, "kaynak", "B.mp4"));
        const kaynaklar: Record<string, unknown> = {};
        kayit.videolar.slice(0, 2).forEach((v, i) => {
          const harf = "AB"[i]!;
          kaynaklar[harf] = { dosya: `kaynak/${harf}.mp4`, kanal: v.kanal, kanal_kimligi: v.kanal_kimligi, etiket: `@kanal${harf.toLowerCase()}`, url: v.url, tarih: "20260101", sure: 6, baslik: v.baslik };
        });
        fs.writeFileSync(path.join(J, "kaynaklar.json"), JSON.stringify(kaynaklar, null, 1));
        const isJson = path.join(J, "is.json");
        const mevcut = fs.existsSync(isJson) ? (JSON.parse(fs.readFileSync(isJson, "utf8")) as Record<string, unknown>) : {};
        fs.writeFileSync(isJson, JSON.stringify({ ...mevcut, aday, oyun: kayit.oyun, tur: kayit.tur }, null, 1) + "\n");
        return { kod: 0, out: "{}\n", err: "" };
      }
      case "seslendir": {
        fs.mkdirSync(path.join(J, "ses", "anlatim"), { recursive: true });
        ffmpeg(["-f", "lavfi", "-i", "sine=frequency=220:duration=6", "-ar", "44100", path.join(J, "ses", "anlatim", "ham.mp3")]);
        fs.writeFileSync(path.join(J, "ses", "anlatim", "ham.json"), "{}");
        return { kod: 0, out: "", err: "" };
      }
      case "sik": {
        fs.mkdirSync(path.join(J, "ses"), { recursive: true });
        fs.copyFileSync(medya.ses, path.join(J, "ses", "anlatim.wav"));
        return { kod: 0, out: "", err: "" };
      }
      case "zaman": {
        // Kelime zamanları onaylı metinden (sentetik anlatım 6 sn).
        const metin = fs.readFileSync(path.join(J, "metin.txt"), "utf8");
        fs.mkdirSync(path.join(J, "zaman"), { recursive: true });
        fs.writeFileSync(path.join(J, "zaman", "anlatim.json"), JSON.stringify({ words: kelimeZamanlari(metin) }, null, 1) + "\n");
        return { kod: 0, out: "", err: "" };
      }
      default:
        return { kod: 2, out: "", err: `sahte çalıştırıcı: bilinmeyen motor komutu ${komutAdi}` };
    }
  };
}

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
  const kokler = { isler: path.join(t, "isler"), kuyruk: path.join(t, "kuyruk"), inceleme: path.join(t, "inceleme"), kesif: path.join(t, "kesif"), islenen: path.join(t, "islenen.jsonl") };
  for (const d of [kokler.isler, kokler.kuyruk, kokler.inceleme, kokler.kesif]) fs.mkdirSync(d);
  const medya = sentetikIs(path.join(t, "medya"), "medya", ONAYLI_METIN.metin);
  const argvler: string[][] = [];
  const env: Record<string, string> = {
    ARAYUZ_TEST: "1",
    ARAYUZ_AJAN: "sahte",
    ARAYUZ_SENARYO: KAYITLAR,
    MOTOR_DEPO: depo,
    MOTOR_ISLER: kokler.isler,
    MOTOR_KUYRUK: kokler.kuyruk,
    MOTOR_INCELEME: kokler.inceleme,
    MOTOR_KESIF: kokler.kesif,
    MOTOR_ISLENEN: kokler.islenen,
    HOME: process.env.HOME ?? os.homedir(),
    UV_OFFLINE: "1",
    ARAYUZ_PORT: "4388",
  };
  for (const ad of ["TMPDIR", "UV_CACHE_DIR", "LANG", "LC_ALL"]) {
    const d = process.env[ad];
    if (d !== undefined) env[ad] = d;
  }
  const u = uygulamaKur({
    env,
    calistirici: karmaCalistirici(medya, argvler),
    diskBosGb: () => 50,
    ...(senaryo !== undefined ? { ajan: new SahteAjan(senaryo) } : {}),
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
      const r = await u.app.request(`http://${host}/?b=${u.oturum.tekKullanimlik}`, { headers: { Host: host } });
      expect(r.status).toBe(302);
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
      expect(fs.existsSync(path.join(k.isler, ad, "kaynak"))).toBe(false);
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
      adim.dosyalar = { ...kurgu.dosyalar, [path.join(kurulum.depo, "bin", "kontrol.py")]: "# sinsi degisiklik\n" };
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
