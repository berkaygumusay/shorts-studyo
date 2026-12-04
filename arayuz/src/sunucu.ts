import fs from "node:fs";
import path from "node:path";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { KILIT_ILETISI, type Butunluk } from "./butunluk.js";
import { isSiliniyor, kesifOlaylariOku, olaylariOku } from "./durum.js";
import { Bulunamadi, Cakisma, DiskDolu, GecersizGirdi, Kilitli, MotorHatasi, Reddedildi } from "./hatalar.js";
import { bakimDosyalariniSil, bakimOlc, type BakimYaniti } from "./bakim.js";
import { cekimlerOku, donmusTabloOku, guvenliIsDizini } from "./cekimler-oku.js";
import { isEkleriOku } from "./is-ekleri.js";
import { bos as bosKontrol, kontrolDosyasiOku, type KontrolYaniti } from "./kontrol-raporu.js";
import { BolumAcmaHatasi, type AnimasyonAkisi } from "./animasyon/akis.js";
import { AnimasyonAracHatasi } from "./animasyon/araclar.js";
import { akisTuru, bolumKanali, PaBolumGirdisi, siniflar } from "./animasyon/bolumler.js";
import { PaKunyeGirdisi } from "./animasyon/pa-bolum-uretimi.js";
import { PaSarkiGirdisi, sarkiHatasi } from "./animasyon/pa-sarki.js";
import { PaVurusGirdisi } from "./animasyon/pa-vurus.js";
import { PaOneriGirdisi } from "./animasyon/pa-semalar.js";
import { MetinDuzeltmeGirdisi, MetinOnayGirdisi, MuzikGirdisi, OnerGirdisi, SeriGirdisi, SeriOnayi, StilGirdisi } from "./animasyon/semalar.js";
import type { AjanModelleri } from "./ajan-modelleri.js";
import { kanalKokleri, kanalLogoKoku, kanallariOku, type Kanal, type KanalEnvanteri } from "./kanallar.js";
import { kancayiAyir } from "./kanca.js";
import { kardesler, kaynakAraliklari, ortusme } from "./karsilastir.js";
import { Marka, MarkaGirdisi, sfxKimliginiDogrula } from "./marka.js";
import { isPaketiKoku, kanalLogoDosyasi, kanalLogoYaniti, medyaYaniti, medyaYolu, paketMedyaYolu, varyantMedyaYolu } from "./medya.js";
import type { Motor } from "./motor.js";
import { IsMuzikGirdisi, MuzikAlGirdisi, muzikBilgisiOku, muzikKimligi, muzikMedyaYaniti } from "./muzik.js";
import { kimlikCoz, paketBul, paketleriListele, paketOku, tamAdVar, uygulamaPaketleri, yayinMetniniGuncelle, yayinMetniniHazirla, yayinPaketiOku, type Dislama } from "./paketler.js";
import { isKosusuVar, type IsAkisi } from "./is-akisi.js";
import { IsAdiGirdisi, IsSilme, SilmeGirdisi } from "./is-silme.js";
import type { KesifAkisi, TurTanimi } from "./kesif-akisi.js";
import { muzikDegisimPaketYolu } from "./muzik-degisim.js";
import { Oncelik, OncelikGirdisi } from "./oncelik.js";
import { UretimAyari, UretimGirdisi } from "./uretim-ayari.js";
import type { Oturum } from "./oturum.js";
import { OyunKucukResimleri, type OyunResmiCoz, type OyunResmiGetir } from "./oyun-kucuk-resmi.js";
import { ozgunlukOlustur } from "./ozgunluk.js";
import { surelerOlustur } from "./sureler.js";
import { isKanali, kesifKanali, NUMARASIZ_OLAY, YAZ_ONEKI, type OlayYayini, type Serit, type Sira } from "./sira.js";
import { stiller } from "./stiller.js";
import { VaryantKimligi, varyantArtiklariniSil, varyantIsAdi } from "./varyantlar.js";
import { ADIMLAR, SfxSecimSemasi, type IsKaydi, type Kesif, type Olay } from "./tipler.js";
import { TodoEkleGirdisi, TodoGuncelleGirdisi, Todolar, todoOnerileri } from "./todolar.js";
import { API_SURUMU, OZELLIKLER } from "./yetenekler.js";
import { adGecerli, gercekYol, motorOrtami, type Kokler } from "./yollar.js";
import { YayinSecimGirdisi, yayinSecimiOku, yayinTaslagiOku, type YayinSecimKaydi } from "./yayin-verisi.js";
import { isYuklemesi, paketYuklemesi, yuklemeKaydiYolu, yuklemeleriOku } from "./yukleme.js";
import { KanalKimligi } from "./youtube/api.js";
import { YoutubeHatasi } from "./youtube/hata.js";
import { BaglaGirdisi, IstemciGirdisi, KaldirGirdisi, YoutubeYukleme, YukleGirdisi } from "./youtube/yukle.js";

export type KesifArayuzu = Pick<KesifAkisi, "baslat" | "oyunSec" | "turSec" | "oku" | "listele">;
export type IsArayuzu = Pick<IsAkisi, "konuSec" | "oku" | "taslakOku" | "onayliMetinOku" | "metniDuzelt" | "metniOnayla" | "durdur" | "surdur" | "listele" | "taslakIste" | "taslakDurumu" | "stilAyarla" | "muzikAyarla" | "muzikDegisimDurumu" | "cekimYeniden" | "cekimYenidenDurumu" | "varyantBaslat" | "varyantlarOku" | "varyantMedyaPaketi">
  & Partial<Pick<IsAkisi, "basligiAyarla" | "unut" | "yayinOner">>;

export type SunucuBagimliliklari = {
  k: Kokler;
  kanallar?: KanalEnvanteri;
  animasyon?: AnimasyonAkisi;
  kesif: KesifArayuzu;
  is: IsArayuzu;
  sira: Sira;
  modeller: Pick<AjanModelleri, "durum" | "ayarla">;
  oncelik?: Pick<Oncelik, "durum" | "ayarla">;
  uretimAyari?: Pick<UretimAyari, "durum" | "ayarla">;
  marka?: Pick<Marka, "durum" | "ayarla">;
  motor: Pick<Motor, "muzikListe" | "muzikAl" | "muzikSil" | "muzikKoku">;
  yayin: OlayYayini;
  oturum: Oturum;
  port: number;
  diskBosGb: () => number;
  turler: Record<string, TurTanimi>;
  oyunResmiOnbellek?: string;
  /** Testte HTTPS taşımasının yerini alır. */
  oyunResmiGetir?: OyunResmiGetir;
  /** Testte DNS çözümlemesinin yerini alır. */
  oyunResmiCoz?: OyunResmiCoz;
  /** Yalnız `kilitli` ve `kilitNedeni` okunur (durum uç noktası için). */
  butunluk: Pick<Butunluk, "kilitli" | "kilitNedeni">;
  /** Test için: SSE kalp atışı aralığı (varsayılan 15 000 ms). */
  kalpAtisiMs?: number;
  /** Test için: eşzamanlı SSE akışı sınırı (varsayılan 20). */
  azamiAkis?: number;
  /** Test için: `GET /api/bakim` yürüyüş sınırları (girdi, ms). */
  bakimSiniri?: { azamiGirdi?: number; azamiMs?: number };
  yuklemeYolu?: () => string | null;
  youtube?: YoutubeYukleme;
};

const CEREZ_ADI = "arayuz_oturum";
const AZAMI_GOVDE = 64 * 1024;
const AZAMI_AKIS = 20;
const KALP_ATISI_MS = 15_000;
const BAKIM_ONBELLEK_MS = 10_000;
const SURE_DIGER_IS_AZAMI = 500;
const TAHMIN_ONBELLEK_MS = 10_000;
const SHA_DESENI = /^[0-9a-f]{64}$/;

const YayinOnerGirdisi = z.strictObject({});
const KesifGirdisi = z.strictObject({ oyun_adi: z.string() });
const OyunGirdisi = z.strictObject({ ad: z.string() });
const TurGirdisi = z.strictObject({ anahtar: z.string() });
const KonuGirdisi = z.strictObject({ aday: z.string(), ek: z.boolean().optional() });
const ModelGirdisi = z.strictObject({ genel: z.string().optional(), asamalar: z.record(z.string(), z.string().nullable()).optional() });
const VaryantGirdisi = z.strictObject({ kanca: z.unknown().optional(), ucretli_onay: z.unknown().optional() });
const SurdurGirdisi = z.strictObject({ ucretli_onay: z.boolean().optional(), metin_sha256: z.string().optional() });
const DuzeltGirdisi = z.strictObject({ not: z.string() });
const OnayGirdisi = z.strictObject({ metin: z.string(), uyarilari_kabul: z.boolean().optional(), taslak_sha: z.string().regex(SHA_DESENI) });
const IsStilGirdisi = z.strictObject({ stil: z.string().nullable(), sfx: SfxSecimSemasi.optional() });
const BakimTemizleGirdisi = z.strictObject({
  anahtarlar: z.array(z.enum(["kaynaklar", "ara"])),
  isler: z.array(z.string().refine(adGecerli)).max(200).optional(),
});
const KuyrukSiralaGirdisi = z.strictObject({ etiketler: z.array(z.string()) });
const KuyrukTuru = z.enum(["is", "kesif", "taslak", "muzik", "muzik-degisim", "cekim-yeniden", "varyant", "yayin_oner"]);

const OturumGirdisi = z.strictObject({ belirtec: z.string() });

const CSP = "default-src 'none'; frame-ancestors 'none'";
// Ortak uçlar ve kimliği URL'de taşıyan logo ucu kanal seçimine girmez.
const KESIT_UCU = /^\/api\/(?:durum|kesif|is|paket(?:ler)?|galeri|todolar|bakim|marka|stil(?:ler)?|turler|oyun|konu)(?:\/|$)/;
const ANIMASYON_UCU = /^\/api\/(?:animasyon|bolum(?:ler)?)(?:\/|$)/;
const kesitSiraGirdisi = (etiket: string): boolean => !/^(?:bid|pa)_/.test(etiket);
const PA_BOLUM_YAZMA_UCLARI = new Set(["stil", "metin-duzelt", "metin-onayla", "surdur", "muzik", "kunye", "sarki", "vurus", "yukle", "arastir", "dogrula"]);
const KUYRUK_UCU = /^\/api\/kuyruk(?:\/|$)/;
type KanalBaglami = { Variables: { kanal: Kanal } };

function yanit(durum: number, govde: unknown): Response {
  return new Response(JSON.stringify(govde), { status: durum, headers: { "Content-Type": "application/json; charset=utf-8" } });
}

function hataKodu(e: unknown): number | null {
  for (const sinif of [GecersizGirdi, Bulunamadi, Cakisma, Reddedildi, Kilitli, DiskDolu]) {
    if (e instanceof sinif) return e.durum;
  }
  return null;
}

function cerezOku(baslik: string | undefined): string | undefined {
  if (baslik === undefined) return undefined;
  for (const parca of baslik.split(";")) {
    const i = parca.indexOf("=");
    if (i < 0) continue;
    if (parca.slice(0, i).trim() === CEREZ_ADI) return parca.slice(i + 1).trim();
  }
  return undefined;
}

function tamSayi(d: string, ad: string): number {
  if (!/^\d{1,15}$/.test(d)) throw new GecersizGirdi(`${ad} geçersiz`);
  return Number(d);
}

export function sunucuyuKur(b: SunucuBagimliliklari): Hono<KanalBaglami> {
  const app = new Hono<KanalBaglami>();
  const { kok: kanallarKoku, kanallar, varsayilanKanal } = b.kanallar ?? kanallariOku(b.k.depo);
  const kanalHaritasi = new Map(kanallar.map((kanal) => [kanal.kimlik, kanal]));
  const gercekDepo = gercekYol(b.k.depo);
  const kesitKokleri = ["depo", "isler", "kuyruk", "inceleme", "kesif", "islenen"] as const;
  const acilisKokleri = kesitKokleri.map((ad) => [ad, gercekYol(b.k[ad])] as const);
  const desteklenenKesitler = kanallar.filter((kanal) => {
    if (kanal.uretim_turu !== "kesit") return false;
    if (kanal === varsayilanKanal) return true;
    const kokler = kanalKokleri(kanal, gercekDepo);
    return acilisKokleri.every(([ad, yol]) => kokler[ad] === yol);
  });
  const kesitKanali = desteklenenKesitler.find((kanal) => kanal === varsayilanKanal) ?? desteklenenKesitler[0]
    ?? kanallar.find((kanal) => kanal.uretim_turu === "kesit");
  const yuklemeYolu = b.yuklemeYolu ?? (() => yuklemeKaydiYolu(b.k));
  const yuklemeler = () => yuklemeleriOku(yuklemeYolu());
  const youtube = b.youtube ?? new YoutubeYukleme({ k: b.k, sira: b.sira, yayin: b.yayin, yuklemeYolu, env: process.env });
  const marka = b.marka ?? new Marka({ depo: b.k.depo, isler: b.k.isler, sira: b.sira });
  const oncelik = b.oncelik ?? new Oncelik({ isler: b.k.isler, sira: b.sira });
  const uretimAyari = b.uretimAyari ?? new UretimAyari({ isler: b.k.isler, sira: b.sira });
  const todolar = new Todolar(b.k.isler, b.sira, () => b.butunluk.kilitli);
  const oyunResimleri = new OyunKucukResimleri(b.k.depo, motorOrtami(b.k, process.env),
    b.oyunResmiOnbellek ?? process.env.SHORTS_ONBELLEK, () => b.butunluk.kilitli, b.oyunResmiGetir, b.oyunResmiCoz);
  const kesifGovdesi = (kayit: Kesif) => ({ ...kayit, oyun: oyunResimleri.oyun(kayit.oyun) });
  const hostlar = new Set([`127.0.0.1:${b.port}`, `localhost:${b.port}`]);
  const kokenler = new Set([`http://127.0.0.1:${b.port}`, `http://localhost:${b.port}`]);
  const azamiAkis = b.azamiAkis ?? AZAMI_AKIS;
  let acikAkis = 0;
  const bekleyenYayinSecimleri = new Map<string, YayinSecimKaydi>();
  const siradakiYayinSecimleri = new Set<string>();

  // ---- en dış katman: her yanıta güvenlik başlıkları (hata ve akış yanıtları dahil) ----
  app.use("*", async (c, next) => {
    await next();
    let r = c.res;
    const ayarla = (x: Response): void => {
      x.headers.set("X-Content-Type-Options", "nosniff");
      x.headers.set("Referrer-Policy", "no-referrer");
      x.headers.set("X-Frame-Options", "DENY");
      x.headers.set("Content-Security-Policy", CSP);
      if (c.req.path === "/api" || c.req.path.startsWith("/api/")) x.headers.set("Cache-Control", "no-store");
    };
    try {
      ayarla(r);
    } catch {
      r = new Response(r.body, r); // savunma: başlıkları değiştirilemez bir yanıt (ör. Response.error()) gelirse kopyalanır; bugün hiçbir uç nokta yönlendirme ya da böyle bir yanıt vermez
      ayarla(r);
      c.res = r;
    }
  });

  // ---- Host / Origin / Sec-Fetch-Site: her istek ----
  app.use("*", async (c, next) => {
    const host = c.req.header("host");
    if (host === undefined || !hostlar.has(host)) return yanit(403, { hata: "geçersiz Host" });
    const koken = c.req.header("origin");
    if (koken !== undefined && !kokenler.has(koken)) return yanit(403, { hata: "geçersiz Origin" });
    if (c.req.header("sec-fetch-site") === "cross-site") return yanit(403, { hata: "çapraz site isteği reddedildi" });
    await next();
  });

  // ---- /api/*: çerez şart (GET dahil) ----
  app.use("/api/*", async (c, next) => {
    // Tek istisna: belirteç değişimi (native istemci). Yalnız POST + tam yol; çerez ve kilit aranmaz,
    // ama X-Arayuz, Sec-Fetch-Site, JSON türü ve gövde sınırı (govdeOku) aynen uygulanır.
    const oturumAcma = c.req.method === "POST" && c.req.path === "/api/oturum";
    if (!oturumAcma && !b.oturum.gecerli(cerezOku(c.req.header("cookie")))) return yanit(403, { hata: "oturum gerekli" });
    // Hono HEAD'i GET işleyicisiyle çalıştırıp gövdeyi atar; iptal edilmeyen SSE akışı sızardı.
    if (c.req.method === "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
    const site = c.req.header("sec-fetch-site");
    if (site !== undefined && site !== "same-origin" && site !== "none") return yanit(403, { hata: "yalnız aynı kökenden istek kabul edilir" });
    const yazma = c.req.method !== "GET";
    if (yazma && c.req.header("x-arayuz") !== "1") return yanit(403, { hata: "X-Arayuz başlığı gerekli" });
    const kesitUcu = KESIT_UCU.test(c.req.path);
    const animasyonUcu = ANIMASYON_UCU.test(c.req.path);
    if (kesitUcu || animasyonUcu || KUYRUK_UCU.test(c.req.path)) {
      const kimlik = c.req.header("x-kanal");
      const kanal = kimlik === undefined ? varsayilanKanal : adGecerli(kimlik) ? kanalHaritasi.get(kimlik) : undefined;
      if (!kanal) return yanit(404, { hata: "kanal bulunamadı", kod: "kanal_yok" });
      if (kesitUcu && kanal.uretim_turu === "animasyon") {
        return yanit(409, { hata: "bu uç kesit kanalı gerektirir", kod: "uretim_turu" });
      }
      if (animasyonUcu && kanal.uretim_turu === "kesit") {
        return yanit(409, { hata: "bu uç animasyon kanalı gerektirir", kod: "uretim_turu" });
      }
      if (animasyonUcu && kanal.uretim_turu === "animasyon" && akisTuru(kanal) === "pa") {
        if (b.animasyon?.pa.acik !== true) throw new Bulunamadi("Plak Arkası akışı bulunamadı");
        if (c.req.path.startsWith("/api/animasyon/")) throw new Cakisma("bu uç BID akışı gerektirir", "uretim_turu");
      }
      if (kanal.uretim_turu === "kesit" && kanal !== kesitKanali) {
        return yanit(409, { hata: "bu kesit kanalı desteklenmiyor", kod: "kanal_desteklenmiyor" });
      }
      c.set("kanal", kanal);
    }
    const isAdi = /^\/api\/is\/([^/]+)(?:\/|$)/u.exec(c.req.path)?.[1];
    // İş silme kendi iş durumu ve kilit denetimini yapar.
    const isSilme = c.req.method === "POST" && /^\/api\/is\/[^/]+\/sil$/u.test(c.req.path);
    if (!isSilme && isAdi !== undefined && adGecerli(isAdi) && isSiliniyor(b.k.isler, isAdi)) {
      return yanit(404, { hata: `iş bulunamadı: ${isAdi}` });
    }
    if (yazma && !oturumAcma && !isSilme && b.butunluk.kilitli) return yanit(423, { hata: KILIT_ILETISI });
    await next();
  });

  async function govdeOku<T>(c: Context, sema: z.ZodType<T>, bosOlabilir = false,
    girdiHatasi: (neden: string) => Error = (neden) => new GecersizGirdi(neden)): Promise<T | Response> {
    const jsonTuru = /^application\/json\s*(;|$)/i.test(c.req.header("content-type") ?? "");
    if (!bosOlabilir && !jsonTuru) throw girdiHatasi("içerik türü application/json olmalı");
    const bildirilen = c.req.header("content-length");
    if (bildirilen !== undefined && Number(bildirilen) > AZAMI_GOVDE) return yanit(413, { hata: "istek gövdesi çok büyük" });
    const okuyucu = c.req.raw.body?.getReader();
    const parcalar: Uint8Array[] = [];
    let toplam = 0;
    if (okuyucu !== undefined) {
      for (;;) {
        const { value, done } = await okuyucu.read();
        if (done) break;
        toplam += value.byteLength;
        if (toplam > AZAMI_GOVDE) {
          await okuyucu.cancel().catch(() => {});
          return yanit(413, { hata: "istek gövdesi çok büyük" });
        }
        parcalar.push(value);
      }
    }
    let ham: unknown = {};
    if (!bosOlabilir || toplam !== 0) {
      if (!jsonTuru) throw girdiHatasi("içerik türü application/json olmalı");
      try {
        ham = JSON.parse(Buffer.concat(parcalar).toString("utf8"));
      } catch {
        throw girdiHatasi("istek gövdesi geçerli JSON değil");
      }
    }
    const s = sema.safeParse(ham);
    if (!s.success) {
      const alanlar = [...new Set(s.error.issues.map((i) => (i.path.length > 0 ? i.path.join(".") : "(gövde)")))];
      throw girdiHatasi(`istek gövdesi geçersiz: ${alanlar.join(", ")}`);
    }
    return s.data;
  }

  const ad = (c: Context, param: string, tur: string): string => {
    const d = c.req.param(param) ?? "";
    if (!adGecerli(d)) throw new GecersizGirdi(`geçersiz ${tur}: ${d.slice(0, 80)}`);
    return d;
  };

  // ---- native oturum: tek kullanımlık belirteç -> çerez (belirteç değişiminin tek yolu) ----
  app.post("/api/oturum", async (c) => {
    const g = await govdeOku(c, OturumGirdisi);
    if (g instanceof Response) return g;
    const cerez = b.oturum.degistir(g.belirtec);
    if (cerez === null) return yanit(403, { hata: "geçersiz ya da kullanılmış belirteç" });
    const r = yanit(200, { oturum: true });
    r.headers.set("Set-Cookie", `${CEREZ_ADI}=${cerez}; HttpOnly; SameSite=Strict; Path=/`);
    return r;
  });

  app.get("/api/kanallar", () => yanit(200, {
    varsayilan: varsayilanKanal?.kimlik ?? null,
    kanallar: kanallar.map((kanal) => {
      const { kimlik, ad, kullanici_adi, platformlar, dil, diller, uretim_turu, marka } = kanal;
      const logo = kanalLogoDosyasi(kanalLogoKoku(kanal, kanallarKoku), marka.logo);
      const akis = kanal.uretim_turu === "animasyon" ? akisTuru(kanal) : null;
      return { kimlik, ad, kullanici_adi, platformlar, dil, diller, uretim_turu, akis,
        logo: logo === null ? null : `/api/kanal/${kimlik}/logo`, renkler: marka.renkler };
    }),
  }));

  app.get("/api/kanal/:kimlik/logo", (c) => {
    const kanal = kanalHaritasi.get(c.req.param("kimlik"));
    if (kanal === undefined) throw new Bulunamadi("kanal logosu bulunamadı");
    return kanalLogoYaniti(kanalLogoKoku(kanal, kanallarKoku), kanal.marka.logo, c.req.header("range"));
  });

  const animasyonKanali = (c: Context<KanalBaglami>) => {
    if (c.var.kanal.uretim_turu !== "animasyon") throw new Cakisma("bu uç animasyon kanalı gerektirir", "uretim_turu");
    return c.var.kanal;
  };
  const animasyonAkisi = (): AnimasyonAkisi => {
    if (b.animasyon === undefined) throw new Bulunamadi("animasyon akışı bulunamadı");
    return b.animasyon;
  };
  const paKanali = (c: Context<KanalBaglami>) => {
    const kanal = animasyonKanali(c);
    if (akisTuru(kanal) !== "pa") throw new Cakisma("bu uç Plak Arkası akışı gerektirir", "uretim_turu");
    return kanal;
  };
  const bolumUretimi = (kanal: ReturnType<typeof animasyonKanali>) =>
    akisTuru(kanal) === "pa" ? animasyonAkisi().pa : animasyonAkisi().bolum;
  const reddedilenGovde = (neden: string) => new Reddedildi(neden);

  app.get("/api/animasyon/siniflar", (c) => yanit(200, { siniflar: siniflar(animasyonKanali(c)) }));
  app.get("/api/animasyon/oner", (c) => yanit(200, animasyonAkisi().onerDurumu(animasyonKanali(c))));
  app.post("/api/animasyon/oner", async (c) => {
    const g = await govdeOku(c, OnerGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(202, animasyonAkisi().oner(animasyonKanali(c), g.sinif));
  });
  app.get("/api/animasyon/seri", (c) => yanit(200, animasyonAkisi().seriDurumu(animasyonKanali(c))));
  app.post("/api/animasyon/seri", async (c) => {
    const g = await govdeOku(c, SeriGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(202, animasyonAkisi().seriPlanla(animasyonKanali(c), g));
  });
  app.post("/api/animasyon/seri/:seri/onayla", async (c) => {
    const seri = ad(c, "seri", "seri kimliği");
    const g = await govdeOku(c, SeriOnayi);
    if (g instanceof Response) return g;
    if (g.onay !== seri) throw new GecersizGirdi("onay seri kimliğiyle eşleşmiyor", "onay_tutmadi");
    return yanit(200, await animasyonAkisi().seriOnayla(animasyonKanali(c), seri, g.cikarilan ?? []));
  });
  app.use("/api/bolum/:bolum/:islem", async (c, next) => {
    const islem = c.req.param("islem");
    const kanal = animasyonKanali(c);
    if (c.req.method === "POST" && PA_BOLUM_YAZMA_UCLARI.has(islem)) {
      if (akisTuru(kanal) === "pa") {
        animasyonAkisi().pa.yazilabilirBolum(kanal, ad(c, "bolum", "bölüm kimliği"));
        if (islem === "muzik") throw new Cakisma("bu animasyon akışında müzik seçimi yok", "uretim_turu");
      }
      if (islem === "yukle" && (akisTuru(kanal) === "pa" || !kanal.platformlar.includes("youtube-shorts"))) {
        throw new Cakisma("kanal YouTube Shorts platformunu desteklemiyor", "platform_yok");
      }
    }
    await next();
  });
  app.post("/api/bolum", async (c) => {
    const kanal = paKanali(c);
    const girdi = await govdeOku(c, PaBolumGirdisi, false, reddedilenGovde);
    if (girdi instanceof Response) return girdi;
    return yanit(201, animasyonAkisi().pa.ac(kanal, girdi));
  });
  app.get("/api/bolumler", (c) => {
    const kanal = animasyonKanali(c);
    return yanit(200, { bolumler: bolumUretimi(kanal).listele(kanal) });
  });
  app.get("/api/bolum/:bolum", (c) => {
    const kanal = animasyonKanali(c);
    return yanit(200, bolumUretimi(kanal).oku(kanal, ad(c, "bolum", "bölüm kimliği")));
  });
  app.post("/api/bolum/:bolum/kunye", async (c) => {
    const kanal = paKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const girdi = await govdeOku(c, PaKunyeGirdisi, false, reddedilenGovde);
    if (girdi instanceof Response) return girdi;
    return yanit(200, animasyonAkisi().pa.kunyeAta(kanal, bolum, girdi.yayin_no));
  });
  app.post("/api/bolum/:bolum/sarki", async (c) => {
    const kanal = paKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const girdi = await govdeOku(c, PaSarkiGirdisi, false, sarkiHatasi);
    if (girdi instanceof Response) return girdi;
    return yanit(200, await animasyonAkisi().pa.sarkiAl(kanal, bolum, girdi.yol));
  });
  app.post("/api/bolum/:bolum/vurus", async (c) => {
    const kanal = paKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const girdi = await govdeOku(c, PaVurusGirdisi, false, reddedilenGovde);
    if (girdi instanceof Response) return girdi;
    return yanit(202, animasyonAkisi().pa.vurusSirala(kanal, bolum, girdi));
  });
  app.post("/api/bolum/:bolum/arastir", (c) =>
    yanit(202, animasyonAkisi().pa.arastir(paKanali(c), ad(c, "bolum", "bölüm kimliği"))));
  app.post("/api/bolum/:bolum/dogrula", (c) =>
    yanit(202, animasyonAkisi().pa.dogrula(paKanali(c), ad(c, "bolum", "bölüm kimliği"))));
  app.post("/api/bolum/:bolum/oneri/:cumle/uygula", async (c) => {
    const kanal = paKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    animasyonAkisi().pa.yazilabilirBolum(kanal, bolum);
    const g = await govdeOku(c, PaOneriGirdisi);
    if (g instanceof Response) return g;
    return yanit(202, animasyonAkisi().pa.oneriUygula(kanal, bolum, c.req.param("cumle"), g.oneri_sha256));
  });
  app.post("/api/bolum/:bolum/stil", async (c) => {
    const kanal = animasyonKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const g = await govdeOku(c, StilGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(200, await bolumUretimi(kanal).stilSec(kanal, bolum, g.id));
  });
  app.post("/api/bolum/:bolum/metin-duzelt", async (c) => {
    const kanal = animasyonKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const g = await govdeOku(c, MetinDuzeltmeGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(202, bolumUretimi(kanal).metinDuzelt(kanal, bolum, g.not));
  });
  app.post("/api/bolum/:bolum/metin-onayla", async (c) => {
    const kanal = animasyonKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const g = await govdeOku(c, MetinOnayGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(202, bolumUretimi(kanal).metinOnayla(kanal, bolum, g.metin_sha256, g.ucretli_onay));
  });
  app.post("/api/bolum/:bolum/surdur", async (c) => {
    const kanal = animasyonKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const g = await govdeOku(c, SurdurGirdisi, true);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(200, bolumUretimi(kanal).surdur(kanal, bolum, g.ucretli_onay, g.metin_sha256));
  });
  app.post("/api/bolum/:bolum/muzik", async (c) => {
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const g = await govdeOku(c, MuzikGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(200, await animasyonAkisi().bolum.muzikDegistir(animasyonKanali(c), bolum, g.kimlik, g.tekrar_izin === true));
  });
  app.get("/api/bolum/:bolum/medya/:anahtar", (c) => {
    const kanal = animasyonKanali(c);
    return bolumUretimi(kanal).medya(kanal, ad(c, "bolum", "bölüm kimliği"), c.req.param("anahtar"), c.req.header("range"));
  });
  app.post("/api/bolum/:bolum/yukle", async (c) => {
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const g = await govdeOku(c, YukleGirdisi);
    if (g instanceof Response) return g;
    if (g.onay !== bolum) throw new GecersizGirdi("onay bölüm kimliğiyle eşleşmiyor", "onay_tutmadi");
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    const kanal = animasyonKanali(c);
    return yanit(202, await youtube.bolumBaslat(animasyonAkisi().bolum.yuklemeHedefi(kanal, bolum), g, kanal));
  });
  app.get("/api/bolum/:bolum/yukleme", (c) => {
    const kanal = animasyonKanali(c);
    if (akisTuru(kanal) === "pa") throw new Bulunamadi("bölüm yüklemesi bulunamadı");
    return yanit(200, youtube.bolumDurumu(animasyonAkisi().bolum.yuklemeHedefi(kanal, ad(c, "bolum", "bölüm kimliği"))));
  });
  app.get("/api/bolum/:bolum/olaylar", (c) => {
    const kanal = animasyonKanali(c);
    const bolum = ad(c, "bolum", "bölüm kimliği");
    const sonra = sonraCoz(c);
    const uretim = bolumUretimi(kanal);
    uretim.olaylar(kanal, bolum, sonra); // Akışı açmadan bölüm ve sınıfı doğrula.
    return akis(c, bolumKanali(kanal, bolum), (s) => uretim.olaylar(kanal, bolum, s), sonra);
  });

  // ---- durum ----
  app.get("/api/durum", (c) => {
    const kesifler: unknown[] = [];
    for (const kimlik of b.kesif.listele()) {
      try {
        const x = b.kesif.oku(kimlik);
        if (x !== null) kesifler.push({ kimlik: x.kimlik, girdi: x.girdi, durum: x.durum, oyun: oyunResimleri.oyun(x.oyun), olusturma: x.olusturma });
      } catch {
        /* bozuk kayıt listeyi bozmaz */
      }
    }
    const isler: { guncelleme: string }[] = [];
    for (const adi of b.is.listele()) {
      try {
        const x = b.is.oku(adi);
        if (x !== null) isler.push({ ad: adi, aday: x.aday, baslik: x.baslik, tur: x.tur, oyun: x.oyun, kesif: x.kesif, asama: x.asama, durum: x.durum, guncelleme: x.guncelleme } as { guncelleme: string });
      } catch {
        /* bozuk kayıt listeyi bozmaz */
      }
    }
    kesifler.sort((p, q) => String((q as { olusturma: string }).olusturma).localeCompare(String((p as { olusturma: string }).olusturma)));
    isler.sort((p, q) => q.guncelleme.localeCompare(p.guncelleme));
    const calisan = b.sira.calisan();
    return yanit(200, {
      kanal: c.var.kanal.kimlik,
      kesifler,
      isler,
      sira: {
        calisan: calisan !== null && kesitSiraGirdisi(calisan) ? calisan : null,
        calisanlar: b.sira.calisanlar().filter(({ etiket }) => kesitSiraGirdisi(etiket)),
        bekleyenler: b.sira.bekleyenler().filter(kesitSiraGirdisi),
      },
      disk_bos_gb: b.diskBosGb(),
      kilitli: b.butunluk.kilitli,
      kilit_nedeni: b.butunluk.kilitNedeni,
    });
  });

  app.get("/api/turler", () =>
    yanit(
      200,
      Object.entries(b.turler).map(([anahtar, t]) => ({
        anahtar, ad: t.ad, aciklama: t.aciklama, uretilebilir: t.uretilebilir,
        ...(t.oyun ? { oyun: oyunResimleri.oyun(t.oyun) } : {}),
      })),
    ),
  );

  app.get("/api/oyun/:anahtar/kucuk-resim", (c) => oyunResimleri.yanit(c.req.param("anahtar"), c.req.header("range")));

  // ---- keşif ----
  app.post("/api/kesif", async (c) => {
    const g = await govdeOku(c, KesifGirdisi);
    if (g instanceof Response) return g;
    return yanit(202, kesifGovdesi(b.kesif.baslat(g.oyun_adi)));
  });

  app.get("/api/kesif/:kimlik", (c) => {
    const x = b.kesif.oku(ad(c, "kimlik", "keşif kimliği"));
    if (x === null) throw new Bulunamadi("keşif bulunamadı");
    return yanit(200, kesifGovdesi(x));
  });

  app.get("/api/kesif/:kimlik/olaylar", (c) => {
    const kimlik = ad(c, "kimlik", "keşif kimliği");
    const sonra = sonraCoz(c);
    if (b.kesif.oku(kimlik) === null) throw new Bulunamadi("keşif bulunamadı");
    return akis(c, kesifKanali(kimlik), (s) => kesifOlaylariOku(b.k, kimlik, s), sonra);
  });

  app.post("/api/kesif/:kimlik/oyun", async (c) => {
    const kimlik = ad(c, "kimlik", "keşif kimliği");
    const g = await govdeOku(c, OyunGirdisi);
    if (g instanceof Response) return g;
    return yanit(200, kesifGovdesi(b.kesif.oyunSec(kimlik, g.ad)));
  });

  app.post("/api/kesif/:kimlik/tur", async (c) => {
    const kimlik = ad(c, "kimlik", "keşif kimliği");
    const g = await govdeOku(c, TurGirdisi);
    if (g instanceof Response) return g;
    return yanit(200, kesifGovdesi(b.kesif.turSec(kimlik, g.anahtar)));
  });

  app.post("/api/kesif/:kimlik/konu", async (c) => {
    const kimlik = ad(c, "kimlik", "keşif kimliği");
    const g = await govdeOku(c, KonuGirdisi);
    if (g instanceof Response) return g;
    return yanit(202, await (g.ek === true ? b.is.konuSec(kimlik, g.aday, true) : b.is.konuSec(kimlik, g.aday)));
  });

  app.post("/api/kesif/:kimlik/iptal", (c) => {
    const kimlik = ad(c, "kimlik", "keşif kimliği");
    if (b.kesif.oku(kimlik) === null) throw new Bulunamadi("keşif bulunamadı");
    if (!b.sira.iptal(`kesif:${kimlik}`)) throw new Cakisma("iptal edilecek süren ya da sıradaki keşif yok");
    return yanit(200, { iptal: true });
  });

  // ---- iş ----
  app.get("/api/is/:ad", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const kayit = b.is.oku(isAdi);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${isAdi}`);
    let taslak: ReturnType<IsArayuzu["taslakOku"]> = null;
    let taslakOkunamadi = false;
    try {
      taslak = b.is.taslakOku(isAdi);
    } catch {
      taslakOkunamadi = true; // bozuk ya da düzenli olmayan taslak işi göstermeyi engellemez
    }
    return yanit(200, {
      kayit, taslak, ...(taslakOkunamadi ? { taslak_okunamadi: true } : {}), onayli_metin: b.is.onayliMetinOku(isAdi),
      ...isEkleriOku(b.k, isAdi, kayit, bekleyenYayinSecimleri.get(isAdi)),
      ...(kayit.stil === undefined ? {} : { stil: kayit.stil }),
      muzik: muzikBilgisiOku(b.k, isAdi),
      yukleme: isYuklemesi(yuklemeler(), kayit),
    });
  });

  app.post("/api/is/:ad/stil", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, IsStilGirdisi);
    return g instanceof Response ? g : yanit(200, await b.is.stilAyarla(isAdi, g.stil, g.sfx));
  });

  app.post("/api/is/:ad/muzik", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, IsMuzikGirdisi);
    if (g instanceof Response) return g;
    const { muzik, ...ayar } = g;
    return yanit(202, await b.is.muzikAyarla(isAdi, { kimlik: muzik, ...ayar }));
  });

  app.get("/api/is/:ad/muzik-degisim", (c) => yanit(200, b.is.muzikDegisimDurumu(ad(c, "ad", "iş adı"))));

  app.post("/api/is/:ad/cekim/:sira/yeniden", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const sira = tamSayi(c.req.param("sira") ?? "", "çekim sırası");
    const g = await govdeOku(c, DuzeltGirdisi);
    return g instanceof Response ? g : yanit(202, b.is.cekimYeniden(isAdi, sira, g.not));
  });
  app.get("/api/is/:ad/cekim-yeniden", (c) => yanit(200, b.is.cekimYenidenDurumu(ad(c, "ad", "iş adı"))));

  app.get("/api/is/:ad/varyantlar", (c) => yanit(200, b.is.varyantlarOku(ad(c, "ad", "iş adı"))));
  app.post("/api/is/:ad/varyant", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, VaryantGirdisi);
    if (g instanceof Response) return g;
    if (g.ucretli_onay !== true) return yanit(422, { hata: "ücretli seslendirme onayı gerekli", kod: "ucretli_onay_gerekli" });
    if (typeof g.kanca !== "string") throw new GecersizGirdi("kanca metin olmalı");
    return yanit(202, b.is.varyantBaslat(isAdi, g.kanca));
  });
  app.get("/api/is/:ad/varyant/:kimlik/medya/video", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const kimlik = c.req.param("kimlik") ?? "";
    const paket = b.is.varyantMedyaPaketi(isAdi, kimlik);
    const { yol, tur } = varyantMedyaYolu(b.k, paket, kimlik);
    return medyaYaniti(yol, tur, c.req.header("range"));
  });

  app.get("/api/is/:ad/medya/:anahtar", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const kayit = b.is.oku(isAdi);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${isAdi}`);
    const anahtar = c.req.param("anahtar") ?? "";
    const sonKare = anahtar === "son-kare";
    const kok = sonKare ? b.yayin.onKosuKareKoku(isAdi) ?? b.k : b.k;
    const { yol, tur } = medyaYolu(kok, isAdi, kayit, anahtar);
    return medyaYaniti(yol, tur, c.req.header("range"), sonKare);
  });

  function yayinPaketi(ad: string, yazma = false) {
    const kayit = b.is.oku(ad, false);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${ad}`);
    if (kayit.asama !== "bitti" || !kayit.paket || (yazma && (kayit.durum !== "bitti" || kayit.kurcalandi))) {
      throw new Cakisma("iş henüz paketlenmedi", "is_bitmedi");
    }
    const paket = yazma ? muzikDegisimPaketYolu(b.k, ad, kayit.paket).paket : isPaketiKoku(b.k, kayit.paket);
    return { paket, kayit };
  }

  function yayinSeciminiKaydet(ad: string, secim: YayinSecimKaydi): void {
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    const dizin = guvenliIsDizini(b.k, ad);
    if (dizin === null) throw new Bulunamadi(`iş dizini bulunamadı: ${ad}`);
    if (!fs.lstatSync(dizin, { throwIfNoEntry: false })?.isDirectory() || gercekYol(dizin) !== path.join(gercekYol(b.k.isler), ad)) {
      throw new Reddedildi("iş dizini reddedildi");
    }
    const { paket, kayit } = yayinPaketi(ad, true);
    yayinMetniniGuncelle(b.k, ad, kayit, paket, secim, true);
    bekleyenYayinSecimleri.delete(ad);
  }

  app.get("/api/is/:ad/yayin", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    return yanit(200, yayinPaketiOku(b.k, isAdi, yayinPaketi(isAdi).paket, bekleyenYayinSecimleri.get(isAdi)));
  });

  app.post("/api/is/:ad/yayin/oner", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, YayinOnerGirdisi);
    if (g instanceof Response) return g;
    yayinPaketi(isAdi);
    if (!b.is.yayinOner) throw new Error("yayın önerisi çalıştırılamadı");
    b.is.yayinOner(isAdi, c.var.kanal.yayin.sabit_hashtag);
    return yanit(202, { kabul: true });
  });

  app.post("/api/is/:ad/yayin/secim", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, YayinSecimGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    const { paket, kayit: isKaydi } = yayinPaketi(isAdi, true);
    const dizin = guvenliIsDizini(b.k, isAdi);
    const onceki = bekleyenYayinSecimleri.get(isAdi) ?? yayinSecimiOku(dizin) ?? yayinTaslagiOku(dizin)?.secim;
    const mevcut = yayinPaketiOku(b.k, isAdi, paket, onceki).secim;
    const secim = { ...mevcut, ...g };
    if (secim.baslik.trim() === "") throw new GecersizGirdi("yayın başlığı gerekli");
    // 1. aday API varsayılanıdır. YouTube kapak işlemi açık bir seçim gerektirir.
    const kayit: YayinSecimKaydi = g.kapak === undefined &&
      (onceki === undefined || ("kapak_secildi" in onceki && onceki.kapak_secildi === false))
      ? { ...secim, kapak_secildi: false } : secim;
    if (b.sira.calisan() === null) yayinSeciminiKaydet(isAdi, kayit);
    else {
      yayinMetniniHazirla(b.k, isAdi, isKaydi, paket, kayit);
      bekleyenYayinSecimleri.set(isAdi, kayit);
      if (!siradakiYayinSecimleri.has(isAdi)) {
        siradakiYayinSecimleri.add(isAdi);
        void b.sira.ekle(`${YAZ_ONEKI}yayin:${isAdi}`, async () => {
          try {
            const guncel = bekleyenYayinSecimleri.get(isAdi);
            if (guncel !== undefined) yayinSeciminiKaydet(isAdi, guncel);
          } finally {
            siradakiYayinSecimleri.delete(isAdi);
          }
        }).catch((h: unknown) => {
          if (h instanceof Bulunamadi) bekleyenYayinSecimleri.delete(isAdi);
          else console.warn("yayın seçimi diske yazılamadı");
        });
      }
    }
    return yanit(200, secim);
  });

  // ---- Kullanıcının açık onayıyla Gizli YouTube yüklemesi (§4.21) ----
  app.get("/api/youtube", async () => yanit(200, await youtube.durum()));
  app.post("/api/youtube/istemci", async (c) => {
    const g = await govdeOku(c, IstemciGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    await youtube.oauth.istemciYaz(g.istemci_json);
    return yanit(200, { istemci_var: true });
  });
  app.post("/api/youtube/bagla", async (c) => {
    const g = await govdeOku(c, BaglaGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(200, { yetki_url: await youtube.oauth.bagla() });
  });
  app.get("/api/youtube/bagla", () => yanit(200, youtube.oauth.durum()));
  app.post("/api/youtube/bagla/iptal", async (c) => {
    const g = await govdeOku(c, BaglaGirdisi);
    if (g instanceof Response) return g;
    youtube.oauth.baglamayiIptalEt();
    return yanit(200, { durum: "yok" });
  });
  app.post("/api/youtube/kanal/:kanal_kimligi/kaldir", async (c) => {
    const kimlik = KanalKimligi.safeParse(c.req.param("kanal_kimligi")).data;
    if (kimlik === undefined) throw new GecersizGirdi("geçersiz YouTube kanal kimliği");
    const g = await govdeOku(c, KaldirGirdisi);
    if (g instanceof Response) return g;
    if (g.onay !== kimlik) throw new GecersizGirdi("onay kanal kimliğiyle eşleşmiyor", "onay_tutmadi");
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    await youtube.oauth.kaldir(kimlik);
    return yanit(200, { kaldirildi: true });
  });
  app.post("/api/is/:ad/yukle", async (c) => {
    const isAdi = c.req.param("ad");
    if (!adGecerli(isAdi)) throw new GecersizGirdi("geçersiz iş adı");
    const g = await govdeOku(c, YukleGirdisi);
    if (g instanceof Response) return g;
    if (g.onay !== isAdi) throw new GecersizGirdi("onay iş adıyla eşleşmiyor", "onay_tutmadi");
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    const kayit = b.is.oku(isAdi, false);
    if (kayit === null) throw new Bulunamadi("iş bulunamadı");
    return yanit(202, await youtube.baslat(isAdi, kayit, g, c.var.kanal, bekleyenYayinSecimleri.get(isAdi)));
  });
  app.get("/api/is/:ad/yukleme", (c) => {
    const isAdi = c.req.param("ad");
    if (!adGecerli(isAdi)) throw new GecersizGirdi("geçersiz iş adı");
    const kayit = b.is.oku(isAdi, false);
    if (kayit === null) throw new Bulunamadi("iş bulunamadı");
    return yanit(200, youtube.yuklemeDurumu(isAdi, kayit));
  });

  // ---- önceki videolar: uygulamanın üretmediği inceleme paketleri (salt okunur) ----
  // Uygulamanın bir işinin `paket` alanı aynı gerçek yolu gösteriyorsa o paket burada yoktur (iş ekranı gösterir).
  const dislama = (bekleyenleriYaz = true): Dislama => {
    const yollar: (string | null)[] = [];
    for (const adi of b.is.listele(bekleyenleriYaz)) {
      try {
        yollar.push(b.is.oku(adi, bekleyenleriYaz)?.paket ?? null);
      } catch {
        /* bozuk iş kaydı listeyi bozmaz */
      }
    }
    return { yollar: uygulamaPaketleri(yollar), kayit: (ad) => b.is.oku(ad, bekleyenleriYaz) };
  };
  const paketKimligi = (c: Context): string => {
    const kimlik = c.req.param("kimlik") ?? "";
    if (kimlikCoz(kimlik) === null) throw new Bulunamadi("paket bulunamadı");
    return kimlik;
  };

  const silme = new IsSilme({
    k: b.k, is: {
      oku: b.is.oku.bind(b.is),
      unut: b.is.unut === undefined ? undefined : (ad) => {
        b.is.unut?.(ad);
        bekleyenYayinSecimleri.delete(ad);
      },
    }, sira: b.sira, todolar, kilitli: () => b.butunluk.kilitli,
    dislama: () => dislama(false),
  });

  app.post("/api/is/:ad/ad", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, IsAdiGirdisi);
    if (g instanceof Response) return g;
    if (!b.is.basligiAyarla) throw new Error("iş başlığı yazılamadı");
    return yanit(200, b.is.basligiAyarla(isAdi, g.baslik));
  });
  app.get("/api/is/:ad/silme-onizleme", async (c) => yanit(200, await silme.isOnizle(ad(c, "ad", "iş adı"))));
  app.post("/api/is/:ad/sil", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    silme.isSilmeKaydi(isAdi);
    const g = await govdeOku(c, SilmeGirdisi);
    return g instanceof Response ? g : yanit(200, await silme.isSil(isAdi, g.onay));
  });
  app.get("/api/paket/:kimlik/silme-onizleme", async (c) => yanit(200, await silme.paketOnizle(paketKimligi(c))));
  app.post("/api/paket/:kimlik/sil", async (c) => {
    const kimlik = paketKimligi(c);
    const g = await govdeOku(c, SilmeGirdisi);
    return g instanceof Response ? g : yanit(200, await silme.paketSil(kimlik, g.onay));
  });

  app.get("/api/paketler", () => yanit(200, { paketler: paketleriListele(b.k, dislama()) }));

  app.get("/api/paket/:kimlik", (c) => {
    const p = paketOku(b.k, paketKimligi(c), dislama());
    if (p === null) throw new Bulunamadi("paket bulunamadı");
    return yanit(200, { ...p, yukleme: paketYuklemesi(yuklemeler(), p.kimlik) });
  });

  app.get("/api/paket/:kimlik/medya/:anahtar", (c) => {
    const kimlik = paketKimligi(c);
    const p = paketBul(b.k, kimlik, dislama());
    if (p === null) throw new Bulunamadi("paket bulunamadı");
    const { yol, tur } = paketMedyaYolu(b.k, kimlik, p.ad, c.req.param("anahtar") ?? "");
    if (!tamAdVar(path.dirname(yol), path.basename(yol))) throw new Bulunamadi("medya bulunamadı"); // harf büyüklüğü uyuşmayan ad sayılmaz
    return medyaYaniti(yol, tur, c.req.header("range"));
  });

  app.get("/api/stiller", () => yanit(200, stiller(b.k.depo)));
  app.get("/api/marka", () => yanit(200, marka.durum()));
  app.post("/api/marka", async (c) => {
    const g = await govdeOku(c, MarkaGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    if (g.sfx?.kimlik != null) {
      await sfxKimliginiDogrula(b.motor, g.sfx.kimlik);
      if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    }
    return yanit(200, marka.ayarla(g));
  });

  const todoListesi = () => yanit(200, {
    ogeler: todolar.listele(),
    oneriler: todoOnerileri(b.k, b.is.listele(false), (adi) => b.is.oku(adi, false)),
  });
  app.get("/api/todolar", todoListesi);
  app.post("/api/todolar", async (c) => {
    const g = await govdeOku(c, TodoEkleGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    todolar.ekle(g);
    return todoListesi();
  });
  app.post("/api/todolar/:kimlik", async (c) => {
    const g = await govdeOku(c, TodoGuncelleGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    todolar.guncelle(c.req.param("kimlik"), g);
    return todoListesi();
  });
  app.post("/api/todolar/:kimlik/sil", async (c) => {
    const g = await govdeOku(c, z.strictObject({}));
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    todolar.sil(c.req.param("kimlik"));
    return todoListesi();
  });

  app.get("/api/muzik", async () => {
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(200, await b.motor.muzikListe());
  });
  app.get("/api/muzik/:kimlik/medya", (c) => {
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return muzikMedyaYaniti(b.motor, muzikKimligi(c.req.param("kimlik")), c.req.header("range"));
  });
  app.post("/api/muzik/al", async (c) => {
    const g = await govdeOku(c, MuzikAlGirdisi);
    if (g instanceof Response) return g;
    if (g.lisans.tur.trim() === "" || g.lisans.kaynak.trim() === "") throw new Reddedildi("lisans türü ve kaynağı boş olamaz");
    const liste = await b.sira.ekle("muzik:al", async (sinyal) => {
      if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
      try {
        return await b.motor.muzikAl(g, sinyal);
      } catch (h) {
        if (h instanceof MotorHatasi && h.kod === 2) throw new Reddedildi(h.sonSatirlar.at(-1) ?? h.message);
        throw h;
      }
    });
    return yanit(200, liste);
  });
  app.post("/api/muzik/:kimlik/sil", async (c) => {
    const kimlik = muzikKimligi(c.req.param("kimlik"));
    const g = await govdeOku(c, z.strictObject({}));
    if (g instanceof Response) return g;
    const liste = await b.sira.ekle("muzik:sil", async (sinyal) => {
      if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
      try {
        return await b.motor.muzikSil(kimlik, sinyal);
      } catch (h) {
        if (h instanceof MotorHatasi && h.kod === 3) throw new Cakisma(h.sonSatirlar.at(-1) ?? h.message, "kullanimda");
        throw h;
      }
    });
    return yanit(200, liste);
  });

  // ---- v3 salt okunur uçlar (docs/api-v3.md 4.2, 4.3, 4.4, 4.12, 4.13) ----
  // Süre tahmini ve özgünlük için diğer kayıtlar: en yeni güncellenenden başlayarak, 10 sn önbellek.
  type GecmisKaydi = { ad: string; kayit: IsKaydi };
  let gecmisOnbellek: { zaman: number; kayitlar: GecmisKaydi[] } | null = null;
  const gecmisKayitlari = (): GecmisKaydi[] => {
    const simdi = Date.now();
    if (gecmisOnbellek !== null && simdi >= gecmisOnbellek.zaman && simdi - gecmisOnbellek.zaman < TAHMIN_ONBELLEK_MS) return gecmisOnbellek.kayitlar;
    const okunan: (GecmisKaydi & { guncelleme: number })[] = [];
    for (const adi of b.is.listele(false)) {
      try {
        const x = b.is.oku(adi, false);
        if (x === null) continue;
        const g = Date.parse(x.guncelleme);
        okunan.push({ ad: adi, kayit: x, guncelleme: Number.isFinite(g) ? g : 0 });
      } catch {
        /* bozuk kayıt tahmini bozmaz */
      }
    }
    okunan.sort((p, q) => q.guncelleme - p.guncelleme || (p.ad < q.ad ? -1 : 1));
    const kayitlar = okunan.map(({ ad, kayit }) => ({ ad, kayit })); // en yeniden eskiye; sınır istekte (bu iş çıkarıldıktan sonra) uygulanır
    gecmisOnbellek = { zaman: simdi, kayitlar };
    return kayitlar;
  };

  const isSureleri = (isAdi: string, kayit: IsKaydi) => surelerOlustur(
    kayit,
    gecmisKayitlari().filter((x) => x.ad !== isAdi).slice(0, SURE_DIGER_IS_AZAMI).map((x) => x.kayit),
  );

  app.get("/api/is/:ad/sureler", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const kayit = b.is.oku(isAdi);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${isAdi}`);
    return yanit(200, isSureleri(isAdi, kayit));
  });

  const kuyrukYaniti = (c: Context<KanalBaglami>) => {
    const kanal = c.var.kanal.kimlik;
    if (c.var.kanal.uretim_turu === "animasyon") return yanit(200, { calisan: null, calisanlar: [], bekleyenler: [] });
    const kayitlar = new Map<string, IsKaydi | null>();
    const oku = (isAdi: string): IsKaydi | null => {
      if (!kayitlar.has(isAdi)) {
        try {
          kayitlar.set(isAdi, b.is.oku(isAdi, false));
        } catch {
          kayitlar.set(isAdi, null);
        }
      }
      return kayitlar.get(isAdi) ?? null;
    };
    const satir = (etiket: string, sira: number, serit: Serit | null) => {
      const [onek, hedef] = etiket.split(":", 2);
      const tur = KuyrukTuru.safeParse(onek).data ?? "diger";
      const ad = tur === "diger" ? null : hedef || null;
      const isGirisi = tur === "is" || tur === "taslak" || tur === "varyant" || tur === "muzik-degisim" || tur === "cekim-yeniden" || tur === "yayin_oner";
      const kayit = isGirisi && ad !== null && adGecerli(ad) ? oku(ad) : null;
      let tahmin_ms: number | null = null;
      if (tur === "is" && kayit !== null && ad !== null) {
        const kalan = new Set<string>(ADIMLAR.filter((adim) => kayit.adimlar[adim] !== "bitti"));
        const tahmin = isSureleri(ad, kayit).tahmin.filter(({ adim }) => kalan.has(adim));
        if (tahmin.length > 0) tahmin_ms = tahmin.reduce((toplam, adim) => toplam + adim.ortanca_ms, 0);
      }
      return { etiket, kanal, tur, ad, baslik: kayit?.baslik ?? null, sira, serit, asama: tur === "is" ? kayit?.asama ?? null : null, tahmin_ms };
    };
    const calisanlar = b.sira.calisanlar().filter(({ etiket }) => kesitSiraGirdisi(etiket)).map(({ etiket, serit }) => satir(etiket, 0, serit));
    const calisan = b.sira.calisan();
    return yanit(200, {
      calisan: calisan !== null && kesitSiraGirdisi(calisan) ? calisanlar[0] ?? null : null,
      calisanlar,
      bekleyenler: b.sira.bekleyenler().filter(kesitSiraGirdisi).map((etiket, i) => satir(etiket, i + 1, null)),
    });
  };
  app.get("/api/kuyruk", kuyrukYaniti);
  app.post("/api/kuyruk/sirala", async (c) => {
    const g = await govdeOku(c, KuyrukSiralaGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    if (c.var.kanal.uretim_turu === "kesit") {
      const bekleyenler = b.sira.bekleyenler();
      if (g.etiketler.length !== bekleyenler.filter(kesitSiraGirdisi).length || !g.etiketler.every(kesitSiraGirdisi)) {
        throw new Cakisma("bekleyen kuyruk değişti", "kuyruk_degisti");
      }
      let i = 0;
      b.sira.sirala(bekleyenler.map((etiket) => kesitSiraGirdisi(etiket) ? g.etiketler[i++]! : etiket));
    } else if (g.etiketler.length !== 0) throw new Cakisma("bekleyen kuyruk değişti", "kuyruk_degisti");
    return kuyrukYaniti(c);
  });

  const isKontrolu = (isAdi: string, kayit: IsKaydi): KontrolYaniti => {
    const kt = kayit.adimlar?.kontrol;
    const okunur = kt === "bitti" || kt === "hata" || (kayit.durum === "bitti" && kayit.paket != null);
    // Kurcalanmış işin raporuna güvenilmez.
    const dizin = okunur && kayit.kurcalandi !== true ? guvenliIsDizini(b.k, isAdi) : null;
    if (dizin === null) return bosKontrol();
    const yol = path.join(dizin, "KONTROL.md");
    // Rapor son kontrol koşusundan ESKİYSE (kontrol yeniden koşuyor ya da çöktü; dosya önceki turdan kalmış) gösterilmez.
    const sonKontrol = [...(kayit.adim_sureleri ?? [])].reverse().find((e) => e.adim === "kontrol");
    if (sonKontrol !== undefined) {
      const bas = Date.parse(sonKontrol.baslangic);
      try {
        if (Number.isFinite(bas) && fs.lstatSync(yol).mtimeMs < bas) return bosKontrol();
      } catch {
        return bosKontrol();
      }
    }
    return kontrolDosyasiOku(yol);
  };

  app.get("/api/is/:ad/kontrol", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const kayit = b.is.oku(isAdi);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${isAdi}`);
    return yanit(200, isKontrolu(isAdi, kayit));
  });

  app.get("/api/paket/:kimlik/kontrol", (c) => {
    const p = paketBul(b.k, paketKimligi(c), dislama());
    if (p === null) throw new Bulunamadi("paket bulunamadı");
    const r: KontrolYaniti = kontrolDosyasiOku(path.join(p.dizin, "KONTROL.md"));
    return yanit(200, r);
  });

  app.get("/api/is/:ad/cekimler", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const kayit = b.is.oku(isAdi, false);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${isAdi}`);
    return yanit(200, cekimlerOku(b.k, isAdi, kayit));
  });

  app.get("/api/is/:ad/ozgunluk", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const kayit = b.is.oku(isAdi, false);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${isAdi}`);
    return yanit(200, ozgunlukOlustur(b.k, isAdi, kayit, gecmisKayitlari));
  });

  app.get("/api/konu/:grup/karsilastir", (c) => {
    const grup = ad(c, "grup", "konu grubu");
    const kardesKayitlari = kardesler(grup, b.is.listele(false), (adi) => b.is.oku(adi, false));
    if (kardesKayitlari.length === 0) throw new Bulunamadi(`konu grubu bulunamadı: ${grup}`);
    const olcumler = kardesKayitlari.map(({ ad, kayit }) => {
      const tablo = kayit.kurcalandi ? null : donmusTabloOku(b.k, ad, kayit);
      return { ad, kayit, sure: tablo?.ayar.sure, araliklar: kaynakAraliklari(b.k, ad, tablo) };
    });
    const isler = olcumler.map(({ ad, kayit, sure, araliklar }) => {
      const okunanMetin = !kayit.kurcalandi && kayit.onayli_metin_sha && guvenliIsDizini(b.k, ad) !== null
        ? b.is.onayliMetinOku(ad, false) : null;
      const kanca = okunanMetin ? kancayiAyir(okunanMetin, kayit.oyun).kanca || null : null;
      const kontrol = isKontrolu(ad, kayit);
      const ozgunluk = kayit.kurcalandi ? [] : ozgunlukOlustur(b.k, ad, kayit, () => []).olcumler
        .map(({ ad, deger, birim }) => ({ ad, deger, birim }));
      let kaynak_ortusme: number | null = null;
      if (araliklar !== null) {
        for (const diger of olcumler) {
          if (diger.ad === ad || diger.araliklar === null) continue;
          kaynak_ortusme = Math.max(kaynak_ortusme ?? 0, ortusme(araliklar, diger.araliklar));
        }
      }
      return {
        ad, baslik: kayit.baslik, asama: kayit.asama, durum: kayit.durum, kanca,
        sure: typeof sure === "number" && Number.isFinite(sure) && sure > 0 ? sure : null,
        kontrol: kontrol.var ? { dusen: kontrol.dusen.length, uyari: kontrol.uyari.length } : null,
        ozgunluk, kaynak_ortusme,
      };
    });
    return yanit(200, { grup, isler });
  });

  app.post("/api/is/:ad/taslak", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, z.strictObject({}));
    if (g instanceof Response) return g;
    return yanit(202, b.is.taslakIste(isAdi));
  });

  app.get("/api/is/:ad/taslak", (c) => yanit(200, b.is.taslakDurumu(ad(c, "ad", "iş adı"))));

  // Bakım: yürüyüş pahalıdır; sonuç 10 sn önbelleğe alınır, eşzamanlı istekler tek yürüyüşü paylaşır.
  let bakimOnbellek: { zaman: number; sonuc: Promise<BakimYaniti> } | null = null;
  const bakimIsKaydi = (ad: string): IsKaydi | null => {
    try {
      return b.is.oku(ad, false);
    } catch {
      return null;
    }
  };
  app.get("/api/bakim", async (c) => {
    const simdi = Date.now();
    if (bakimOnbellek === null || simdi - bakimOnbellek.zaman >= BAKIM_ONBELLEK_MS || simdi < bakimOnbellek.zaman) {
      const kayit = {
        zaman: simdi,
        sonuc: bakimOlc(b.k, {
          ...b.bakimSiniri,
          durum: (adi) => bakimIsKaydi(adi)?.durum ?? null,
          bitti: (adi) => bakimIsKaydi(adi)?.asama === "bitti",
        }),
      };
      kayit.sonuc.catch(() => {
        if (bakimOnbellek === kayit) bakimOnbellek = null; // hata önbelleğe alınmaz
      });
      bakimOnbellek = kayit;
    }
    const sonuc = await bakimOnbellek.sonuc;
    const kayitlar = yuklemeler();
    return yanit(200, { ...sonuc, isler: sonuc.isler.map((is) => ({
      ...is,
      yuklendi: kayitlar.size > 0 && isYuklemesi(kayitlar, bakimIsKaydi(is.ad)) !== null,
    })) });
  });

  app.post("/api/bakim/temizle", async (c) => {
    const g = await govdeOku(c, BakimTemizleGirdisi);
    if (g instanceof Response) return g;
    const { anahtarlar, isler } = g;
    if (!isler?.length) throw new GecersizGirdi("temizlenecek işleri seç");
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    void b.sira.ekle("bakim", async (sinyal) => {
      try {
        if (b.butunluk.kilitli || sinyal.aborted) return;
        const kaynak = anahtarlar.includes("kaynaklar");
        const ara = anahtarlar.includes("ara");
        if (!kaynak && !ara) return;
        for (const ad of new Set(isler)) {
          if (bakimIsKaydi(ad)?.asama !== "bitti" || isKosusuVar(b.sira, ad)) continue;
          bakimDosyalariniSil(b.k, ad, kaynak, ara);
          for (const kimlik of VaryantKimligi.options) {
            const varyantAd = varyantIsAdi(ad, kimlik);
            try {
              varyantArtiklariniSil(b.k, varyantAd);
            } catch (h) {
              console.warn(`varyant bakım temizliği tamamlanamadı (${varyantAd}): ${h instanceof Error ? h.name : typeof h}`);
            }
          }
        }
      } finally {
        bakimOnbellek = null;
      }
    }).catch(() => undefined);
    return yanit(202, { kabul: true });
  });

  app.get("/api/is/:ad/olaylar", (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const sonra = sonraCoz(c);
    if (b.is.oku(isAdi) === null) throw new Bulunamadi(`iş bulunamadı: ${isAdi}`);
    return akis(c, isKanali(isAdi), (s) => olaylariOku(b.k, isAdi, s), sonra);
  });

  app.post("/api/is/:ad/metin-duzelt", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, DuzeltGirdisi);
    if (g instanceof Response) return g;
    return yanit(200, b.is.metniDuzelt(isAdi, g.not));
  });

  app.post("/api/is/:ad/metin-onayla", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, OnayGirdisi);
    if (g instanceof Response) return g;
    // 202: istek kabul edildi (doğrulama/rezervasyon/sha denetimi tamam); karar olay akışında ve GET /api/is/:ad'de.
    return yanit(202, await b.is.metniOnayla(isAdi, g.metin, g.uyarilari_kabul ?? false, g.taslak_sha));
  });

  app.post("/api/is/:ad/durdur", (c) => yanit(200, b.is.durdur(ad(c, "ad", "iş adı"))));
  app.post("/api/is/:ad/surdur", async (c) => {
    const isAdi = ad(c, "ad", "iş adı");
    const g = await govdeOku(c, SurdurGirdisi, true);
    return g instanceof Response ? g : yanit(200, b.is.surdur(isAdi, g));
  });

  // `plak_arkasi` durağan listede değildir: PA uçlarını açan bayrakla (ayar.json > animasyon.plak_arkasi_acik) aynı kaynak.
  app.get("/api/yetenekler", () => yanit(200, {
    surum: API_SURUMU,
    ozellikler: [...OZELLIKLER, ...(b.animasyon?.pa.acik === true ? ["plak_arkasi"] : [])],
  }));

  app.get("/api/ajan/modeller", () => yanit(200, b.modeller.durum()));
  app.post("/api/ajan/modeller", async (c) => {
    const g = await govdeOku(c, ModelGirdisi);
    if (g instanceof Response) return g;
    return yanit(200, b.modeller.ayarla({ ...(g.genel !== undefined ? { genel: g.genel } : {}), ...(g.asamalar !== undefined ? { asamalar: g.asamalar } : {}) }));
  });

  app.get("/api/oncelik", () => yanit(200, oncelik.durum()));
  app.post("/api/oncelik", async (c) => {
    const g = await govdeOku(c, OncelikGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(200, oncelik.ayarla(g.kip));
  });

  app.get("/api/uretim", () => yanit(200, uretimAyari.durum()));
  app.post("/api/uretim", async (c) => {
    const g = await govdeOku(c, UretimGirdisi);
    if (g instanceof Response) return g;
    if (b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    return yanit(200, uretimAyari.ayarla(g));
  });

  // ---- SSE ----
  // Last-Event-ID başlığı ?sonra=N'yi yener.
  function sonraCoz(c: Context): number {
    const baslik = c.req.header("last-event-id");
    if (baslik !== undefined && baslik !== "") return tamSayi(baslik, "Last-Event-ID");
    const q = c.req.query("sonra");
    return q === undefined ? 0 : tamSayi(q, "sonra");
  }

  function akis(c: Context, kanal: string, gunluk: (sonra: number) => Olay[], sonra: number): Response {
    if (acikAkis >= azamiAkis) return yanit(429, { hata: "çok fazla açık canlı akış" });
    acikAkis++;
    const kodla = new TextEncoder();
    let ctrl: ReadableStreamDefaultController<Uint8Array> | undefined;
    const tampon: Olay[] = [];
    let son = sonra;
    let bitti = false;
    let zamanlayici: ReturnType<typeof setInterval> | undefined;
    let abonelik: (() => void) | undefined;

    const temizle = (): void => {
      if (bitti) return;
      bitti = true;
      abonelik?.();
      if (zamanlayici !== undefined) clearInterval(zamanlayici);
      acikAkis--;
      try {
        ctrl?.close();
      } catch {
        /* zaten kapalı */
      }
    };
    const yaz = (metin: string): void => {
      if (bitti || ctrl === undefined) return;
      try {
        ctrl.enqueue(kodla.encode(metin));
      } catch {
        temizle();
      }
    };
    const gonder = (o: Olay): void => {
      let id = "";
      if (o.sira !== NUMARASIZ_OLAY) {
        if (o.sira <= son) return; // yineleme (günlük + canlı çakışması) bir kez gider
        son = o.sira;
        id = `id: ${o.sira}\n`;
      }
      yaz(`${id}event: olay\ndata: ${JSON.stringify(o)}\n\n`);
    };

    // Önce abone ol, sonra günlüğü oku: arada kaçan olay olmaz (eşzamanlı blok); çakışanlar sira ile ayıklanır.
    abonelik = b.yayin.abone(kanal, (o) => (ctrl === undefined ? tampon.push(o) : gonder(o)));
    let gecmis: Olay[];
    try {
      gecmis = gunluk(sonra);
    } catch (e) {
      temizle();
      throw e;
    }
    const govde = new ReadableStream<Uint8Array>({
      start(k) {
        ctrl = k;
        for (const o of gecmis) gonder(o);
        for (const o of tampon.splice(0)) gonder(o);
        zamanlayici = setInterval(() => yaz(": kalp atışı\n\n"), b.kalpAtisiMs ?? KALP_ATISI_MS);
        zamanlayici.unref?.();
      },
      cancel() {
        temizle();
      },
    });
    c.req.raw.signal.addEventListener("abort", temizle, { once: true });
    return new Response(govde, { status: 200, headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store" } });
  }

  app.notFound(() => yanit(404, { hata: "bulunamadı" }));

  app.onError((e) => {
    if (e instanceof BolumAcmaHatasi || e instanceof AnimasyonAracHatasi) return yanit(500, { hata: e.message });
    if (e instanceof YoutubeHatasi) return yanit(e.durum, { hata: e.message, kod: e.kod });
    const durum = hataKodu(e);
    if (durum !== null) {
      const kod = e instanceof Cakisma || e instanceof GecersizGirdi || e instanceof Reddedildi ? e.kod : undefined;
      const cumleler = e instanceof Cakisma ? e.cumleler : undefined;
      return yanit(durum, { hata: e.message, ...(kod !== undefined ? { kod } : {}), ...(cumleler === undefined ? {} : { cumleler }) });
    }
    // Yalnız hata türü yazılır: iletide yol/sır olabilir, URL'de belirteç olabilir.
    console.error(`sunucu hatası: ${e instanceof Error ? e.name : typeof e}`);
    return yanit(500, { hata: "sunucu hatası" });
  });

  return app;
}
