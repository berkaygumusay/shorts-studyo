import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import type { Ajan } from "../ajan.js";
import { KILIT_ILETISI, type Butunluk } from "../butunluk.js";
import { Bulunamadi, Cakisma, GecersizGirdi, Kilitli } from "../hatalar.js";
import { ekJsonOku } from "../is-ekleri.js";
import type { OlayYayini, Sira } from "../sira.js";
import { adGecerli, gercekYol } from "../yollar.js";
import { acikSinif, bolumOku, bolumlerKoku, slug, type AnimasyonKanali } from "./bolumler.js";
import { animasyonAraci, type AracOrtami } from "./araclar.js";
import { BolumUretimi } from "./bolum-uretimi.js";
import { bagimsizKaynakSayisi } from "./kaynaklar.js";
import { PaBolumUretimi } from "./pa-bolum-uretimi.js";
import { ONER_HATASI_AZAMI, OnerCiktisi, OnerKaydi, SeriKaydi, SeriPlani, SeriSorulari, type SeriGirdisi } from "./semalar.js";

type Oner = z.infer<typeof OnerKaydi>;
type Seri = z.infer<typeof SeriKaydi>;

export class BolumAcmaHatasi extends Error {
  constructor(ileti: string) {
    super(ileti);
    this.name = "BolumAcmaHatasi";
  }
}

type Bagimliliklar = AracOrtami & {
  ajan: Ajan;
  butunluk: Pick<Butunluk, "korumali" | "kilitli">;
  sira: Sira;
  yayin: OlayYayini;
  kanallarKoku: string;
};

function atomikYaz(yol: string, kayit: Oner | Seri): void {
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  const gecici = `${yol}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(gecici, JSON.stringify(kayit) + "\n", { flag: "wx" });
    fs.renameSync(gecici, yol);
  } finally {
    fs.rmSync(gecici, { force: true });
  }
}

function kesinTarih(oneri: Oner["oneriler"][number]): boolean {
  return oneri.tarih_kesin && oneri.tarih !== null && bagimsizKaynakSayisi(oneri.kaynaklar.map(({ url }) => url)) >= 2;
}

function onerYaniti(kayit: Oner) {
  return {
    sinif: kayit.sinif, durum: kayit.durum, oneriler: kayit.oneriler,
    ...(kayit.baslatildi_ms !== undefined ? { baslatildi_ms: kayit.baslatildi_ms } : {}),
    ...(kayit.hata !== undefined ? { hata: kayit.hata } : {}),
  };
}

function yaridaMi(kayit: Oner | Seri | null): boolean {
  return kayit?.durum === "calisiyor" || kayit?.durum === "sirada";
}

function onerHatasi(kayit: Oner, ileti: string): void {
  kayit.durum = "hata";
  kayit.oneriler = [];
  kayit.hata = ileti.replace(/[\s\p{Cc}\p{Cf}]+/gu, " ").trim().slice(0, ONER_HATASI_AZAMI) || "öneri tamamlanamadı";
}

// Python bölüm kimliğine tam seri kimliği, sıra ve karakter sığmalı.
const BOLUM_KIMLIGI_AZAMI = 61;
const SERI_KIMLIGI_AZAMI = 40;

const seriYolu = (kok: string, seri: string): string => path.join(kok, `.seri-${seri}.json`);

export class AnimasyonAkisi {
  // Çalışma sırasında güncel durum bellekte, tamamlanan kayıt disktedir.
  private readonly oneriler = new Map<string, Oner>();
  private readonly seriler = new Map<string, Seri>();
  private readonly islenenOnaylar = new Set<string>();
  readonly bolum: BolumUretimi;
  readonly pa: PaBolumUretimi;

  constructor(private readonly b: Bagimliliklar) {
    this.bolum = new BolumUretimi(b);
    this.pa = new PaBolumUretimi(b);
  }

  private kok(kanal: AnimasyonKanali): string {
    return bolumlerKoku(this.b.kanallarKoku, kanal);
  }

  private onerKaydi(kanal: AnimasyonKanali): Oner | null {
    const bellek = this.oneriler.get(kanal.kimlik);
    if (bellek !== undefined) return bellek;
    const kayit = OnerKaydi.safeParse(ekJsonOku(path.join(this.kok(kanal), ".oner.json"), 1024 * 1024)).data;
    if (kayit !== undefined && yaridaMi(kayit)) onerHatasi(kayit, "öneri yarıda kaldı");
    return kayit ?? null;
  }

  onerDurumu(kanal: AnimasyonKanali) {
    const kayit = this.onerKaydi(kanal);
    if (kayit === null) return { durum: "bos", oneriler: [] };
    acikSinif(kanal, kayit.sinif);
    return onerYaniti(kayit);
  }

  oner(kanal: AnimasyonKanali, sinifKimligi: string) {
    const sinif = acikSinif(kanal, sinifKimligi);
    const kok = this.kok(kanal);
    const mevcut = this.onerKaydi(kanal);
    if (mevcut !== null && yaridaMi(mevcut)) {
      // Aynı sınıf için süren öneri: yeni ajan başlatılmaz, süren kaydın durumu döner (istemci beklemeyi bırakıp
      // yeniden basmış olabilir). Başka sınıf sürerken çakışma kalır.
      if (mevcut.sinif === sinifKimligi) return onerYaniti(mevcut);
      throw new Cakisma(`öneri zaten sırada veya çalışıyor: ${mevcut.sinif} sınıfı`, "oner_suruyor");
    }
    const kayit: Oner = { sinif: sinifKimligi, durum: "sirada", oneriler: [], baslatildi_ms: Date.now() };
    this.oneriler.set(kanal.kimlik, kayit);
    this.ajaniSirayaAl(kanal, "bid_oner", kayit, path.join(kok, ".oner.json"), async (sinyal) => {
      const cikti = await this.ajan("bid_oner", {
        sinif, dil: kanal.dil, bugun: new Date().toISOString().slice(0, 10),
      }, OnerCiktisi, sinyal);
      kayit.oneriler = cikti.oneriler.map((oneri) => ({ ...oneri, tarih_kesin: kesinTarih(oneri) }));
      kayit.durum = "hazir";
    });
    return onerYaniti(kayit);
  }

  private seriOku(kok: string, kimlik: string): Seri | null {
    const kayit = SeriKaydi.safeParse(ekJsonOku(seriYolu(kok, kimlik), 1024 * 1024)).data;
    if (kayit?.seri !== kimlik) return null;
    if (yaridaMi(kayit)) kayit.durum = "hata";
    return kayit;
  }

  private sonSeri(kanal: AnimasyonKanali): Seri | null {
    const bellek = this.seriler.get(kanal.kimlik);
    if (bellek !== undefined) return bellek;
    const kok = this.kok(kanal);
    if (!fs.existsSync(kok)) return null;
    let son: Seri | null = null;
    for (const dosya of fs.readdirSync(kok)) {
      const kimlik = /^\.seri-(.+)\.json$/.exec(dosya)?.[1];
      if (kimlik === undefined || !adGecerli(kimlik)) continue;
      const kayit = this.seriOku(kok, kimlik);
      if (kayit !== null && (son === null || kayit.baslatildi_ms > son.baslatildi_ms)) son = kayit;
    }
    return son;
  }

  seriDurumu(kanal: AnimasyonKanali) {
    const kayit = this.sonSeri(kanal);
    if (kayit === null) return { durum: "bos", sorular: [], plan: null };
    acikSinif(kanal, kayit.sinif);
    return { seri: kayit.seri, durum: kayit.durum, sorular: kayit.sorular, plan: kayit.plan };
  }

  seriPlanla(kanal: AnimasyonKanali, girdi: z.infer<typeof SeriGirdisi>) {
    const sinif = acikSinif(kanal, girdi.sinif);
    const kok = this.kok(kanal);
    const onceki = this.sonSeri(kanal);
    if (yaridaMi(onceki)) throw new Cakisma("seri zaten sırada veya çalışıyor");
    const soruSor = Object.keys(girdi.kapsam).length === 0;
    const devam = !soruSor && onceki?.durum === "soru_bekliyor" && onceki.sinif === girdi.sinif && onceki.etkinlik === girdi.etkinlik;
    const kayit: Seri = {
      ...girdi,
      seri: devam ? onceki.seri : this.seriKimligi(kok, girdi.etkinlik, onceki?.seri),
      durum: "sirada", sorular: [], plan: null, bolumler: [],
      baslatildi_ms: Math.max(Date.now(), (onceki?.baslatildi_ms ?? 0) + 1),
    };
    this.seriler.set(kanal.kimlik, kayit);
    this.ajaniSirayaAl(kanal, "bid_seri", kayit, seriYolu(kok, kayit.seri), async (sinyal) => {
      const oneriler = this.onerKaydi(kanal);
      const veri = { ...girdi, sinif, dil: kanal.dil, sorular: devam ? onceki.sorular : [],
        oneriler: oneriler?.sinif === girdi.sinif && oneriler.durum === "hazir"
          ? oneriler.oneriler.filter((oneri) => oneri.etkinlik === girdi.etkinlik) : [] };
      if (soruSor) {
        const cikti = await this.ajan("bid_seri", { ...veri, adim: "sorular" }, SeriSorulari, sinyal);
        kayit.sorular = cikti.sorular;
        kayit.durum = "soru_bekliyor";
      } else {
        kayit.plan = await this.ajan("bid_seri", { ...veri, adim: "plan" }, SeriPlani, sinyal);
        kayit.durum = "hazir";
      }
    });
    return { seri: kayit.seri, durum: kayit.durum, sorular: kayit.sorular, plan: kayit.plan };
  }

  private seriKimligi(kok: string, etkinlik: string, bellekteki: string | undefined): string {
    const taban = slug(etkinlik, "seri");
    for (let sayi = 1; ; sayi++) {
      const ek = sayi === 1 ? "" : `-${sayi}`;
      const kimlik = taban.slice(0, SERI_KIMLIGI_AZAMI - ek.length).replace(/-+$/, "") + ek;
      if (kimlik !== bellekteki && fs.lstatSync(seriYolu(kok, kimlik), { throwIfNoEntry: false }) === undefined) return kimlik;
    }
  }

  private ajaniSirayaAl(
    kanal: AnimasyonKanali, asama: "bid_oner" | "bid_seri", kayit: Oner | Seri, yol: string,
    is: (sinyal: AbortSignal) => Promise<void>,
  ): void {
    void this.b.sira.ekle(`${asama}:${kanal.kimlik}`, async (sinyal) => {
      this.kilitDenetle(sinyal);
      try {
        this.kok(kanal);
        kayit.durum = "calisiyor";
        atomikYaz(yol, kayit);
        await is(sinyal);
        this.kok(kanal);
        atomikYaz(yol, kayit);
      } catch (hata) {
        if ("oneriler" in kayit) {
          onerHatasi(kayit, hata instanceof Error ? hata.message : "");
          if (!this.b.butunluk.kilitli) {
            try {
              this.kok(kanal);
              atomikYaz(yol, kayit);
            } catch {
              // Kayıt yazılamadığında neden durum yanıtında kalır.
            }
          }
          return;
        }
        kayit.durum = "hata";
        kayit.sorular = [];
        kayit.plan = null;
        throw hata;
      }
    }).catch((hata: unknown) => {
      if ("oneriler" in kayit) onerHatasi(kayit, hata instanceof Error ? hata.message : "");
      else kayit.durum = "hata";
    });
  }

  private async ajan<T>(asama: "bid_oner" | "bid_seri", girdi: unknown, sema: z.ZodType<T>, sinyal: AbortSignal): Promise<T> {
    const { cikti } = await this.b.butunluk.korumali([], () => this.b.ajan.calistir({
      asama, girdi, sema, calismaDizini: this.b.depo, okunur: [], oturum: null, sinyal, olay: () => {},
    }));
    this.kilitDenetle(sinyal);
    return cikti;
  }

  private kilitDenetle(sinyal: AbortSignal): void {
    if (this.b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    sinyal.throwIfAborted();
  }

  async seriOnayla(kanal: AnimasyonKanali, seri: string, cikarilan: number[]) {
    const kok = this.kok(kanal);
    const anahtar = `${kanal.kimlik}:${seri}`;
    const bellek = this.seriler.get(kanal.kimlik);
    const kayit = bellek?.seri === seri ? bellek : this.seriOku(kok, seri);
    if (kayit === null) throw new Bulunamadi("seri bulunamadı");
    acikSinif(kanal, kayit.sinif);
    const plan = kayit.plan;
    if (plan === null || (kayit.durum !== "hazir" && kayit.durum !== "onaylandi")) throw new Cakisma("seri planı hazır değil");
    if (cikarilan.some((sira) => !plan.bolumler.some((bolum) => bolum.sira === sira))) throw new GecersizGirdi("çıkarılan bölüm sırası planda yok");
    if (this.islenenOnaylar.has(anahtar)) throw new Cakisma("seri onayı işleniyor");
    this.islenenOnaylar.add(anahtar);
    try {
      return await this.b.sira.ekle(`bid_onay:${anahtar}`, async (sinyal) => {
        this.kilitDenetle(sinyal);
        const secilen = plan.bolumler.filter(({ sira }) => !cikarilan.includes(sira)).sort((a, b) => a.sira - b.sira);
        if (kayit.bolumler.some(({ sira }) => cikarilan.includes(sira))) throw new Cakisma("açılmış bölüm plandan çıkarılamaz");
        if (kayit.durum === "onaylandi" && secilen.length !== kayit.bolumler.length) throw new Cakisma("seri zaten onaylandı");
        const kalan = secilen.filter(({ sira }) => !kayit.bolumler.some((bolum) => bolum.sira === sira));
        this.kok(kanal);
        const hedefler = kalan.map(({ sira, karakter }) => {
          const onek = `${seri}-${sira}-`;
          const karakterSlug = slug(karakter, "karakter").slice(0, BOLUM_KIMLIGI_AZAMI - onek.length).replace(/-+$/, "");
          const bolum = onek + karakterSlug;
          const varOlan = fs.lstatSync(path.join(kok, bolum), { throwIfNoEntry: false }) !== undefined;
          if (varOlan && !this.bolumEslesiyor(kanal, bolum, kayit.sinif)) throw new Cakisma(`bölüm zaten var: ${bolum}`);
          return { sira, bolum, varOlan };
        });
        for (const { sira, bolum, varOlan } of hedefler) {
          this.kilitDenetle(sinyal);
          if (!varOlan) await this.bolumAc(kanal, bolum, kayit.sinif, sinyal);
          if (!this.bolumEslesiyor(kanal, bolum, kayit.sinif)) {
            if (varOlan) throw new Cakisma(`bölüm zaten var: ${bolum}`);
            throw new BolumAcmaHatasi("yeni_bolum.py geçerli bir bölüm kaydı bırakmadı");
          }
          kayit.bolumler.push({ sira, bolum });
          atomikYaz(seriYolu(kok, seri), kayit);
        }
        kayit.durum = "onaylandi";
        atomikYaz(seriYolu(kok, seri), kayit);
        for (const { sira, karakter } of secilen) {
          const bolum = kayit.bolumler.find((oge) => oge.sira === sira)?.bolum;
          if (bolum !== undefined) this.bolum.baslat(kanal, bolum, { seri, karakter, etkinlik: kayit.etkinlik, kapsam: kayit.kapsam });
        }
        return { seri, bolumler: kayit.bolumler.map(({ bolum }) => bolum) };
      });
    } finally {
      this.islenenOnaylar.delete(anahtar);
    }
  }

  private bolumEslesiyor(kanal: AnimasyonKanali, bolum: string, sinif: string): boolean {
    try {
      return bolumOku(kanal, this.kok(kanal), bolum, "bid").sinif === sinif;
    } catch {
      return false;
    }
  }

  private async bolumAc(kanal: AnimasyonKanali, bolum: string, sinif: string, sinyal: AbortSignal): Promise<void> {
    if (this.b.kanallarKoku !== path.join(gercekYol(this.b.depo), "kanallar")) {
      throw new BolumAcmaHatasi("yeni_bolum.py depo içindeki kanallar dizinini gerektirir");
    }
    let kod: number;
    try {
      ({ kod } = await animasyonAraci(this.b, "yeni_bolum.py", [kanal.kimlik, bolum, "--sinif", sinif], sinyal));
    } catch (hata) {
      throw new BolumAcmaHatasi(hata instanceof Error ? hata.message : "yeni_bolum.py çalıştırılamadı");
    }
    if (kod === 1) throw new Cakisma(`yeni_bolum.py çıkış ${kod}: bölüm zaten var, sınıf kapalı veya bölüm verisi geçersiz`);
    if (kod === 2) throw new BolumAcmaHatasi(`yeni_bolum.py çıkış ${kod}: kullanım, kanal tanımı veya bağımlılık hatası`);
    if (kod !== 0) throw new BolumAcmaHatasi(`yeni_bolum.py çıkış ${kod}: bölüm açılamadı`);
  }
}
