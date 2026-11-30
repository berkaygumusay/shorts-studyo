import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { guvenliIsDizini } from "./cekimler-oku.js";
import { AltyapiHatasi, Bulunamadi, Cakisma, GecersizGirdi } from "./hatalar.js";
import { ekJsonOku } from "./is-ekleri.js";
import { kontrolDosyasiOku } from "./kontrol-raporu.js";
import { isPaketiKoku } from "./medya.js";
import { muzikBilgisiOku } from "./muzik.js";
import { isKaynaklari, izinKayitlariOku, paketBilgisiOku } from "./paketler.js";
import { gizliKarakterVar } from "./semalar.js";
import type { Sira } from "./sira.js";
import type { IsKaydi } from "./tipler.js";
import { adGecerli, type Kokler } from "./yollar.js";

const AZAMI = 500;
const ONERI_AZAMI = 50;
const Metin = z.string().min(1).max(500).refine((m) => m.trim() !== "" && !m.includes("\n") && !gizliKarakterVar(m));
const IsAdi = z.string().refine(adGecerli);
const SiraNo = z.number().int().nonnegative();
const Oge = z.strictObject({
  kimlik: z.string().regex(/^t-[a-z0-9]{10}$/),
  metin: Metin, bitti: z.boolean(), is: IsAdi.nullable(), sira: SiraNo,
  olusturma: z.string(), guncelleme: z.string(),
});
const Dosya = z.array(Oge).max(AZAMI);
export const TodoEkleGirdisi = z.strictObject({ metin: Metin, is: IsAdi.optional() });
export const TodoGuncelleGirdisi = z.strictObject({ metin: Metin.optional(), bitti: z.boolean().optional(), sira: SiraNo.optional() });

export class Todolar {
  private ogeler: z.infer<typeof Dosya>;
  private bekliyor = false;
  private readonly yol: string;

  constructor(
    private readonly isler: string,
    private readonly sira: Pick<Sira, "calisan" | "bosalt">,
    private readonly kilitli: () => boolean,
  ) {
    this.yol = path.join(isler, ".arayuz-todo.json");
    this.ogeler = Dosya.safeParse(ekJsonOku(this.yol, 2 * 1024 * 1024)).data ?? [];
    this.ogeler.sort((a, b) => a.sira - b.sira);
  }

  listele() {
    return this.ogeler.map((oge, sira) => ({ ...oge, sira }));
  }

  ekle(girdi: z.infer<typeof TodoEkleGirdisi>): void {
    if (this.ogeler.length >= AZAMI) throw new Cakisma("yapılacaklar listesi dolu", "sinir");
    let kimlik: string;
    do {
      kimlik = "t-" + randomBytes(5).toString("hex");
    } while (this.ogeler.some((oge) => oge.kimlik === kimlik));
    const simdi = new Date().toISOString();
    this.ogeler.push({
      kimlik, metin: girdi.metin, is: girdi.is ?? null, bitti: false,
      sira: this.ogeler.length, olusturma: simdi, guncelleme: simdi,
    });
    this.bostaYaz();
  }

  guncelle(kimlik: string, { sira, ...girdi }: z.infer<typeof TodoGuncelleGirdisi>): void {
    const i = this.indis(kimlik);
    if (sira !== undefined && sira >= this.ogeler.length) throw new GecersizGirdi("sıra listenin dışında");
    const oge = { ...this.ogeler[i]!, ...girdi, guncelleme: new Date().toISOString() };
    this.ogeler.splice(i, 1);
    this.ogeler.splice(sira ?? i, 0, oge);
    this.bostaYaz();
  }

  sil(kimlik: string): void {
    this.ogeler.splice(this.indis(kimlik), 1);
    this.bostaYaz();
  }

  /** Silme koşusunun içinde (ya da açılışta) günlük kapanmadan kalıcılaştırılır. */
  isinTodolariniSil(ad: string): void {
    const once = this.ogeler;
    const kalan = once.filter((oge) => oge.is !== ad);
    if (kalan.length === once.length && !this.bekliyor) return;
    this.ogeler = kalan;
    try {
      this.yaz(true);
    } catch (h) {
      this.ogeler = once;
      throw h;
    }
  }

  private indis(kimlik: string): number {
    const i = this.ogeler.findIndex((oge) => oge.kimlik === kimlik);
    if (i < 0) throw new Bulunamadi("yapılacak bulunamadı");
    return i;
  }

  private bostaYaz(): void {
    if (this.bekliyor) return;
    if (this.sira.calisan() === null) {
      this.yaz();
      return;
    }
    this.bekliyor = true;
    void this.sira.bosalt().then(() => {
      this.bekliyor = false;
      this.bostaYaz(); // boşalma ile bu mikro görev arasında sıraya yeni bir iş girmiş olabilir
    });
  }

  private yaz(zorunlu = false): void {
    if (this.kilitli()) {
      if (zorunlu) throw new AltyapiHatasi("işin yapılacakları yazılamadı");
      return;
    }
    const gecici = `${this.yol}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.mkdirSync(this.isler, { recursive: true });
      fs.writeFileSync(gecici, JSON.stringify(this.listele()), { flag: "wx" });
      fs.renameSync(gecici, this.yol);
    } catch {
      try {
        fs.rmSync(gecici, { force: true });
      } catch {
        /* yazım hatasında güncel liste bellekte kalır */
      }
      if (zorunlu) throw new AltyapiHatasi("işin yapılacakları yazılamadı");
    }
  }
}

type Oneri = { tur: "metin_onayi" | "gecici_muzik" | "izin_istenmedi" | "kontrol_uyari" | "kare_uyarisi"; metin: string; is: string };

export function todoOnerileri(k: Kokler, adlar: Iterable<string>, oku: (ad: string) => IsKaydi | null): Oneri[] {
  const izinler = izinKayitlariOku(k);
  const oneriler: Oneri[] = [];
  for (const ad of new Set(adlar)) {
    let kayit: IsKaydi | null;
    try {
      kayit = oku(ad);
    } catch {
      continue;
    }
    if (kayit === null) continue;
    const ekle = (tur: Oneri["tur"], metin: string) => oneriler.push({ tur, metin, is: ad });
    if (kayit.asama === "metin_onayi" && kayit.durum === "bekliyor") ekle("metin_onayi", "Metin onayı bekliyor");
    const dizin = guvenliIsDizini(k, ad);
    let paket: string | null = null;
    if (kayit.asama === "bitti" && kayit.paket) {
      try {
        paket = isPaketiKoku(k, kayit.paket);
      } catch {
        /* geçersiz paket yolu okunmaz */
      }
    }
    const bilgi = paket === null ? undefined : paketBilgisiOku(paket);
    if (kayit.asama === "bitti" && (bilgi?.muzik_gecici ?? muzikBilgisiOku(k, ad)?.gecici)) {
      ekle("gecici_muzik", "Geçici müzik lisanslı müzikle değiştirilmeli");
    }
    const izinsiz = isKaynaklari(dizin, bilgi?.kaynaklar).find((s) => !izinler.has(s.url));
    if (izinsiz !== undefined) ekle("izin_istenmedi", `${izinsiz.kanal} kanalından izin istenmedi`);
    if (kayit.asama === "bitti") {
      const arsiv = paket === null ? null : kontrolDosyasiOku(path.join(paket, "KONTROL.md"));
      const kontrol = arsiv?.var ? arsiv : dizin === null ? null : kontrolDosyasiOku(path.join(dizin, "KONTROL.md"));
      if (kontrol?.uyari.length) ekle("kontrol_uyari", "Kontrol raporunda uyarı var");
    }
    if (kayit.kare_uyarilari?.length) ekle("kare_uyarisi", "İncelenecek kare uyarıları var");
    if (oneriler.length >= ONERI_AZAMI) break;
  }
  return oneriler.slice(0, ONERI_AZAMI);
}
