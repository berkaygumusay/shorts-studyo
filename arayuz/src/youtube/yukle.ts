import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { BolumUretimi } from "../animasyon/bolum-uretimi.js";
import { duzBolumMedyasi } from "../animasyon/medya.js";
import { depoKorunanlari, kokKorunanlari } from "../butunluk.js";
import { guvenliIsDizini } from "../cekimler-oku.js";
import { kontrolDosyasiOku } from "../kontrol-raporu.js";
import { Bulunamadi, Cakisma, GecersizGirdi } from "../hatalar.js";
import { duzOkuSinirli, ekJsonOku } from "../is-ekleri.js";
import type { Kanal } from "../kanallar.js";
import type { SirDeposu } from "../sir-araci.js";
import { paketMedyaYolu } from "../medya.js";
import { kimlikCoz, seciliAciklama, yayinPaketiOku } from "../paketler.js";
import { isKanali, NUMARASIZ_OLAY, type OlayYayini, type Sira } from "../sira.js";
import type { IsKaydi } from "../tipler.js";
import { gercekYol, icinde, type Kokler } from "../yollar.js";
import { yayinKunyesiOlustur } from "../yayin-kunye.js";
import { KayitliHashtagler, yayinSecimiOku, type YayinSecimKaydi } from "../yayin-verisi.js";
import { hedefYuklemesi, yuklemeleriOku, type Yukleme } from "../yukleme.js";
import { Google, KanalKimligi, YoutubeApi, type VideoAyari, type YoutubeKanal } from "./api.js";
import { YoutubeHatasi, youtubeHatasi, type YoutubeHataGovdesi } from "./hata.js";
import { YoutubeKota } from "./kota.js";
import { YoutubeOAuth } from "./oauth.js";

export const IstemciGirdisi = z.strictObject({ istemci_json: z.string() });
export const BaglaGirdisi = z.strictObject({});
export const KaldirGirdisi = z.strictObject({ onay: z.string() });
export const YukleGirdisi = z.strictObject({ onay: z.string(), kanal_kimligi: KanalKimligi.optional(), yeniden: z.boolean().optional() });

const YoutubeAyari = z.object({
  kota: z.object({ gunluk: z.number().int().positive(), yukleme_maliyeti: z.number().int().positive() }),
});
type YuklemeAyari = z.infer<typeof YoutubeAyari> & VideoAyari;
const Secim = z.object({
  baslik: z.string().min(1).max(100),
  aciklama: z.string().max(5000),
  hashtag: KayitliHashtagler,
  kapak: z.number().int().min(1).max(6).nullish(),
});
const PaketSecimi = z.object({ secim: Secim });
const KAPAK_MALIYETI = 50;
const KAPAK_AZAMI = 50 * 1024 * 1024;

type VideoBilgisi = {
  dosya: string; kimlikBilgisi: { dev: number; ino: number }; baslik: string; aciklama: string; etiketler: string[];
  kapakYolu: (() => string) | null;
};
type YuklemeHedefi = { anahtar: string; paket: string | null; olusturma: string; tur: "iş" | "bölüm" };
type BolumHedefi = ReturnType<BolumUretimi["yuklemeHedefi"]>;
type YuklemeDurumu = {
  durum: "yok" | "sirada" | "yukleniyor" | "isleniyor" | "bitti" | "hata";
  yuzde: number | null;
  hata: YoutubeHataGovdesi | null;
  yukleme: Yukleme | null;
};
type YoutubeBagimliliklari = {
  k: Kokler;
  sira: Sira;
  yayin: OlayYayini;
  yuklemeYolu: () => string | null;
  env: NodeJS.ProcessEnv;
  saat?: () => Date;
  baglamaMs?: number;
  sirAraci?: SirDeposu;
};

export class YoutubeYukleme {
  readonly oauth: YoutubeOAuth;
  private readonly api: YoutubeApi;
  private readonly kota: YoutubeKota;
  private readonly omur = new AbortController();
  private readonly durumlar = new Map<string, { paket: string; olusturma: string; durum: YuklemeDurumu }>();
  private readonly aktif = new Map<string, Promise<void>>();
  private readonly hazirlanan = new Set<string>();
  private readonly saat: () => Date;

  constructor(private readonly o: YoutubeBagimliliklari) {
    const google = new Google(o.env);
    this.api = new YoutubeApi(google);
    this.oauth = new YoutubeOAuth(o.env, google, this.api, o.baglamaMs, o.sirAraci);
    this.saat = o.saat ?? (() => new Date());
    this.kota = new YoutubeKota(o.k.isler, o.sira, this.saat);
  }

  async durum() {
    const { kota } = this.ayarOku();
    return {
      ...await this.oauth.bagliHesaplar(),
      kota: { ...kota, bugun_harcanan_tahmini: this.kota.bugun() },
    };
  }

  yuklemeDurumu(ad: string, kayit: IsKaydi): YuklemeDurumu {
    return this.hedefDurumu(isHedefi(ad, kayit));
  }

  bolumDurumu(bolum: BolumHedefi): YuklemeDurumu {
    return this.hedefDurumu(bolumHedefi(bolum));
  }

  baslat(ad: string, kayit: IsKaydi, girdi: z.infer<typeof YukleGirdisi>, seciliKanal: Kanal, bekleyenSecim?: YayinSecimKaydi): Promise<YuklemeDurumu> {
    return this.hedefBaslat(isHedefi(ad, kayit), girdi, seciliKanal, () => videoBilgisi(this.o.k, ad, kayit, bekleyenSecim));
  }

  bolumBaslat(bolum: BolumHedefi, girdi: z.infer<typeof YukleGirdisi>, seciliKanal: Kanal): Promise<YuklemeDurumu> {
    return this.hedefBaslat(bolumHedefi(bolum), girdi, seciliKanal, () => bolumVideoBilgisi(bolum));
  }

  private hedefDurumu(hedef: YuklemeHedefi): YuklemeDurumu {
    const durum = this.bellektenOku(hedef);
    if (durum?.hata?.kod === "kayit_yazilamadi") return { ...durum };
    const yukleme = this.kayitliYukleme(hedef) ?? durum?.yukleme ?? null;
    if (durum !== undefined) return { ...durum, yukleme };
    return { durum: yukleme === null ? "yok" : "bitti", yuzde: yukleme === null ? null : 100, hata: null, yukleme };
  }

  private async hedefBaslat(
    hedef: YuklemeHedefi, girdi: z.infer<typeof YukleGirdisi>, seciliKanal: Kanal, videoOku: () => VideoBilgisi,
  ): Promise<YuklemeDurumu> {
    const { anahtar, tur } = hedef;
    if (this.aktif.has(anahtar) || this.hazirlanan.has(anahtar)) throw new Cakisma(`bu ${tur === "iş" ? "işin" : "bölümün"} YouTube yüklemesi sürüyor`, "kullanimda");
    this.hazirlanan.add(anahtar);
    try {
      return await this.yuklemeyiHazirla(hedef, girdi, seciliKanal, videoOku);
    } finally {
      this.hazirlanan.delete(anahtar);
    }
  }

  private async yuklemeyiHazirla(
    hedef: YuklemeHedefi, girdi: z.infer<typeof YukleGirdisi>, seciliKanal: Kanal, videoOku: () => VideoBilgisi,
  ): Promise<YuklemeDurumu> {
    const { anahtar, paket, olusturma, tur } = hedef;
    if (this.omur.signal.aborted) throw new YoutubeHatasi("ag_hatasi");
    const video = videoOku();
    if (paket === null) throw new Cakisma("yükleme paketi gerekli", "is_bitmedi");
    const onceki = this.kayitliYukleme(hedef) ?? this.bellektenOku(hedef)?.yukleme ?? null;
    if (girdi.yeniden !== true && (onceki !== null || this.kota.yuklemeVar(paket, olusturma))) {
      throw new Cakisma(`${tur} daha önce YouTube'a yüklendi`, "zaten_yuklendi");
    }
    const { istemci_var, kanallar } = await this.oauth.bagliHesaplar();
    if (!istemci_var) throw new YoutubeHatasi("istemci_yok");
    const { youtube_kanal_kimligi, kategori, cocuklara_ozel } = seciliKanal.yayin;
    if (youtube_kanal_kimligi !== null && girdi.kanal_kimligi !== undefined && girdi.kanal_kimligi !== youtube_kanal_kimligi) {
      throw new GecersizGirdi("YouTube hesabı seçili kanalın eşlemesiyle uyuşmuyor");
    }
    const kimlik = youtube_kanal_kimligi ?? girdi.kanal_kimligi;
    if (kimlik === undefined && kanallar.length > 1) throw new GecersizGirdi("yükleme için bir YouTube kanalı seçin");
    const kanal = kimlik === undefined ? kanallar[0] : kanallar.find((k) => k.kanal_kimligi === kimlik);
    if (kanal === undefined) throw new YoutubeHatasi("yetki_gerekli");
    if (!/^\d+$/.test(kategori)) throw new GecersizGirdi("kanalın YouTube kategorisi eksik ya da geçersiz");
    const ayar = { ...this.ayarOku(), kategori, cocuklara_ozel, dil: seciliKanal.dil };
    if (this.kota.bugun() + ayar.kota.yukleme_maliyeti > ayar.kota.gunluk) throw new YoutubeHatasi("kota_doldu");
    const yol = kayitYolunuDogrula(this.o.k, this.o.yuklemeYolu());
    const istek = await this.oauth.yetkiliIstek(kanal.kanal_kimligi, this.omur.signal);
    if (this.omur.signal.aborted) throw new YoutubeHatasi("ag_hatasi");
    const durum: YuklemeDurumu = { durum: "sirada", yuzde: null, hata: null, yukleme: onceki };
    this.durumlar.set(anahtar, { paket, olusturma, durum });
    const yukleme = this.yukle(anahtar, paket, video, durum, ayar, kanal, yol, istek).finally(() => this.aktif.delete(anahtar));
    this.aktif.set(anahtar, yukleme);
    return { ...durum };
  }

  async kapat(): Promise<void> {
    this.omur.abort();
    this.oauth.kapat();
    await Promise.allSettled(this.aktif.values());
  }

  private bellektenOku({ anahtar, paket, olusturma }: YuklemeHedefi): YuklemeDurumu | undefined {
    const onceki = this.durumlar.get(anahtar);
    return onceki?.paket === paket && onceki.olusturma === olusturma ? onceki.durum : undefined;
  }

  private kayitliYukleme({ paket, olusturma }: YuklemeHedefi): Yukleme | null {
    return hedefYuklemesi(yuklemeleriOku(this.o.yuklemeYolu()), paket, olusturma);
  }

  private ayarOku() {
    const ham = ekJsonOku(path.join(this.o.k.depo, "ayar.json"), 1024 * 1024) as { youtube?: unknown } | null;
    const ayar = YoutubeAyari.safeParse(ham?.youtube).data;
    if (ayar === undefined) throw new YoutubeHatasi("ag_hatasi", "ayar.json içindeki YouTube ayarları eksik ya da geçersiz.");
    return ayar;
  }

  private async yukle(
    anahtar: string, paket: string, video: VideoBilgisi, durum: YuklemeDurumu, ayar: YuklemeAyari,
    kanal: YoutubeKanal, yol: string, istek: Awaited<ReturnType<YoutubeOAuth["yetkiliIstek"]>>,
  ): Promise<void> {
    try {
      const dosya = await fs.promises.open(video.dosya, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      let yukleme: Yukleme;
      let yazim: Promise<void> | undefined;
      try {
        const st = await dosya.stat();
        if (!st.isFile() || st.nlink !== 1 || st.size === 0 || st.dev !== video.kimlikBilgisi.dev || st.ino !== video.kimlikBilgisi.ino) {
          throw new YoutubeHatasi("ag_hatasi", "Paket videosu değişti ya da okunamadı.");
        }
        const id = await this.api.videoYukle({
          ...video,
          dosya,
          boyut: st.size,
          ayar,
          istek,
          sinyal: this.omur.signal,
          baslatildi: () => {
            if (this.kota.bugun() + ayar.kota.yukleme_maliyeti > ayar.kota.gunluk) throw new YoutubeHatasi("kota_doldu");
            this.kota.harcananEkle(ayar.kota.yukleme_maliyeti);
          },
          ilerleme: (yuzde) => { durum.durum = "yukleniyor"; durum.yuzde = yuzde; },
          gonderildi: () => { durum.durum = "isleniyor"; durum.yuzde = 100; },
        });
        yukleme = {
          video_id: id, url: `https://youtu.be/${id}`, gorunurluk: "gizli",
          kanal: kanal.etiket, zaman: this.saat().toISOString(),
        };
        yazim = this.kota.yuklemeEkle(paket, id, yukleme.zaman);
      } finally {
        await dosya.close();
      }
      const { video_id: id } = yukleme;
      durum.yukleme = yukleme;
      // Korunan iş köküne yazım sıraya alındıysa §4.18 kaydından önce boşaltılır.
      await yazim;
      try {
        kaydiYaz(kayitYolunuDogrula(this.o.k, yol), paket, yukleme);
      } catch {
        const ileti = `Video Gizli yüklendi (kimlik ${id}) ama yükleme kaydı yazılamadı`;
        durum.durum = "bitti";
        durum.hata = { kod: "kayit_yazilamadi", ileti };
        this.olay(anahtar, "durum", ileti);
        return;
      }
      if (video.kapakYolu !== null) {
        try {
          const kapak = duzOkuSinirli(video.kapakYolu(), KAPAK_AZAMI);
          if (kapak === null || kapak.length === 0) throw new YoutubeHatasi("ag_hatasi");
          if (!await this.api.kapakYetkisi(kanal.kanal_kimligi, istek)) throw new YoutubeHatasi("yetki_gerekli");
          await this.api.islemeyiBekle(id, istek, this.omur.signal);
          if (this.kota.bugun() + KAPAK_MALIYETI > ayar.kota.gunluk) throw new YoutubeHatasi("kota_doldu");
          this.kota.harcananEkle(KAPAK_MALIYETI);
          await this.api.kapakYukle(id, new Uint8Array(kapak), istek);
        } catch {
          this.olay(anahtar, "durum", "Video Gizli yüklendi. Seçili kapak uygulanamadı.");
        }
      }
      durum.durum = "bitti";
      this.olay(anahtar, "durum", "Video YouTube'a Gizli yüklendi.");
    } catch (hata) {
      durum.durum = "hata";
      durum.hata = youtubeHatasi(hata).govde();
      this.olay(anahtar, "hata", "YouTube yüklemesi tamamlanamadı.");
    }
  }

  private olay(anahtar: string, tur: "durum" | "hata", ileti: string): void {
    this.o.yayin.yayinla(anahtar, { sira: NUMARASIZ_OLAY, zaman: this.saat().toISOString(), tur, ileti });
  }
}

function isHedefi(ad: string, kayit: IsKaydi): YuklemeHedefi {
  return { anahtar: isKanali(ad), paket: kayit.paket ? path.basename(kayit.paket) : null, olusturma: kayit.olusturma, tur: "iş" };
}

function bolumHedefi({ anahtar, olusturma }: BolumHedefi): YuklemeHedefi {
  return { anahtar, paket: anahtar, olusturma, tur: "bölüm" };
}

function bolumVideoBilgisi({ ep, paket }: BolumHedefi): VideoBilgisi {
  const bitmedi = () => new Cakisma("yükleme için başarılı yapım ve YouTube teslimi gerekli", "is_bitmedi");
  if (!paket?.platformlar.youtube) throw bitmedi();
  try {
    const { yol, st } = duzBolumMedyasi(ep, paket.platformlar.youtube);
    if (st.size === 0) throw bitmedi();
    return {
      dosya: yol, kimlikBilgisi: { dev: st.dev, ino: st.ino }, baslik: paket.baslik,
      aciklama: paket.aciklama, etiketler: paket.hashtag.map((etiket) => etiket.slice(1)), kapakYolu: null,
    };
  } catch {
    throw bitmedi();
  }
}

function videoBilgisi(k: Kokler, ad: string, kayit: IsKaydi, bekleyenSecim?: YayinSecimKaydi): VideoBilgisi {
  const bitmedi = () => new Cakisma("yükleme için bitmiş, kontrolden geçmiş bir paket gerekli", "is_bitmedi");
  if (kayit.asama !== "bitti" || kayit.durum !== "bitti" || kayit.kurcalandi || !kayit.paket) throw bitmedi();
  const kimlik = path.basename(kayit.paket);
  if (kimlikCoz(kimlik)?.ad !== ad) throw bitmedi();
  const paket = path.join(gercekYol(k.inceleme), kimlik);
  let dosya: string;
  let st: fs.Stats;
  try {
    if (gercekYol(kayit.paket) !== paket || !fs.lstatSync(paket).isDirectory()) throw bitmedi();
    dosya = paketMedyaYolu(k, kimlik, ad, "video").yol;
    st = fs.lstatSync(dosya);
    if (!st.isFile() || st.nlink !== 1 || st.size === 0) throw bitmedi();
  } catch {
    throw bitmedi();
  }
  const rapor = kontrolDosyasiOku(path.join(paket, "KONTROL.md"));
  if (!rapor.var || rapor.dusen.length !== 0) throw bitmedi();
  const dizin = guvenliIsDizini(k, ad);
  const yeniSecim = bekleyenSecim ?? yayinSecimiOku(dizin);
  const secim = dizin === null ? undefined : PaketSecimi.safeParse(ekJsonOku(path.join(dizin, "paket.json"))).data?.secim;
  const yayin = yeniSecim ?? secim ?? (() => {
    const paketYayini = yayinPaketiOku(k, ad, paket);
    return { baslik: paketYayini.basliklar[0], aciklama: paketYayini.aciklama, hashtag: paketYayini.hashtag, kapak: null };
  })();
  if (!yayin.baslik?.trim()) throw new YoutubeHatasi("youtube_reddetti", "Paketin yayın başlığı bulunamadı.");
  let aciklama = yayin.aciklama;
  if (!fs.lstatSync(path.join(paket, "YAYIN.md"), { throwIfNoEntry: false })) {
    aciklama = seciliAciklama(yayinKunyesiOlustur(k, ad, kayit).klipKunyesi, yayin, false);
  } else if (yeniSecim !== undefined) {
    aciklama = seciliAciklama(yayinPaketiOku(k, ad, paket).aciklama, yeniSecim, false);
  }
  const kapak = yeniSecim?.kapak_secildi === false ? null : yayin.kapak ?? null;
  return {
    dosya, kimlikBilgisi: { dev: st.dev, ino: st.ino },
    baslik: yayin.baslik,
    aciklama,
    etiketler: yayin.hashtag.map((e) => e.replace(/^#/, "")),
    kapakYolu: kapak === null ? null : () => paketMedyaYolu(k, kimlik, ad, `kapak-${kapak}`).yol,
  };
}

function kayitYolunuDogrula(k: Kokler, yol: string | null): string {
  try {
    if (yol === null) throw new YoutubeHatasi("kayit_yazilamadi");
    const hedef = path.join(gercekYol(path.dirname(yol)), path.basename(yol));
    const korunanlar = [...kokKorunanlari(k), ...depoKorunanlari(k)];
    if (korunanlar.some((kok) => icinde(hedef, gercekYol(kok)))) throw new YoutubeHatasi("kayit_yazilamadi");
    const st = fs.lstatSync(hedef, { throwIfNoEntry: false });
    if (st !== undefined && (!st.isFile() || st.nlink !== 1)) throw new YoutubeHatasi("kayit_yazilamadi");
    return hedef;
  } catch {
    throw new YoutubeHatasi("kayit_yazilamadi");
  }
}

/** Python yazıcıyla aynı JSONL biçimi; satır, gerekiyorsa ayırıcıyla birlikte tek append çağrısıdır. */
function kaydiYaz(yol: string, paket: string, yukleme: Yukleme): void {
  const { O_RDWR, O_CREAT, O_APPEND, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
  try {
    fs.mkdirSync(path.dirname(yol), { recursive: true });
    const fd = fs.openSync(yol, O_RDWR | O_CREAT | O_APPEND | O_NOFOLLOW | O_NONBLOCK, 0o600);
    try {
      const st = fs.fstatSync(fd);
      if (!st.isFile() || st.nlink !== 1) throw new YoutubeHatasi("kayit_yazilamadi");
      const son = Buffer.alloc(1);
      const ayirici = st.size > 0 && fs.readSync(fd, son, 0, 1, st.size - 1) === 1 && son[0] !== 10 ? "\n" : "";
      const satir = Buffer.from(`${ayirici}${JSON.stringify({ paket, ...yukleme })}\n`);
      if (fs.writeSync(fd, satir) !== satir.length) throw new YoutubeHatasi("kayit_yazilamadi");
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    throw new YoutubeHatasi("kayit_yazilamadi");
  }
}
