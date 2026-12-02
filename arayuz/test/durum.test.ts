import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Kokler } from "../src/yollar.js";
import { GecersizGirdi } from "../src/hatalar.js";
import { fifoYap, fifoYazicisi, MKFIFO_VAR } from "./yardimci/fifo.js";
import { ADIMLAR, type Adim, type AdimDurumu, type IsKaydi, type Kesif } from "../src/tipler.js";
import {
  gecis,
  isListele,
  isOku,
  isYaz,
  kesifListele,
  kesifOku,
  kesifOlayEkle,
  kesifOlaylariOku,
  kesifYaz,
  olayEkle,
  olaylariOku,
  sifirla,
  siraOnbelleginiTemizle,
  taslakOku,
  taslakYaz,
  yaridaKalanlariIsaretle,
} from "../src/durum.js";

let k: Kokler;

beforeEach(() => {
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "durum-")));
  k = {
    depo: t,
    isler: path.join(t, "isler"),
    kuyruk: path.join(t, "kuyruk"),
    inceleme: path.join(t, "inceleme"),
    kesif: path.join(t, "kesif"),
    islenen: path.join(t, "islenen.jsonl"),
  };
});

function adimlar(d: Partial<Record<Adim, AdimDurumu>> = {}): Record<Adim, AdimDurumu> {
  const o = {} as Record<Adim, AdimDurumu>;
  for (const a of ADIMLAR) o[a] = d[a] ?? "bekliyor";
  return o;
}

function kayit(d: Partial<IsKaydi> = {}): IsKaydi {
  return {
    aday: "a1",
    oyun: { ad: "Grand Theft Auto VI", kisa_ad: "gta6", takma_adlar: ["GTA 6"], yayinci: "Rockstar" },
    tur: "easter-egg",
    baslik: "Başlık",
    kesif: "k1",
    asama: "hazirlik",
    durum: "sirada",
    adimlar: adimlar(),
    onayli_metin_sha: null,
    cekimler_sha: null,
    metin_uyarilari: [],
    geri_donus_nedeni: null,
    kare_uyarilari: [],
    oturum: null,
    kontrol_turu: 0,
    hata: null,
    olusturma: "2026-01-01T00:00:00.000Z",
    guncelleme: "2026-01-01T00:00:00.000Z",
    paket: null,
    ...d,
  };
}

function kesif(d: Partial<Kesif> = {}): Kesif {
  return {
    kimlik: "k1",
    girdi: "gta 6",
    durum: "calisiyor",
    oyun: null,
    belirsiz: [],
    turler: [],
    secilen_tur: null,
    konular: [],
    reddedilen: [],
    oturum: null,
    hata: null,
    kesif_asamasi: null,
    tarama_baslangici: null,
    hata_asamasi: null,
    kalan_sure_tahmini_ms: null,
    olusturma: "2026-01-01T00:00:00.000Z",
    ...d,
  };
}

const isJson = (ad: string) => path.join(k.isler, ad, "is.json");

describe("isOku / isYaz", () => {
  it("olmayan iş null döner", () => {
    expect(isOku(k, "yok")).toBeNull();
  });

  it("yazılanı geri okur", () => {
    isYaz(k, "is1", kayit());
    expect(isOku(k, "is1")).toEqual(kayit());
  });

  it("geçersiz ad GecersizGirdi", () => {
    expect(() => isOku(k, "../x")).toThrow(GecersizGirdi);
    expect(() => isYaz(k, "Büyük", kayit())).toThrow(GecersizGirdi);
  });

  it("bozuk is.json Error fırlatır", () => {
    fs.mkdirSync(path.join(k.isler, "is1"), { recursive: true });
    fs.writeFileSync(isJson("is1"), "{ bozuk");
    expect(() => isOku(k, "is1")).toThrow(Error);
    fs.writeFileSync(isJson("is1"), JSON.stringify({ aday: "a" }));
    expect(() => isOku(k, "is1")).toThrow(Error);
  });

  it("diskteki is.json kesikse tam kayıt yine yazılır; bozuk dosya is.json.bozuk olarak bir kez kenara alınır", () => {
    fs.mkdirSync(path.join(k.isler, "is1"), { recursive: true });
    fs.writeFileSync(isJson("is1"), '{"aday": "a1", "oyun": {"ad"');
    isYaz(k, "is1", kayit({ baslik: "Yeni" }));
    expect(isOku(k, "is1")?.baslik).toBe("Yeni");
    expect(fs.readFileSync(isJson("is1") + ".bozuk", "utf8")).toBe('{"aday": "a1", "oyun": {"ad"');
    // İkinci bozulma: ilk kenara alınan kayıt ezilmez (bir kez); yazım yine başarılı olur.
    fs.writeFileSync(isJson("is1"), "{ ikinci bozuk");
    isYaz(k, "is1", kayit({ baslik: "Üçüncü" }));
    expect(isOku(k, "is1")?.baslik).toBe("Üçüncü");
    expect(fs.readFileSync(isJson("is1") + ".bozuk", "utf8")).toBe('{"aday": "a1", "oyun": {"ad"');
    expect(fs.readdirSync(path.join(k.isler, "is1")).sort()).toEqual(["is.json", "is.json.bozuk"]);
  });

  it("bozuk is.json kopyalanarak kenara alınır; yazım başarısızsa asıl dosya yerinde kalır (kayıt kaybolmaz)", () => {
    fs.mkdirSync(path.join(k.isler, "is1"), { recursive: true });
    fs.writeFileSync(isJson("is1"), '{"kesik": ');
    const bozukRename = { ...fs, renameSync: () => { throw new Error("rename çöktü"); } } as unknown as typeof fs;
    expect(() => isYaz(k, "is1", kayit(), bozukRename)).toThrow(/rename çöktü/);
    expect(fs.readFileSync(isJson("is1"), "utf8")).toBe('{"kesik": '); // yerinde (taşınmadı)
    expect(fs.readFileSync(isJson("is1") + ".bozuk", "utf8")).toBe('{"kesik": ');
    expect(fs.readdirSync(path.join(k.isler, "is1")).sort()).toEqual(["is.json", "is.json.bozuk"]); // geçici dosya kalmaz
  });

  it.each(['{"motor_notu":"dış dosya"}', '{"kesik": '])("is.json bağı hedefi okunmadan düz dosyayla değiştirilir (%s)", (icerik) => {
    const yol = isJson("is1");
    const hedef = path.join(k.depo, "dis.json");
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(hedef, icerik);
    fs.symlinkSync(hedef, yol);

    isYaz(k, "is1", kayit());

    expect(fs.lstatSync(yol).isFile()).toBe(true);
    expect(JSON.parse(fs.readFileSync(yol, "utf8"))).toEqual(kayit());
    expect(fs.readFileSync(hedef, "utf8")).toBe(icerik);
    expect(fs.existsSync(yol + ".bozuk")).toBe(false);
  });

  it("is.json lstat sonrasında bağ ile değiştirilirse hedefi açılmaz", () => {
    const yol = isJson("is1");
    const hedef = path.join(k.depo, "dis.json");
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    fs.writeFileSync(yol, '{"kesik": ');
    fs.writeFileSync(hedef, '{"gizli": ');
    const degistiren = {
      ...fs,
      lstatSync: ((p: fs.PathLike) => {
        const st = fs.lstatSync(p);
        if (p === yol) {
          fs.unlinkSync(yol);
          fs.symlinkSync(hedef, yol);
        }
        return st;
      }) as typeof fs.lstatSync,
    };

    expect(() => isYaz(k, "is1", kayit(), degistiren)).toThrow(expect.objectContaining({ code: "ELOOP" }));
    expect(fs.readlinkSync(yol)).toBe(hedef);
    expect(fs.existsSync(yol + ".bozuk")).toBe(false);
  });

  it("yarıda işaretlenen işte açık süre kaydı 'yarida' olur (bitiş ve süre null); kapalı kayıtlar korunur", () => {
    const kapali = { adim: "seslendir" as const, baslangic: "2026-01-01T00:00:00.000Z", bitis: "2026-01-01T00:00:01.000Z", sure_ms: 1000, sonuc: "bitti" };
    const acik = { adim: "sik" as const, baslangic: "2026-01-01T00:00:02.000Z", bitis: null, sure_ms: null, sonuc: "suruyor" };
    isYaz(k, "is1", kayit({ durum: "calisiyor", asama: "uretim", adimlar: adimlar({ seslendir: "bitti", sik: "suruyor" }), adim_sureleri: [kapali, acik] }));
    yaridaKalanlariIsaretle(k);
    expect(isOku(k, "is1")!.adim_sureleri).toEqual([kapali, { ...acik, sonuc: "yarida", bitis: null, sure_ms: null }]);
  });

  it("eski is.json (adim_sureleri yok) okunur ve yarıda işaretlenince alan eklenmez", () => {
    isYaz(k, "is2", kayit({ durum: "calisiyor" }));
    expect(isOku(k, "is2")!.adim_sureleri).toBeUndefined();
    yaridaKalanlariIsaretle(k);
    expect(isOku(k, "is2")!.adim_sureleri).toBeUndefined();
  });

  it("is.json okunamıyorsa (JSON hatası değil, okuma hatası) kenara alınmaz, hata yükselir", () => {
    fs.mkdirSync(path.join(k.isler, "is1", "is.json"), { recursive: true }); // dizin: readFileSync EISDIR
    expect(() => isYaz(k, "is1", kayit())).toThrow();
    expect(fs.existsSync(isJson("is1") + ".bozuk")).toBe(false);
  });

  it("diskteki tanınmayan anahtarları korur (motorun yazdığı dahil)", () => {
    isYaz(k, "is1", kayit());
    const d = JSON.parse(fs.readFileSync(isJson("is1"), "utf8"));
    d.motor_notu = { x: 1 };
    fs.writeFileSync(isJson("is1"), JSON.stringify(d));
    isYaz(k, "is1", kayit({ baslik: "Yeni" }));
    const son = JSON.parse(fs.readFileSync(isJson("is1"), "utf8"));
    expect(son.motor_notu).toEqual({ x: 1 });
    expect(son.baslik).toBe("Yeni");
    expect(isOku(k, "is1")?.baslik).toBe("Yeni");
  });

  it("oyun, motorun okuyabileceği nesne olarak yazılır", () => {
    isYaz(k, "is1", kayit());
    const d = JSON.parse(fs.readFileSync(isJson("is1"), "utf8"));
    expect(Object.keys(d.oyun).sort()).toEqual(["ad", "kisa_ad", "takma_adlar", "yayinci"]);
  });

  it("renameSync fırlatırsa eski is.json bozulmaz ve yarım dosya kalmaz", () => {
    isYaz(k, "is1", kayit({ baslik: "Eski" }));
    const onceki = fs.readFileSync(isJson("is1"), "utf8");
    const sahte = {
      ...fs,
      renameSync: () => {
        throw new Error("rename patladı");
      },
    };
    expect(() => isYaz(k, "is1", kayit({ baslik: "Yeni" }), sahte)).toThrow("rename patladı");
    expect(fs.readFileSync(isJson("is1"), "utf8")).toBe(onceki);
    expect(fs.readdirSync(path.join(k.isler, "is1"))).toEqual(["is.json"]);
  });

  it("isListele geçerli iş adlarını döndürür", () => {
    isYaz(k, "b-is", kayit());
    isYaz(k, "a-is", kayit());
    fs.mkdirSync(path.join(k.isler, "bos"), { recursive: true });
    expect(isListele(k)).toEqual(["a-is", "b-is"]);
  });
});

describe("olaylar", () => {
  const saat = () => new Date("2026-02-03T04:05:06.000Z");

  it("sıra 1'den artar, zaman damgalanır, sonra filtresi çalışır", () => {
    const a = olayEkle(k, "is1", { tur: "adim", adim: "topla", ileti: "bir" }, saat);
    const b = olayEkle(k, "is1", { tur: "durum", ileti: "iki" }, saat);
    expect(a.sira).toBe(1);
    expect(b.sira).toBe(2);
    expect(a.zaman).toBe("2026-02-03T04:05:06.000Z");
    expect(olaylariOku(k, "is1").map((o) => o.ileti)).toEqual(["bir", "iki"]);
    expect(olaylariOku(k, "is1", 1).map((o) => o.sira)).toEqual([2]);
    expect(olaylariOku(k, "yok")).toEqual([]);
  });

  it("süreç yeniden başlasa da sıra diskteki son satırdan sürer", () => {
    olayEkle(k, "is1", { tur: "motor", ileti: "a" });
    olayEkle(k, "is1", { tur: "motor", ileti: "b" });
    // yeni süreç: bellek durumu yok, yalnız disk
    expect(olayEkle(k, "is1", { tur: "motor", ileti: "c" }).sira).toBe(3);
  });

  it("yarım son satır okumayı bozmaz; numaralama son geçerli olaydan sürer", () => {
    olayEkle(k, "is1", { tur: "motor", ileti: "a" });
    const yol = path.join(k.isler, "is1", "olaylar.jsonl");
    fs.appendFileSync(yol, '{"sira":2,"zaman":"x","tur":"mo');
    expect(olaylariOku(k, "is1").map((o) => o.sira)).toEqual([1]);
    const y = olayEkle(k, "is1", { tur: "motor", ileti: "b" });
    expect(y.sira).toBe(2);
    expect(olaylariOku(k, "is1").map((o) => o.ileti)).toEqual(["a", "b"]);
  });

  it("geçersiz olay yazılmaz", () => {
    expect(() => olayEkle(k, "is1", { tur: "yok", ileti: "x" } as never)).toThrow(Error);
    expect(olaylariOku(k, "is1")).toEqual([]);
    expect(fs.existsSync(path.join(k.isler, "is1", "olaylar.jsonl"))).toBe(false);
  });

  it("keşif günlüğü kesif/<kimlik>.olaylar.jsonl'dadır", () => {
    kesifOlayEkle(k, "k1", { tur: "ajan", ileti: "x" });
    expect(fs.existsSync(path.join(k.kesif, "k1.olaylar.jsonl"))).toBe(true);
    expect(kesifOlaylariOku(k, "k1").map((o) => o.ileti)).toEqual(["x"]);
    expect(kesifOlaylariOku(k, "k1", 1)).toEqual([]);
  });

  it("geçersiz ad GecersizGirdi", () => {
    expect(() => olayEkle(k, "../x", { tur: "motor", ileti: "a" })).toThrow(GecersizGirdi);
    expect(() => kesifOlaylariOku(k, "A")).toThrow(GecersizGirdi);
  });
});

describe("gecis / sifirla", () => {
  it("normal geçiş yeni kayıt döndürür, girdiyi değiştirmez", () => {
    const r = kayit();
    const y = gecis(r, "onay", "suruyor");
    expect(y.adimlar.onay).toBe("suruyor");
    expect(r.adimlar.onay).toBe("bekliyor");
  });

  it("bitti -> suruyor yasak", () => {
    const r = kayit({ adimlar: adimlar({ topla: "bitti" }) });
    expect(() => gecis(r, "topla", "suruyor")).toThrow(Error);
  });

  it("seslendir -> suruyor onaylı metin yokken yasak", () => {
    expect(() => gecis(kayit(), "seslendir", "suruyor")).toThrow(Error);
    expect(gecis(kayit({ onayli_metin_sha: "abc" }), "seslendir", "suruyor").adimlar.seslendir).toBe("suruyor");
  });

  it("kur/kontrol/paket -> suruyor çekimler yokken yasak", () => {
    for (const a of ["kur", "kontrol", "paket"] as const) {
      const r = kayit({ adimlar: adimlar({ kontrol: "bitti" }) });
      expect(() => gecis(r, a, "suruyor")).toThrow(Error);
      const ok = kayit({ cekimler_sha: "c", adimlar: adimlar({ kontrol: "bitti" }) });
      // kontrol bitti iken kontrol suruyor olamaz (bitti -> suruyor); sıfırla ile
      if (a !== "kontrol") expect(gecis(ok, a, "suruyor").adimlar[a]).toBe("suruyor");
    }
  });

  it("paket -> suruyor kontrol bitmediyse yasak", () => {
    expect(() => gecis(kayit({ cekimler_sha: "c" }), "paket", "suruyor")).toThrow(Error);
    const r = kayit({ cekimler_sha: "c", adimlar: adimlar({ kontrol: "bitti" }) });
    expect(gecis(r, "paket", "suruyor").adimlar.paket).toBe("suruyor");
  });

  it("bitti/hata yalnız suruyor'dan: bekliyor -> bitti/hata yasak", () => {
    const r = kayit({ cekimler_sha: "c", onayli_metin_sha: "m", adimlar: adimlar({ kontrol: "bitti" }) });
    expect(() => gecis(r, "paket", "bitti")).toThrow(Error);
    expect(() => gecis(kayit(), "seslendir", "bitti")).toThrow(Error);
    expect(() => gecis(kayit(), "topla", "hata")).toThrow(Error);
    const s = gecis(gecis(r, "paket", "suruyor"), "paket", "bitti");
    expect(s.adimlar.paket).toBe("bitti");
    expect(gecis(gecis(kayit(), "topla", "suruyor"), "topla", "hata").adimlar.topla).toBe("hata");
  });

  it("sifirla sonrası suruyor serbest; sonraki adımlar da sıfırlanır", () => {
    const r = kayit({ adimlar: adimlar({ topla: "bitti", metin: "bitti" }) });
    const s = sifirla(r, ["metin"]);
    expect(s.adimlar.topla).toBe("bitti");
    expect(s.adimlar.metin).toBe("bekliyor");
    expect(r.adimlar.metin).toBe("bitti");
    expect(gecis(s, "metin", "suruyor").adimlar.metin).toBe("suruyor");
  });

  it("kapılar bitişte de denetlenir", () => {
    const calisan = adimlar({ paket: "suruyor", kontrol: "bekliyor" });
    expect(() => gecis(kayit({ cekimler_sha: "c", adimlar: calisan }), "paket", "bitti")).toThrow(Error);
    expect(() => gecis(kayit({ adimlar: adimlar({ seslendir: "suruyor" }) }), "seslendir", "bitti")).toThrow(Error);
    expect(() => gecis(kayit({ adimlar: adimlar({ kur: "suruyor" }) }), "kur", "bitti")).toThrow(Error);
  });

  it("bitti/hata -> bekliyor gecis ile yasak; suruyor -> bekliyor serbest", () => {
    expect(() => gecis(kayit({ adimlar: adimlar({ topla: "bitti" }) }), "topla", "bekliyor")).toThrow(Error);
    expect(() => gecis(kayit({ adimlar: adimlar({ topla: "hata" }) }), "topla", "bekliyor")).toThrow(Error);
    expect(gecis(kayit({ adimlar: adimlar({ topla: "suruyor" }) }), "topla", "bekliyor").adimlar.topla).toBe("bekliyor");
  });

  it("sifirla kontrol -> paket de bekliyor olur", () => {
    const r = kayit({ cekimler_sha: "c", adimlar: adimlar({ kontrol: "bitti" }) });
    const p = gecis(gecis(r, "paket", "suruyor"), "paket", "bitti");
    expect(p.adimlar.paket).toBe("bitti");
    const s = sifirla(p, ["kontrol"]);
    expect(s.adimlar.kontrol).toBe("bekliyor");
    expect(s.adimlar.paket).toBe("bekliyor");
    expect(s.adimlar.temizlik).toBe("bekliyor");
  });

  it("sifirla kurgu: öncekilere dokunmaz, kurgu ve sonrasını sıfırlar", () => {
    const hepsi = {} as Record<Adim, AdimDurumu>;
    for (const a of ADIMLAR) hepsi[a] = "bitti";
    const s = sifirla(kayit({ adimlar: hepsi }), ["kurgu"]);
    for (const a of ["onay", "topla", "metin", "seslendir", "sik", "zaman", "muzik"] as const) {
      expect(s.adimlar[a]).toBe("bitti");
    }
    for (const a of ["kurgu", "kur", "kontrol", "paket", "temizlik"] as const) {
      expect(s.adimlar[a]).toBe("bekliyor");
    }
  });
});

describe("yaridaKalanlariIsaretle", () => {
  it("calisiyor işleri yarıda yapar, bitti adımları korur", () => {
    isYaz(
      k,
      "is1",
      kayit({ durum: "calisiyor", adimlar: adimlar({ seslendir: "bitti", sik: "suruyor" }) }),
    );
    isYaz(k, "is2", kayit({ durum: "bekliyor" }));
    kesifYaz(k, "k1", kesif({ durum: "taraniyor" }));
    kesifYaz(k, "k2", kesif({ kimlik: "k2", durum: "calisiyor" }));
    kesifYaz(k, "k3", kesif({ kimlik: "k3", durum: "konu_bekliyor" }));
    const s = yaridaKalanlariIsaretle(k);
    expect(s.isler).toEqual(["is1"]);
    expect(s.okunamayan).toEqual([]);
    expect(s.kesifler.sort()).toEqual(["k1", "k2"]);
    const r = isOku(k, "is1")!;
    expect(r.durum).toBe("yarida");
    expect(r.adimlar.seslendir).toBe("bitti");
    expect(r.adimlar.sik).toBe("bekliyor");
    expect(isOku(k, "is2")!.durum).toBe("bekliyor");
    expect(kesifOku(k, "k1")!.hata).toBe("yarıda kaldı");
    expect(kesifOku(k, "k1")!.durum).toBe("hata");
    expect(kesifOku(k, "k2")!.durum).toBe("hata");
    expect(kesifOku(k, "k3")!.durum).toBe("konu_bekliyor");
    expect(kesifOku(k, "k3")!.hata).toBeNull();
  });

  it("sirada işler de yarıda olur (suruyor adım bekliyor'a döner)", () => {
    isYaz(k, "sirada-is", kayit({ durum: "sirada", asama: "uretim", adimlar: adimlar({ seslendir: "bitti", sik: "suruyor" }) }));
    isYaz(k, "bekleyen", kayit({ durum: "bekliyor" }));
    const s = yaridaKalanlariIsaretle(k);
    expect(s.isler).toEqual(["sirada-is"]);
    const r = isOku(k, "sirada-is")!;
    expect(r.durum).toBe("yarida");
    expect(r.asama).toBe("uretim");
    expect(r.adimlar.seslendir).toBe("bitti");
    expect(r.adimlar.sik).toBe("bekliyor");
    expect(isOku(k, "bekleyen")!.durum).toBe("bekliyor");
  });

  it("kökler yokken boş döner", () => {
    expect(yaridaKalanlariIsaretle(k)).toEqual({ isler: [], kesifler: [], okunamayan: [] });
  });

  it("okunamayan kayıtları listeler, fırlatmaz; guncelleme damgalanır", () => {
    isYaz(k, "iyi", kayit({ durum: "calisiyor" }));
    fs.mkdirSync(path.join(k.isler, "bozuk"), { recursive: true });
    fs.writeFileSync(isJson("bozuk"), "{ bozuk");
    fs.mkdirSync(path.join(k.isler, "motor"), { recursive: true });
    fs.writeFileSync(isJson("motor"), JSON.stringify({ aday: "a", oyun: kayit().oyun, tur: "t" }));
    fs.mkdirSync(k.kesif, { recursive: true });
    fs.writeFileSync(path.join(k.kesif, "kb.json"), "{ bozuk");
    const s = yaridaKalanlariIsaretle(k, () => new Date("2027-01-01T00:00:00.000Z"));
    expect(s.isler).toEqual(["iyi"]);
    expect(isOku(k, "iyi")!.durum).toBe("yarida");
    expect(isOku(k, "iyi")!.guncelleme).toBe("2027-01-01T00:00:00.000Z");
    expect(s.okunamayan.map((o) => o.ad).sort()).toEqual(["bozuk", "kesif-kb", "motor"]);
  });
});

describe("keşif deposu ve taslak", () => {
  it("kesifYaz/kesifOku/kesifListele", () => {
    expect(kesifOku(k, "k1")).toBeNull();
    kesifYaz(k, "k1", kesif());
    kesifOlayEkle(k, "k1", { tur: "ajan", ileti: "x" });
    expect(kesifOku(k, "k1")).toEqual(kesif());
    expect(kesifListele(k)).toEqual(["k1"]);
  });

  it("taslak yaz/oku; yol kaçışı reddedilir", () => {
    expect(taslakOku(k, "is1", "metin.md")).toBeNull();
    taslakYaz(k, "is1", "metin.md", "merhaba");
    expect(taslakOku(k, "is1", "metin.md")).toBe("merhaba");
    expect(fs.existsSync(path.join(k.isler, "is1", "taslak", "metin.md"))).toBe(true);
    expect(() => taslakOku(k, "is1", "../is.json")).toThrow(GecersizGirdi);
    expect(() => taslakYaz(k, "is1", "a/b", "x")).toThrow(GecersizGirdi);
    // son bileşen sembolik bağ ya da düz dosya değilse okunmaz (ajanın bıraktığı bağ izlenmez)
    const taslak = path.join(k.isler, "is1", "taslak");
    fs.symlinkSync(path.join(k.isler, "is1", "is.json"), path.join(taslak, "bag.json"));
    fs.mkdirSync(path.join(taslak, "dizin.json"));
    expect(() => taslakOku(k, "is1", "bag.json")).toThrow(/düz dosya/);
    expect(() => taslakOku(k, "is1", "dizin.json")).toThrow(/düz dosya/);
    expect(taslakOku(k, "is1", "yok.json")).toBeNull();
  });

  // lstat'ın "düz dosya" dediği yolun açılışta FIFO çıkması (lstat ile okuma arasında değiştirilmiş taslak): okuyucu
  // yazıcı beklemeden vazgeçmelidir. Yazıcı çocuk süreç, gerileme olsa bile okumanın en çok birkaç sn takılmasını sağlar.
  it.skipIf(!MKFIFO_VAR)("lstat ile okuma arasında FIFO'ya çevrilen taslak okunmaz; okuma beklemez", () => {
    const taslak = path.join(k.isler, "is1", "taslak");
    fs.mkdirSync(taslak, { recursive: true });
    const gercek = path.join(taslak, "gercek.json");
    fs.writeFileSync(gercek, "{}");
    const fifo = path.join(taslak, "x.json");
    fifoYap(fifo);
    const yazici = fifoYazicisi(fifo, 3);
    try {
      const yalanci = { ...fs, lstatSync: ((p: fs.PathLike, ...a: unknown[]) => (String(p) === fifo ? fs.lstatSync(gercek) : (fs.lstatSync as (...x: unknown[]) => unknown)(p, ...a))) as typeof fs.lstatSync };
      const t0 = Date.now();
      expect(() => taslakOku(k, "is1", "x.json", yalanci)).toThrow(/düz dosya/);
      expect(Date.now() - t0).toBeLessThan(1500);
    } finally {
      yazici.kill("SIGKILL");
    }
  });
});

describe("olay sıra numarası önbelleği", () => {
  const log = () => path.join(k.isler, "is1", "olaylar.jsonl");
  const ekle = (f: typeof fs = fs) => olayEkle(k, "is1", { tur: "motor", ileti: "x" }, undefined, f);
  beforeEach(() => siraOnbelleginiTemizle());

  it("on_bin_olay_tek_okuma", () => {
    let okuma = 0;
    const sayan = {
      ...fs,
      readFileSync: ((...a: Parameters<typeof fs.readFileSync>) => {
        if (String(a[0]) === log()) okuma++;
        return fs.readFileSync(...a);
      }) as typeof fs.readFileSync,
    } as typeof fs;
    let son = 0;
    for (let i = 0; i < 10_000; i++) son = ekle(sayan).sira;
    expect(okuma).toBeLessThanOrEqual(1);
    expect(son).toBe(10_000);
    const hepsi = olaylariOku(k, "is1");
    expect(hepsi).toHaveLength(10_000);
    expect(hepsi.map((o) => o.sira)).toEqual(Array.from({ length: 10_000 }, (_, i) => i + 1));
  }, 60_000);

  it("disaridan_yazim_yeniden_okur", () => {
    for (let i = 0; i < 3; i++) ekle();
    fs.appendFileSync(log(), JSON.stringify({ sira: 50, zaman: new Date().toISOString(), tur: "motor", ileti: "dis" }) + "\n");
    expect(ekle().sira).toBe(51);
  });

  it("kesilmis_dosya_yeniden_okur", () => {
    for (let i = 0; i < 5; i++) ekle();
    const satirlar = fs.readFileSync(log(), "utf8").split("\n").slice(0, 2);
    fs.writeFileSync(log(), satirlar.join("\n") + "\n");
    expect(ekle().sira).toBe(3);
  });

  it("yarim_satir_onarimi_korunur", () => {
    for (let i = 0; i < 2; i++) ekle();
    fs.appendFileSync(log(), '{"sira":9,"zam');
    expect(ekle().sira).toBe(3);
    expect(fs.readFileSync(log(), "utf8").endsWith("\n")).toBe(true);
    expect(olaylariOku(k, "is1").map((o) => o.sira)).toEqual([1, 2, 3]);
    expect(ekle().sira).toBe(4);
  });

  it("silinip_yeniden_olusan_dosya", () => {
    for (let i = 0; i < 3; i++) ekle();
    fs.rmSync(log());
    expect(ekle().sira).toBe(1);
  });
});
