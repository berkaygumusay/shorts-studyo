import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Ajan, AjanAsamasi } from "../ajan.js";
import { ajanOlaySuzgeci, okunurYollar } from "../ajan-izinleri.js";
import { KILIT_ILETISI, type Butunluk } from "../butunluk.js";
import { AjanCiktiHatasi, Bulunamadi, Cakisma, GecersizGirdi, Kilitli, Reddedildi } from "../hatalar.js";
import { NUMARASIZ_OLAY, type OlayYayini, type Sira } from "../sira.js";
import { OlaySemasi, type Olay } from "../tipler.js";
import { adGecerli } from "../yollar.js";
import {
  animasyonAraci, aracCiktisi, aracIletisi, bolumAltDizini, bolumBaytlari, bolumBuild, bolumDosyasiYaz, bolumJsonOku,
  bolumJsonYaz, lemoStilleri, type AracOrtami,
} from "./araclar.js";
import { bolumKanali, bolumOlaylari, bolumOku, bolumlerKoku, slug, type AnimasyonKanali, type PaBolumGirdisi } from "./bolumler.js";
import { VURUS_TIK_YOLU, bolumMedyaYaniti, bolumMedyalari, duzBolumMedyasi } from "./medya.js";
import { ANLATIM, SAY, bolumMetniOku } from "./metin.js";
import {
  DOGRULAMA, OLGULAR, dogrulamaGirdisi, dogrulamaOzeti, dogrulamaSonuclari, dogrulanmayanCumleler, olguEkranaUygun, olguYaniti, sha256,
} from "./pa-arastirma.js";
import { PA_AZAMI_KELIME, PA_OKUMA_KURALI, paYerlesim, taslakOku, type PaSesSureleri } from "./pa-yerlesim.js";
import { GorunenMetin, PA_YAZI_TIPLERI, PaAnlatim, PaDogrulama, PaMetin, PaOlgular, PaStilOnerileri, PaStilSecimi, PaYayin } from "./pa-semalar.js";
import { SES_EKSIK, UcretTahmini, ucretTahminEt, ucretYaniti } from "./ucret.js";
import { paDosyasi, paSablonKur, paSablonYolu } from "./pa-sablon.js";
import { SahneCiktisi, SahneKoduHatasi, sahneKoduYaz } from "./sahne-kodu.js";
import { PaSarki, sarkiHatasi, sarkiyiYokla, secilenSarkiyiKopyala } from "./pa-sarki.js";
import {
  kontrolSatirlari, paKontroller, paPaketOku, PaPaket, paYayinMetinleri, paYayinOlgulari, type PaKontrol,
  PA_ALT_METIN, PA_CAPTION, PA_CONTACT, PA_FINAL, PA_KAPAK, PA_KONTROLLER, PA_ONIZLEME, PA_PAKET,
} from "./pa-teslim.js";
import { ZamanCizelgesi, geciciZamanCizelgesi, PaVurus, paVurusOku, type PaVurusGirdisi } from "./pa-vurus.js";

const KAYIT = ".arayuz-uretim.json";
const BOLUM = "bolum.json";
const HARITA = "timeline.json";
const ONERILER = "stil/oneriler.json";
const SECIM = "stil/secim.json";
const ONAY = "script/onay.json";
const KUNYE = "script/kunye.json";
const ZAMANLAMA = "script/lines.json";
const SAHNE_ACIKLAMASI = "script/sahne.json";
const DUR = "audio/voice/dur.json";
const WORDS = "audio/voice/words.json";
const SESSIZ = "out/pa-sessiz.mp4";
const SESLI = "out/pa-sesli.mp4";
const KAPAK = "out/pa-kapak.jpg";
const CONTACT = "out/pa-contact.jpg";
const PaSahne = SahneCiktisi.extend({ aciklama: GorunenMetin.max(600) });
const SesSureleri = z.record(z.string(), z.number().positive());
const IlkKelimeler = z.record(z.string(), z.tuple([z.object({ start: z.number().nonnegative() })], z.unknown()));
const YAPIM_ADIMLARI = ["ses", "zamanlama", "kunye", "yapim", "kontroller", "seslendir", "paket"] as const;
const KUNYE_ADIMLARI = new Set<PaAsama>(YAPIM_ADIMLARI.slice(YAPIM_ADIMLARI.indexOf("kunye")));
const SAHNE_GIRDILERI = [ANLATIM, HARITA, SECIM, OLGULAR] as const;
const SAHNE_DOSYALARI = ["src/sahne.js", "src/kapak.js", ".ajan-kodu", SAHNE_ACIKLAMASI] as const;
const PaOnay = z.object({ metin_sha256: z.string(), onaylayan: z.literal("kullanici"), tarih: z.iso.datetime({ offset: true }) });
const KILAVUZ = "beyin/kanallar/plak-arkasi/uretim-kilavuzu.md";
const METIN_ADIMLARI = new Set<PaAsama>(["metin", "dogrulama", "sahne", "ucret", ...YAPIM_ADIMLARI]);
const YayinNo = z.int().min(1).max(999);
export const PaKunyeGirdisi = z.strictObject({ yayin_no: YayinNo });

const EskiPaAnlatim = z.looseObject({
  lines: z.array(z.looseObject({ id: z.string().min(1), text: z.string().min(1) })).min(1),
});
const EskiEkranYazilari = z.object({
  texts: z.array(z.object({ id: z.string(), kind: z.string(), text: z.string().trim(), from: z.unknown() })),
});

const PaAsama = z.enum(["sarki", "vurus", "arastirma", "dogrulama", "stil", "sahne", "metin", "ucret", "ses",
  "zamanlama", "kunye", "yapim", "kontroller", "seslendir", "paket"]);
type PaAsama = z.infer<typeof PaAsama>;
const PaAdim = z.object({ asama: PaAsama, durum: z.enum(["calisiyor", "bitti", "hata"]) });
const PaKayit = z.looseObject({
  akis: z.literal("pa"),
  asama: PaAsama, durum: z.string(), guncelleme: z.iso.datetime(),
  adimlar: z.array(PaAdim), olaylar: z.array(OlaySemasi),
  kunye: z.object({ yayin_no: YayinNo.nullable() }),
  sarki: PaSarki.nullable(), vurus: PaVurus.nullable(),
  paket_eski: z.boolean().optional(),
  tahmin: UcretTahmini.nullish(),
  dogrulamaSha: z.string().optional(),
  stilId: z.string().optional(),
  sahneSha: z.string().optional(),
  sesSha: z.string().optional(),
});
type PaKayit = z.infer<typeof PaKayit>;
type Bagimliliklar = AracOrtami & {
  kanallarKoku: string;
  ajan: Ajan;
  butunluk: Pick<Butunluk, "korumali" | "kilitli">;
  sira: Sira;
  yayin: Pick<OlayYayini, "yayinla">;
};

const bosStil = { oneriler: [], secim: null };

function bolumDizinleri(kok: string): string[] {
  if (!fs.existsSync(kok)) return [];
  return fs.readdirSync(kok, { withFileTypes: true })
    .filter((girdi) => girdi.isDirectory() && adGecerli(girdi.name)).map((girdi) => girdi.name);
}

function eskiYayinKunyeleriniOku(ep: string) {
  // İzlenen yayın başlığı, 2026-11-18 yayın sırası kararıyla aynı künyeyi taşır.
  const baslik = bolumBaytlari(ep, "publish/YAYIN.md", 64 * 1024)?.toString("utf8").split("\n", 1)[0];
  const eslesme = /^# Yayın: (.+) \((.+), (\d{4})\) · PLAK ARKASI No\. (\d{3})\r?$/.exec(baslik ?? "");
  if (eslesme === null) return { yayin_no: null, sarki: null };
  const [, ad, sanatci, yil, no] = eslesme;
  return { yayin_no: YayinNo.safeParse(Number(no)).data ?? null, sarki: { ad: ad!, sanatci: sanatci!, yil: Number(yil) } };
}

function eskiEkranKunyeleriniOku(ep: string) {
  // script/texts.json'daki from: null kayıtları açılışta basılan başlık, sanatçı ve yıldır.
  // Yıl, Queen bölümünde ayrı "year" yazısında, diğerlerinde "SANATÇI · YIL" satırındadır.
  const ekran = EskiEkranYazilari.safeParse(bolumJsonOku(ep, "script/texts.json")).data;
  const acilis = ekran?.texts.filter(({ from }) => from === null) ?? [];
  const ad = acilis.filter(({ kind }) => kind === "title").map(({ text }) => text).join(" ").trim();
  const sanatciYazisi = acilis.find(({ id, kind }) => id === "artist" && kind === "artist")?.text ?? "";
  const birlesik = /^(.+?)\s*·\s*(\d{4})$/.exec(sanatciYazisi);
  const sanatci = birlesik?.[1] ?? sanatciYazisi;
  const yil = birlesik?.[2] ?? acilis.find(({ id, kind }) => id === "year" && kind === "artist")?.text ?? "";
  return ad && sanatci && /^\d{4}$/.test(yil) ? { ad, sanatci, yil: Number(yil) } : null;
}

function eskiBolumOku(ep: string) {
  if (!fs.lstatSync(ep, { throwIfNoEntry: false })?.isDirectory() ||
      fs.lstatSync(path.join(ep, BOLUM), { throwIfNoEntry: false }) !== undefined) return null;
  try {
    const final = duzBolumMedyasi(ep, "publish/final.mp4");
    duzBolumMedyasi(ep, ANLATIM);
    const { yayin_no, sarki } = eskiYayinKunyeleriniOku(ep);
    return { yayin_no, sarki: sarki ?? eskiEkranKunyeleriniOku(ep), guncelleme: final.st.mtime.toISOString() };
  } catch (hata) {
    if (hata instanceof Bulunamadi || hata instanceof Reddedildi) return null;
    throw hata;
  }
}

function adim(kayit: PaKayit, asama: PaAsama, durum: z.infer<typeof PaAdim>["durum"]) {
  const adim = kayit.adimlar.find((a) => a.asama === asama);
  if (adim === undefined) kayit.adimlar.push({ asama, durum });
  else adim.durum = durum;
}

function bekleyenYapimAdimlari(kayit: PaKayit) {
  return YAPIM_ADIMLARI.filter((asama) => !kayit.adimlar.some((a) => a.asama === asama && a.durum === "bitti"));
}

function metinOnayli(ep: string, sha: string | null) {
  return sha !== null && PaOnay.safeParse(bolumJsonOku(ep, ONAY)).data?.metin_sha256 === sha;
}

/** Dosyalar hazırlanır, kayıt en son yazılır. Bir hata olursa önceki dosyalar geri alınır. */
function dosyalariDegistir(ep: string, hazirlik: string, degisimler: Record<string, string | null>, kaydet: () => void) {
  const geriAl: { hedef: string; yedek: string | null }[] = [];
  try {
    for (const [alt, yeni] of Object.entries(degisimler)) {
      const ust = path.dirname(alt);
      if (!bolumAltDizini(ep, ust, yeni !== null)) {
        if (yeni === null && !fs.lstatSync(path.join(ep, ust), { throwIfNoEntry: false })) continue;
        throw new Reddedildi("bölüm dosya yolu reddedildi");
      }
      const hedef = path.join(ep, alt);
      const st = fs.lstatSync(hedef, { throwIfNoEntry: false });
      if (st !== undefined && (!st.isFile() || st.nlink !== 1)) throw new Reddedildi("bölüm dosyası reddedildi");
      const yedek = st === undefined ? null : path.join(hazirlik, `yedek-${geriAl.length}`);
      if (yedek !== null) fs.renameSync(hedef, yedek);
      geriAl.push({ hedef, yedek });
      if (yeni !== null) fs.renameSync(yeni, hedef);
    }
    kaydet();
  } catch (hata) {
    for (const { hedef, yedek } of geriAl.reverse()) {
      if (yedek === null) fs.rmSync(hedef, { force: true });
      else fs.renameSync(yedek, hedef);
    }
    throw hata;
  }
}

export class PaBolumUretimi {
  readonly acik: boolean;
  private readonly mesgul = new Set<string>();

  constructor(private readonly b: Bagimliliklar) {
    const Ayar = z.object({ animasyon: z.object({ plak_arkasi_acik: z.literal(true) }) });
    this.acik = Ayar.safeParse(bolumJsonOku(b.depo, "ayar.json")).success;
  }

  ac(kanal: AnimasyonKanali, { sarki_adi: ad, sanatci, yil }: z.infer<typeof PaBolumGirdisi>) {
    this.kilitDenetle();
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    fs.mkdirSync(kok, { recursive: true });
    const enBuyuk = Math.max(0, ...bolumDizinleri(kok).map((dizin) => Number(/^s(\d{3})-/.exec(dizin)?.[1] ?? 0)));
    const govde = slug(ad, "sarki").slice(0, 59).replace(/-$/, "");
    for (let no = enBuyuk + 1; no <= 999; no++) {
      const bolum = `s${String(no).padStart(3, "0")}-${govde}`;
      const ep = path.join(kok, bolum);
      try {
        fs.mkdirSync(ep);
      } catch (hata) {
        if ((hata as NodeJS.ErrnoException).code === "EEXIST") continue;
        throw hata;
      }
      try {
        const profil = kanal.animasyon.profil;
        paSablonKur(this.b.depo, ep, profil);
        bolumJsonYaz(ep, BOLUM, { bolum, kanal: kanal.kimlik, olusturuldu: new Date().toISOString(), profil,
          sarki: { ad, sanatci, yil } });
      } catch (hata) {
        fs.rmSync(ep, { recursive: true, force: true });
        throw hata;
      }
      this.arastir(kanal, bolum);
      return { bolum };
    }
    throw new Cakisma("üç haneli bölüm kimliği kalmadı", "sinir");
  }

  private baglam(kanal: AnimasyonKanali, bolum: string) {
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    const kimlik = bolumOku(kanal, kok, bolum, "pa");
    return { kanal, kok, ep: path.join(kok, bolum), kimlik, anahtar: bolumKanali(kanal, bolum) };
  }

  private kayit({ ep, kimlik, anahtar }: PaBolumBaglami): PaKayit {
    const kayit = PaKayit.safeParse(bolumJsonOku(ep, KAYIT)).data;
    if (kayit === undefined) return {
      akis: "pa", asama: "sarki", durum: "bekliyor", guncelleme: new Date(kimlik.olusturuldu).toISOString(),
      adimlar: [], olaylar: bolumOlaylari(kimlik, 0), kunye: { yayin_no: null }, sarki: null, vurus: null,
    };
    if (!this.mesgul.has(anahtar) && (kayit.durum === "sirada" || kayit.durum === "calisiyor")) {
      kayit.durum = "hata";
      if (!kayit.adimlar.some(({ asama, durum }) => asama === kayit.asama && durum === "bitti")) {
        adim(kayit, kayit.asama, "hata");
      }
    }
    if (kayit.asama === "ucret" && kayit.durum === "onayli") kayit.durum = "hazir";
    return kayit;
  }

  private yayinNumaralari(kanal: AnimasyonKanali, kok: string): Map<string, number> {
    const nolar = new Map<string, number>();
    for (const bolum of bolumDizinleri(kok)) {
      const ep = path.join(kok, bolum);
      let yayinNo: number | null | undefined;
      if (fs.lstatSync(path.join(ep, BOLUM), { throwIfNoEntry: false }) === undefined) {
        // Büyük medya git dışında olsa da arşivlenmiş yayın numaraları ayrılmış kalır.
        if (bolumBaytlari(ep, ANLATIM) !== null) yayinNo = eskiYayinKunyeleriniOku(ep).yayin_no;
      } else {
        try {
          yayinNo = this.kayit(this.baglam(kanal, bolum)).kunye.yayin_no;
        } catch (hata) {
          if (!(hata instanceof Bulunamadi)) throw hata;
        }
      }
      if (yayinNo != null) nolar.set(bolum, yayinNo);
    }
    return nolar;
  }

  listele(kanal: AnimasyonKanali) {
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    return bolumDizinleri(kok).flatMap((bolum) => {
      const eski = eskiBolumOku(path.join(kok, bolum));
      if (eski !== null) return [{ bolum, asama: "paket", durum: "bitti", guncelleme: eski.guncelleme,
        eski: true, sarki: eski.sarki, yayin_no: eski.yayin_no }];
      try {
        const b = this.baglam(kanal, bolum);
        const { asama, durum, guncelleme, kunye } = this.kayit(b);
        return [{ bolum, asama, durum, guncelleme, eski: false, sarki: b.kimlik.sarki, yayin_no: kunye.yayin_no }];
      } catch (hata) {
        if (hata instanceof Bulunamadi) return [];
        throw hata;
      }
    }).sort((a, b) => Date.parse(b.guncelleme) - Date.parse(a.guncelleme) || a.bolum.localeCompare(b.bolum));
  }

  oku(kanal: AnimasyonKanali, bolum: string) {
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    const ep = path.join(kok, bolum);
    const eski = eskiBolumOku(ep);
    const b = eski === null ? { eski: false as const, ...this.baglam(kanal, bolum) } : { eski: true as const, ...eski };
    const { okunusHatasi: _, ...metin } = bolumMetniOku(ep, EskiPaAnlatim);
    const temel = { bolum, kanal: kanal.kimlik, akis: "pa" as const, sinif: null, stil: bosStil,
      olgular: [], kontroller: [], paket: null, metin: metin.narration === null ? null : { ...metin, ucret: null } };
    const onerilen = Math.max(0, ...this.yayinNumaralari(kanal, kok).values()) + 1;
    if (b.eski) {
      return { ...temel, eski: true, asama: "paket", durum: "bitti", adimlar: [],
        sarki: b.sarki === null ? null : { ...b.sarki, dosya: null }, vurus: null,
        kunye: { yayin_no: b.yayin_no, onerilen }, medya: bolumMedyalari(ep, bolum, null, "pa-eski"), yerel_medya: [] };
    }
    const kayit = this.kayit(b);
    const { asama, durum, adimlar, sarki: dosya, vurus, kunye } = kayit;
    const paket = paPaketOku(ep, kunye.yayin_no, kayit.paket_eski === true);
    const medya = bolumMedyalari(ep, bolum, null, paket === null ? "pa" : "pa-paket");
    const oneriler = this.stilOnerileriniOku(ep);
    const stilAnahtarlari = new Set(oneriler.map(({ id }) => `stil-${id}`));
    for (const anahtar of Object.keys(medya)) {
      if (anahtar.startsWith("stil-") && !stilAnahtarlari.has(anahtar)) delete medya[anahtar];
    }
    const secim = this.stilSeciminiOku(ep, kayit);
    const olgular = this.olgulariOku(ep);
    const { okunusHatasi, ...paMetni } = bolumMetniOku(ep, PaAnlatim);
    const anlatim = paMetni.narration;
    const dogrulama = anlatim === null ? null : this.dogrulamayiOku(ep, kayit, olgular, anlatim);
    const cumleSonuclari = dogrulamaSonuclari(dogrulama?.cumleler ?? [], true);
    const sesler = anlatim !== null && kayit.sesSha !== undefined && kayit.sesSha === paMetni.sha
      ? this.sesSureleriniOku(ep, anlatim) : null;
    const yerlesim = anlatim === null ? null : this.yerlesimOku(ep, anlatim, sesler ?? undefined);
    const ekranlar = yerlesim?.ekranlar.map(({ cumleler, ...ekran }) => ({
      ...ekran, cumleler: cumleler.map((cumle) => ({
        ...cumle, dogrulama: cumleSonuclari.get(cumle.id) ?? { durum: "bekliyor" as const },
      })),
    }));
    const tahmin = this.guncelTahmin(b, kayit, paMetni.sha);
    return { ...temel, eski: false, asama: okunusHatasi ? "metin" : asama, durum: okunusHatasi ? "hata" : durum,
      adimlar: okunusHatasi ? adimlar.map((a) => a.asama === "metin" ? { ...a, durum: "hata" } : a) : adimlar,
      stil: { oneriler: oneriler.map((oneri) => ({ ...oneri, ornek: medya[`stil-${oneri.id}`] ?? null })), secim },
      olgular: olguYaniti(olgular, dogrulama?.olgular ?? []), paket, kontroller: paKontroller(ep),
      metin: anlatim === null ? temel.metin : {
        ...paMetni, ekranlar, yerlesim_hatasi: yerlesim?.yerlesim_hatasi ?? null,
        ucret: tahmin === null ? null : ucretYaniti(this.b.depo, tahmin),
      },
      sarki: { ...b.kimlik.sarki, dosya }, vurus, kunye: { ...kunye, onerilen }, medya,
      yerel_medya: ["vurus-tik", "onizleme"].filter((ad) => Object.hasOwn(medya, ad)) };
  }

  medya(kanal: AnimasyonKanali, bolum: string, anahtar: string, range: string | undefined) {
    const ep = path.join(bolumlerKoku(this.b.kanallarKoku, kanal), bolum);
    if (eskiBolumOku(ep) !== null) return bolumMedyaYaniti(ep, anahtar, range, null, "pa-eski");
    const b = this.baglam(kanal, bolum);
    if (anahtar.startsWith("stil-") && !this.stilOnerileriniOku(b.ep).some(({ id }) => anahtar === `stil-${id}`)) {
      throw new Bulunamadi("stil örneği bulunamadı");
    }
    const kayit = this.kayit(b);
    const paket = paPaketOku(b.ep, kayit.kunye.yayin_no, kayit.paket_eski === true);
    return bolumMedyaYaniti(b.ep, anahtar, range, null, paket === null ? "pa" : "pa-paket");
  }

  olaylar(kanal: AnimasyonKanali, bolum: string, sonra: number) {
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    if (eskiBolumOku(path.join(kok, bolum)) !== null) return [];
    return this.kayit(this.baglam(kanal, bolum)).olaylar.filter(({ sira }) => sira > sonra);
  }

  yazilabilirBolum(kanal: AnimasyonKanali, bolum: string) {
    this.kilitDenetle();
    const kok = bolumlerKoku(this.b.kanallarKoku, kanal);
    if (eskiBolumOku(path.join(kok, bolum)) !== null) throw new Cakisma("eski bölüm salt okunur", "eski_bolum");
    return this.baglam(kanal, bolum);
  }

  kunyeAta(kanal: AnimasyonKanali, bolum: string, yayin_no: number) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.bosBolum(b);
    const nolar = this.yayinNumaralari(kanal, b.kok);
    for (const [kimlik, no] of nolar) {
      if (kimlik !== bolum && no === yayin_no) throw new Cakisma("yayın numarası başka bir bölümde kullanılıyor", "kunye_kullanimda");
    }
    const kayit = this.kayit(b);
    if (kayit.kunye.yayin_no !== yayin_no) {
      const yenidenYapim = KUNYE_ADIMLARI.has(kayit.asama) || kayit.adimlar.some(({ asama }) => KUNYE_ADIMLARI.has(asama));
      kayit.kunye = { yayin_no };
      if (yenidenYapim) {
        kayit.adimlar = kayit.adimlar.filter(({ asama }) => !KUNYE_ADIMLARI.has(asama));
        kayit.paket_eski = true;
      }
      if (yenidenYapim && metinOnayli(b.ep, bolumMetniOku(b.ep, PaAnlatim).sha)) {
        kayit.asama = "kunye";
        kayit.durum = "hata";
        this.olay(b, kayit, "hata", "yayın numarası değişti, yeniden yapım gerekli");
      } else {
        this.olay(b, kayit, "adim", "yayın numarası atandı");
      }
    }
    nolar.set(bolum, yayin_no);
    return { kunye: { yayin_no, onerilen: Math.max(...nolar.values()) + 1 } };
  }

  arastir(kanal: AnimasyonKanali, bolum: string) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    const secim = this.stilSeciminiOku(b.ep, kayit);
    const silinecekler = { [ANLATIM]: null, [SAY]: null, [DOGRULAMA]: null, [ONAY]: null,
      ...(secim === null ? { [ONERILER]: null } : {}) };
    this.metinAdimlariniSil(kayit);
    kayit.adimlar = kayit.adimlar.filter(({ asama }) => asama !== "arastirma" && (secim !== null || asama !== "stil"));
    delete kayit.dogrulamaSha;
    this.isiSirala(b, kayit, "arastirma", async (sinyal) => {
      const olgular = await this.ajan(b, "pa_arastirma", { sarki: b.kimlik.sarki, dil: "tr" }, PaOlgular, sinyal);
      bolumJsonYaz(b.ep, OLGULAR, olgular);
      this.asamayiBitir(b, kayit, "araştırma tamamlandı");
      if (secim !== null) {
        await this.metinHazirla(b, kayit, sinyal);
        return;
      }
      this.asamayiBaslat(b, kayit, "stil");
      const lemo_stilleri = lemoStilleri(this.b.depo);
      const oneriler = await this.ajan(b, "pa_stil", {
        olgular, sarki: b.kimlik.sarki, lemo_stilleri, yazi_tipleri: PA_YAZI_TIPLERI,
      }, PaStilOnerileri, sinyal);
      if (oneriler.oneriler.some(({ lemo_stil }) => !lemo_stilleri.includes(lemo_stil))) {
        throw new Error("lemo_stil klasörü bulunamadı");
      }
      await this.stilOrnekleriniHazirla(b, kayit, oneriler, sinyal);
      adim(kayit, "stil", "bitti");
      kayit.durum = "bekliyor";
      this.olay(b, kayit, "kapi", "stil seçimi bekleniyor");
    }, silinecekler);
    return { kabul: true };
  }

  stilSec(kanal: AnimasyonKanali, bolum: string, id: string) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    const oneriler = this.stilOnerileriniOku(b.ep);
    if (oneriler.length === 0 || this.stilSeciminiOku(b.ep, kayit) !== null) {
      throw new Cakisma("stil seçimi beklenmiyor", "on_kosul");
    }
    const oneri = oneriler.find((oge) => id === oge.id);
    if (oneri === undefined) throw new GecersizGirdi("stil önerisi bulunamadı");
    const { ad, lemo_stil, palet, yazi_tipi } = oneri;
    const secim = { id, ad, lemo_stil, palet, yazi_tipi, secen: "kullanici" as const, tarih: new Date().toISOString() };
    kayit.stilId = id;
    this.isiSirala(b, kayit, "metin", (sinyal) => this.metinHazirla(b, kayit, sinyal), { [SECIM]: secim });
    return { secim };
  }

  metinDuzelt(kanal: AnimasyonKanali, bolum: string, not: string) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    this.metinOnKosullari(b.ep, kayit);
    const onceki = this.anlatimiOku(b.ep);
    this.metinAdimlariniSil(kayit);
    this.isiSirala(b, kayit, "metin", (sinyal) => this.metinHazirla(b, kayit, sinyal, { not, onceki }), { [ONAY]: null });
    return { kabul: true };
  }

  dogrula(kanal: AnimasyonKanali, bolum: string) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    if (this.anlatimiOku(b.ep) === null) throw new Cakisma("önce metin hazırlanmalı", "on_kosul");
    this.isiSirala(b, kayit, "dogrulama", (sinyal) => this.metinDogrula(b, kayit, sinyal));
    return { kabul: true };
  }

  oneriUygula(kanal: AnimasyonKanali, bolum: string, cumle: string, ozet: string) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    const { narration, okunus, okunusHatasi } = bolumMetniOku(b.ep, PaAnlatim);
    const degisti = () => new Cakisma("cümle önerisi değişti", "oneri_degisti");
    if (narration === null) throw degisti();
    const dogrulama = this.dogrulamayiOku(b.ep, kayit, this.olgulariOku(b.ep), narration);
    const oneri = dogrulama?.cumleler.find(({ id, durum }) => id === cumle && durum === "oneri")?.oneri;
    if (oneri === undefined || sha256(oneri) !== ozet) throw degisti();
    if (okunusHatasi) throw new Cakisma("script/say.json okunamadı veya geçersiz", "on_kosul");
    const taslak = taslakOku(narration);
    for (const { cumleler } of taslak.ekranlar) {
      const satir = cumleler.find(({ id }) => id === cumle);
      if (satir === undefined) continue;
      satir.text = oneri;
      delete satir.say;
    }
    const dosyalar: Record<string, unknown> = {
      [ANLATIM]: paYerlesim(bolumJsonOku(b.ep, HARITA), taslak).narration, [ONAY]: null, [DOGRULAMA]: null,
    };
    if (okunus !== null && Object.hasOwn(okunus, cumle)) {
      const satir = okunus[cumle];
      if (typeof satir === "string") delete okunus[cumle];
      else if (satir?.say !== undefined) {
        delete satir.say;
        if (Object.keys(satir).length === 0) delete okunus[cumle];
      }
      dosyalar[SAY] = Object.keys(okunus).length === 0 ? null : okunus;
    }
    delete kayit.dogrulamaSha;
    this.metinAdimlariniSil(kayit);
    adim(kayit, "metin", "bitti");
    this.isiSirala(b, kayit, "dogrulama", (sinyal) => this.metinDogrula(b, kayit, sinyal), dosyalar);
    return { kabul: true };
  }

  metinOnayla(kanal: AnimasyonKanali, bolum: string, sha: string, ucretliOnay: boolean | undefined) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    if (this.stilSeciminiOku(b.ep, kayit) === null) throw new Cakisma("önce stil seçilmeli", "on_kosul");
    const harita = ZamanCizelgesi.safeParse(bolumJsonOku(b.ep, HARITA)).data;
    if (kayit.vurus?.gecici !== false || harita?.provisional !== false) {
      throw new Cakisma("gerçek vuruş haritası gerekli", "vurus_gecici");
    }
    const metin = bolumMetniOku(b.ep, PaAnlatim);
    const anlatim = metin.narration;
    if (anlatim === null) throw new Cakisma("metin hazırlanmadı", "sigmiyor", []);
    const yerlesim = paYerlesim(harita, taslakOku(anlatim));
    const tasanlar = yerlesim.ekranlar.flatMap(({ cumleler }) => cumleler.filter(({ sigiyor }) => !sigiyor).map(({ id }) => id));
    if (yerlesim.yerlesim_hatasi !== null || tasanlar.length > 0 ||
        yerlesim.narration.lines.length !== anlatim.lines.length ||
        yerlesim.narration.lines.some(({ id, bar, beat }, i) => {
          const satir = anlatim.lines[i];
          return satir?.id !== id || satir.bar !== bar || satir.beat !== beat;
        })) {
      throw new Cakisma(yerlesim.yerlesim_hatasi ?? "metin okuma bütçesine sığmıyor veya yerleşim güncel değil",
        "sigmiyor", tasanlar.length > 0 ? tasanlar : anlatim.lines.map(({ id }) => id));
    }
    const olgular = this.olgulariOku(b.ep);
    const dogrulama = this.dogrulamayiOku(b.ep, kayit, olgular, anlatim);
    const dogrulanmayan = dogrulanmayanCumleler(anlatim, olgular, dogrulama);
    if (dogrulanmayan.length > 0) throw new Cakisma("cümle veya bağlı olgular doğrulanmadı", "olgu_dogrulanmadi", dogrulanmayan);
    if (sha !== metin.sha) throw new Cakisma("metin değişti", "metin_degisti");
    if (this.guncelTahmin(b, kayit, sha) === null || kayit.asama !== "ucret" || kayit.durum !== "hazir") {
      throw new Cakisma("güncel ücret tahmini gerekli", "on_kosul");
    }
    if (ucretliOnay !== true) throw new Reddedildi("Cartesia ücreti için açık onay gerekli", "ucretli_onay_gerekli");
    this.yapimKunyeVeSahne(b, kayit);
    kayit.adimlar = kayit.adimlar.filter(({ asama }) => !(YAPIM_ADIMLARI as readonly PaAsama[]).includes(asama));
    delete kayit.sesSha;
    if (paPaketOku(b.ep, kayit.kunye.yayin_no, false) !== null) kayit.paket_eski = true;
    this.yapimSirala(b, kayit, { metin_sha256: sha, onaylayan: "kullanici", tarih: new Date().toISOString() });
    return { kabul: true };
  }

  private metinOnKosullari(ep: string, kayit: PaKayit) {
    const secim = this.stilSeciminiOku(ep, kayit);
    if (secim === null || !kayit.adimlar.some(({ asama, durum }) => asama === "arastirma" && durum === "bitti")) {
      throw new Cakisma("önce araştırma tamamlanmalı ve stil seçilmeli", "on_kosul");
    }
    return secim;
  }

  private async metinHazirla(b: PaBolumBaglami, kayit: PaKayit, sinyal: AbortSignal, duzeltme?: { not: string; onceki: PaAnlatim | null }) {
    const secim = this.metinOnKosullari(b.ep, kayit);
    this.asamayiBaslat(b, kayit, "metin");
    const olgular = this.olgulariOku(b.ep).map((olgu) => ({ ...olgu, ekrana_uygun: olguEkranaUygun(olgu) }));
    const harita = ZamanCizelgesi.safeParse(bolumJsonOku(b.ep, HARITA)).data;
    const vurus = kayit.vurus;
    const kurallar = (bolumBaytlari(this.b.depo, KILAVUZ)?.toString("utf8") ?? "").split("\n")
      .filter((satir) => /^\| G(?:[1-9]|1[0-5]) \|/u.test(satir)).map((satir) => satir.split("|")[2]!.trim());
    if (kurallar.length !== 15) throw new Error("Plak Arkası üretim kılavuzunda G1–G15 kuralları bulunamadı");
    // Kılavuzdaki görsel/teslim kuralları bağlamdır. PA-2 okuma bütçesi API sözleşmesinden gelir.
    const metin = await this.ajan(b, "pa_metin", {
      sarki: b.kimlik.sarki, dil: "tr", olgular, secim, kurallar: kurallar.map((kural, i) => `G${i + 1} ${kural}`),
      vurus: vurus === null || harita === undefined ? null : {
        olcu_sayisi: harita.downbeats.slice(1).filter((t) => t <= vurus.segment.son_sn).length,
        segment_suresi_sn: vurus.segment.son_sn - vurus.segment.bas_sn, olcu_suresi_sn: harita.bar,
        olcu_sureleri_sn: harita.downbeats.slice(1, harita.bars + 1).map((t, i) => t - harita.downbeats[i]!),
      },
      okuma_kurali: PA_OKUMA_KURALI, kelime_siniri: PA_AZAMI_KELIME,
      ...(duzeltme === undefined ? {} : { duzeltme }),
    }, PaMetin, sinyal);
    const kimlikler = new Set(olgular.map(({ id }) => id));
    if (metin.ekranlar.some(({ cumleler }) => cumleler.some(({ facts }) => facts.some((id) => !kimlikler.has(id))))) {
      throw new Error("metin bilinmeyen olguya bağlı");
    }
    const { narration } = paYerlesim(harita, metin);
    const oncekiOkunus = bolumMetniOku(b.ep, PaAnlatim).okunus;
    const ayniMetin = new Set(narration.lines.filter(({ id, text, say }) =>
      duzeltme?.onceki?.lines.some((satir) => satir.id === id && satir.text === text && satir.say === say)).map(({ id }) => id));
    const kalanOkunus = Object.fromEntries(Object.entries(oncekiOkunus ?? {}).filter(([id]) => ayniMetin.has(id)));
    adim(kayit, "metin", "bitti");
    delete kayit.dogrulamaSha;
    this.dosyalariKaydet(b, kayit, {
      [ANLATIM]: narration, [DOGRULAMA]: null,
      [SAY]: Object.keys(kalanOkunus).length > 0 ? kalanOkunus : null,
    }, "adim", "metin hazır");
    await this.metinDogrula(b, kayit, sinyal);
  }

  private async metinDogrula(b: PaBolumBaglami, kayit: PaKayit, sinyal: AbortSignal) {
    this.asamayiBaslat(b, kayit, "dogrulama");
    const { sha, narration: anlatim } = bolumMetniOku(b.ep, PaAnlatim);
    if (anlatim === null) throw new Cakisma("önce metin hazırlanmalı", "on_kosul");
    const olgular = this.olgulariOku(b.ep);
    const girdi = dogrulamaGirdisi(olgular, anlatim);
    const sonuc = await this.ajan(b, "pa_dogrula", { ...girdi, dil: "tr" }, PaDogrulama, sinyal);
    for (const anahtar of ["olgular", "cumleler"] as const) {
      const kimlikler = new Set(girdi[anahtar].map(({ id }) => id));
      if (sonuc[anahtar].length !== kimlikler.size || sonuc[anahtar].some(({ id }) => !kimlikler.has(id))) {
        throw new Error(`bağımsız doğrulama kimlikleri geçersiz: ${anahtar}`);
      }
    }
    const yeniSha = dogrulamaOzeti(girdi, sonuc);
    const paketVar = paPaketOku(b.ep, kayit.kunye.yayin_no, false) !== null;
    const paketDegisti = paketVar && kayit.dogrulamaSha !== yeniSha;
    const onayDusmeli = dogrulanmayanCumleler(anlatim, olgular, sonuc).length > 0;
    kayit.dogrulamaSha = yeniSha;
    adim(kayit, "dogrulama", "bitti");
    if (paketDegisti) kayit.paket_eski = true;
    if (paketVar && !onayDusmeli && metinOnayli(b.ep, sha)) {
      const paketAdimi = kayit.adimlar.find(({ asama }) => asama === "paket");
      if (paketDegisti && paketAdimi !== undefined) paketAdimi.durum = "hata";
      const bekleyen = bekleyenYapimAdimlari(kayit)[0];
      kayit.asama = bekleyen ?? "paket";
      kayit.durum = bekleyen === undefined ? "bitti" : "hata";
      const paketYenilenecek = paketDegisti && bekleyen === "paket";
      this.dosyalariKaydet(b, kayit, { [DOGRULAMA]: sonuc }, paketYenilenecek ? "hata" : "adim",
        paketYenilenecek ? "doğrulama değişti, paket yeniden kurulmalı" : "bağımsız doğrulama tamamlandı");
      return;
    }
    this.dosyalariKaydet(b, kayit, {
      [DOGRULAMA]: sonuc,
      ...(onayDusmeli ? { [ONAY]: null } : {}),
    }, "adim", "bağımsız doğrulama tamamlandı");
    await this.sahneyiHazirla(b, kayit, sinyal);
    await this.ucretHazirla(b, kayit, sinyal);
  }

  private geciciBolumKur(b: PaBolumBaglami) {
    const ep = this.hazirlikDizini(b.ep);
    try {
      const profil = b.kanal.animasyon.profil;
      paSablonKur(this.b.depo, ep, profil);
      bolumJsonYaz(ep, BOLUM, { ...b.kimlik, profil });
      return ep;
    } catch (hata) {
      fs.rmSync(ep, { recursive: true, force: true });
      throw hata;
    }
  }

  private async stilOrnekleriniHazirla(
    b: PaBolumBaglami, kayit: PaKayit, oneriler: z.infer<typeof PaStilOnerileri>, sinyal: AbortSignal,
  ) {
    const ep = this.geciciBolumKur(b);
    try {
      bolumJsonYaz(ep, ONERILER, oneriler);
      aracCiktisi("stil_oner.py", await animasyonAraci(this.b, "stil_oner.py", [ep, "--akis", "pa"], sinyal));
      this.kilitDenetle(sinyal);
      const degisimler = Object.fromEntries(oneriler.oneriler.map(({ id }) => {
        const alt = `review/stil/${id}.jpg`;
        const { yol, st } = duzBolumMedyasi(ep, alt);
        if (st.size === 0) throw new Error(`stil örneği boş: ${id}`);
        return [alt, yol];
      }));
      // Publish the three sheets and their proposal list together.
      dosyalariDegistir(b.ep, ep, { ...degisimler, [ONERILER]: path.join(ep, ONERILER) },
        () => this.olay(b, kayit, "adim", "üç stilin örnekleri hazır"));
    } finally {
      fs.rmSync(ep, { recursive: true, force: true });
    }
  }

  private sahneOzeti(ep: string, girdiler = [...SAHNE_GIRDILERI, ...SAHNE_DOSYALARI]) {
    const veriler = girdiler.map((alt) => bolumBaytlari(ep, alt));
    if (veriler.some((veri) => veri === null)) return null;
    return sha256(JSON.stringify(veriler.map((veri) => createHash("sha256").update(veri!).digest("hex"))));
  }

  private paBuild(ep: string, argv: Parameters<typeof bolumBuild>[2], sinyal: AbortSignal) {
    return bolumBuild({ ...this.b, ortam: { ...this.b.ortam, PA_DEPO: this.b.depo } }, ep, argv, sinyal);
  }

  private async sahneyiHazirla(b: PaBolumBaglami, kayit: PaKayit, sinyal: AbortSignal) {
    const anlatim = this.anlatimiOku(b.ep);
    const harita = ZamanCizelgesi.safeParse(bolumJsonOku(b.ep, HARITA)).data;
    const secim = this.stilSeciminiOku(b.ep, kayit);
    if (!anlatim || !harita || harita.provisional || !kayit.vurus || !secim) return;
    const yerlesim = paYerlesim(harita, taslakOku(anlatim));
    if (yerlesim.yerlesim_hatasi || yerlesim.ekranlar.some(({ cumleler }) => cumleler.some(({ sigiyor }) => !sigiyor))) return;
    const eskiSha = this.sahneOzeti(b.ep);
    if (eskiSha !== null && eskiSha === kayit.sahneSha && kayit.adimlar.some((a) => a.asama === "sahne" && a.durum === "bitti")) return;

    const olgular = this.olgulariOku(b.ep);
    this.asamayiBaslat(b, kayit, "sahne");
    const stilDizini = `animasyon/lemo-opuscar/styles/${secim.lemo_stil}`;
    const stilKilavuzu = paDosyasi(this.b.depo, `${stilDizini}/STYLE.md`).toString("utf8");
    const ep = this.geciciBolumKur(b);
    try {
      for (const alt of SAHNE_GIRDILERI) bolumDosyasiYaz(ep, alt, paDosyasi(b.ep, alt));
      bolumJsonYaz(ep, KUNYE, { yayin_no: kayit.kunye.yayin_no ?? 999 });
      const girdiSha = this.sahneOzeti(ep, [...SAHNE_GIRDILERI]);
      let sonRed: string | undefined;
      for (let tur = 0; tur < 2; tur++) {
        try {
          const { aciklama, ...cikti } = await this.ajan(b, "pa_sahne", {
            sarki: b.kimlik.sarki, olgular, secim, narration: anlatim, stil_kilavuzu: stilKilavuzu,
            vurus: { olcu_sayisi: harita.bars, olcu_suresi_sn: harita.bar, segment: kayit.vurus.segment,
              olcu_sureleri_sn: harita.downbeats.slice(1, harita.bars + 1).map((t, i) => t - harita.downbeats[i]!) },
            frame: { t: "saniye", sceneIndex: "0 tabanlı cümle dizini", fade: "0–1",
              bar: "1 tabanlı ölçü", beat: "1 tabanlı kesirli vuruş" },
            goruntu_bandi: { y0: 180, y1: 1390 }, sag_alt_yasak: { x0: 958, y0: 1200 },
            ...(sonRed === undefined ? {} : { son_red: sonRed }),
          }, PaSahne, sinyal);
          sahneKoduYaz(ep, cikti);
          aracCiktisi("build.sh check", await this.paBuild(ep, ["check"], sinyal));
          aracCiktisi("build.sh proxy", await this.paBuild(ep, ["proxy"], sinyal));
          this.kilitDenetle(sinyal);
          if (this.sahneOzeti(b.ep, [...SAHNE_GIRDILERI]) !== girdiSha) throw new Cakisma("sahne girdileri değişti");
          if (b.kimlik.profil === undefined) {
            const profil = b.kanal.animasyon.profil;
            paSablonKur(this.b.depo, b.ep, profil, true);
            bolumJsonYaz(b.ep, BOLUM, { ...b.kimlik, profil });
          }
          sahneKoduYaz(b.ep, cikti);
          bolumJsonYaz(b.ep, SAHNE_ACIKLAMASI, aciklama);
          kayit.sahneSha = this.sahneOzeti(b.ep)!;
          this.asamayiBitir(b, kayit, "sahne ve kapak denetlendi");
          return;
        } catch (hata) {
          this.kilitDenetle(sinyal);
          if (tur === 1 || !(hata instanceof Error) ||
              !(hata instanceof SahneKoduHatasi || hata instanceof AjanCiktiHatasi || hata instanceof z.ZodError ||
                hata.message.startsWith("build.sh check çıkış ") || hata.message.startsWith("build.sh proxy çıkış "))) throw hata;
          sonRed = hata.message.replace(/\s+/gu, " ").slice(0, 500);
          this.olay(b, kayit, "hata", sonRed);
        }
      }
    } finally {
      fs.rmSync(ep, { recursive: true, force: true });
    }
  }

  private yapimKunyeVeSahne(b: PaBolumBaglami, kayit: PaKayit) {
    const { yayin_no } = kayit.kunye;
    if (yayin_no === null) throw new Cakisma("yayın numarası gerekli", "kunye_yok");
    if (kayit.sahneSha === undefined || kayit.sahneSha !== this.sahneOzeti(b.ep) ||
        !kayit.adimlar.some(({ asama, durum }) => asama === "sahne" && durum === "bitti") ||
        this.stilSeciminiOku(b.ep, kayit) === null) {
      throw new Cakisma("güncel sahne denetimi ve onaylı stil gerekli", "on_kosul");
    }
    return yayin_no;
  }

  private onayliYapim(b: PaBolumBaglami, kayit: PaKayit) {
    const { sha, narration } = bolumMetniOku(b.ep, PaAnlatim);
    if (sha === null || narration === null || !metinOnayli(b.ep, sha)) {
      throw new Cakisma("güncel Kapı 3 onayı gerekli", "on_kosul");
    }
    if (this.guncelTahmin(b, kayit, sha) === null) {
      throw new Cakisma("güncel ücret tahmini gerekli", "on_kosul");
    }
    const olgular = this.olgulariOku(b.ep);
    const dogrulama = this.dogrulamayiOku(b.ep, kayit, olgular, narration);
    if (dogrulama === null || dogrulanmayanCumleler(narration, olgular, dogrulama).length > 0) {
      throw new Cakisma("güncel bağımsız doğrulama gerekli", "on_kosul");
    }
    return { sha, narration, olgular, dogrulama, yayinNo: this.yapimKunyeVeSahne(b, kayit) };
  }

  surdur(kanal: AnimasyonKanali, bolum: string, ucretliOnay?: boolean, metinSha?: string) {
    const b = this.yazilabilirBolum(kanal, bolum);
    const kayit = this.kayit(b);
    if (kayit.durum !== "hata" || !(YAPIM_ADIMLARI as readonly PaAsama[]).includes(kayit.asama)) {
      throw new Cakisma("sürdürülebilir bölüm adımı yok", "on_kosul");
    }
    this.bosBolum(b);
    const { sha, narration } = this.onayliYapim(b, kayit);
    if (!kayit.adimlar.some(({ asama, durum }) => asama === "ses" && durum === "bitti")) {
      if (ucretliOnay !== true || !metinSha) throw new Reddedildi("Cartesia ücreti için açık onay gerekli", "ucretli_onay_gerekli");
      if (metinSha !== sha) throw new Cakisma("onaylı metin değişti", "metin_degisti");
    } else if (!kayit.adimlar.some(({ asama, durum }) => asama === "zamanlama" && durum === "bitti")) {
      this.seseYerAc(b.ep, narration);
    }
    this.yapimSirala(b, kayit);
    return { kabul: true };
  }

  private yapimSirala(b: PaBolumBaglami, kayit: PaKayit, onay?: z.infer<typeof PaOnay>) {
    const bekleyenler = bekleyenYapimAdimlari(kayit);
    const ilk = bekleyenler[0];
    if (ilk === undefined) throw new Cakisma("sürdürülebilir bölüm adımı yok", "on_kosul");
    this.isiSirala(b, kayit, ilk, async (sinyal) => {
      const { sha, narration, olgular, dogrulama, yayinNo } = this.onayliYapim(b, kayit);
      const adimlar = {
        ses: () => this.sesUret(b, kayit, sha, narration, sinyal),
        zamanlama: () => this.sesZamanla(b, narration, sinyal),
        kunye: () => bolumJsonYaz(b.ep, KUNYE, { yayin_no: yayinNo }),
        yapim: () => this.sessizYap(b, sinyal),
        kontroller: () => this.kontrolleriDogrula(b.ep, 4),
        seslendir: () => this.seslendir(b, kayit, narration, sinyal),
        paket: () => this.paketle(b, kayit, narration, paYayinOlgulari(olgular, dogrulama, narration), yayinNo, sinyal),
      };
      for (const asama of bekleyenler) {
        this.asamayiBaslat(b, kayit, asama);
        this.kilitDenetle(sinyal);
        if (this.onayliYapim(b, kayit).sha !== sha) throw new Cakisma("onaylı metin değişti", "metin_degisti");
        await adimlar[asama]();
        if (asama !== "paket") this.asamayiBitir(b, kayit, `${asama} tamamlandı`);
      }
    }, onay === undefined ? {} : { [ONAY]: onay, [PA_KONTROLLER]: null },
    onay === undefined ? undefined : { tur: "kapi", ileti: "metin ve Cartesia ücreti onaylandı, ses sırada" });
  }

  private async sesUret(b: PaBolumBaglami, kayit: PaKayit, sha: string, anlatim: PaAnlatim, sinyal: AbortSignal) {
    const tahmin = this.guncelTahmin(b, kayit, sha);
    if (tahmin === null) throw new Cakisma("güncel ücret tahmini gerekli", "on_kosul");
    for (const alt of ["audio/voice/.cache", "out"]) {
      if (!bolumAltDizini(b.ep, alt, true)) throw new Reddedildi("ses yazma yolu reddedildi");
    }
    aracCiktisi("tts_cartesia.py", await animasyonAraci(this.b, "tts_cartesia.py",
      [b.ep, "--voice", tahmin.ses, "--lang", tahmin.dil], sinyal));
    this.kilitDenetle(sinyal);
    if (bolumMetniOku(b.ep, PaAnlatim).sha !== sha) throw new Cakisma("ses üretilirken metin değişti", "metin_degisti");
    if (this.sesSureleriniOku(b.ep, anlatim) === null) throw new Error("ses süreleri veya kelime zamanları eksik");
    for (const { id } of anlatim.lines) this.sesKlibi(b.ep, id);
    kayit.sesSha = sha;
  }

  private seseYerAc(ep: string, anlatim: PaAnlatim) {
    const sesler = this.sesSureleriniOku(ep, anlatim);
    if (sesler === null) throw new Cakisma("geçerli ses süreleri ve kelime zamanları gerekli", "on_kosul");
    const yerlesim = this.yerlesimOku(ep, anlatim, sesler);
    const tasanlar = yerlesim.ekranlar.flatMap(({ cumleler }) => cumleler.filter(({ sigiyor }) => !sigiyor).map(({ id }) => id));
    if (yerlesim.yerlesim_hatasi !== null || tasanlar.length > 0) {
      throw new Cakisma(`ses cümle bütçesine sığmıyor: ${tasanlar.join(", ")}`, "ses_sigmiyor", tasanlar);
    }
  }

  private async sesZamanla(b: PaBolumBaglami, anlatim: PaAnlatim, sinyal: AbortSignal) {
    this.seseYerAc(b.ep, anlatim);
    const ep = this.geciciBolumKur(b);
    try {
      for (const alt of [ANLATIM, HARITA, SECIM, DUR, WORDS]) bolumDosyasiYaz(ep, alt, paDosyasi(b.ep, alt));
      aracCiktisi("build.sh zamanlama", await this.paBuild(ep, ["zamanlama"], sinyal));
      this.kilitDenetle(sinyal);
      bolumDosyasiYaz(b.ep, ZAMANLAMA, paDosyasi(ep, ZAMANLAMA));
    } finally {
      fs.rmSync(ep, { recursive: true, force: true });
    }
  }

  private async sessizYap(b: PaBolumBaglami, sinyal: AbortSignal) {
    const ep = this.geciciBolumKur(b);
    try {
      for (const alt of [...SAHNE_GIRDILERI, ...SAHNE_DOSYALARI, ONAY, ZAMANLAMA, KUNYE, DUR, WORDS]) {
        bolumDosyasiYaz(ep, alt, paDosyasi(b.ep, alt));
      }
      const say = bolumBaytlari(b.ep, SAY);
      if (say !== null) bolumDosyasiYaz(ep, SAY, say);
      const sonuc = await this.paBuild(ep, [], sinyal);
      this.kilitDenetle(sinyal);
      this.kontrolleriYaz(b.ep, 0, kontrolSatirlari(sonuc.out));
      const kalan = paKontroller(b.ep).find(({ durum }) => durum === "kaldi");
      if (kalan !== undefined) throw new Error(`${kalan.ad}: ${kalan.ileti}`);
      aracCiktisi("build.sh", sonuc);
      this.kontrolleriDogrula(b.ep, 4);
      dosyalariDegistir(b.ep, ep, {
        [SESSIZ]: this.yapimCiktisi(ep, PA_FINAL), [KAPAK]: this.yapimCiktisi(ep, PA_KAPAK),
        [CONTACT]: this.yapimCiktisi(ep, PA_CONTACT),
      }, () => {});
    } finally {
      fs.rmSync(ep, { recursive: true, force: true });
    }
  }

  private kontrolleriYaz(ep: string, koru: number, sonuclar: PaKontrol[]) {
    const adaGore = new Map(sonuclar.map((sonuc) => [sonuc.ad, sonuc]));
    bolumJsonYaz(ep, PA_KONTROLLER, paKontroller(ep).map((kontrol, i) => {
      const sonuc = adaGore.get(kontrol.ad);
      return i < koru ? kontrol : sonuc ?? { ad: kontrol.ad, durum: "kosmadi", ileti: "" };
    }));
  }

  private kontrolleriDogrula(ep: string, n: number) {
    const sorun = paKontroller(ep).slice(0, n).find(({ durum }) => durum === "kaldi" || durum === "kosmadi");
    if (sorun !== undefined) throw new Error(`${sorun.ad}: ${sorun.ileti || "kontrol sonucu eksik"}`);
  }

  private yapimCiktisi(ep: string, alt: string) {
    const { yol, st } = duzBolumMedyasi(ep, alt);
    if (st.size === 0) throw new Error(`yapım çıktısı boş: ${alt}`);
    return yol;
  }

  private sesKlibi(ep: string, id: string) {
    // TTS klibi kendi önbelleğindeki WAV'a sert bağdır.
    if (!bolumAltDizini(ep, "audio/voice")) throw new Reddedildi("anlatım dizini reddedildi");
    const yol = path.join(ep, "audio/voice", `${id}.wav`);
    const st = fs.lstatSync(yol, { throwIfNoEntry: false });
    if (!st?.isFile() || st.size === 0) throw new Error(`anlatım klibi eksik: ${id}`);
    return yol;
  }

  private async seslendir(b: PaBolumBaglami, kayit: PaKayit, anlatim: PaAnlatim, sinyal: AbortSignal) {
    const ep = this.hazirlikDizini(b.ep);
    try {
      for (const alt of [ZAMANLAMA, HARITA, BOLUM, WORDS]) bolumDosyasiYaz(ep, alt, paDosyasi(b.ep, alt));
      for (const { id } of anlatim.lines) {
        fs.copyFileSync(this.sesKlibi(b.ep, id), path.join(ep, "audio/voice", `${id}.wav`), fs.constants.COPYFILE_FICLONE);
      }
      bolumAltDizini(ep, "publish", true);
      fs.copyFileSync(this.yapimCiktisi(b.ep, SESSIZ), path.join(ep, PA_FINAL), fs.constants.COPYFILE_FICLONE);
      if (kayit.sarki === null) throw new Cakisma("yerel şarkı dosyası gerekli", "on_kosul");
      const sarki = this.yapimCiktisi(b.ep, `audio/song.${kayit.sarki.tur}`);
      const ses = await animasyonAraci(this.b, "pa/voice_mux.sh", [ep, sarki], sinyal);
      this.kilitDenetle(sinyal);
      this.kontrolleriYaz(b.ep, 4, kontrolSatirlari(ses.out));
      aracCiktisi("pa/voice_mux.sh", ses);
      this.kontrolleriDogrula(b.ep, 5);
      const teslim = await animasyonAraci(this.b, "teslimcheck.py", [ep, PA_FINAL, "--pa"], sinyal);
      this.kilitDenetle(sinyal);
      const sonuc = {
        ad: "teslimcheck", durum: teslim.kod === 0 ? "gecti" : "kaldi",
        ileti: aracIletisi([teslim.out, teslim.err].join(" ")),
      } as const;
      this.kontrolleriYaz(b.ep, 4, [...kontrolSatirlari(ses.out), sonuc]);
      aracCiktisi("teslimcheck.py", teslim);
      dosyalariDegistir(b.ep, ep, { [SESLI]: this.yapimCiktisi(ep, PA_FINAL), [PA_ONIZLEME]: this.yapimCiktisi(ep, PA_ONIZLEME) }, () => {});
    } finally {
      fs.rmSync(ep, { recursive: true, force: true });
    }
  }

  private async paketle(b: PaBolumBaglami, kayit: PaKayit, anlatim: PaAnlatim,
    olgular: ReturnType<typeof paYayinOlgulari>, yayin_no: number, sinyal: AbortSignal) {
    this.kontrolleriDogrula(b.ep, 6);
    const kapanis = anlatim.lines.find(({ role }) => role === "kapanis");
    if (kapanis === undefined) throw new Cakisma("onaylı kapanış cümlesi gerekli", "on_kosul");
    const sarki = b.kimlik.sarki;
    const cikti = await this.ajan(b, "pa_yayin", {
      baslik: anlatim.baslik, cumleler: anlatim.lines.map(({ id, text }) => ({ id, text })),
      olgular: olgular.map(({ id, claim, ekranda }) => ({ id, claim, ekranda })), sarki,
      sahne_aciklamasi: GorunenMetin.max(600).parse(bolumJsonOku(b.ep, SAHNE_ACIKLAMASI)),
    }, PaYayin, sinyal);
    const { caption, alt_text } = paYayinMetinleri(cikti, olgular, kapanis.text, sarki);
    const ep = this.hazirlikDizini(b.ep);
    try {
      bolumDosyasiYaz(ep, PA_CAPTION, caption);
      bolumDosyasiYaz(ep, PA_ALT_METIN, alt_text + "\n");
      bolumJsonYaz(ep, PA_PAKET, PaPaket.parse({
        platformlar: { instagram: "final.mp4" }, kapak: "cover.jpg", caption: "caption.md", alt_text: "alt_text.txt", yayin_no,
      }));
      for (const [hedef, kaynak] of [[PA_FINAL, SESLI], [PA_KAPAK, KAPAK], [PA_CONTACT, CONTACT]] as const) {
        bolumAltDizini(ep, path.dirname(hedef), true);
        fs.copyFileSync(this.yapimCiktisi(b.ep, kaynak), path.join(ep, hedef), fs.constants.COPYFILE_FICLONE);
      }
      this.kilitDenetle(sinyal);
      this.onayliYapim(b, kayit);
      const ciktilar = [PA_FINAL, PA_KAPAK, PA_CONTACT, PA_CAPTION, PA_ALT_METIN, PA_PAKET];
      dosyalariDegistir(b.ep, ep, Object.fromEntries(ciktilar.map((alt) => [alt, path.join(ep, alt)])), () => {
        kayit.paket_eski = false;
        kayit.durum = "bitti";
        this.asamayiBitir(b, kayit, "Instagram paketi hazır");
      });
    } finally {
      fs.rmSync(ep, { recursive: true, force: true });
    }
  }

  private async ucretHazirla(b: PaBolumBaglami, kayit: PaKayit, sinyal: AbortSignal) {
    this.asamayiBaslat(b, kayit, "ucret");
    const ses = b.kanal.ses?.cartesia_ses;
    if (!ses) {
      kayit.tahmin = null;
      adim(kayit, "ucret", "bitti");
      kayit.durum = SES_EKSIK;
      this.olay(b, kayit, "durum", SES_EKSIK);
      return;
    }
    const { sha, okunusHatasi } = bolumMetniOku(b.ep, PaAnlatim);
    if (okunusHatasi) throw new Error("script/say.json okunamadı veya geçersiz");
    if (sha === null) throw new Error("script/narration.json okunamadı veya geçersiz");
    const dil = b.kanal.dil;
    const tahmin = await ucretTahminEt(this.b, b.ep, ses, dil, sinyal);
    this.kilitDenetle(sinyal);
    if (sha !== bolumMetniOku(b.ep, PaAnlatim).sha) throw new Cakisma("ücret tahmini sırasında metin değişti");
    kayit.tahmin = { ...tahmin, sha, ses, dil };
    adim(kayit, "ucret", "bitti");
    kayit.durum = "hazir";
    this.olay(b, kayit, "kapi", "ücret tahmini hazır");
  }

  private olgulariOku(ep: string) {
    return PaOlgular.safeParse(bolumJsonOku(ep, OLGULAR)).data ?? [];
  }

  private anlatimiOku(ep: string) {
    return bolumMetniOku(ep, PaAnlatim).narration;
  }

  private yerlesimOku(ep: string, anlatim: PaAnlatim, sesler?: PaSesSureleri) {
    return paYerlesim(bolumJsonOku(ep, HARITA), taslakOku(anlatim), sesler);
  }

  private sesSureleriniOku(ep: string, anlatim: PaAnlatim): PaSesSureleri | null {
    const sureler = SesSureleri.safeParse(bolumJsonOku(ep, DUR)).data;
    const kelimeler = IlkKelimeler.safeParse(bolumJsonOku(ep, WORDS)).data;
    if (sureler === undefined || kelimeler === undefined) return null;
    const sesler: PaSesSureleri = {};
    for (const { id } of anlatim.lines) {
      const ses_sn = sureler[id];
      const lead = kelimeler[id]?.[0].start;
      if (ses_sn === undefined || lead === undefined || lead >= ses_sn) return null;
      sesler[id] = { ses_sn, lead };
    }
    return sesler;
  }

  private dogrulamayiOku(ep: string, kayit: PaKayit, olgular: PaOlgular, anlatim: PaAnlatim) {
    if (kayit.dogrulamaSha === undefined) return null;
    const sonuc = PaDogrulama.safeParse(bolumJsonOku(ep, DOGRULAMA)).data;
    return sonuc !== undefined && kayit.dogrulamaSha === dogrulamaOzeti(dogrulamaGirdisi(olgular, anlatim), sonuc)
      ? sonuc : null;
  }

  private guncelTahmin(b: PaBolumBaglami, kayit: PaKayit, sha: string | null) {
    const tahmin = kayit.tahmin;
    return tahmin && tahmin.sha === sha && tahmin.ses === b.kanal.ses?.cartesia_ses && tahmin.dil === b.kanal.dil ? tahmin : null;
  }

  private stilOnerileriniOku(ep: string) {
    return PaStilOnerileri.safeParse(bolumJsonOku(ep, ONERILER)).data?.oneriler ?? [];
  }

  private stilSeciminiOku(ep: string, kayit: PaKayit) {
    if (kayit.stilId === undefined) return null;
    const secim = PaStilSecimi.safeParse(bolumJsonOku(ep, SECIM)).data;
    const oneri = this.stilOnerileriniOku(ep).find(({ id }) => id === kayit.stilId);
    return secim && oneri && secim.id === oneri.id && secim.ad === oneri.ad && secim.yazi_tipi === oneri.yazi_tipi &&
      secim.lemo_stil === oneri.lemo_stil && JSON.stringify(secim.palet) === JSON.stringify(oneri.palet) ? secim : null;
  }

  private metinAdimlariniSil(kayit: PaKayit) {
    if (kayit.adimlar.some(({ asama }) => asama === "paket")) kayit.paket_eski = true;
    delete kayit.sesSha;
    kayit.tahmin = null;
    kayit.adimlar = kayit.adimlar.filter(({ asama }) => !METIN_ADIMLARI.has(asama));
  }

  private async ajan<T>(b: PaBolumBaglami, asama: AjanAsamasi, girdi: unknown, sema: z.ZodType<T>, sinyal: AbortSignal) {
    const olay = ajanOlaySuzgeci(() => new Date(), (ileti) => {
      this.b.yayin.yayinla(b.anahtar, { sira: NUMARASIZ_OLAY, zaman: new Date().toISOString(), tur: "ajan", ileti });
    });
    const okunur = okunurYollar(asama, b.ep, { kontrolDahil: false });
    const { cikti } = await this.b.butunluk.korumali([], () => this.b.ajan.calistir({
      asama, girdi, sema, calismaDizini: this.b.depo, okunur, oturum: null, sinyal, olay,
    }), [b.ep, ...(asama === "pa_sahne" ? [paSablonYolu(this.b.depo)] : [])]);
    this.kilitDenetle(sinyal);
    return sema.parse(cikti);
  }

  private asamayiBaslat(b: PaBolumBaglami, kayit: PaKayit, asama: PaAsama) {
    if (kayit.asama === asama && kayit.durum === "calisiyor") return;
    kayit.asama = asama;
    kayit.durum = "calisiyor";
    adim(kayit, asama, "calisiyor");
    this.olay(b, kayit, "adim", `${asama} başladı`);
  }

  private asamayiBitir(b: PaBolumBaglami, kayit: PaKayit, ileti: string) {
    adim(kayit, kayit.asama, "bitti");
    this.olay(b, kayit, "adim", ileti);
  }

  private isiSirala(b: PaBolumBaglami, kayit: PaKayit, asama: PaAsama, is: (sinyal: AbortSignal) => Promise<void>,
    dosyalar: Record<string, unknown> = {}, olay: Pick<Olay, "tur" | "ileti"> = { tur: "durum", ileti: `${asama} sırada` }) {
    kayit.asama = asama;
    kayit.durum = "sirada";
    this.mesgul.add(b.anahtar);
    try {
      this.dosyalariKaydet(b, kayit, dosyalar, olay.tur, olay.ileti);
    } catch (hata) {
      this.mesgul.delete(b.anahtar);
      throw hata;
    }
    const hataKaydet = (hata: unknown) => {
      kayit.durum = "hata";
      adim(kayit, kayit.asama, "hata");
      if (!this.b.butunluk.kilitli) {
        const ileti = hata instanceof Error ? hata.message.replace(/\s+/gu, " ").slice(0, 500) : "bölüm adımı tamamlanamadı";
        this.olay(b, kayit, "hata", ileti);
      }
    };
    void this.b.sira.ekle(`pa_${asama}:${b.anahtar}`, async (sinyal) => {
      try {
        this.kilitDenetle(sinyal);
        this.yazilabilirBolum(b.kanal, b.kimlik.bolum);
        this.asamayiBaslat(b, kayit, asama);
        await is(sinyal);
      } catch (hata) {
        hataKaydet(hata);
      } finally {
        this.mesgul.delete(b.anahtar);
      }
    }).catch((hata) => {
      if (this.mesgul.delete(b.anahtar)) hataKaydet(hata);
    }).catch(() => {});
  }

  private dosyalariKaydet(b: PaBolumBaglami, kayit: PaKayit, dosyalar: Record<string, unknown>, tur: Olay["tur"], ileti: string) {
    if (Object.keys(dosyalar).length === 0) return this.olay(b, kayit, tur, ileti);
    const hazirlik = this.hazirlikDizini(b.ep);
    try {
      const degisimler = Object.fromEntries(Object.entries(dosyalar).map(([alt, veri], i) => {
        if (veri === null) return [alt, null];
        const gecici = `hazir-${i}.json`;
        bolumJsonYaz(hazirlik, gecici, veri);
        return [alt, path.join(hazirlik, gecici)];
      }));
      dosyalariDegistir(b.ep, hazirlik, degisimler, () => this.olay(b, kayit, tur, ileti));
    } finally {
      fs.rmSync(hazirlik, { recursive: true, force: true });
    }
  }

  async sarkiAl(kanal: AnimasyonKanali, bolum: string, yol: string) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.onaysizSarki(b.ep);
    this.bosBolum(b);
    this.mesgul.add(b.anahtar);
    try {
      // Şarkılı geçici dosyalar da yalnız git dışındaki bölüm alanında durur.
      const hazirlik = this.hazirlikDizini(b.ep);
      try {
        let dosya: Awaited<ReturnType<typeof secilenSarkiyiKopyala>>;
        try {
          dosya = await secilenSarkiyiKopyala(yol, hazirlik);
        } catch (hata) {
          if (hata instanceof Reddedildi) throw hata;
          throw sarkiHatasi("şarkı dosyası güvenli biçimde okunamadı veya kopyalanamadı");
        }
        const sarki = await sarkiyiYokla(this.b, dosya);
        this.yazilabilirBolum(kanal, bolum);
        this.onaysizSarki(b.ep);
        const kayit = this.kayit(b);
        const sesDizini = path.join(b.ep, "audio");
        const degisimler: Record<string, string | null> = { [HARITA]: null, "timeline_prev.json": null, [VURUS_TIK_YOLU]: null };
        if (fs.lstatSync(sesDizini, { throwIfNoEntry: false })?.isDirectory()) {
          for (const ad of fs.readdirSync(sesDizini)) {
            if (ad.startsWith("song.")) degisimler[`audio/${ad}`] = null;
          }
        }
        degisimler[`audio/song.${sarki.tur}`] = dosya.hedef;
        kayit.sarki = sarki;
        kayit.vurus = null;
        const anlatim = this.anlatimiOku(b.ep);
        if (anlatim !== null) {
          const yerlesim = paYerlesim(null, taslakOku(anlatim));
          bolumJsonYaz(hazirlik, "narration.json", yerlesim.narration);
          degisimler[ANLATIM] = path.join(hazirlik, "narration.json");
          kayit.tahmin = null;
        }
        kayit.asama = this.stilOnerileriniOku(b.ep).length > 0 && this.stilSeciminiOku(b.ep, kayit) === null ? "stil" : "sarki";
        kayit.durum = "bekliyor";
        kayit.adimlar = kayit.adimlar.filter(({ asama }) => asama !== "vurus" && asama !== "ucret");
        adim(kayit, "sarki", "bitti");
        dosyalariDegistir(b.ep, hazirlik, degisimler, () => this.olay(b, kayit, "adim", "şarkı alındı"));
        return { sarki: { ...b.kimlik.sarki, dosya: sarki } };
      } finally {
        fs.rmSync(hazirlik, { recursive: true, force: true });
      }
    } finally {
      this.mesgul.delete(b.anahtar);
    }
  }

  vurusSirala(kanal: AnimasyonKanali, bolum: string, girdi: PaVurusGirdisi) {
    const b = this.yazilabilirBolum(kanal, bolum);
    this.onaysizSarki(b.ep);
    this.bosBolum(b);
    const kayit = this.kayit(b);
    const gecici = "gecici_bpm" in girdi;
    const sarki = kayit.sarki;
    if (gecici !== (sarki === null)) {
      throw new Reddedildi(gecici ? "şarkı varken geçici BPM kullanılamaz" : "şarkı yokken geçici BPM ve ölçü sayısı gerekli");
    }
    if (!gecici && typeof girdi.baslangic === "number" && sarki !== null && girdi.baslangic >= sarki.sure_sn) {
      throw new Reddedildi("başlangıç şarkının süresinden kısa olmalı");
    }
    this.isiSirala(b, kayit, "vurus", async (sinyal) => {
      const hazirlik = this.hazirlikDizini(b.ep);
      try {
        if (gecici) {
          bolumJsonYaz(hazirlik, HARITA, geciciZamanCizelgesi(girdi));
        } else if (sarki !== null) {
          const alt = `audio/song.${sarki.tur}`;
          const { yol } = duzBolumMedyasi(b.ep, alt);
          bolumAltDizini(hazirlik, "audio", true);
          await secilenSarkiyiKopyala(yol, path.join(hazirlik, "audio"));
          this.kilitDenetle(sinyal);
          const argv = [hazirlik, "--audio", alt];
          if (girdi.olcu !== undefined) argv.push("--bars", String(girdi.olcu));
          if (girdi.baslangic !== undefined) argv.push("--start", String(girdi.baslangic));
          argv.push("--flash", "12");
          aracCiktisi("pa/songsync.py", await animasyonAraci(this.b, "pa/songsync.py", argv, sinyal));
          duzBolumMedyasi(hazirlik, VURUS_TIK_YOLU);
        }
        this.kilitDenetle(sinyal);
        this.yazilabilirBolum(kanal, bolum);
        const harita = bolumJsonOku(hazirlik, HARITA);
        const vurus = paVurusOku(harita);
        if (vurus.gecici !== gecici) throw new Reddedildi("vuruş haritasının türü beklenenle eşleşmiyor");
        const yeniKayit: PaKayit = { ...kayit, durum: "bekliyor", vurus, adimlar: kayit.adimlar.map((a) => ({ ...a })) };
        adim(yeniKayit, "vurus", "bitti");
        const degisimler: Record<string, string | null> = {
          [HARITA]: path.join(hazirlik, HARITA),
          [VURUS_TIK_YOLU]: gecici ? null : path.join(hazirlik, VURUS_TIK_YOLU),
        };
        const anlatim = this.anlatimiOku(b.ep);
        if (anlatim !== null) {
          bolumJsonYaz(hazirlik, "narration.json", paYerlesim(harita, taslakOku(anlatim)).narration);
          degisimler[ANLATIM] = path.join(hazirlik, "narration.json");
          yeniKayit.tahmin = null;
          yeniKayit.adimlar = yeniKayit.adimlar.filter(({ asama }) => asama !== "ucret");
        } else if (this.stilOnerileriniOku(b.ep).length > 0 && this.stilSeciminiOku(b.ep, kayit) === null) {
          yeniKayit.asama = "stil";
        }
        dosyalariDegistir(b.ep, hazirlik, degisimler, () => this.olay(b, yeniKayit, "adim", "vuruş haritası hazır"));
        Object.assign(kayit, yeniKayit);
      } finally {
        fs.rmSync(hazirlik, { recursive: true, force: true });
      }
      const anlatim = this.anlatimiOku(b.ep);
      if (anlatim !== null && this.dogrulamayiOku(b.ep, kayit, this.olgulariOku(b.ep), anlatim) !== null) {
        await this.sahneyiHazirla(b, kayit, sinyal);
        await this.ucretHazirla(b, kayit, sinyal);
      }
    });
    return { kabul: true };
  }

  private hazirlikDizini(ep: string) {
    if (!bolumAltDizini(ep, "preview", true)) throw new Reddedildi("bölüm önizleme yolu reddedildi");
    return fs.mkdtempSync(path.join(ep, "preview", ".pa-"));
  }

  private onayVar(ep: string) {
    const script = fs.lstatSync(path.join(ep, "script"), { throwIfNoEntry: false });
    if (script !== undefined && !script.isDirectory()) throw new Reddedildi("bölüm betik yolu reddedildi");
    return script !== undefined && fs.lstatSync(path.join(ep, ONAY), { throwIfNoEntry: false }) !== undefined;
  }

  private onaysizSarki(ep: string) {
    if (this.onayVar(ep)) {
      throw new Cakisma("metni onaylanan bölümün şarkısı veya vuruş haritası değiştirilemez", "onayli");
    }
  }

  private bosBolum(b: PaBolumBaglami) {
    if (this.mesgul.has(b.anahtar)) throw new Cakisma("bölüm işleniyor", "kullanimda");
  }

  private kilitDenetle(sinyal?: AbortSignal) {
    if (this.b.butunluk.kilitli) throw new Kilitli(KILIT_ILETISI);
    sinyal?.throwIfAborted();
  }

  private olay(b: PaBolumBaglami, kayit: PaKayit, tur: Olay["tur"], ileti: string) {
    this.kilitDenetle();
    const zaman = new Date().toISOString();
    const olay = { sira: (kayit.olaylar.at(-1)?.sira ?? 0) + 1, zaman, tur, ileti };
    kayit.guncelleme = zaman;
    kayit.olaylar = [...kayit.olaylar.slice(-199), olay];
    bolumJsonYaz(b.ep, KAYIT, kayit);
    this.b.yayin.yayinla(b.anahtar, olay);
  }
}

type PaBolumBaglami = ReturnType<PaBolumUretimi["yazilabilirBolum"]>;
