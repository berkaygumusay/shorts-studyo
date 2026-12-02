import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { KILIT_ILETISI } from "./butunluk.js";
import { duzDosyaOku } from "./duz-dosya.js";
import { isSiliniyor, isSilmeGunluguYolu, silinenIsAdi, SILINEN_ONEKI } from "./durum.js";
import { AltyapiHatasi, Bulunamadi, Cakisma, GecersizGirdi, Kilitli } from "./hatalar.js";
import { tasimaGunluguYolu, tasimaYedegiKaldiMi } from "./hazirlik-alani.js";
import { isKosusuVar, type IsAkisi } from "./is-akisi.js";
import { kimlikCoz, paketBul, paketSilmeGunluguYolu, uygulamaninPaketiMi, type Dislama } from "./paketler.js";
import type { Sira } from "./sira.js";
import type { Todolar } from "./todolar.js";
import type { IsKaydi } from "./tipler.js";
import { VaryantKimligi, varyantIsAdi } from "./varyantlar.js";
import { adGecerli, gercekYol, icinde, type Kokler } from "./yollar.js";

const YOUTUBE_UYARISI = "YouTube'a yüklenmiş videolar silinmez; yalnız bu bilgisayardaki kopyalar silinir";
const GunlukAlanlari = {
  hedefler: z.array(z.string()),
  zaman: z.union([z.iso.datetime({ offset: true }), z.number().int().nonnegative(), z.string().regex(/^\d+$/)]),
};
const IsGunlugu = z.strictObject({ ad: z.string().refine(adGecerli), ...GunlukAlanlari });
const PaketGunlugu = z.strictObject({ kimlik: z.string().refine((d) => kimlikCoz(d) !== null), ...GunlukAlanlari });
type Gunluk = z.infer<typeof IsGunlugu> | z.infer<typeof PaketGunlugu>;
type Hedef = { kok: string; yol: string };
type Oge = { yol: string; tur: "dizin" | "dosya"; boyut: number | null };

export const IsAdiGirdisi = z.strictObject({
  baslik: z.string().trim().refine((s) => {
    const uzunluk = [...s].length;
    return uzunluk >= 1 && uzunluk <= 120 && !/[\u0000-\u001F\u007F]/u.test(s);
  }),
});
export const SilmeGirdisi = z.strictObject({ onay: z.string() });

function adlar(kok: string): string[] {
  try {
    return fs.readdirSync(kok).sort();
  } catch (h) {
    const kod = (h as NodeJS.ErrnoException).code;
    if (kod === "ENOENT" || kod === "ENOTDIR") return [];
    throw h;
  }
}

function isDizinAdlari(ad: string): string[] {
  return [ad, ...VaryantKimligi.options.map((v) => varyantIsAdi(ad, v))];
}

/** `<ad>-v-N` adlı ama `is.json`'u olan dizin gerçek bir iştir; varyant artığı sayılmaz. */
function gercekIsDiziniMi(yol: string): boolean {
  return fs.lstatSync(path.join(yol, "is.json"), { throwIfNoEntry: false }) !== undefined;
}

/** Ad desenine uyan paket yalnız işin oluşturulduğu günden (saat dilimi payı 1 gün) sonraysa işe aittir. */
function paketTarihiUygun(tarih: string, olusturma: string | undefined): boolean {
  if (!olusturma) return false;
  const t = Date.parse(olusturma);
  if (Number.isNaN(t)) return false;
  return tarih >= new Date(t - 86_400_000).toISOString().slice(0, 10);
}

function guvenliDizin({ kok, yol }: Hedef, st: fs.Stats | undefined): boolean {
  return st?.isDirectory() === true && path.dirname(yol) === kok && fs.realpathSync.native(yol) === yol;
}

function isHedefleri(k: Kokler, ad: string, kayit: IsKaydi): { isler: Hedef[]; paketler: Hedef[] } {
  const islerKoku = gercekYol(k.isler);
  const paketKoku = gercekYol(k.inceleme);
  const isler = isDizinAdlari(ad).map((dizin) => ({ kok: islerKoku, yol: path.join(islerKoku, dizin) }))
    .filter(({ yol }) => fs.lstatSync(yol, { throwIfNoEntry: false }) !== undefined)
    .filter(({ yol }) => path.basename(yol) === ad || !gercekIsDiziniMi(yol));
  const paketler = new Map<string, Hedef>();

  if (kayit.paket) {
    const yol = path.resolve(k.depo, kayit.paket);
    const kimlik = path.basename(yol);
    if (kimlikCoz(kimlik)?.ad === ad && gercekYol(path.dirname(yol)) === paketKoku) {
      const hedef = { kok: paketKoku, yol: path.join(paketKoku, kimlik) };
      if (fs.lstatSync(hedef.yol, { throwIfNoEntry: false }) !== undefined) paketler.set(kimlik, hedef);
    }
  }
  for (const kimlik of adlar(paketKoku)) {
    const coz = kimlikCoz(kimlik);
    if (paketler.has(kimlik) || coz?.ad !== ad || !paketTarihiUygun(coz.tarih, kayit.olusturma)) continue;
    const hedef = { kok: paketKoku, yol: path.join(paketKoku, kimlik) };
    if (guvenliDizin(hedef, fs.lstatSync(hedef.yol, { throwIfNoEntry: false }))) paketler.set(kimlik, hedef);
  }
  return { isler, paketler: [...paketler.values()] };
}

async function boyutOlc(yol: string): Promise<number | null> {
  let toplam = 0;
  const yigin = [yol];
  try {
    while (yigin.length > 0) {
      const girdi = yigin.pop()!;
      const st = await fs.promises.lstat(girdi);
      if (st.isDirectory()) {
        for (const ad of await fs.promises.readdir(girdi)) yigin.push(path.join(girdi, ad));
      } else if (!st.isSymbolicLink()) {
        toplam += st.size;
      }
    }
    return toplam;
  } catch {
    return null;
  }
}

async function ogeleriOlc(k: Kokler, kok: string, hedefler: Hedef[]): Promise<Oge[]> {
  const goreliKok = icinde(kok, k.depo) ? path.relative(k.depo, kok) : path.basename(kok);
  const ogeler: Oge[] = [];
  for (const hedef of hedefler) {
    if (!guvenliDizin(hedef, fs.lstatSync(hedef.yol, { throwIfNoEntry: false }))) continue;
    const yol = path.join(goreliKok, path.basename(hedef.yol)).split(path.sep).join("/");
    ogeler.push({ yol, tur: "dizin", boyut: await boyutOlc(hedef.yol) });
  }
  return ogeler;
}

function onizleme(ogeler: Oge[], uyari: string[]) {
  return { ogeler, toplam_bayt: ogeler.reduce((toplam, oge) => toplam + (oge.boyut ?? 0), 0), uyari };
}

function gunlukYaz(yol: string, gunluk: Gunluk): void {
  const gecici = `${yol}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(gecici, JSON.stringify(gunluk), { flag: "wx" });
    fs.renameSync(gecici, yol);
  } catch (h) {
    fs.rmSync(gecici, { force: true });
    throw h;
  }
}

class GuvensizHedef extends AltyapiHatasi {
  constructor() {
    super("silme hedefi beklenen dizin değil");
  }
}

function hedefiTasi(hedef: Hedef, zaman: Gunluk["zaman"]): string | null {
  const st = fs.lstatSync(hedef.yol, { throwIfNoEntry: false });
  if (st === undefined) return null;
  if (!guvenliDizin(hedef, st)) throw new GuvensizHedef();
  const artik = path.join(hedef.kok, `${SILINEN_ONEKI}${path.basename(hedef.yol)}-${zaman}`);
  if (fs.lstatSync(artik, { throwIfNoEntry: false }) !== undefined) throw new GuvensizHedef();
  fs.renameSync(hedef.yol, artik);
  return artik;
}

async function hedefleriSil(yol: string, gunluk: Gunluk, hedefler: Hedef[]): Promise<boolean> {
  gunluk.hedefler = hedefler.filter((h) => guvenliDizin(h, fs.lstatSync(h.yol, { throwIfNoEntry: false }))).map((h) => h.yol);
  fs.mkdirSync(path.dirname(yol), { recursive: true });
  gunlukYaz(yol, gunluk);
  let atlandi = false;
  for (const hedef of hedefler) {
    if (!gunluk.hedefler.includes(hedef.yol)) {
      atlandi = true; // güvensiz hedef silinmez; ötekiler yine silinir
      continue;
    }
    let artik: string | null;
    try {
      artik = hedefiTasi(hedef, gunluk.zaman);
    } catch (h) {
      if (!(h instanceof GuvensizHedef)) throw h;
      gunluk.hedefler = gunluk.hedefler.filter((p) => p !== hedef.yol);
      gunlukYaz(yol, gunluk);
      atlandi = true;
      continue;
    }
    gunluk.hedefler = gunluk.hedefler.filter((p) => p !== hedef.yol);
    gunlukYaz(yol, gunluk);
    if (artik !== null) await fs.promises.rm(artik, { recursive: true, force: true });
  }
  return atlandi;
}

type SilmeBagimliliklari = {
  k: Kokler;
  is: Pick<IsAkisi, "oku"> & Partial<Pick<IsAkisi, "unut">>;
  sira: Sira;
  kilitli: () => boolean;
  todolar: Todolar;
  dislama: () => Dislama;
};

export class IsSilme {
  constructor(private readonly b: SilmeBagimliliklari) {}

  private isKaydi(ad: string): IsKaydi {
    const kayit = this.b.is.oku(ad, false);
    if (kayit === null) throw new Bulunamadi(`iş bulunamadı: ${ad}`);
    return kayit;
  }

  private paket(kimlik: string) {
    const dislama = this.b.dislama();
    const p = paketBul(this.b.k, kimlik, dislama);
    if (p !== null) return p;
    if (uygulamaninPaketiMi(this.b.k, kimlik, dislama)) throw new Cakisma("bu paket bir işe ait; işi silin", "is_paketi");
    throw new Bulunamadi("paket bulunamadı");
  }

  private kilitDenetle(): void {
    if (this.b.kilitli()) throw new Kilitli(KILIT_ILETISI);
  }

  isSilmeKaydi(ad: string): IsKaydi {
    if (this.b.sira.onKosuDurumu(`is:${ad}`) === "sirada") {
      throw new Cakisma("iş ön koşudan sonra sırada", "sirada");
    }
    if (fs.lstatSync(tasimaGunluguYolu(this.b.k.isler, ad), { throwIfNoEntry: false }) !== undefined) {
      throw new Cakisma("iş taşıması toparlanmayı bekliyor", "sirada");
    }
    if (isSiliniyor(this.b.k.isler, ad)) throw new Bulunamadi(`iş bulunamadı: ${ad}`);
    const kayit = this.isKaydi(ad);
    this.kilitDenetle();
    return kayit;
  }

  private sirayiDenetle(ad: string, haricEtiket?: string): void {
    const { sira } = this.b;
    if (isKosusuVar({ calisanlar: () => sira.calisanlar(), bekleyenler: () => [] }, ad, haricEtiket)) {
      throw new Cakisma("iş çalışıyor; önce durdurun", "calisiyor");
    }
    if (isKosusuVar({ calisanlar: () => [], bekleyenler: () => sira.bekleyenler() }, ad)) {
      throw new Cakisma("iş sırada; önce sıradan çıkarın", "sirada");
    }
  }

  private siraBosMu(): void {
    if (this.b.sira.calisanlar().length > 0) throw new Cakisma("başka bir iş sürüyor; bitince yeniden deneyin", "sira_mesgul");
  }

  async isOnizle(ad: string) {
    const { k } = this.b;
    const kayit = this.isKaydi(ad);
    const { isler, paketler } = isHedefleri(k, ad, kayit);
    const isOgeleri = await ogeleriOlc(k, k.isler, isler);
    const paketOgeleri = await ogeleriOlc(k, k.inceleme, paketler);
    const uyari = [YOUTUBE_UYARISI, "Keşif kaydı silinmez"];
    if (kayit.asama === "bitti") uyari.push("Bu konu taramada yeniden önerilmez (bitmiş iş)");
    return { ad, baslik: kayit.baslik, ...onizleme([...isOgeleri, ...paketOgeleri], uyari), paket_var: paketOgeleri.length > 0 };
  }

  async isSil(ad: string, onay: string) {
    this.isSilmeKaydi(ad);
    if (onay !== ad) throw new GecersizGirdi("onay iş adıyla eşleşmiyor", "onay_tutmadi");
    this.sirayiDenetle(ad);
    this.siraBosMu();

    const etiket = `sil:${ad}`;
    return this.b.sira.ekle(etiket, async (sinyal) => {
      const kayit = this.isSilmeKaydi(ad);
      this.sirayiDenetle(ad, etiket);
      if (sinyal.aborted) throw new Cakisma("silme iptal edildi");
      const { k } = this.b;
      const unut = this.b.is.unut?.bind(this.b.is);
      if (unut === undefined) throw new AltyapiHatasi("iş kaydı silinemedi");
      const { isler, paketler } = isHedefleri(k, ad, kayit);
      const yol = isSilmeGunluguYolu(gercekYol(k.isler), ad);
      let atlandi = false;
      try {
        atlandi = await hedefleriSil(yol, { ad, hedefler: [], zaman: new Date().toISOString() }, [...isler, ...paketler]);
      } finally {
        if (fs.lstatSync(yol, { throwIfNoEntry: false }) !== undefined) unut(ad);
      }
      this.b.todolar.isinTodolariniSil(ad);
      fs.unlinkSync(yol);
      if (atlandi) throw new GuvensizHedef();
      return { silindi: true, ad } as const;
    });
  }

  async paketOnizle(kimlik: string) {
    const p = this.paket(kimlik);
    const { k } = this.b;
    const ogeler = await ogeleriOlc(k, k.inceleme, [{ kok: path.dirname(p.dizin), yol: p.dizin }]);
    return { kimlik, ad: p.ad, ...onizleme(ogeler, [YOUTUBE_UYARISI]) };
  }

  async paketSil(kimlik: string, onay: string) {
    this.paket(kimlik);
    this.kilitDenetle();
    if (onay !== kimlik) throw new GecersizGirdi("onay paket kimliğiyle eşleşmiyor", "onay_tutmadi");
    this.siraBosMu();

    return this.b.sira.ekle(`sil-paket:${kimlik}`, async (sinyal) => {
      const p = this.paket(kimlik);
      this.kilitDenetle();
      if (sinyal.aborted) throw new Cakisma("silme iptal edildi");
      const kok = path.dirname(p.dizin);
      const yol = paketSilmeGunluguYolu(kok, kimlik);
      const atlandi = await hedefleriSil(yol, { kimlik, hedefler: [], zaman: new Date().toISOString() }, [{ kok, yol: p.dizin }]);
      fs.unlinkSync(yol);
      if (atlandi) throw new GuvensizHedef();
      return { silindi: true, kimlik } as const;
    });
  }
}

function gunlukHedefleri(gunluk: Gunluk, isler: string, inceleme: string): Hedef[] {
  const isAdlari = "ad" in gunluk ? isDizinAdlari(gunluk.ad) : [];
  return gunluk.hedefler.map((yol) => {
    const kok = path.dirname(yol);
    const ad = path.basename(yol);
    const uygun = (kok === isler && isAdlari.includes(ad) && ("ad" in gunluk && (ad === gunluk.ad || !gercekIsDiziniMi(yol)))) ||
      (kok === inceleme && ("ad" in gunluk ? kimlikCoz(ad)?.ad === gunluk.ad : ad === gunluk.kimlik));
    if (!uygun || path.join(kok, ad) !== yol) throw new GuvensizHedef();
    return { kok, yol };
  });
}

/** Tek örnek kilidi alındıktan sonra, sunucu ve yazma sırası başlamadan çağrılır. */
export function silmeleriToparla(k: Kokler, todolar: Pick<Todolar, "isinTodolariniSil">): void {
  const isler = gercekYol(k.isler);
  const inceleme = gercekYol(k.inceleme);
  for (const [kok, onek] of [[isler, ".silme-"], [inceleme, ".silme-paket-"]] as const) {
    for (const ad of adlar(kok)) {
      if (!ad.startsWith(onek) || !ad.endsWith(".json")) continue;
      const yol = path.join(kok, ad);
      try {
        const okuma = duzDosyaOku(yol);
        if (okuma.tur !== "dosya") throw new AltyapiHatasi("silme günlüğü okunamadı");
        const ham: unknown = JSON.parse(okuma.bytes.toString("utf8"));
        const gunluk = onek === ".silme-" ? IsGunlugu.parse(ham) : PaketGunlugu.parse(ham);
        const kimlik = "ad" in gunluk ? gunluk.ad : gunluk.kimlik;
        if (ad !== `${onek}${kimlik}.json`) throw new AltyapiHatasi("silme günlüğü adı geçersiz");
        // Taşıma yedeği duruyorsa silinmiş işi sonraki açılışın geri getirmemesi için kanıtı koru.
        if ("ad" in gunluk && tasimaYedegiKaldiMi(isler, gunluk.ad)) continue;
        for (const hedef of gunlukHedefleri(gunluk, isler, inceleme)) {
          let artik: string | null;
          try {
            artik = hedefiTasi(hedef, gunluk.zaman);
          } catch (h) {
            if (!(h instanceof GuvensizHedef)) throw h;
            console.warn("güvensiz silme hedefi atlandı");
            continue;
          }
          if (artik !== null) fs.rmSync(artik, { recursive: true, force: true });
        }
        if ("ad" in gunluk) todolar.isinTodolariniSil(gunluk.ad);
        fs.unlinkSync(yol);
      } catch {
        console.warn("silme günlüğü tamamlanamadı");
      }
    }
  }
  for (const kok of new Set([isler, inceleme])) {
    for (const ad of adlar(kok)) {
      if (!ad.startsWith(SILINEN_ONEKI)) continue;
      const yol = path.join(kok, ad);
      try {
        const is = kok === isler ? silinenIsAdi(ad) : undefined;
        if (is !== undefined && tasimaYedegiKaldiMi(isler, is)) continue;
        if (guvenliDizin({ kok, yol }, fs.lstatSync(yol, { throwIfNoEntry: false }))) {
          fs.rmSync(yol, { recursive: true, force: true });
        }
      } catch {
        console.warn("yarım silme temizliği tamamlanamadı");
      }
    }
  }
}
