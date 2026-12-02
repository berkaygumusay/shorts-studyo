import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import type { Ajan, AjanIstegi } from "../src/ajan.js";
import { Butunluk, KILIT_ILETISI } from "../src/butunluk.js";
import { kesifOku, kesifOlaylariOku, kesifYaz } from "../src/durum.js";
import { AjanOturumYokHatasi, Cakisma, GecersizGirdi, Bulunamadi, Reddedildi } from "../src/hatalar.js";
import { gecerliOturumKimligiMi } from "../src/gercek-ajan.js";
import { KesifAkisi, type KesifAyari } from "../src/kesif-akisi.js";
import { Motor, type Calistirici } from "../src/motor.js";
import { SahteAjan, senaryoyuYukle, type SahteAdim, type Senaryo } from "./yardimci/sahte-ajan.js";
import { OlayYayini, Rezervasyon, Sira } from "../src/sira.js";
import { DogrulamaKaydiSemasi, type Video } from "../src/tipler.js";
import { adGecerli, type Kokler } from "../src/yollar.js";

const KAYITLAR = path.join(path.dirname(fileURLToPath(import.meta.url)), "kayitlar");
const KAYNAK_DOSYASI = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "kesif-akisi.ts");

const AYAR: KesifAyari = {
  turler: {
    gizem: { ad: "Gizem", aciklama: "Katalog gizem açıklaması", sorgular: ["{oyun} mystery"], gun: null, uretilebilir: true },
    "easter-egg": { ad: "Easter egg", aciklama: "Katalog easter egg açıklaması", gun: null, uretilebilir: true },
    ipucu: { ad: "İpucu", aciklama: "Henüz üretilemeyen tür", gun: null, uretilebilir: false },
  },
  kara_liste: { spoiler: ["spoiler"], ciplak: [], supheli: [] },
};

const OYUN = { ad: "Red Dead Redemption 2", kisa_ad: "RDR2", takma_adlar: ["RDR 2"], yayinci: "Rockstar Games" };

let k: Kokler;
let kuyrukDizini: string;
let argvler: string[][];
let kaynakIstekleri: { taramaVideolari: Record<string, Video>; idler: string[] }[];
let sira: Sira;
let rezervasyon: Rezervasyon;
let yayin: OlayYayini;
let butunluk: Butunluk;
let motor: Motor;
let simdi: number;

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function taramaSatiri(id: string, baslik: string, vid: string): unknown {
  return {
    id,
    ornek_baslik: baslik,
    videolar: [{ id: vid, url: `https://www.youtube.com/watch?v=${vid}`, baslik, kanal: "K", kanal_kimligi: `UC${vid}`, sure: 100 }],
    makine_puani: 3,
    kara_liste_isareti: [],
    oyun: OYUN,
    tur: "gizem",
  };
}

// Gerçek Motor'un altındaki sahte süreç: tara/dogrula/kimlik argv'sine göre dosyaları motor gibi üretir.
const calistirici: Calistirici = async (_komut, arg) => {
  argvler.push(arg);
  const tamam = (out: string) => ({ kod: 0, out, err: "" });
  if (arg[0] === "kimlik") {
    const konu = arg.find((a) => a.startsWith("--konu="))?.slice("--konu=".length);
    return tamam(JSON.stringify({ oyun_slug: "rdr2", varsayilan: false, kuyruk_dizini: kuyrukDizini, ...(konu !== undefined ? { aday: slug(konu) } : {}) }) + "\n");
  }
  if (arg[0] === "tara") {
    fs.mkdirSync(kuyrukDizini, { recursive: true });
    const yol = path.join(kuyrukDizini, "tarama-20200101-000000.jsonl");
    const satirlar = [taramaSatiri("tara-1", "Tarama videosu bir", "AAAAAAAAAAA"), taramaSatiri("tara-2", "Tarama videosu iki", "BBBBBBBBBBB")];
    fs.writeFileSync(yol, satirlar.map((s) => JSON.stringify(s)).join("\n") + "\n{bozuk satır\n");
    return tamam(`taranıyor...\n-> ${yol}\n`);
  }
  if (arg[0] === "dogrula") {
    const tarama = arg.find((a) => a.startsWith("--tarama="))!.slice("--tarama=".length);
    const ekIdx = arg.indexOf("--ek-kaynak");
    const ek = new Map<string, string[]>();
    if (ekIdx >= 0) {
      for (const e of arg.slice(ekIdx + 1)) {
        const [id, ...url] = e.split("=");
        ek.set(id!, [...(ek.get(id!) ?? []), url.join("=")]);
      }
    }
    const dosya = path.join(path.dirname(tarama), "dogrulama.json");
    const tum: Record<string, unknown> = fs.existsSync(dosya) ? (JSON.parse(fs.readFileSync(dosya, "utf8")) as Record<string, unknown>) : {};
    for (const satir of fs.readFileSync(tarama, "utf8").split("\n").filter((x) => x.trim() !== "")) {
      const s = JSON.parse(satir) as { id: string; videolar: unknown[]; kara_liste_isareti: string[] };
      const e = ek.get(s.id) ?? [];
      const kaynak = s.videolar.length + e.length;
      const tiklanabilir = kaynak >= 2 && s.kara_liste_isareti.length === 0;
      tum[s.id] = { ...s, durum: tiklanabilir ? "hazir" : "eksik", ek_kaynak: e, bagimsiz_kaynak: e.length, video_kaynak: kaynak, tiklanabilir };
    }
    fs.writeFileSync(dosya, JSON.stringify(tum));
    return tamam("tamam\n");
  }
  return { kod: 2, out: "", err: `beklenmeyen komut: ${arg[0]}` };
};

function adim(dosya: string): SahteAdim {
  const s = senaryoyuYukle(KAYITLAR)[dosya as "tur" | "konu"];
  if (s === undefined || Array.isArray(s)) throw new Error("kayıt yok");
  return s;
}

type Kurulum = { akis: KesifAkisi; ajan: SahteAjan };

// SahteAjan'ı sarar: başlayınca haber verir, isteğe bağlı kapıda bekler, i.olay'a istenen metni gönderir.
class Sarmal implements Ajan {
  private basla!: () => void;
  private serbest: () => void = () => {};
  readonly basladi = new Promise<void>((r) => (this.basla = r));
  private readonly kapi: Promise<void>;
  constructor(
    private readonly ic: SahteAjan,
    private readonly ek?: (i: AjanIstegi<unknown>) => void,
    kapali = false,
  ) {
    this.kapi = kapali ? new Promise<void>((r) => (this.serbest = r)) : Promise.resolve();
  }
  birak(): void {
    this.serbest();
  }
  async calistir<T>(i: AjanIstegi<T>) {
    this.basla();
    this.ek?.(i as AjanIstegi<unknown>);
    await this.kapi;
    return this.ic.calistir(i);
  }
}

function kur(senaryo: Senaryo, sarmal?: (a: SahteAjan) => Ajan): Kurulum {
  const ajan = new SahteAjan(senaryo);
  const akis = new KesifAkisi({
    k,
    motor,
    ajan: sarmal ? sarmal(ajan) : ajan,
    butunluk,
    sira,
    rezervasyon,
    yayin,
    kaynakUret: (taramaVideolari) => async (idler) => {
      kaynakIstekleri.push({ taramaVideolari, idler });
      return Object.fromEntries(
        idler.map((id): [string, Video] => [id, { id, url: `https://www.youtube.com/watch?v=${id}`, baslik: `Video ${id}`, kanal: `Kanal ${id}`, kanal_kimligi: `UC${id}`, sure: 120 }]),
      );
    },
    ayar: AYAR,
    saat: () => new Date(simdi),
  });
  return { akis, ajan };
}

const dene = <T>(f: () => T): T | Error => {
  try {
    return f();
  } catch (h) {
    return h as Error;
  }
};

async function turBekliyor(senaryo: Senaryo = { tur: adim("tur"), konu: adim("konu") }): Promise<Kurulum & { kimlik: string }> {
  const x = kur(senaryo);
  const { kimlik } = x.akis.baslat("Red Dead Redemption 2");
  await sira.bosalt();
  expect(x.akis.oku(kimlik)?.durum).toBe("tur_bekliyor");
  return { ...x, kimlik };
}

beforeEach(() => {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kesif-akisi-")));
  k = {
    depo: path.join(t, "depo"),
    isler: path.join(t, "isler"),
    kuyruk: path.join(t, "kuyruk"),
    inceleme: path.join(t, "inceleme"),
    kesif: path.join(t, "kesif"),
    islenen: path.join(t, "islenen.jsonl"),
  };
  for (const d of [k.depo, k.isler, k.kuyruk, k.inceleme, k.kesif]) fs.mkdirSync(d, { recursive: true });
  kuyrukDizini = path.join(k.kuyruk, "rdr2");
  argvler = [];
  kaynakIstekleri = [];
  simdi = new Date(2026, 0, 2, 3, 4, 5).getTime();
  sira = new Sira();
  rezervasyon = new Rezervasyon();
  yayin = new OlayYayini();
  butunluk = new Butunluk(k);
  motor = new Motor(k, calistirici, { HOME: "/h" });
});

describe("baslat ve tür aşaması", () => {
  it("hemen calisiyor döner; sonra katalog dışı tür atılır, üretilemeyen kilitli görünür", async () => {
    const { akis, ajan } = kur({ tur: adim("tur"), konu: adim("konu") });
    const hemen = akis.baslat("  Red Dead Redemption 2 ");
    expect(hemen.durum).toBe("calisiyor");
    expect(hemen.girdi).toBe("Red Dead Redemption 2");
    expect(adGecerli(hemen.kimlik)).toBe(true);
    expect(hemen.kimlik).toMatch(/^k-[a-z0-9]{10}$/);
    await sira.bosalt();
    const son = kesifOku(k, hemen.kimlik)!;
    expect(son.durum).toBe("tur_bekliyor");
    expect(son.oyun).toEqual(OYUN);
    expect(son.turler.map((t) => t.anahtar)).toEqual(["gizem", "easter-egg", "ipucu"]); // glitch yok
    expect(son.turler.map((t) => t.kilitli)).toEqual([false, false, true]);
    expect(son.turler[0]).toMatchObject({ ad: "Gizem", aciklama: "Oyunda açıklanmayan, topluluğun çözmeye çalıştığı gizemler" });
    expect(son.turler[2]).toMatchObject({ ad: "İpucu", aciklama: "Henüz üretilemeyen tür", kilitli: true });
    expect(son.oturum).toBe("sahte-tur");
    expect(ajan.cagrilar[0]!.girdi).toEqual({
      ad: "Red Dead Redemption 2",
      katalog: [
        { anahtar: "gizem", ad: "Gizem", aciklama: "Katalog gizem açıklaması" },
        { anahtar: "easter-egg", ad: "Easter egg", aciklama: "Katalog easter egg açıklaması" },
      ],
    });
  });

  it("boş ya da çok uzun ad GecersizGirdi; sıraya iş girmez", () => {
    const { akis } = kur({ tur: adim("tur") });
    expect(dene(() => akis.baslat("   "))).toBeInstanceOf(GecersizGirdi);
    expect(dene(() => akis.baslat("a".repeat(81)))).toBeInstanceOf(GecersizGirdi);
    expect(dene(() => akis.baslat("a\nb"))).toBeInstanceOf(GecersizGirdi);
    expect(sira.calisan()).toBeNull();
    expect(fs.readdirSync(k.kesif)).toEqual([]);
  });

  it("belirsiz ad oyun_bekliyor; oyunSec sonrası tur_bekliyor (iki adımlı senaryo)", async () => {
    const belirsiz = { oyun: null, belirsiz: [{ ad: "Red Dead Redemption 2", aciklama: "2018 oyunu" }, { ad: "Red Dead Online", aciklama: "çevrimiçi" }], turler: [] };
    const { akis, ajan } = kur({ tur: [{ cikti: belirsiz }, adim("tur")] });
    const { kimlik } = akis.baslat("red dead");
    await sira.bosalt();
    const bekleyen = kesifOku(k, kimlik)!;
    expect(bekleyen.durum).toBe("oyun_bekliyor");
    expect(bekleyen.belirsiz.map((b) => b.ad)).toEqual(["Red Dead Redemption 2", "Red Dead Online"]);
    expect(bekleyen.oyun).toBeNull();

    const donen = akis.oyunSec(kimlik, "Red Dead Redemption 2");
    expect(donen.durum).toBe("calisiyor");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("tur_bekliyor");
    expect(son.oyun?.kisa_ad).toBe("RDR2");
    expect(son.belirsiz).toEqual([]);
    expect(ajan.cagrilar.map((c) => (c.girdi as { ad: string }).ad)).toEqual(["red dead", "Red Dead Redemption 2"]);
  });

  it("oyunSec: ajanın önermediği ad Reddedildi; yanlış durumda Cakisma; olmayan keşif Bulunamadi", async () => {
    const belirsiz = { oyun: null, belirsiz: [{ ad: "RDR2", aciklama: "x" }], turler: [] };
    const { akis } = kur({ tur: [{ cikti: belirsiz }, adim("tur")] });
    const { kimlik } = akis.baslat("rdr");
    expect(dene(() => akis.oyunSec(kimlik, "RDR2"))).toBeInstanceOf(Cakisma); // hâlâ calisiyor
    await sira.bosalt();
    expect(dene(() => akis.oyunSec(kimlik, "Başka Oyun"))).toBeInstanceOf(Reddedildi);
    expect(kesifOku(k, kimlik)!.durum).toBe("oyun_bekliyor");
    expect(dene(() => akis.oyunSec("k-yokyokyok1", "RDR2"))).toBeInstanceOf(Bulunamadi);
    expect(dene(() => akis.oyunSec("../x", "RDR2"))).toBeInstanceOf(GecersizGirdi);
  });

  it("üretilebilir tür yoksa hata; hata okunabilir kalır", async () => {
    const { akis } = kur({ tur: { cikti: { oyun: OYUN, belirsiz: [], turler: [{ anahtar: "glitch", aciklama: "yok" }, { anahtar: "ipucu", aciklama: "kilitli" }] } } });
    const { kimlik } = akis.baslat("rdr2");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("hata");
    expect(son.hata).toContain("tür");
  });

  it("canlı olay günlüğüne yazım kapıyı ihlal etmez; olaylar yayınlanır", async () => {
    const yayinlanan: string[] = [];
    const { akis } = kur({ tur: adim("tur") });
    const { kimlik } = akis.baslat("rdr2");
    yayin.abone(`kesif:${kimlik}`, (o) => yayinlanan.push(o.ileti));
    await sira.bosalt();
    expect(kesifOku(k, kimlik)!.durum).toBe("tur_bekliyor");
    const iletiler = kesifOlaylariOku(k, kimlik).map((o) => o.ileti);
    expect(iletiler).toContain("ajan çalışıyor"); // ajan çalışırken eklendi, sabit metin
    expect(iletiler.some((i) => i.includes("sahte ajan"))).toBe(false);
    expect(yayinlanan).toContain("ajan çalışıyor");
    expect(iletiler.length).toBeGreaterThanOrEqual(3);
    expect(butunluk.kilitli).toBe(false);
  });

  it("sıra meşgulken başlayan keşfin kaydı bellekte tutulur; çalışan ajanın kapısı bozulmaz", async () => {
    let sarmal!: Sarmal;
    const { akis } = kur({ tur: adim("tur") }, (a) => (sarmal = new Sarmal(a, undefined, true)));
    const a = akis.baslat("rdr2");
    await sarmal.basladi; // A'nın ajanı çalışıyor (kapıda bekliyor)
    const b = akis.baslat("rdr2 ikinci");
    expect(fs.existsSync(path.join(k.kesif, `${b.kimlik}.json`))).toBe(false);
    expect(akis.oku(b.kimlik)?.durum).toBe("calisiyor");
    sarmal.birak();
    await sira.bosalt();
    expect(kesifOku(k, a.kimlik)!.durum).toBe("tur_bekliyor");
    expect(kesifOku(k, b.kimlik)!.durum).toBe("tur_bekliyor");
    expect(butunluk.kilitli).toBe(false);
  });

  it("ajanın sabit ret satırı olay günlüğüne ve yayına geçer (I1)", async () => {
    const yayinlanan: string[] = [];
    const { akis } = kur({ tur: adim("tur") }, (a) => new Sarmal(a, (i) => i.olay("ajan izin dışı bir yolu denedi")));
    const { kimlik } = akis.baslat("rdr2");
    yayin.abone(`kesif:${kimlik}`, (o) => yayinlanan.push(o.ileti));
    await sira.bosalt();
    expect(kesifOlaylariOku(k, kimlik).map((o) => o.ileti)).toContain("ajan izin dışı bir yolu denedi");
    expect(yayinlanan).toContain("ajan izin dışı bir yolu denedi");
  });

  it("ajanın olay metni olaya ve yayına geçmez; sabit satır 5 sn'de en çok bir kez", async () => {
    const yayinlanan: string[] = [];
    const { akis } = kur({ tur: adim("tur") }, (a) =>
      new Sarmal(a, (i) => {
        for (let n = 0; n < 5; n++) i.olay("GIZLI-MODEL-METNI");
        simdi += 6000;
        i.olay("GIZLI-MODEL-METNI-2");
        i.olay("GIZLI-MODEL-METNI-3");
      }),
    );
    const { kimlik } = akis.baslat("rdr2");
    yayin.abone(`kesif:${kimlik}`, (o) => yayinlanan.push(o.ileti));
    await sira.bosalt();
    const iletiler = kesifOlaylariOku(k, kimlik).map((o) => o.ileti);
    expect(iletiler.filter((i) => i === "ajan çalışıyor")).toHaveLength(2);
    expect(iletiler.join("\n") + yayinlanan.join("\n")).not.toContain("GIZLI");
    expect(fs.readFileSync(path.join(k.kesif, `${kimlik}.olaylar.jsonl`), "utf8")).not.toContain("GIZLI");
  });

  it("ret satırı kendi süzgecinde: araç satırından 10 ms sonra gelen ret kaybolmaz; art arda retler tek; 5 sn sonra yine geçer (I1)", async () => {
    const { akis } = kur({ tur: adim("tur") }, (a) =>
      new Sarmal(a, (i) => {
        i.olay("ajan aracı: Glob");
        simdi += 10;
        i.olay("ajan izin dışı bir yolu denedi");
        simdi += 10;
        i.olay("ajan izin dışı bir yolu denedi");
        simdi += 5000;
        i.olay("ajan izin dışı bir yolu denedi");
        i.olay("ajan aracı: Read");
      }),
    );
    const { kimlik } = akis.baslat("rdr2");
    await sira.bosalt();
    const iletiler = kesifOlaylariOku(k, kimlik).map((o) => o.ileti);
    expect(iletiler.filter((i) => i === "ajan aracı: Glob")).toHaveLength(1);
    expect(iletiler.filter((i) => i === "ajan izin dışı bir yolu denedi")).toHaveLength(2);
    expect(iletiler.filter((i) => i === "ajan aracı: Read")).toHaveLength(1);
  });

  it("sıradan düşen keşfin hata kaydı bellekte kalır; sıra boşalınca diske yazılır ve bellekten çıkar", async () => {
    let sarmal!: Sarmal;
    const { akis } = kur({ tur: adim("tur") }, (a) => (sarmal = new Sarmal(a, undefined, true)));
    const a = akis.baslat("rdr2");
    await sarmal.basladi;
    const b = akis.baslat("rdr2 ikinci");
    expect(sira.iptal(`kesif:${b.kimlik}`)).toBe(true);
    await new Promise((r) => setImmediate(r));
    expect(akis.oku(b.kimlik)?.durum).toBe("hata"); // bellekte
    expect(fs.existsSync(path.join(k.kesif, `${b.kimlik}.json`))).toBe(false); // A çalışırken yazılmaz
    sarmal.birak();
    await sira.bosalt();
    expect(akis.oku(b.kimlik)?.durum).toBe("hata"); // sıra boşta: boşaltılır
    expect(kesifOku(k, b.kimlik)!.durum).toBe("hata");
    expect(kesifOku(k, a.kimlik)!.durum).toBe("tur_bekliyor");
    expect(butunluk.kilitli).toBe(false);
  });

  it("hata kaydı yazılamazsa bellekteki kayıt kalır; yazım sonra denenir", async () => {
    if (process.getuid?.() === 0) return;
    const { akis, kimlik } = await turBekliyor();
    fs.chmodSync(k.kesif, 0o500);
    try {
      akis.turSec(kimlik, "gizem");
      await sira.bosalt();
      expect(akis.oku(kimlik)?.durum).toBe("hata"); // diske yazılamadı, bellekte duruyor
      expect(kesifOku(k, kimlik)!.durum).toBe("tur_bekliyor");
    } finally {
      fs.chmodSync(k.kesif, 0o700);
    }
    expect(akis.oku(kimlik)?.durum).toBe("hata");
    expect(kesifOku(k, kimlik)!.durum).toBe("hata"); // boşta çağrıda boşaltıldı
  });

  it("dönen kayıt saklanan nesne değil, kopyadır", async () => {
    const { akis } = kur({ tur: adim("tur") });
    const donen = akis.baslat("rdr2");
    donen.girdi = "KURCALANDI";
    donen.turler.push({ anahtar: "x", ad: "x", aciklama: "x", kilitli: false });
    expect(akis.oku(donen.kimlik)!.girdi).toBe("rdr2");
    await sira.bosalt();
    const okunan = akis.oku(donen.kimlik)!;
    okunan.turler.length = 0;
    expect(akis.oku(donen.kimlik)!.turler.length).toBeGreaterThan(0);
  });

  it.each([
    ["ad satır sonu", { ...OYUN, ad: "Red\nDead" }, "ad"],
    ["ad çok uzun", { ...OYUN, ad: "a".repeat(81) }, "ad"],
    ["takma_adlar çok", { ...OYUN, takma_adlar: Array.from({ length: 9 }, (_, i) => `t${i}`) }, "takma_adlar"],
    ["takma ad uzun", { ...OYUN, takma_adlar: ["a".repeat(41)] }, "takma_adlar"],
    ["takma ad boş", { ...OYUN, takma_adlar: [""] }, "takma_adlar"],
    ["yayinci uzun", { ...OYUN, yayinci: "y".repeat(61) }, "yayinci"],
    ["yayinci biçim karakteri", { ...OYUN, yayinci: "Rock\u202Estar" }, "yayinci"],
  ])("ajanın oyunu sınırlanır: %s", async (_ad, oyun, alan) => {
    const { akis } = kur({ tur: { cikti: { oyun, belirsiz: [], turler: [{ anahtar: "gizem", aciklama: "x" }] } } });
    const { kimlik } = akis.baslat("rdr2");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("hata");
    expect(son.oyun).toBeNull();
    expect(son.hata).toContain(alan);
  });

  it("bozuk dogrulama.json: hata sabit iletidir, dosya parçası sızmaz", async () => {
    fs.mkdirSync(kuyrukDizini, { recursive: true });
    fs.writeFileSync(path.join(kuyrukDizini, "dogrulama.json"), '{"GIZLI-DOSYA-ICERIGI": ');
    const { akis, kimlik } = await turBekliyor();
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("hata");
    expect(son.hata).toContain("dogrulama.json okunamadı");
    expect(son.hata).not.toContain("GIZLI");
    expect(JSON.stringify(kesifOlaylariOku(k, kimlik))).not.toContain("GIZLI");
  });

  it("depo içine yazan ajan kapıyı kilitler; sonraki istek sunucu kilitli hatası alır", async () => {
    const kotu: SahteAdim = { ...adim("tur"), dosyalar: { [path.join(k.depo, "ayar.json")]: "{}" } };
    const { akis } = kur({ tur: kotu });
    const ilk = akis.baslat("rdr2");
    await sira.bosalt();
    expect(kesifOku(k, ilk.kimlik)!.hata).toMatch(/^kapı ihlali: /);
    expect(butunluk.kilitli).toBe(true);
    const ikinci = akis.baslat("rdr2 yine");
    await sira.bosalt();
    const son = kesifOku(k, ikinci.kimlik)!;
    expect(son.durum).toBe("hata");
    expect(son.hata).toBe(KILIT_ILETISI);
  });
});

describe("keşif ajanı başka işe dokunursa", () => {
  it("sunucu kilitlenir ve kurban iş kurcalandi + hata olarak işaretlenir", async () => {
    const hedef = path.join(k.isler, "x", "is.json");
    const kayit = {
      aday: "a--x", oyun: OYUN, tur: "gizem", baslik: "X", kesif: "k-abcdefghij", asama: "metin_onayi", durum: "bekliyor",
      adimlar: Object.fromEntries(["onay", "topla", "metin", "seslendir", "sik", "zaman", "muzik", "kurgu", "kur", "kontrol", "paket", "temizlik"].map((a) => [a, "bekliyor"])),
      onayli_metin_sha: null, cekimler_sha: null, metin_uyarilari: [], geri_donus_nedeni: null, kare_uyarilari: [], oturum: null, kontrol_turu: 0,
      hata: null, olusturma: "2026-01-01T00:00:00.000Z", guncelleme: "2026-01-01T00:00:00.000Z", paket: null,
    };
    fs.mkdirSync(path.dirname(hedef), { recursive: true });
    fs.writeFileSync(hedef, JSON.stringify(kayit));
    // Ajan x'in is.json'ını ŞEMA-GEÇERLİ biçimde sahteler (üretime geçmiş + sahte sha) ve yanına bir dosya bırakır.
    const sahte = { ...kayit, asama: "uretim", durum: "bitti", onayli_metin_sha: "f".repeat(64) };
    const kotu: SahteAdim = { ...adim("tur"), dosyalar: { [hedef]: JSON.stringify(sahte), [path.join(k.isler, "x", "notlar.txt")]: "ajan yazdı" } };
    const { akis } = kur({ tur: kotu });
    const { kimlik } = akis.baslat("rdr2");
    await sira.bosalt();
    expect(kesifOku(k, kimlik)!.hata).toMatch(/^kapı ihlali: /);
    expect(butunluk.kilitli).toBe(true);
    const x = JSON.parse(fs.readFileSync(hedef, "utf8")) as { kurcalandi?: boolean; durum: string; hata: { ileti: string } | null };
    expect(x).toMatchObject({ kurcalandi: true, durum: "hata", hata: { adim: null, ileti: "başka bir ajan bu işi değiştirdi" } });
    expect(fs.readFileSync(path.join(k.isler, "x", "notlar.txt"), "utf8")).toBe("ajan yazdı");
  });
});

describe("turSec ve konu aşaması", () => {
  it("kayıtlı eski sahte oturum kimliği (sahte-konu) konu aşamasında tam bir oturumsuz yeniden denemeyle başarır", async () => {
    const { akis, ajan } = kur(
      { tur: adim("tur"), konu: adim("konu") },
      (a) =>
        new Sarmal(a, (i) => {
          // GercekAjan korumasının aynısı: UUID olmayan kimlik CLI'ya gitmeden AjanOturumYokHatasi olur.
          if (i.oturum !== null && !gecerliOturumKimligiMi(i.oturum)) throw new AjanOturumYokHatasi();
        }),
    );
    const { kimlik } = akis.baslat("Red Dead Redemption 2");
    await sira.bosalt();
    kesifYaz(k, kimlik, { ...kesifOku(k, kimlik)!, oturum: "sahte-konu" });
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("konu_bekliyor");
    expect(ajan.cagrilar.filter((c) => c.asama === "konu").map((c) => c.oturum)).toEqual([null]);
    expect(son.oturum).toBe("sahte-konu");
  });

  it("kayıtlı oturum yoksa konu aşaması oturumu boşaltıp bir kez oturumsuz yeniden dener (I3)", async () => {
    const { akis, ajan } = kur(
      { tur: adim("tur"), konu: adim("konu") },
      (a) =>
        new Sarmal(a, (i) => {
          if (i.asama === "konu" && i.oturum !== null) throw new AjanOturumYokHatasi();
        }),
    );
    const { kimlik } = akis.baslat("Red Dead Redemption 2");
    await sira.bosalt();
    expect(kesifOku(k, kimlik)!.oturum).toBe("sahte-tur");
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("konu_bekliyor");
    expect(ajan.cagrilar.filter((c) => c.asama === "konu").map((c) => c.oturum)).toEqual([null]);
    expect(son.oturum).toBe("sahte-konu");
  });

  it("tarama, ajan, aday kurma, doğrulama; tarama dışı video kimlikli konu da karta girer", async () => {
    const { akis, ajan, kimlik } = await turBekliyor();
    const donen = akis.turSec(kimlik, "gizem");
    expect(donen.durum).toBe("taraniyor");
    expect(donen.secilen_tur).toBe("gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("konu_bekliyor");
    expect(son.hata).toBeNull();
    expect(son.konular.map((c) => c.baslik)).toEqual(["The Ghost Train", "The Vampire of Saint Denis", "The Frozen Couple"]);
    const [hayalet, vampir, cift] = son.konular;
    // Hiçbiri taramada yok; kaynak sahtesi bulduğu için kart olur.
    expect(hayalet).toMatchObject({ aday: "the-ghost-train", tiklanabilir: true, neden_tiklanamaz: null, onerilen: true });
    expect(hayalet!.videolar.map((v) => v.id)).toEqual(["KdiQCp0mqqk", "FBZoLWlJriY"]);
    expect(vampir).toMatchObject({ tiklanabilir: false, neden_tiklanamaz: "kara liste: spoiler", surprizbozan: true });
    expect(cift).toMatchObject({ tiklanabilir: false, neden_tiklanamaz: "tek kaynak" });
    expect(son.reddedilen).toEqual([]);
    expect(Object.keys(kaynakIstekleri[0]!.taramaVideolari).sort()).toEqual(["AAAAAAAAAAA", "BBBBBBBBBBB"]);

    // ajan girdisi: oyun, tür ve (geçerli) tarama satırları; bozuk satır atlanır
    const konuCagrisi = ajan.cagrilar.find((c) => c.asama === "konu")!;
    const girdi = konuCagrisi.girdi as { oyun: unknown; tur: unknown; tarama: { id: string }[] };
    expect(girdi.oyun).toEqual(OYUN);
    expect(girdi.tur).toEqual({ anahtar: "gizem", ad: "Gizem", aciklama: "Oyunda açıklanmayan, topluluğun çözmeye çalıştığı gizemler" });
    expect(girdi.tarama.map((s) => s.id)).toEqual(["tara-1", "tara-2"]);
    const olaylar = kesifOlaylariOku(k, kimlik).map((o) => o.ileti);
    expect(olaylar.some((i) => i.includes("1 geçersiz satır atlandı"))).toBe(true);
    // olaylara ajan çıktısı sızmaz
    expect(olaylar.join("\n")).not.toContain("Ghost Train");
    expect(olaylar.join("\n")).not.toContain("hayalet");
  });

  it("gerçek Motor argv'si: tara bir kez, dogrula ek kaynaklarla; tarama dosyası arayuz adıyla yazılır", async () => {
    const { akis, kimlik } = await turBekliyor();
    akis.turSec(kimlik, "easter-egg");
    await sira.bosalt();
    const tara = argvler.filter((a) => a[0] === "tara");
    expect(tara).toEqual([["tara", "--oyun=Red Dead Redemption 2", "--kisa-ad=RDR2", "--takma=RDR 2", "--yayinci=Rockstar Games", "--tur=easter-egg"]]);
    const dogrula = argvler.filter((a) => a[0] === "dogrula");
    expect(dogrula).toHaveLength(1);
    const dosyalar = fs.readdirSync(kuyrukDizini).filter((f) => /^tarama-\d{8}-\d{6}-arayuz\.jsonl$/.test(f));
    expect(dosyalar).toEqual(["tarama-20260102-030405-arayuz.jsonl"]);
    expect(dogrula[0]).toContain(`--tarama=${path.join(kuyrukDizini, dosyalar[0]!)}`);
    expect(dogrula[0]).toContain("--ek-kaynak");
    const satirlar = fs.readFileSync(path.join(kuyrukDizini, dosyalar[0]!), "utf8").trim().split("\n");
    expect(satirlar).toHaveLength(3);
    expect(satirlar.map((s) => (JSON.parse(s) as { id: string }).id)).toEqual(["the-ghost-train", "the-vampire-of-saint-denis", "the-frozen-couple"]);
    expect(DogrulamaKaydiSemasi.safeParse(JSON.parse(fs.readFileSync(path.join(kuyrukDizini, "dogrulama.json"), "utf8"))["the-ghost-train"]).success).toBe(true);
    expect(rezervasyon.al("kesif-tur:" + kimlik)).toBe(true); // iş bitince bırakıldı
  });

  it("iki turSec: biri Cakisma (durum denetiminden), tara bir kez", async () => {
    // Durum değişimi eşzamanlıdır: ikinci çağrı rezervasyona varmadan durum denetiminde düşer.
    const { akis, kimlik } = await turBekliyor();
    const sonuclar = [0, 1].map(() => dene(() => akis.turSec(kimlik, "gizem")));
    expect(sonuclar.filter((s) => s instanceof Cakisma)).toHaveLength(1);
    expect(sonuclar.filter((s) => !(s instanceof Error))).toHaveLength(1);
    await sira.bosalt();
    expect(argvler.filter((a) => a[0] === "tara")).toHaveLength(1);
    expect(kesifOku(k, kimlik)!.durum).toBe("konu_bekliyor");
  });

  it("kesif-tur: rezervasyonu tutuluysa turSec Cakisma; durum ve sıra değişmez; bırakılınca çalışır", async () => {
    const { akis, kimlik } = await turBekliyor();
    expect(rezervasyon.al("kesif-tur:" + kimlik)).toBe(true);
    expect(dene(() => akis.turSec(kimlik, "gizem"))).toBeInstanceOf(Cakisma);
    expect(akis.oku(kimlik)!.durum).toBe("tur_bekliyor");
    expect(sira.calisan()).toBeNull();
    expect(argvler.filter((a) => a[0] === "tara")).toHaveLength(0);
    rezervasyon.birak("kesif-tur:" + kimlik);
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    expect(kesifOku(k, kimlik)!.durum).toBe("konu_bekliyor");
  });

  it("kilitli, katalog dışı ve bilinmeyen tür Reddedildi; tara çağrılmaz", async () => {
    const { akis, kimlik } = await turBekliyor();
    expect(dene(() => akis.turSec(kimlik, "ipucu"))).toBeInstanceOf(Reddedildi);
    expect(dene(() => akis.turSec(kimlik, "glitch"))).toBeInstanceOf(Reddedildi);
    expect(dene(() => akis.turSec(kimlik, "constructor"))).toBeInstanceOf(Reddedildi);
    expect(sira.calisan()).toBeNull();
    expect(argvler.filter((a) => a[0] === "tara")).toHaveLength(0);
    expect(kesifOku(k, kimlik)!.durum).toBe("tur_bekliyor");
    expect(dene(() => akis.turSec("k-yokyokyok1", "gizem"))).toBeInstanceOf(Bulunamadi);
  });

  it("ajan konu aşamasında kuyruk/ altına yazarsa hata; dogrula çağrılmaz", async () => {
    const kotu: SahteAdim = { ...adim("konu"), dosyalar: { [path.join(kuyrukDizini, "ajan-yazdi.txt")]: "x" } };
    const { akis, kimlik } = await turBekliyor({ tur: adim("tur"), konu: kotu });
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("hata");
    expect(son.hata).toBe(`kapı ihlali: ${path.join(kuyrukDizini, "ajan-yazdi.txt")}`);
    expect(argvler.filter((a) => a[0] === "dogrula")).toHaveLength(0);
    expect(butunluk.kilitli).toBe(true); // keşif ajanının izinli tek yolu kendi olay günlüğüdür: her ihlal kilitler
    expect(fs.existsSync(path.join(k.isler, ".arayuz.kilitli"))).toBe(true);
    expect(rezervasyon.al("kesif-tur:" + kimlik)).toBe(true);
    expect(kesifOlaylariOku(k, kimlik).some((o) => o.tur === "hata" && o.ileti.includes("ajan (konu)"))).toBe(true);
  });

  it("boş konu listesi hata değil: konu_bekliyor, kart yok, doğrulama çağrılmaz", async () => {
    const { akis, kimlik } = await turBekliyor({ tur: adim("tur"), konu: { cikti: { konular: [] } } });
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("konu_bekliyor");
    expect(son.konular).toEqual([]);
    expect(son.hata).toBeNull();
    expect(argvler.filter((a) => a[0] === "dogrula")).toHaveLength(0);
  });

  it("şema dışı konu çıktısı hata; ileti aşamayı adlandırır", async () => {
    const { akis, kimlik } = await turBekliyor({ tur: adim("tur"), konu: { cikti: { konular: [{ baslik: "x" }] } } });
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("hata");
    expect(son.hata).toContain("konu");
    expect(argvler.filter((a) => a[0] === "dogrula")).toHaveLength(0);
    expect(kesifOlaylariOku(k, kimlik).some((o) => o.tur === "hata" && o.ileti.includes("konu"))).toBe(true);
  });

  it("motor hatası aşamayı adlandırır ve yalnız iletiyi taşır", async () => {
    const x = kur({ tur: adim("tur"), konu: adim("konu") });
    const { kimlik } = x.akis.baslat("rdr2");
    await sira.bosalt();
    const bozuk = new Motor(k, async (_c, arg) => (arg[0] === "kimlik" ? calistirici(_c, arg, { cwd: "", env: {} }) : { kod: 3, out: "", err: "ağ yok" }), { HOME: "/h" });
    const akis = new KesifAkisi({ k, motor: bozuk, ajan: x.ajan, butunluk, sira, rezervasyon, yayin, kaynakUret: () => async () => ({}), ayar: AYAR });
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("hata");
    expect(son.hata).toContain("tarama");
    expect(rezervasyon.al("kesif-tur:" + kimlik)).toBe(true);
  });

  it("daha önce onaylanmış konu reddedilenlere düşer, kart olmaz", async () => {
    fs.mkdirSync(kuyrukDizini, { recursive: true });
    fs.writeFileSync(path.join(kuyrukDizini, "dogrulama.json"), JSON.stringify({ "the-ghost-train": { durum: "onaylandi" } }));
    const { akis, kimlik } = await turBekliyor();
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const son = kesifOku(k, kimlik)!;
    expect(son.durum).toBe("konu_bekliyor");
    expect(son.konular.map((c) => c.baslik)).toEqual(["The Vampire of Saint Denis", "The Frozen Couple"]);
    expect(son.reddedilen).toHaveLength(1);
    expect(son.reddedilen[0]!.baslik).toBe("The Ghost Train");
    expect(son.reddedilen[0]!.neden).toContain("the-ghost-train");
    // mevcut onaylı kayıt doğrulamada ezilmez
    const tum = JSON.parse(fs.readFileSync(path.join(kuyrukDizini, "dogrulama.json"), "utf8")) as Record<string, { durum: string }>;
    expect(tum["the-ghost-train"]!.durum).toBe("onaylandi");
  });

  it("hiçbir yolda onayla argv'si yok; kaynak dosyada da yok", async () => {
    const { akis, kimlik } = await turBekliyor();
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    expect(argvler.flat().some((a) => a.includes("onayla"))).toBe(false);
    expect(argvler.map((a) => a[0]).sort()).toEqual(["dogrula", "kimlik", "kimlik", "kimlik", "kimlik", "tara"]);
    expect(fs.readFileSync(KAYNAK_DOSYASI, "utf8")).not.toContain("onayla");
  });
});

describe("canlı tarama", () => {
  it("tarama videolarını ve alt aşama geçişlerini günlüğe sırasıyla yazar", async () => {
    const baslik = " <em>ham</em> " + "x".repeat(290);
    motor = new Motor(k, async (komut, arg, s) => {
      const sonuc = await calistirici(komut, arg, s);
      if (arg[0] === "tara") {
        const yol = sonuc.out.trim().split("\n").at(-1)!.slice(3);
        const [ilk, ikinci] = fs.readFileSync(yol, "utf8").split("\n");
        const kayit = JSON.parse(ilk!);
        kayit.videolar[0].baslik = "\u202E" + baslik;
        kayit.videolar[0].kanal = "K\u0007";
        kayit.videolar[0].url = "https://example.invalid/yaniltici";
        fs.writeFileSync(yol, [JSON.stringify(kayit), ikinci, ilk].join("\n") + "\n");
      }
      return sonuc;
    }, { HOME: "/h" });
    const { akis, kimlik } = await turBekliyor();
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    const olaylar = kesifOlaylariOku(k, kimlik);
    const videolar = olaylar.filter((o) => o.ek?.cesit === "bulunan_video");
    expect(videolar.map((o) => o.ek)).toEqual([
      { cesit: "bulunan_video", id: "AAAAAAAAAAA", baslik: baslik.slice(0, 300), kanal: "K",
        url: "https://www.youtube.com/watch?v=AAAAAAAAAAA", kucuk_resim_url: "https://i.ytimg.com/vi/AAAAAAAAAAA/mqdefault.jpg" },
      { cesit: "bulunan_video", id: "BBBBBBBBBBB", baslik: "Tarama videosu iki", kanal: "K",
        url: "https://www.youtube.com/watch?v=BBBBBBBBBBB", kucuk_resim_url: "https://i.ytimg.com/vi/BBBBBBBBBBB/mqdefault.jpg" },
    ]);
    expect(olaylar.flatMap((o) => o.ek?.cesit === "kesif_asamasi" ? [o.ek.asama] : [])).toEqual(["tarama", "dogrulama", "siralama"]);
    expect(videolar.every((o) => o.sira > 0)).toBe(true);
    expect(kesifOku(k, kimlik)).toMatchObject({
      kesif_asamasi: null, tarama_baslangici: new Date(simdi).toISOString(), hata_asamasi: null, kalan_sure_tahmini_ms: null,
    });
  });

  it("aynı alt aşamanın geçmiş ortancasını döner ve hata aşamasını saklar", async () => {
    for (const sure of [2000, 8000, 3000]) {
      motor = new Motor(k, async (komut, arg, s) => {
        if (arg[0] === "tara") simdi += sure;
        return calistirici(komut, arg, s);
      }, { HOME: "/h" });
      const { akis, kimlik } = await turBekliyor();
      akis.turSec(kimlik, "gizem");
      await sira.bosalt();
    }
    let tahminler: (number | null | undefined)[] = [];
    motor = new Motor(k, async (komut, arg, s) => {
      if (arg[0] === "tara") await taramada();
      if (arg[0] === "dogrula") return { kod: 2, out: "", err: "doğrulama başarısız" };
      return calistirici(komut, arg, s);
    }, { HOME: "/h" });
    const { akis, kimlik } = await turBekliyor();
    const taramada = () => {
      const ilk = akis.oku(kimlik);
      expect(ilk?.kesif_asamasi).toBe("tarama");
      tahminler = [ilk?.kalan_sure_tahmini_ms];
      simdi += 1100;
      tahminler.push(akis.oku(kimlik)?.kalan_sure_tahmini_ms);
    };
    akis.turSec(kimlik, "gizem");
    await sira.bosalt();
    expect(tahminler).toEqual([3000, 1900]);
    expect(kesifOku(k, kimlik)).toMatchObject({ durum: "hata", kesif_asamasi: null, hata_asamasi: "dogrulama", kalan_sure_tahmini_ms: null });
  });
});
