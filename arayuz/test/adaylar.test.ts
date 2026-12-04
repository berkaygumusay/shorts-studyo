import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { adaylariKur, kartlariKur, ytDlpKaynagi, type VideoKaynagi } from "../src/adaylar.js";
import { gercekCalistirici, Motor, type Calistirici } from "../src/motor.js";
import { EEL_KANAL_GORELI, type Kokler } from "../src/yollar.js";
import type { KonuCiktisi } from "../src/semalar.js";
import type { Oyun, TaramaSatiri, Video } from "../src/tipler.js";

const oyun: Oyun = { ad: "Red Dead Redemption 2", kisa_ad: "rdr2", takma_adlar: ["RDR2"], yayinci: "Rockstar" };
const KARA = {
  spoiler: ["ending", "credits"],
  ciplak: ["nude", "sex"],
  supheli: ["mod", "fake"],
};

function v(id: string, kanalKimligi: string | null, sure: number | null = 120, baslik = `Video ${id}`): Video {
  return { id, url: `https://www.youtube.com/watch?v=${id}`, baslik, kanal: `Kanal ${kanalKimligi}`, kanal_kimligi: kanalKimligi, sure };
}
const I1 = "aaaaaaaaaa1";
const I2 = "aaaaaaaaaa2";
const I3 = "aaaaaaaaaa3";
const I4 = "aaaaaaaaaa4";

function kaynakVer(...liste: Video[]): VideoKaynagi {
  const harita = Object.fromEntries(liste.map((x) => [x.id, x]));
  return async (idler) => Object.fromEntries(idler.filter((i) => i in harita).map((i) => [i, harita[i]!]));
}

function cikti(...konular: Partial<KonuCiktisi["konular"][number]>[]): KonuCiktisi {
  return {
    konular: konular.map((k, i) => ({
      baslik: `Konu ${i + 1}`,
      aciklama: "Yirmi karakterden uzun bir açıklama metni.",
      video_idler: [I1, I2],
      ek_kaynaklar: [],
      surprizbozan: false,
      onerilen: false,
      ...k,
    })),
  };
}

const kimlikSahte = async (b: string): Promise<string> => `rdr2--${b.toLowerCase().replace(/\s+/g, "-")}`;

function kur(
  c: KonuCiktisi,
  kaynak: VideoKaynagi,
  azamiSure = 90 * 60,
  kimlik = kimlikSahte,
  mevcut: Record<string, { durum: string }> = {},
) {
  return adaylariKur({ oyun, tur: "easter-egg", cikti: c, kaynak, kimlik, azamiSure, karaListe: KARA, mevcut });
}

describe("adaylariKur", () => {
  it("uydurma kimlik atılır, neden kaydedilir", async () => {
    const r = await kur(cikti({ video_idler: [I1, I2, I3] }), kaynakVer(v(I1, "UC1"), v(I2, "UC2")));
    expect(r.satirlar).toHaveLength(1);
    expect(r.satirlar[0]!.videolar.map((x) => x.id)).toEqual([I1, I2]);
    expect(r.reddedilen).toEqual([]);
    expect(r.notlar.some((n) => n.includes(I3))).toBe(true);
  });

  it("mevcut kuyrukta onaylanmış id: satır yok, reddedilir; başka durumda id yeniden kullanılır", async () => {
    const c = cikti({ baslik: "Eski" }, { baslik: "Bekleyen" });
    const r = await kur(c, kaynakVer(v(I1, "UC1"), v(I2, "UC2")), 5400, kimlikSahte, {
      "rdr2--eski": { durum: "onaylandi" },
      "rdr2--bekleyen": { durum: "bekler" },
    });
    expect(r.satirlar.map((s) => s.id)).toEqual(["rdr2--bekleyen"]);
    expect(r.reddedilen).toEqual([{ baslik: "Eski", neden: "bu konu daha önce onaylandı (rdr2--eski)" }]);
    expect(r.kimlikler).toEqual({ 1: "rdr2--bekleyen" });
    // eski kayıt başka videolarla; motor satırı yeniler -> kart YENİ videolardan kurulur
    const yeni = { ...r.satirlar[0]!, durum: "hazir", ek_kaynak: [], bagimsiz_kaynak: 2, video_kaynak: 2, tiklanabilir: true };
    const kartlar = kartlariKur(r.satirlar, [yeni], c, r.kimlikler);
    expect(kartlar).toHaveLength(1);
    expect(kartlar[0]!.videolar.map((x) => x.id)).toEqual([I1, I2]);
    expect(kartlar[0]!.tiklanabilir).toBe(true);
  });

  it("kimliği üretilemeyen tek konu aşamayı düşürmez", async () => {
    const c = cikti({ baslik: "A" }, { baslik: "???" }, { baslik: "C" });
    const kimlik = async (b: string): Promise<string> => {
      if (b === "???") throw new Error("kimlik yok");
      return kimlikSahte(b);
    };
    const r = await kur(c, kaynakVer(v(I1, "UC1"), v(I2, "UC2")), 5400, kimlik);
    expect(r.satirlar.map((s) => s.id)).toEqual(["rdr2--a", "rdr2--c"]);
    expect(r.reddedilen).toEqual([{ baslik: "???", neden: "kimlik üretilemedi" }]);
  });

  it("hiç geçerli videosu kalmayan konu reddedilir", async () => {
    const r = await kur(cikti({ video_idler: [I3] }), kaynakVer());
    expect(r.satirlar).toEqual([]);
    expect(r.reddedilen).toHaveLength(1);
    expect(r.reddedilen[0]!.baslik).toBe("Konu 1");
    expect(r.reddedilen[0]!.neden).toContain("bulunamadı ya da erişilemedi");
  });

  it("azami süreyi aşan video atılır (çok uzun); süresi bilinmeyen de", async () => {
    const r = await kur(
      cikti({ video_idler: [I1, I2, I3] }),
      kaynakVer(v(I1, "UC1", 1628 * 60), v(I2, "UC2", 100), v(I3, "UC3", null)),
      60 * 60,
    );
    expect(r.satirlar[0]!.videolar.map((x) => x.id)).toEqual([I2]);
    expect(r.notlar.some((n) => n.includes("çok uzun") && n.includes(I1))).toBe(true);
    expect(r.notlar.some((n) => n.includes("süre bilinmiyor") && n.includes(I3))).toBe(true);
  });

  it("yalnız çok uzun videosu olan konu neden 'çok uzun' ile reddedilir", async () => {
    const r = await kur(cikti({ video_idler: [I1] }), kaynakVer(v(I1, "UC1", 1628)), 600);
    expect(r.reddedilen[0]!.neden).toContain("çok uzun");
  });

  it("başlıkta kara liste sözcüğü kara_liste_isareti'ne girer (sözcük sınırıyla, küçük harf)", async () => {
    const r = await kur(
      cikti({ video_idler: [I1, I2, I3] }),
      kaynakVer(v(I1, "UC1", 100, "Secret NUDE glitch"), v(I2, "UC2", 100, "Modern town tour"), v(I3, "UC3", 100, "The Ending explained")),
    );
    expect(r.satirlar[0]!.kara_liste_isareti).toEqual(["ending", "nude"]);
  });

  it("çıplaklık ve şüphe sözcükleri başlık + açıklamada, spoiler sözcükleri yalnız başlıkta aranır; açıklama kayda girmez", async () => {
    const ac = (aciklama: string, id: string, kanal: string) => ({ ...v(id, kanal), aciklama });
    const r = await kur(
      cikti({ video_idler: [I1, I2, I3] }),
      kaynakVer(
        ac("Bu videoda NUDE bir mod var; ending ve credits spoiler değil", I1, "UC1"), // açıklamada: ciplak+supheli işaret, spoiler yok
        ac("x".repeat(1500) + " fake", I2, "UC2"), // 1500 karakterden sonrası aranmaz
        ac("harmless", I3, "UC3"),
      ),
    );
    expect(r.satirlar[0]!.kara_liste_isareti).toEqual(["mod", "nude"]);
    expect(JSON.stringify(r.satirlar)).not.toContain("aciklama");
    expect(JSON.stringify(r.satirlar)).not.toContain("harmless");
  });

  it("sürprizbozan konu 'spoiler' işareti alır", async () => {
    const r = await kur(cikti({ surprizbozan: true }), kaynakVer(v(I1, "UC1"), v(I2, "UC2")));
    expect(r.satirlar[0]!.kara_liste_isareti).toContain("spoiler");
  });

  it("aynı kanal kimliğinden ikinci video atılır; kimliksiz video atılır", async () => {
    const r = await kur(
      cikti({ video_idler: [I1, I2, I3, I4] }),
      kaynakVer(v(I1, "UC1"), v(I2, "UC1"), v(I3, null), v(I4, "UC2")),
    );
    expect(r.satirlar[0]!.videolar.map((x) => x.id)).toEqual([I1, I4]);
  });

  it("aynı başlıklı iki konu: ikincisi -2; kimlikler dizin eşlemesi verir", async () => {
    const c = cikti({ baslik: "Ayni" }, { baslik: "Ayni" });
    const r = await kur(c, kaynakVer(v(I1, "UC1"), v(I2, "UC2")));
    expect(r.satirlar.map((s) => s.id)).toEqual(["rdr2--ayni", "rdr2--ayni-2"]);
    expect(r.kimlikler).toEqual({ 0: "rdr2--ayni", 1: "rdr2--ayni-2" });
  });

  it("aynı kimlik tekrarı ve satır alanları: puan 0, oyun, tür", async () => {
    const r = await kur(cikti({ video_idler: [I1, I1, I2] }), kaynakVer(v(I1, "UC1"), v(I2, "UC2")));
    const s = r.satirlar[0]!;
    expect(s.videolar).toHaveLength(2);
    expect(s.makine_puani).toBe(0);
    expect(s.oyun).toEqual(oyun);
    expect(s.tur).toBe("easter-egg");
    expect(s.ornek_baslik).toBe("Konu 1");
  });

  it("kaynak yalnız geçerli, tekilleştirilmiş kimlikleri tek çağrıda ister", async () => {
    const istenen: string[][] = [];
    const kaynak: VideoKaynagi = async (idler) => {
      istenen.push(idler);
      return {};
    };
    await kur(cikti({ video_idler: [I1, I2] }, { video_idler: [I2, I3] }), kaynak);
    expect(istenen).toEqual([[I1, I2, I3]]);
  });

  it("ekKaynak yalnız satır üreten konular için aday kimliğine göre", async () => {
    const c = cikti(
      { ek_kaynaklar: ["https://wiki.example/a"], video_idler: [I1, I2] },
      { ek_kaynaklar: ["https://wiki.example/b"], video_idler: [I3] },
    );
    const r = await kur(c, kaynakVer(v(I1, "UC1"), v(I2, "UC2")));
    expect(r.ekKaynak).toEqual({ "rdr2--konu-1": ["https://wiki.example/a"] });
  });
});

describe("kartlariKur", () => {
  function kayit(s: TaramaSatiri, durum: string, kaynak: number, ek: string[] = []) {
    return {
      ...s,
      durum,
      ek_kaynak: ek,
      bagimsiz_kaynak: kaynak + ek.length,
      video_kaynak: kaynak,
      tiklanabilir: durum === "hazir" && kaynak >= 2,
    };
  }

  it("kartlar dogrula kaydından; neden metinleri", async () => {
    const c = cikti(
      { baslik: "A", onerilen: true },
      { baslik: "B", video_idler: [I4] },
      { baslik: "C", video_idler: [I1, I2] },
      { baslik: "D", video_idler: [I3, I2] },
    );
    const k = kaynakVer(v(I1, "UC1"), v(I2, "UC2"), v(I3, "UC3", 100, "fake nude clip"), v(I4, "UC4"));
    const r = await kur(c, k);
    // A, C: iki farklı kanal (hazır); B: tek video; D: başlığında kara liste sözcüğü olan I3 + I2
    const kayitlar = [
      kayit(r.satirlar[0]!, "hazir", 2),
      kayit(r.satirlar[1]!, "bekler", 1),
      kayit(r.satirlar[2]!, "hazir", 2),
      kayit(r.satirlar[3]!, "kara liste - elle bak", 2),
    ];
    const kartlar = kartlariKur(r.satirlar, kayitlar, c, r.kimlikler);
    expect(kartlar.map((x) => x.baslik)).toEqual(["A", "B", "C", "D"]);
    expect(kartlar[0]).toMatchObject({ tiklanabilir: true, neden_tiklanamaz: null, onerilen: true, video_kaynak: 2 });
    expect(kartlar[1]).toMatchObject({ tiklanabilir: false, neden_tiklanamaz: "tek kaynak" });
    expect(kartlar[3]!.tiklanabilir).toBe(false);
    expect(kartlar[3]!.neden_tiklanamaz).toBe("kara liste: fake, nude");
    expect(kartlar[0]!.aciklama).toBe(c.konular[0]!.aciklama);
  });

  it("kayıttaki videolar satırdakinden farklıysa ya da durum hazır değilse tıklanamaz", async () => {
    const c = cikti({ baslik: "A" }, { baslik: "B", video_idler: [I3, I4] });
    const r = await kur(c, kaynakVer(v(I1, "UC1"), v(I2, "UC2"), v(I3, "UC3"), v(I4, "UC4")));
    const eski = { ...kayit(r.satirlar[0]!, "hazir", 2), videolar: [v(I3, "UC3"), v(I4, "UC4")] };
    const bekler = { ...kayit(r.satirlar[1]!, "hazir", 2), durum: "onaylandi" };
    const kartlar = kartlariKur(r.satirlar, [eski, bekler], c, r.kimlikler);
    expect(kartlar[0]).toMatchObject({ tiklanabilir: false, neden_tiklanamaz: "doğrulanamadı" });
    expect(kartlar[1]).toMatchObject({ tiklanabilir: false, neden_tiklanamaz: "doğrulanamadı" });
  });

  it("sürprizbozan tıklanamaz (kara liste: spoiler); satırı olmayan konu kart almaz", async () => {
    const c = cikti({ baslik: "S", surprizbozan: true }, { baslik: "Yok", video_idler: [I3] });
    const r = await kur(c, kaynakVer(v(I1, "UC1"), v(I2, "UC2")));
    const kayitlar = [kayit(r.satirlar[0]!, "kara liste - elle bak", 2)];
    const kartlar = kartlariKur(r.satirlar, kayitlar, c, r.kimlikler);
    expect(kartlar).toHaveLength(1);
    expect(kartlar[0]).toMatchObject({ baslik: "S", surprizbozan: true, tiklanabilir: false, neden_tiklanamaz: "kara liste: spoiler" });
  });

  it("aynı başlıklı iki konu kimlik eşlemesiyle ayrılır; ek kaynaklar karta geçer", async () => {
    const c = cikti(
      { baslik: "Ayni", aciklama: "Birinci açıklama, yirmi karakterden uzun.", ek_kaynaklar: ["https://w.example/1"] },
      { baslik: "Ayni", aciklama: "İkinci açıklama, yirmi karakterden uzun." },
    );
    const r = await kur(c, kaynakVer(v(I1, "UC1"), v(I2, "UC2")));
    const kartlar = kartlariKur(r.satirlar, [kayit(r.satirlar[1]!, "hazir", 2), kayit(r.satirlar[0]!, "hazir", 2)], c, r.kimlikler);
    expect(kartlar.map((x) => x.aday)).toEqual(["rdr2--ayni", "rdr2--ayni-2"]);
    expect(kartlar[0]!.aciklama).toContain("Birinci");
    expect(kartlar[1]!.aciklama).toContain("İkinci");
    expect(kartlar[0]!.ek_kaynaklar).toEqual(["https://w.example/1"]);
  });
});

describe("ytDlpKaynagi", () => {
  type Cagri = { komut: string; arg: string[]; env: Record<string, string> };
  function sahte(yanit: (id: string) => { kod: number; out: string }) {
    const cagrilar: Cagri[] = [];
    const c: Calistirici = async (komut, arg, s) => {
      cagrilar.push({ komut, arg, env: s.env });
      const id = arg.at(-1)!.split("v=")[1]!;
      return { ...yanit(id), err: "" };
    };
    return { c, cagrilar };
  }
  const json = (id: string, kanalKimligi: string | null = "UCx") =>
    JSON.stringify({ id, webpage_url: `https://www.youtube.com/watch?v=${id}`, title: "T " + id, channel: "K", channel_id: kanalKimligi, duration: 77 }) + "\n";

  it("taramadaki kimlikli video için süreç başlatmaz; olmayan için bir kez başlatır", async () => {
    const { c, cagrilar } = sahte((id) => ({ kod: 0, out: json(id) }));
    const kaynak = ytDlpKaynagi(c, { PATH: "/x" }, { [I1]: v(I1, "UC1") });
    const r = await kaynak([I1, I2, I2]);
    expect(Object.keys(r).sort()).toEqual([I1, I2]);
    expect(cagrilar).toHaveLength(1);
    expect(cagrilar[0]!.komut).toBe("yt-dlp");
    expect(cagrilar[0]!.arg).toEqual(["-j", "--skip-download", "--no-warnings", `https://www.youtube.com/watch?v=${I2}`]);
    expect(r[I2]).toEqual({
      id: I2,
      url: `https://www.youtube.com/watch?v=${I2}`,
      baslik: "T " + I2,
      kanal: "K",
      kanal_kimligi: "UCx",
      sure: 77,
    });
  });

  it("yt-dlp'nin description alanı en çok 1500 karakterle açıklama olur; boşsa alan yok", async () => {
    const uzun = "a".repeat(1700);
    const { c } = sahte((id) => ({ kod: 0, out: JSON.stringify({ id, webpage_url: `https://www.youtube.com/watch?v=${id}`, title: "T", channel: "K", channel_id: "UCx", duration: 77, description: id === I2 ? uzun : "" }) + "\n" }));
    const r = await ytDlpKaynagi(c, {}, {})([I1, I2]);
    expect(r[I2]!.aciklama).toBe(uzun.slice(0, 1500));
    expect(r[I1]).not.toHaveProperty("aciklama");
  });

  it("taramadaki kayıt başka kimlikliyse ya da kanal kimliği boş metinse yt-dlp'ye sorulur", async () => {
    const { c, cagrilar } = sahte((id) => ({ kod: 0, out: json(id, "UCz") }));
    const kaynak = ytDlpKaynagi(c, {}, { [I1]: v(I2, "UC1"), [I3]: v(I3, "") });
    await kaynak([I1, I3]);
    expect(cagrilar).toHaveLength(2);
  });

  it("sorulan her kimlik başarısızsa ağ hatası fırlatır; biri başarılıysa fırlatmaz", async () => {
    const hep = sahte(() => ({ kod: 1, out: "" }));
    await expect(ytDlpKaynagi(hep.c, {}, {})([I1, I2])).rejects.toThrow("video bilgisi alınamadı: ağ ya da yt-dlp hatası");
    const biri = sahte((id) => (id === I1 ? { kod: 1, out: "" } : { kod: 0, out: json(id) }));
    expect(Object.keys(await ytDlpKaynagi(biri.c, {}, {})([I1, I2]))).toEqual([I2]);
  });

  it("taramadan sunulanlar varken tek başarısız sorgu fırlatmaz; tek başına da fırlatmaz; üç başarısız + tarama yok fırlatır", async () => {
    const tek = sahte(() => ({ kod: 1, out: "" }));
    const r = await ytDlpKaynagi(tek.c, {}, { [I1]: v(I1, "UC1"), [I2]: v(I2, "UC2") })([I1, I2, I3]);
    expect(Object.keys(r).sort()).toEqual([I1, I2]);
    expect(await ytDlpKaynagi(tek.c, {}, {})([I3])).toEqual({});
    await expect(ytDlpKaynagi(tek.c, {}, {})([I1, I2, I3])).rejects.toThrow("video bilgisi alınamadı");
    await expect(ytDlpKaynagi(tek.c, {}, { [I4]: v(I4, "UC4") })([I1, I2, I4])).resolves.toBeDefined();
  });

  it("taramadaki kimliksiz (kanal_kimligi null) video yt-dlp'ye sorulur", async () => {
    const { c, cagrilar } = sahte((id) => ({ kod: 0, out: json(id, "UCz") }));
    const r = await ytDlpKaynagi(c, {}, { [I1]: v(I1, null) })([I1]);
    expect(cagrilar).toHaveLength(1);
    expect(r[I1]!.kanal_kimligi).toBe("UCz");
  });

  it("çıkış ≠ 0, bozuk JSON, başka kimlik dönmesi: kimlik sonuçta yok", async () => {
    const { c } = sahte((id) => (id === I1 ? { kod: 1, out: "" } : id === I2 ? { kod: 0, out: "bozuk\n" } : { kod: 0, out: json(I1) }));
    const r = await ytDlpKaynagi(c, {}, {})([I1, I2, I3]);
    expect(r).toEqual({});
  });

  it("geçersiz kimlik için süreç başlatmaz; '-' ile başlayan geçerli kimlik URL biçiminde gider", async () => {
    const { c, cagrilar } = sahte((id) => ({ kod: 0, out: json(id) }));
    const r = await ytDlpKaynagi(c, {}, {})(["--exec=boom", "kısa", "-abcdefghij"]);
    expect(cagrilar).toHaveLength(1);
    expect(cagrilar[0]!.arg.at(-1)).toBe("https://www.youtube.com/watch?v=-abcdefghij");
    expect(Object.keys(r)).toEqual(["-abcdefghij"]);
  });

  it("süreçler sırayla çalışır", async () => {
    let aktif = 0;
    let enCok = 0;
    const c: Calistirici = async (_k, arg) => {
      aktif++;
      enCok = Math.max(enCok, aktif);
      await new Promise((r) => setTimeout(r, 5));
      aktif--;
      return { kod: 0, out: json(arg.at(-1)!.split("v=")[1]!), err: "" };
    };
    await ytDlpKaynagi(c, {}, {})([I1, I2, I3]);
    expect(enCok).toBe(1);
  });
});

const temizlenecek: string[] = [];
afterEach(() => {
  for (const d of temizlenecek.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

// Gerçek motor.sh/python süreçleri çalıştırır: yük altında 5 sn varsayılanı yetmez (mantık değişmez).
describe("bütünleşik: gerçek motor.sh kimlik + bin/dogrula.py", { timeout: 30_000 }, () => {
  it("üretilen satırlar dogrula'dan geçer; tıklanabilir beklenen", async () => {
    const depo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
    const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "adaylar-")));
    temizlenecek.push(t);
    const gercekKuyruk = path.join(depo, EEL_KANAL_GORELI, "kuyruk");
    const once = fs.readdirSync(gercekKuyruk).sort();
    const k: Kokler = {
      depo,
      isler: path.join(t, "isler"),
      kuyruk: path.join(t, "kuyruk"),
      inceleme: path.join(t, "inceleme"),
      kesif: path.join(t, "kesif"),
      islenen: path.join(t, "islenen.jsonl"),
    };
    fs.mkdirSync(k.kuyruk, { recursive: true });
    const env = { HOME: os.homedir(), UV_OFFLINE: "1" };
    const motor = new Motor(k, gercekCalistirici, env);
    const ayar = JSON.parse(fs.readFileSync(path.join(depo, "ayar.json"), "utf8")) as { kara_liste: Record<string, string[]> };

    const c = cikti(
      { baslik: "The Ghost Train", video_idler: [I1, I2], ek_kaynaklar: ["https://reddead.fandom.com/wiki/Ghost"] },
      { baslik: "The Frozen Couple", video_idler: [I3, I4] },
      { baslik: "Karışık Kanal", video_idler: [I1, I3] },
      { baslik: "Sürpriz", video_idler: [I1, I2], surprizbozan: true },
      { baslik: "Uydurma", video_idler: ["zzzzzzzzzzz"] },
    );
    const kaynak = kaynakVer(v(I1, "UC1"), v(I2, "UC2"), v(I3, "UC3"), v(I4, "UC3"));
    const r = await adaylariKur({
      oyun,
      tur: "easter-egg",
      cikti: c,
      kaynak,
      kimlik: async (b) => {
        const x = await motor.kimlik(oyun.ad, b);
        if (!x.aday) throw new Error("aday yok");
        return x.aday;
      },
      azamiSure: 5400,
      karaListe: ayar.kara_liste,
      mevcut: {},
    });
    expect(r.satirlar).toHaveLength(4);
    expect(r.reddedilen.map((x) => x.baslik)).toEqual(["Uydurma"]);

    const kimlikSonucu = await motor.kimlik(oyun.ad);
    fs.mkdirSync(kimlikSonucu.kuyruk_dizini, { recursive: true });
    const yol = path.join(kimlikSonucu.kuyruk_dizini, "tarama-20261122-0000-arayuz.jsonl");
    fs.writeFileSync(yol, r.satirlar.map((s) => JSON.stringify(s)).join("\n") + "\n");

    const kayitlar = await motor.dogrula(oyun, yol, r.ekKaynak);
    const kartlar = kartlariKur(r.satirlar, kayitlar, c, r.kimlikler);
    const durum = Object.fromEntries(kartlar.map((x) => [x.baslik, x]));
    expect(durum["The Ghost Train"]).toMatchObject({ tiklanabilir: true, video_kaynak: 2, neden_tiklanamaz: null });
    expect(durum["The Frozen Couple"]).toMatchObject({ tiklanabilir: false, video_kaynak: 2 - 1, neden_tiklanamaz: "tek kaynak" });
    expect(durum["Karışık Kanal"]).toMatchObject({ tiklanabilir: true, video_kaynak: 2 });
    expect(durum["Sürpriz"]).toMatchObject({ tiklanabilir: false, neden_tiklanamaz: "kara liste: spoiler" });
    expect(durum["Uydurma"]).toBeUndefined();
    // gerçek kuyruk dokunulmadı: dosyalar geçici dizinde
    expect(fs.existsSync(path.join(kimlikSonucu.kuyruk_dizini, "dogrulama.json"))).toBe(true);
    expect(fs.readdirSync(gercekKuyruk).sort()).toEqual(once);
  });
});
