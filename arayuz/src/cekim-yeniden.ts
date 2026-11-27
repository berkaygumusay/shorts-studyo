import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { isListele, isYaz } from "./durum.js";
import { Reddedildi } from "./hatalar.js";
import { muzikDegisimPaketYolu } from "./muzik-degisim.js";
import { IsKaydiSemasi, type IsKaydi } from "./tipler.js";
import { CekimYenidenSonuc, VARYANT_DOSYASI, eskiVaryantCiktilariniSil } from "./varyantlar.js";
import { KONTROL_DOSYALARI, dosyalariYedekle, duzDosyaSha, geriYukle, jsonOku, jsonYaz, paketGeriAl, yanKosuDizininiDenetle } from "./yan-kosu.js";
import { gercekYol, isYolu, type Kokler } from "./yollar.js";

export const CEKIM_YENIDEN_DOSYASI = "cekim-yeniden.json";
const YEDEK_ONEKI = "cekim-yedek-";
const NIYET = "niyet.json";
const BITTI = "bitti.json";
const dosyalar = (ad: string) => ["cekimler.json", `cikti/${ad}.mp4`, "taslak/kurgu.json", ...KONTROL_DOSYALARI, VARYANT_DOSYASI, "is.json"];
const KAYIT_AZAMI = 1024 * 1024;
const Sha = z.string().regex(/^[a-f0-9]{64}$/u);
const Niyet = z.strictObject({
  sira: CekimYenidenSonuc.shape.sira,
  paket_eski: z.string(),
  paket_video_sha_eski: Sha,
  dosya_ozetleri: z.array(Sha.nullable()).length(dosyalar("").length),
});
type Niyet = z.infer<typeof Niyet>;

function isDizini(k: Kokler, ad: string): string {
  const dizin = isYolu(k, ad);
  if (gercekYol(dizin) !== path.join(gercekYol(k.isler), ad)) throw new Reddedildi("çekim yenileme iş dizini reddedildi");
  for (const yol of [dizin, path.join(dizin, "ara")]) yanKosuDizininiDenetle(yol);
  return dizin;
}

function yedekDizinleri(k: Kokler, ad: string): string[] {
  const ara = path.join(isDizini(k, ad), "ara");
  if (!fs.existsSync(ara)) return [];
  return fs.readdirSync(ara, { withFileTypes: true }).filter((g) => g.isDirectory() && g.name.startsWith(YEDEK_ONEKI))
    .map((g) => path.join(ara, g.name));
}

export function cekimYenidenBekliyor(k: Kokler, ad: string): boolean {
  return yedekDizinleri(k, ad).some((y) => fs.lstatSync(path.join(y, NIYET), { throwIfNoEntry: false }) !== undefined);
}

export function cekimYenidenSonucuYaz(k: Kokler, ad: string, sonuc: z.infer<typeof CekimYenidenSonuc>): void {
  const ara = path.join(isDizini(k, ad), "ara");
  fs.mkdirSync(ara, { recursive: true });
  jsonYaz(path.join(ara, CEKIM_YENIDEN_DOSYASI), sonuc);
}

export class CekimYenilemesi {
  readonly paketAra: string;

  private constructor(private readonly k: Kokler, private readonly ad: string, private readonly yedek: string, private readonly niyet: Niyet) {
    this.paketAra = path.join(gercekYol(k.inceleme), `.cekim-yeniden-${ad}-${path.basename(yedek)}`);
  }

  static baslat(k: Kokler, ad: string, kayit: IsKaydi, sira: number): CekimYenilemesi {
    const dizin = isDizini(k, ad);
    if (kayit.paket === null || kayit.cekimler_sha === null) throw new Reddedildi("çekim yenileme yedek girdileri eksik");
    const { paket } = muzikDegisimPaketYolu(k, ad, kayit.paket);
    const paketSha = duzDosyaSha(path.join(paket, `${ad}.mp4`));
    if (paketSha === null) throw new Reddedildi("çekim yenileme paket videosu yok");
    const ara = path.join(dizin, "ara");
    fs.mkdirSync(ara, { recursive: true });
    const yedek = fs.mkdtempSync(path.join(ara, YEDEK_ONEKI));
    try {
      const dosya_ozetleri = dosyalariYedekle(dizin, yedek, dosyalar(ad)).map(({ sha }) => sha);
      const kayitYedegi = IsKaydiSemasi.parse(jsonOku(path.join(yedek, String(dosya_ozetleri.length - 1)), KAYIT_AZAMI));
      if (dosya_ozetleri[0] !== kayit.cekimler_sha || dosya_ozetleri[1] == null || kayitYedegi.cekimler_sha !== kayit.cekimler_sha || kayitYedegi.paket !== kayit.paket) {
        throw new Reddedildi("çekim yenileme yedeği doğrulanamadı");
      }
      const niyet = { sira, paket_eski: kayit.paket, paket_video_sha_eski: paketSha, dosya_ozetleri };
      const islem = new CekimYenilemesi(k, ad, yedek, niyet);
      if (fs.lstatSync(islem.paketAra, { throwIfNoEntry: false })) throw new Reddedildi("çekim yenileme paket hazırlık dizini kullanımda");
      jsonYaz(path.join(yedek, NIYET), niyet);
      return islem;
    } catch (h) {
      fs.rmSync(yedek, { recursive: true, force: true });
      throw h;
    }
  }

  static toparla(k: Kokler, ad: string, yedek: string): void {
    const bitti = fs.lstatSync(path.join(yedek, BITTI), { throwIfNoEntry: false }) !== undefined;
    const ham = jsonOku(path.join(yedek, bitti ? BITTI : NIYET), 16 * 1024);
    if (ham === undefined) {
      // Önceki sürümün doğrulama özeti eksik yedeklerine dokunma.
      if (!fs.existsSync(path.join(yedek, "kayit.json"))) fs.rmSync(yedek, { recursive: true, force: true });
      return;
    }
    const niyet = Niyet.parse(ham);
    const islem = new CekimYenilemesi(k, ad, yedek, niyet);
    if (!bitti) {
      try {
        islem.geriAl();
      } catch (h) {
        cekimYenidenSonucuYaz(k, ad, { durum: "hata", sira: niyet.sira,
          hata: `geri yükleme başarısız: ${h instanceof Error ? h.message.slice(0, 200) : "çekim yenileme"}` });
        throw h;
      }
      cekimYenidenSonucuYaz(k, ad, { durum: "hata", sira: niyet.sira, hata: "sunucu kapandı; önceki çekim geri yüklendi" });
      islem.tamamla();
    }
    islem.temizle();
  }

  geriAl(): void {
    const dizin = isDizini(this.k, this.ad);
    for (const alt of ["cikti", "taslak", "kontrol"]) yanKosuDizininiDenetle(path.join(dizin, alt));
    const { niyet } = this;
    const { paket } = muzikDegisimPaketYolu(this.k, this.ad, niyet.paket_eski, false);
    const yedekler = dosyalar(this.ad).map((alt, i) => ({
      yol: path.join(dizin, alt), kopya: path.join(this.yedek, String(i)), sha: niyet.dosya_ozetleri[i]!,
    }));
    const kayit = yedekler.pop()!;
    for (const { kopya, sha } of [...yedekler, kayit]) {
      if (duzDosyaSha(kopya) !== sha) throw new Error("çekim yenileme yedeği bozuldu");
    }
    const eski = IsKaydiSemasi.parse(jsonOku(kayit.kopya, KAYIT_AZAMI));
    if (eski.cekimler_sha === null || eski.cekimler_sha !== yedekler[0]?.sha || yedekler[1]?.sha == null || eski.paket !== niyet.paket_eski) {
      throw new Error("iş kaydı yedeği doğrulanamadı");
    }
    let kurcalandi = false;
    try {
      kurcalandi = z.object({ kurcalandi: z.literal(true) }).safeParse(jsonOku(kayit.yol, KAYIT_AZAMI)).success;
    } catch (h) {
      if (!(h instanceof Reddedildi)) throw h;
    }
    paketGeriAl(this.ad, paket, this.paketAra, niyet.paket_video_sha_eski);
    for (const { yol, sha } of yedekler) {
      if (sha !== null) fs.mkdirSync(path.dirname(yol), { recursive: true });
    }
    const hatalar = geriYukle(dizin, yedekler);
    if (hatalar.length) throw new Error(hatalar.join(", "));
    if (kurcalandi && eski.kurcalandi !== true) {
      isYaz(this.k, this.ad, { ...eski, kurcalandi: true });
    } else if (geriYukle(dizin, [kayit]).length > 0) throw new Error("iş kaydı geri yüklenemedi");
  }

  tamamla(): void {
    fs.renameSync(path.join(this.yedek, NIYET), path.join(this.yedek, BITTI));
  }

  temizle(): void {
    try {
      eskiVaryantCiktilariniSil(this.k, this.ad, isDizini(this.k, this.ad));
      fs.rmSync(this.paketAra, { recursive: true, force: true });
      fs.rmSync(this.yedek, { recursive: true, force: true });
    } catch {
      console.warn("çekim yenileme geçici dizini temizlenemedi");
    }
  }
}

/** Örnek kilidi alındıktan ve önceki sürecin motoru durduktan sonra çalışır. */
export function cekimYenilemeleriniToparla(k: Kokler): void {
  for (const ad of isListele(k)) {
    try {
      for (const yedek of yedekDizinleri(k, ad)) CekimYenilemesi.toparla(k, ad, yedek);
    } catch {
      console.warn(`çekim yenileme toparlanamadı (${ad})`);
    }
  }
}
