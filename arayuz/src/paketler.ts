// Uygulamanın üretmediği `inceleme/<tarih>-<ad>/` paketlerinin SALT OKUNUR görünümü (komut satırıyla üretilmiş videolar).
// Paket içeriği güvenilmez ajan çıktısıdır. Yalnız açık yayın seçimi YAYIN.md dosyasına yazılır.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { CEKIMLER_AZAMI, guvenliIsDizini } from "./cekimler-oku.js";
import { duzOku, duzOkuSinirli, ekJsonOku, EK_AZAMI, kes } from "./is-ekleri.js";
import { Bulunamadi, Reddedildi } from "./hatalar.js";
import { jsonYaz, metinYaz } from "./yan-kosu.js";
import { KayitliHashtagler, seciliBasliklar, YAYIN_SECIM_DOSYASI, yayinSecimiOku, yayinTaslagiOku, yayinVaryasyonlariOku, type YayinSecimi, type YayinSecimKaydi } from "./yayin-verisi.js";
import { paketMedyaYolu } from "./medya.js";
import type { IsKaydi, PaketAyrintisi, PaketOzeti, Yayin } from "./tipler.js";
import { yayinKunyesiOlustur } from "./yayin-kunye.js";
import { gercekYol, icinde, izinKoku, type Kokler } from "./yollar.js";

export const PAKET_AZAMI = 200;
const KIMLIK_DESENI = /^(\d{4})-(\d{2})-(\d{2})-([a-z0-9][a-z0-9-]{0,63})$/;
const YAYIN_AZAMI = 1024 * 1024; // bundan büyük YAYIN.md ayrıştırılmaz (paket.py'nin yazdığı dosya bunun çok altındadır)

/** Kimlik deseni + geçerli takvim günü; değilse null. */
export function kimlikCoz(kimlik: string): { tarih: string; ad: string } | null {
  const m = KIMLIK_DESENI.exec(kimlik);
  if (m === null) return null;
  const [, y = "", a = "", g = "", ad = ""] = m;
  const d = new Date(0);
  d.setUTCFullYear(Number(y), Number(a) - 1, Number(g));
  if (d.getUTCFullYear() !== Number(y) || d.getUTCMonth() !== Number(a) - 1 || d.getUTCDate() !== Number(g)) return null;
  return { tarih: `${y}-${a}-${g}`, ad };
}

/**
 * Uygulamanın işleri iş ekranında görünür, burada değil: (1) işin `paket` alanı aynı gerçek yolu gösteriyorsa; (2) paket henüz
 * yazılmamışken (üretimde, hatalı, durdurulmuş) aynı `ad`lı OKUNAKLI bir iş kaydı var ve kaydın YEREL oluşturma günü paket gününden
 * eski ya da eşitse (paket.py yerel bugünün tarihini kullanır). Daha eski tarihli komut satırı paketi ya da kaydı olmayan paket kalır.
 */
export type Dislama = {
  yollar: Set<string>;
  kayit: (ad: string) => { paket: string | null; olusturma: string } | null;
};

export function uygulamaPaketleri(paketler: (string | null)[]): Set<string> {
  const s = new Set<string>();
  for (const p of paketler) {
    if (p === null) continue;
    try {
      s.add(gercekYol(p));
    } catch {
      /* çözülemeyen yol hiçbir paketle eşleşmez */
    }
  }
  return s;
}

/** ISO zaman damgasının YEREL takvim günü (`yyyy-aa-gg`); çözülemezse null. */
export function yerelGun(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const iki = (n: number): string => String(n).padStart(2, "0");
  return `${String(d.getFullYear()).padStart(4, "0")}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

function yarimPaketMi(dislama: Dislama, ad: string, paketGunu: string): boolean {
  let r: { paket: string | null; olusturma: string } | null = null;
  try {
    r = dislama.kayit(ad);
  } catch {
    return false; // okunamayan kayıt hiçbir şeyi dışlamaz
  }
  if (r === null || r.paket !== null) return false;
  const g = yerelGun(r.olusturma);
  return g !== null && g <= paketGunu;
}

export const paketSilmeGunluguYolu = (inceleme: string, kimlik: string): string =>
  path.join(inceleme, `.silme-paket-${kimlik}.json`);

export function uygulamaninPaketiMi(k: Kokler, kimlik: string, dislama: Dislama): boolean {
  const c = kimlikCoz(kimlik);
  if (c === null) return false;
  try {
    const dizin = path.join(gercekYol(k.inceleme), kimlik);
    return fs.lstatSync(dizin).isDirectory() && fs.realpathSync.native(dizin) === dizin &&
      (dislama.yollar.has(dizin) || yarimPaketMi(dislama, c.ad, c.tarih));
  } catch {
    return false;
  }
}

/** Dizin içinde bu ad HARFİ HARFİNE var mı (büyük/küçük harfi duyarsız dosya sistemi `Bigfoot.mp4`'ü `bigfoot.mp4` saymasın). */
export function tamAdVar(dizin: string, ad: string): boolean {
  try {
    return fs.readdirSync(dizin).includes(ad);
  } catch {
    return false;
  }
}

function duzDosyaMi(yol: string): boolean {
  try {
    const st = fs.lstatSync(yol);
    return st.isFile() && st.nlink === 1 && tamAdVar(path.dirname(yol), path.basename(yol));
  } catch {
    return false;
  }
}

/** Listeleme kurallarını sağlayan paket (gerçek yolu `dislanan` içinde olmayan, kendisi bağ olmayan, düz `<ad>.mp4`'lü); yoksa null. */
export function paketBul(k: Kokler, kimlik: string, dislama: Dislama): (PaketOzeti & { dizin: string }) | null {
  const c = kimlikCoz(kimlik);
  if (c === null) return null;
  try {
    const kok = gercekYol(k.inceleme);
    const dizin = path.join(kok, kimlik);
    const st = fs.lstatSync(dizin);
    if (!st.isDirectory()) return null; // bağ, dosya vb. değil
    if (gercekYol(dizin) !== dizin || dislama.yollar.has(dizin) || yarimPaketMi(dislama, c.ad, c.tarih) ||
        fs.lstatSync(paketSilmeGunluguYolu(kok, kimlik), { throwIfNoEntry: false }) !== undefined) return null;
    if (!duzDosyaMi(path.join(dizin, `${c.ad}.mp4`))) return null;
    return { kimlik, ad: c.ad, tarih: c.tarih, dizin };
  } catch {
    return null;
  }
}

export function paketleriListele(k: Kokler, dislama: Dislama): PaketOzeti[] {
  let adlar: string[];
  try {
    adlar = fs.readdirSync(gercekYol(k.inceleme));
  } catch (e) {
    const kod = (e as NodeJS.ErrnoException).code;
    if (kod === "ENOENT" || kod === "ENOTDIR") return [];
    throw e;
  }
  const liste: PaketOzeti[] = [];
  for (const a of adlar) {
    const p = paketBul(k, a, dislama);
    if (p !== null) liste.push({ kimlik: p.kimlik, ad: p.ad, tarih: p.tarih });
  }
  const sirala = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  liste.sort((a, b) => sirala(b.tarih, a.tarih) || sirala(a.ad, b.ad));
  return liste.slice(0, PAKET_AZAMI);
}

/** Bir medya anahtarı güvenle sunulabilir mi (aynı yol kuralı + düz tek bağlı dosya)? */
function medyaVar(k: Kokler, kimlik: string, ad: string, anahtar: string): boolean {
  try {
    return duzDosyaMi(paketMedyaYolu(k, kimlik, ad, anahtar).yol);
  } catch {
    return false;
  }
}

export function paketOku(k: Kokler, kimlik: string, dislama: Dislama): PaketAyrintisi | null {
  const p = paketBul(k, kimlik, dislama);
  if (p === null) return null;
  // Boyut okumadan önce sınırlanır: KONTROL.md'nin yalnız ilk 64 KB'ı, YAYIN.md en çok YAYIN_AZAMI okunur.
  const rapor = duzOku(path.join(p.dizin, "KONTROL.md"), EK_AZAMI + 4);
  const yayin = duzOkuSinirli(path.join(p.dizin, "YAYIN.md"), YAYIN_AZAMI);
  return {
    kimlik: p.kimlik,
    ad: p.ad,
    tarih: p.tarih,
    dizin: p.dizin,
    yayin: yayin === null ? null : yayinAyristir(yayin.toString("utf8")),
    kontrol_raporu: rapor === null ? null : kes(rapor.toString("utf8")),
    medya: { video: true, paylas: medyaVar(k, kimlik, p.ad, "paylas"), kareler: medyaVar(k, kimlik, p.ad, "kareler"), kanca: medyaVar(k, kimlik, p.ad, "kanca") },
  };
}

const BASLIKLAR = "## Başlık önerileri";
const ACIKLAMA = "## Açıklama taslağı";
const YORUM = "## Sabit yorum önerisi";
const NOTLAR = "## Notlar";

/**
 * `bin/paket.py`'nin yazdığı YAYIN.md: numaralı başlık listesi + iki çitli blok. Bölüm sonu bir sonraki `## ` satırıdır;
 * çit kapanışı o satırdan (ya da dosya sonundan) önceki SON çit satırıdır. Bölüm eksik, yinelenen ya da bozuksa null döner
 * (varsayılan metin uydurulmaz). Sonuç güvenilmez ajan metnidir: yorumlanmaz, yalnız 64 KB'ye kesilir.
 */
export function yayinAyristir(metin: string): Yayin | null {
  return yayinBelgesi(metin)?.yayin ?? null;
}

function yayinBelgesi(metin: string) {
  const satirlar = metin.split(/\r?\n/);
  const bolumler = new Map<string, string[]>();
  let simdiki: string[] | null = null;
  const sira: { baslik: string; bilinen: boolean; konum: number }[] = [];
  let citIcinde = false;
  let citAcildi = false;
  for (const [konum, s] of satirlar.entries()) {
    if (s.startsWith("## ") && !citIcinde) {
      const baslik = s.trimEnd();
      citAcildi = baslik !== ACIKLAMA && baslik !== YORUM;
      if (baslik === BASLIKLAR || baslik === ACIKLAMA || baslik === YORUM) {
        if (bolumler.has(baslik)) return null; // yinelenen bölüm belirsizdir
        simdiki = [];
        bolumler.set(baslik, simdiki);
        sira.push({ baslik, bilinen: true, konum });
      } else {
        simdiki = null;
        sira.push({ baslik, bilinen: false, konum });
      }
      continue;
    }
    if (citIcinde && s === "```") citIcinde = false;
    else if (!citAcildi && /^```[^`]*$/.test(s)) {
      citAcildi = true;
      citIcinde = true;
    }
    simdiki?.push(s);
  }
  // Bilinen bölümlerin arasına giren bilinmeyen `## ` başlığı bölümü bölerdi (içerik eksik kalır): belirsiz, null.
  // Son bilinen bölümden sonra yalnız `## Notlar` gelebilir (başka başlık, bölümün gövdesini ikiye bölerdi).
  let ilk = -1, son = -1;
  sira.forEach((h, i) => {
    if (!h.bilinen) return;
    if (ilk < 0) ilk = i;
    son = i;
  });
  if (ilk >= 0 && sira.slice(ilk, son + 1).some((h) => !h.bilinen)) return null;
  if (son >= 0 && sira.slice(son + 1).some((h) => h.baslik !== NOTLAR)) return null;
  const bs = bolumler.get(BASLIKLAR);
  const ac = bolumler.get(ACIKLAMA);
  const yr = bolumler.get(YORUM);
  if (bs === undefined || ac === undefined || yr === undefined) return null;

  const basliklar: string[] = [];
  for (const s of bs) {
    if (s.trim() === "") continue;
    const m = /^(\d+)\. (.+)$/.exec(s);
    if (m === null || Number(m[1]) !== basliklar.length + 1) return null;
    basliklar.push(m[2] ?? "");
  }
  if (basliklar.length === 0) return null;

  const aciklama = citliBlok(ac);
  const sabitYorum = citliBlok(yr);
  if (aciklama === null || sabitYorum === null) return null;
  return {
    yayin: { basliklar: basliklar.map(kes), aciklama: kes(aciklama), sabit_yorum: kes(sabitYorum) },
    satirlar,
    sira,
  };
}

/** İlk çit satırı ile son çit satırı arası; çit çifti yoksa null. Çitten önce/sonra yalnız boş satır olabilir. */
function citliBlok(satirlar: string[]): string | null {
  const acilis = satirlar.findIndex((s) => /^```[^`]*$/.test(s));
  if (acilis < 0 || satirlar.slice(0, acilis).some((s) => s.trim() !== "")) return null;
  let kapanis = -1;
  for (let i = satirlar.length - 1; i > acilis; i--) {
    if (satirlar[i] === "```") {
      kapanis = i;
      break;
    }
  }
  if (kapanis < 0 || satirlar.slice(kapanis + 1).some((s) => s.trim() !== "")) return null;
  return satirlar.slice(acilis + 1, kapanis).join("\n");
}

const KaynakSemasi = z.object({ kanal: z.string().min(1), url: z.string().min(1) });
const KaynakSozlugu = z.record(z.string(), z.unknown());
const TabloKaynaklari = z.object({ kaynaklar: KaynakSozlugu });
const PaketBilgisi = z.object({ kaynaklar: z.array(z.unknown()).optional(), muzik_gecici: z.boolean().optional() });
const IzinKaydi = z.object({ url: z.string().min(1), istek_tarihi: z.string().nullish(), cevap: z.string().nullish() });
const KapakListesi = z.object({ adaylar: z.array(z.unknown()).max(6) });
const KapakAdayi = z.object({ sira: z.number().int().min(1).max(6), zaman: z.number().nonnegative(), netlik: z.number().nonnegative() });

export function paketBilgisiOku(paket: string) {
  return PaketBilgisi.safeParse(ekJsonOku(path.join(paket, "paket-bilgi.json"))).data;
}

export function isKaynaklari(dizin: string | null, paketKaynaklari: unknown[] = []) {
  let kaynaklar = paketKaynaklari;
  if (dizin !== null) {
    const tablo = TabloKaynaklari.safeParse(ekJsonOku(path.join(dizin, "cekimler.json"), CEKIMLER_AZAMI));
    const toplanan = tablo.data?.kaynaklar ??
      KaynakSozlugu.safeParse(ekJsonOku(path.join(dizin, "kaynaklar.json"), CEKIMLER_AZAMI)).data;
    if (toplanan !== undefined) kaynaklar = Object.values(toplanan);
  }
  const benzersiz = new Map<string, z.infer<typeof KaynakSemasi>>();
  for (const ham of kaynaklar) {
    const { data } = KaynakSemasi.safeParse(ham);
    if (data !== undefined && !benzersiz.has(data.url)) benzersiz.set(data.url, data);
  }
  return [...benzersiz.values()];
}

function altDizin(kok: string, ad: string): string | null {
  try {
    const dizin = path.join(gercekYol(kok), ad);
    return gercekYol(dizin) === dizin ? dizin : null;
  } catch {
    return null;
  }
}

export function izinKayitlariOku(k: Kokler) {
  const kayitlar = new Map<string, z.infer<typeof IzinKaydi>>();
  const izin = path.resolve(izinKoku(k));
  const depo = path.resolve(k.depo);
  const taban = icinde(izin, depo) ? depo : path.dirname(izin);
  const dizin = altDizin(taban, path.relative(taban, izin));
  const dosya = dizin === null ? null : duzOkuSinirli(path.join(dizin, "izinler.jsonl"), 4 * 1024 * 1024);
  for (const satir of dosya?.toString("utf8").split(/\r?\n/) ?? []) {
    if (satir.trim() === "") continue;
    try {
      const { data } = IzinKaydi.safeParse(JSON.parse(satir));
      if (data !== undefined) kayitlar.set(data.url, data);
    } catch {
      /* bozuk satır diğer izin kayıtlarını etkilemez */
    }
  }
  return kayitlar;
}

function kapakAdaylariOku(paket: string, ad: string) {
  const dizin = altDizin(paket, "kapak");
  if (dizin === null) return [];
  const liste = KapakListesi.safeParse(ekJsonOku(path.join(dizin, "kapak.json")));
  const adaylar = new Map<number, { zaman: number; netlik: number; medya: string }>();
  for (const ham of liste.data?.adaylar ?? []) {
    const { data } = KapakAdayi.safeParse(ham);
    if (data === undefined || adaylar.has(data.sira)) continue;
    const { sira, zaman, netlik } = data;
    adaylar.set(sira, { zaman, netlik, medya: `/api/is/${ad}/medya/kapak-${sira}` });
  }
  return [...adaylar.entries()].sort(([a], [b]) => a - b).map(([, aday]) => aday);
}

export function yayinPaketiOku(k: Kokler, ad: string, paket: string, bekleyen?: YayinSecimi) {
  const dizin = guvenliIsDizini(k, ad);
  const yayin = duzOkuSinirli(path.join(paket, "YAYIN.md"), YAYIN_AZAMI);
  const metin = yayin === null ? null : yayinAyristir(yayin.toString("utf8"));
  const taslak = yayinTaslagiOku(dizin);
  const tabanBasliklar = taslak?.basliklar?.length === 3 ? taslak.basliklar : metin?.basliklar ?? [];
  const eskiAciklama = paketAciklamasiniAyir(metin?.aciklama ?? "");
  const tabanAciklama = taslak?.aciklama ?? eskiAciklama.govde;
  const tabanHashtag = taslak?.hashtag ?? eskiAciklama.hashtag;
  const secili = bekleyen ?? yayinSecimiOku(dizin) ?? taslak?.secim;
  const secim = {
    baslik: secili?.baslik ?? tabanBasliklar[0] ?? "",
    aciklama: secili?.aciklama ?? tabanAciklama,
    hashtag: secili?.hashtag ?? tabanHashtag,
    kapak: secili?.kapak ?? 1,
  };
  const varyasyonlar = yayinVaryasyonlariOku(dizin) ?? {
    basliklar: tabanBasliklar,
    aciklamalar: [tabanAciklama],
    hashtag: tabanHashtag.map((etiket) => ({ etiket, neden: "", kaynak: "konu" as const })),
  };
  const altyazi = duzOkuSinirli(path.join(paket, `${ad}.srt`), 256 * 1024);
  const kayitlar = izinKayitlariOku(k);
  const izinler = isKaynaklari(dizin, paketBilgisiOku(paket)?.kaynaklar).map((kaynak) => {
    const kayit = kayitlar.get(kaynak.url);
    const cevap = kayit?.cevap ?? null;
    const deger = cevap?.trim().toLocaleLowerCase("tr");
    let durum = kayit === undefined ? "istenmedi" : "istendi";
    if (deger === "evet" || deger === "izin") durum = "izin";
    if (deger === "hayır" || deger === "hayir" || deger === "ret") durum = "ret"; // izin.py ret yanıtını hayir olarak yazar.
    return { ...kaynak, durum, istek_tarihi: kayit?.istek_tarihi ?? null, cevap };
  });
  return {
    basliklar: secili ? seciliBasliklar(tabanBasliklar, secili.baslik) : metin?.basliklar ?? tabanBasliklar,
    aciklama: secili ? seciliAciklama(metin?.aciklama ?? "", secili) : metin?.aciklama ?? tabanAciklama,
    sabit_yorum: metin?.sabit_yorum ?? taslak?.sabit_yorum ?? "",
    hashtag: secim.hashtag,
    varyasyonlar,
    secim,
    altyazi_srt: altyazi?.toString("utf8") ?? null,
    kapak_adaylari: kapakAdaylariOku(paket, ad),
    izinler,
  };
}

const KLIP_KUNYESI = /(?:^|\n\n)(Clips:\n(?:- [^\n]*\n)*\nNot affiliated with [^\n]+ Gameplay clips belong to their creators and are used in short excerpts with credit\.)(?=\n|$)/u;

function paketAciklamasiniAyir(metin: string): { govde: string; hashtag: string[] } {
  const kunye = KLIP_KUNYESI.exec(metin);
  if (kunye === null) return { govde: metin, hashtag: [] };
  const son = metin.slice(kunye.index + kunye[0].length).trim();
  const etiketler = son ? son.split(/\s+/u) : [];
  if (!etiketler.every((etiket) => etiket.startsWith("#"))) return { govde: metin, hashtag: [] };
  return { govde: metin.slice(0, kunye.index), hashtag: KayitliHashtagler.parse(etiketler) };
}

// Paketleyicinin ürettiği künye ve yayıncı bilgisini açıklama gövdesi değişse de koru.
export function seciliAciklama(eski: string, secim: Pick<YayinSecimi, "aciklama" | "hashtag">, etiketleriEkle = true): string {
  const kunye = KLIP_KUNYESI.exec(eski)?.[1];
  const govde = secim.aciklama;
  if (!kunye && !etiketleriEkle) return govde;
  return [
    govde,
    ...(kunye && !govde.includes(kunye) ? [kunye] : []),
    ...(etiketleriEkle ? [secim.hashtag.join(" ")] : []),
  ].filter((s) => s !== "").join("\n\n");
}

export function yayinMetniniHazirla(k: Kokler, ad: string, kayit: IsKaydi, paket: string, secim: YayinSecimi) {
  const dizin = guvenliIsDizini(k, ad);
  if (dizin === null) throw new Bulunamadi(`iş dizini bulunamadı: ${ad}`);
  const yol = path.join(paket, "YAYIN.md");
  const eski = duzOkuSinirli(yol, YAYIN_AZAMI);
  const taslak = yayinTaslagiOku(dizin);
  let belge = eski === null ? null : yayinBelgesi(eski.toString("utf8"));
  if (eski === null && fs.lstatSync(yol, { throwIfNoEntry: false }) === undefined) {
    const { klipKunyesi, sesKunyesi } = yayinKunyesiOlustur(k, ad, kayit);
    if (taslak?.basliklar?.length === 3 && taslak.sabit_yorum) {
      const basliklar = taslak.basliklar.map((b, i) => `${i + 1}. ${b}`);
      belge = yayinBelgesi([
        `# YAYIN — ${ad} (YÜKLENMEDİ; kullanıcı onayı bekler)`, "", ...sesKunyesi, "", BASLIKLAR, "", ...basliklar, "",
        ACIKLAMA, "", "```", klipKunyesi, "```", "", YORUM, "", "```", taslak.sabit_yorum, "```", "",
      ].join("\n"));
    }
  }
  if (belge === null) throw new Reddedildi("YAYIN.md okunamadı");

  const { yayin, satirlar, sira } = belge;
  const basliklar = seciliBasliklar(taslak?.basliklar?.length === 3 ? taslak.basliklar : yayin.basliklar, secim.baslik);
  const aciklama = seciliAciklama(yayin.aciklama, secim);
  for (let i = sira.length - 1; i >= 0; i--) {
    const { baslik, konum } = sira[i]!;
    const icerik = baslik === BASLIKLAR ? basliklar.map((b, j) => `${j + 1}. ${b}`) :
      baslik === ACIKLAMA ? ["```", aciklama, "```"] : null;
    if (icerik !== null) satirlar.splice(konum + 1, (sira[i + 1]?.konum ?? belge.satirlar.length) - konum - 1, "", ...icerik, "");
  }
  return { yol, dizin, eski, yeni: satirlar.join("\n") };
}

export function yayinMetniniGuncelle(k: Kokler, ad: string, kayit: IsKaydi, paket: string, secim: YayinSecimKaydi, secimiKaydet = false): void {
  const { yol, dizin, eski, yeni } = yayinMetniniHazirla(k, ad, kayit, paket, secim);
  metinYaz(yol, yeni);
  if (!secimiKaydet) return;
  try {
    jsonYaz(path.join(dizin, YAYIN_SECIM_DOSYASI), secim);
  } catch (h) {
    if (eski === null) fs.rmSync(yol, { force: true });
    else metinYaz(yol, eski);
    throw h;
  }
}
