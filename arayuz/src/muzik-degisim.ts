import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { isListele, isOku } from "./durum.js";
import { Reddedildi } from "./hatalar.js";
import { muzikBilgisiOku } from "./muzik.js";
import type { IsKaydi } from "./tipler.js";
import { KONTROL_DOSYALARI, dosyalariYedekle, duzDosyaSha, geriYukle, jsonOku, jsonYaz, yanKosuDizininiDenetle } from "./yan-kosu.js";
import { gercekYol, isYolu, type Kokler } from "./yollar.js";

const NIYET = "niyet.json";
const BITTI = "bitti.json";
const PAKET_ARA_ONEKI = ".muzik-degisim-";
const KAPANIS_HATASI = "sunucu kapandı; önceki müzik geri yüklendi";
const dosyalar = (ad: string) => ["ses/muzik.wav", "ses/muzik.json", "cekimler.json", `cikti/${ad}.mp4`, ...KONTROL_DOSYALARI, "is.json"];
const paketAraAdi = (ad: string, yedek: string) => `${PAKET_ARA_ONEKI}${ad}-${path.basename(yedek)}`;
const Sha = z.string().regex(/^[a-f0-9]{64}$/u);
const Niyet = z.strictObject({
  asama: z.enum(["yedeklendi", "muzik_secildi", "tablo_hazir", "ses_yenilendi", "kontrol_gecti",
    "paket_hazir", "eski_ayrildi", "yeni_yerinde", "kayit_yazildi"]),
  paket_eski: z.string(),
  paket_ara: z.string().regex(/^\.muzik-degisim-[a-zA-Z0-9-]+$/u),
  paket_yeni: z.string().nullable(),
  paket_video_sha_eski: Sha,
  cekimler_sha_eski: Sha,
  dosya_ozetleri: z.array(Sha.nullable()).length(dosyalar("").length),
});
type Niyet = z.infer<typeof Niyet>;

export const MuzikDegisimSonuc = z.strictObject({
  durum: z.enum(["bitti", "hata"]),
  hata: z.string().nullable(),
  muzik: z.object({ kimlik: z.string().nullable(), ad: z.string().nullable(), gecici: z.boolean() }).nullable(),
});

function isDizini(k: Kokler, ad: string): string {
  const dizin = isYolu(k, ad);
  if (gercekYol(dizin) !== path.join(gercekYol(k.isler), ad)) throw new Reddedildi("müzik değişimi iş dizini reddedildi");
  yanKosuDizininiDenetle(dizin);
  yanKosuDizininiDenetle(path.join(dizin, "ara"));
  return dizin;
}

export function muzikDegisimSonucu(k: Kokler, ad: string, hata: string | null): z.infer<typeof MuzikDegisimSonuc> {
  return { durum: hata === null ? "bitti" : "hata", hata, muzik: muzikBilgisiOku(k, ad) };
}

export function muzikDegisimSonucuYaz(k: Kokler, ad: string, sonuc: z.infer<typeof MuzikDegisimSonuc>): void {
  const ara = path.join(isDizini(k, ad), "ara");
  fs.mkdirSync(ara, { recursive: true });
  jsonYaz(path.join(ara, "muzik-degisim.json"), sonuc);
}

export function muzikDegisimPaketYolu(k: Kokler, ad: string, kayitliYol: string, varOlmali = true) {
  const paket = path.resolve(kayitliYol);
  const inceleme = gercekYol(k.inceleme);
  const adDizin = path.basename(paket);
  const tarih = /^\d{4}-\d{2}-\d{2}(?=-)/.exec(adDizin)?.[0];
  const paketAdi = tarih === undefined ? adDizin : adDizin.slice(tarih.length + 1);
  const bilgi = fs.lstatSync(paket, { throwIfNoEntry: false });
  if (paketAdi !== ad || path.dirname(gercekYol(paket)) !== inceleme ||
      (bilgi === undefined ? varOlmali : !bilgi.isDirectory())) throw new Reddedildi("işin paket dizini reddedildi");
  return { paket, inceleme, tarih };
}

function paketGeriAl(ad: string, paket: string, paketAra: string, eskiSha: string): void {
  yanKosuDizininiDenetle(paketAra);
  const eski = path.join(paketAra, "eski");
  yanKosuDizininiDenetle(eski);
  if (fs.existsSync(eski)) {
    if (duzDosyaSha(path.join(eski, `${ad}.mp4`)) !== eskiSha) throw new Error("eski paket videosu doğrulanamadı");
    if (fs.existsSync(paket)) fs.renameSync(paket, path.join(paketAra, "geri-alinan"));
    fs.renameSync(eski, paket);
  }
  if (duzDosyaSha(path.join(paket, `${ad}.mp4`)) !== eskiSha) throw new Error("geri yüklenen paket videosu doğrulanamadı");
}

export class MuzikDegisimi {
  private constructor(
    private readonly k: Kokler, private readonly ad: string, private readonly yedek: string,
    private niyet: Niyet, readonly paketAra: string,
  ) {}

  static baslat(k: Kokler, ad: string, kayit: IsKaydi): MuzikDegisimi {
    const dizin = isDizini(k, ad);
    const yedekKoku = path.join(dizin, "ara", "muzik-yedek");
    for (const alt of ["ses", "cikti", "kontrol"]) yanKosuDizininiDenetle(path.join(dizin, alt));
    yanKosuDizininiDenetle(yedekKoku);
    if (kayit.paket === null || kayit.cekimler_sha === null) throw new Reddedildi("müzik değişimi yedek girdileri eksik");
    const { paket, inceleme } = muzikDegisimPaketYolu(k, ad, kayit.paket);
    const paketSha = duzDosyaSha(path.join(paket, `${ad}.mp4`));
    if (paketSha === null) throw new Reddedildi("müzik değişimi paket videosu yok");
    fs.mkdirSync(yedekKoku, { recursive: true });
    const yedek = fs.mkdtempSync(path.join(yedekKoku, "islem-"));
    try {
      const paket_ara = paketAraAdi(ad, yedek);
      const paketAra = path.join(inceleme, paket_ara);
      if (fs.lstatSync(paketAra, { throwIfNoEntry: false })) throw new Reddedildi("müzik değişimi paket hazırlık dizini kullanımda");
      const niyet: Niyet = {
        asama: "yedeklendi", paket_eski: kayit.paket, paket_ara, paket_yeni: null,
        paket_video_sha_eski: paketSha, cekimler_sha_eski: kayit.cekimler_sha,
        dosya_ozetleri: dosyalariYedekle(dizin, yedek, dosyalar(ad)).map(({ sha }) => sha),
      };
      const islem = new MuzikDegisimi(k, ad, yedek, niyet, paketAra);
      islem.asamayiYaz("yedeklendi");
      return islem;
    } catch (h) {
      fs.rmSync(yedek, { recursive: true, force: true });
      throw h;
    }
  }

  static diskten(k: Kokler, ad: string, yedek: string, dosya: string): MuzikDegisimi {
    const niyet = Niyet.parse(jsonOku(path.join(yedek, dosya), 16 * 1024));
    if (path.basename(yedek).startsWith("islem-") && niyet.paket_ara !== paketAraAdi(ad, yedek)) {
      throw new Reddedildi("müzik değişimi paket hazırlık dizini reddedildi");
    }
    const paketAra = path.join(gercekYol(k.inceleme), niyet.paket_ara);
    return new MuzikDegisimi(k, ad, yedek, niyet, paketAra);
  }

  static eskiSurumden(k: Kokler, ad: string, kayit: IsKaydi, yedek: string, paketAra: string, paketSha: string): MuzikDegisimi {
    const yollar = dosyalar(ad);
    const ozetler = yollar.slice(0, -1).map((_, i) => duzDosyaSha(path.join(yedek, String(i))));
    const cekimlerSha = ozetler[2];
    // Eski geri yükleme kopyaları taşıyordu. Eksik müzik kopyası, canlı dosyayı silmek için kanıt değildir.
    if (ozetler[0] == null || ozetler[1] == null || cekimlerSha == null || ozetler[3] == null) {
      throw new Error("eski müzik, çekim tablosu ya da video yedeği eksik");
    }
    const kayitYedegi = path.join(yedek, String(yollar.length - 1));
    const eskiKayit = jsonOku(path.join(isDizini(k, ad), "is.json"), 1024 * 1024);
    jsonYaz(kayitYedegi, { ...z.record(z.string(), z.unknown()).parse(eskiKayit), cekimler_sha: cekimlerSha });
    const niyet = Niyet.parse({
      asama: "eski_ayrildi", paket_eski: kayit.paket, paket_ara: path.basename(paketAra), paket_yeni: null,
      paket_video_sha_eski: paketSha, cekimler_sha_eski: cekimlerSha,
      dosya_ozetleri: [...ozetler, duzDosyaSha(kayitYedegi)],
    });
    const islem = new MuzikDegisimi(k, ad, yedek, niyet, paketAra);
    islem.asamayiYaz(niyet.asama);
    return islem;
  }

  asamayiYaz(asama: Niyet["asama"], paket_yeni = this.niyet.paket_yeni): void {
    const niyet = { ...this.niyet, asama, paket_yeni };
    jsonYaz(path.join(this.yedek, NIYET), niyet);
    this.niyet = niyet;
  }

  geriAl(): void {
    const dizin = isDizini(this.k, this.ad);
    const { niyet } = this;
    const { paket } = muzikDegisimPaketYolu(this.k, this.ad, niyet.paket_eski, false);
    for (const alt of ["ses", "cikti", "kontrol"]) yanKosuDizininiDenetle(path.join(dizin, alt));
    const yedekler = dosyalar(this.ad).map((alt, i) => ({
      yol: path.join(dizin, alt), kopya: path.join(this.yedek, String(i)), sha: niyet.dosya_ozetleri[i]!,
    }));
    const kayitYedegi = yedekler.pop()!;
    if (yedekler[2]?.sha !== niyet.cekimler_sha_eski || kayitYedegi.sha === null) throw new Error("iş kaydı yedeği eksik");
    paketGeriAl(this.ad, paket, this.paketAra, niyet.paket_video_sha_eski);
    const hatalar = geriYukle(dizin, yedekler);
    if (hatalar.length === 0) hatalar.push(...geriYukle(dizin, [kayitYedegi]));
    if (hatalar.length) throw new Error(hatalar.join(", "));
  }

  /** Paket, kayıt ve sonuç yazıldı. Tek atomik adım geri alma ile artık temizliği arasındaki sınırdır. */
  tamamla(): void {
    fs.renameSync(path.join(this.yedek, NIYET), path.join(this.yedek, BITTI));
  }

  temizle(): void {
    try {
      fs.rmSync(this.paketAra, { recursive: true, force: true });
      for (const ad of [NIYET, BITTI]) fs.rmSync(path.join(this.yedek, ad), { force: true });
      fs.rmSync(this.yedek, { recursive: true, force: true });
      const yedekKoku = path.dirname(this.yedek);
      if (fs.readdirSync(yedekKoku).length === 0) fs.rmdirSync(yedekKoku);
    } catch {
      console.warn("müzik değişimi geçici dizini temizlenemedi");
    }
  }
}

function yedekDizinleri(k: Kokler, ad: string): string[] {
  const kok = path.join(isDizini(k, ad), "ara", "muzik-yedek");
  yanKosuDizininiDenetle(kok);
  if (!fs.existsSync(kok)) return [];
  return fs.readdirSync(kok, { withFileTypes: true }).filter((g) => g.isDirectory()).map((g) => path.join(kok, g.name));
}

export function muzikDegisimiBekliyor(k: Kokler, ad: string): boolean {
  return yedekDizinleri(k, ad).some((yedek) => fs.lstatSync(path.join(yedek, NIYET), { throwIfNoEntry: false }) !== undefined);
}

/** Tek örnek kilidi alındıktan ve öksüz süreçler durduktan sonra, başka bir iş başlamadan çalışır. */
export function muzikDegisimleriniToparla(k: Kokler): void {
  const inceleme = gercekYol(k.inceleme);
  const paketAralari = fs.existsSync(inceleme)
    ? fs.readdirSync(inceleme, { withFileTypes: true }).filter((g) => g.isDirectory() && g.name.startsWith(PAKET_ARA_ONEKI)).map((g) => path.join(inceleme, g.name))
    : [];
  for (const ad of isListele(k)) {
    try {
      const yedekler = yedekDizinleri(k, ad);
      const islemli = yedekler.filter((y) => [NIYET, BITTI].some((d) => fs.lstatSync(path.join(y, d), { throwIfNoEntry: false })));
      for (const yedek of islemli) {
        const bitmis = fs.existsSync(path.join(yedek, BITTI));
        const islem = MuzikDegisimi.diskten(k, ad, yedek, bitmis ? BITTI : NIYET);
        if (!bitmis) yaridaKalaniGeriAl(k, ad, islem);
        islem.temizle();
      }
      if (islemli.length > 0) continue;
      for (const yedek of yedekler.filter((y) => path.basename(y).startsWith("islem-"))) {
        // İlk niyet yazılmadan önce hiçbir iş ya da paket dosyasına dokunulmaz.
        fs.rmSync(yedek, { recursive: true, force: true });
      }
      const eskiler = paketAralari.filter((ara) => {
        const eski = path.join(ara, "eski");
        return fs.lstatSync(eski, { throwIfNoEntry: false })?.isDirectory() &&
          fs.lstatSync(path.join(eski, `${ad}.mp4`), { throwIfNoEntry: false })?.isFile();
      });
      if (eskiler.length === 0) continue;
      const kayit = isOku(k, ad);
      if (!kayit?.paket || eskiler.length !== 1) throw new Error("işin eski paketi tekil olarak bulunamadı");
      const paketAra = eskiler[0]!;
      const paketSha = duzDosyaSha(path.join(paketAra, "eski", `${ad}.mp4`))!;
      const { paket } = muzikDegisimPaketYolu(k, ad, kayit.paket, false);
      const eskiYedekler = yedekler.filter((y) => path.basename(y).startsWith("kosu-"));
      if (eskiYedekler.length !== 1) {
        paketGeriAl(ad, paket, paketAra, paketSha);
        throw new Error("eski paket geri yüklendi; işe ait yedek tekil olarak bulunamadı");
      }
      const islem = MuzikDegisimi.eskiSurumden(k, ad, kayit, eskiYedekler[0]!, paketAra, paketSha);
      yaridaKalaniGeriAl(k, ad, islem);
      islem.temizle();
    } catch (h) {
      const hata = `geri yükleme başarısız: ${h instanceof Error ? h.message.slice(0, 200) : "müzik değişimi"}`;
      try {
        muzikDegisimSonucuYaz(k, ad, muzikDegisimSonucu(k, ad, hata));
      } catch {
        console.warn(`müzik değişimi durumu diske yazılamadı (${ad})`);
      }
      console.warn(`müzik değişimi toparlanamadı (${ad})`);
    }
  }
}

function yaridaKalaniGeriAl(k: Kokler, ad: string, islem: MuzikDegisimi): void {
  islem.geriAl();
  muzikDegisimSonucuYaz(k, ad, muzikDegisimSonucu(k, ad, KAPANIS_HATASI));
}
