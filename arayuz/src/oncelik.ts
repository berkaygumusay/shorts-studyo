import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { duzDosyaOku } from "./duz-dosya.js";
import { YAZ_ONEKI, type Sira } from "./sira.js";

export type OncelikKipi = "normal" | "sessiz";
export const OncelikGirdisi = z.strictObject({ kip: z.enum(["normal", "sessiz"]) });

export function aciklama(kip: OncelikKipi): string {
  return kip === "normal"
    ? "Üretim düşük öncelikle çalışır; boştaki bilgisayarda hız değişmez, başka işler önceliklidir."
    : "Bilgisayar akıcı kalır ama üretim yaklaşık 3 kat yavaşlar (arka plan önceliği).";
}

export class Oncelik {
  private kip: OncelikKipi = "normal";
  private bekliyor = false;
  private readonly yol: string;

  constructor(private readonly o: { isler: string; sira: Pick<Sira, "calisan" | "ekle"> }) {
    this.yol = path.join(o.isler, ".arayuz-oncelik.json");
    const kayit = duzDosyaOku(this.yol);
    if (kayit.tur !== "dosya") return;
    try {
      const sonuc = OncelikGirdisi.safeParse(JSON.parse(kayit.bytes.toString("utf8")));
      if (sonuc.success) this.kip = sonuc.data.kip;
    } catch {
      /* Bozuk kayıt: varsayılan kip kullanılır. */
    }
  }

  oku(): OncelikKipi {
    return this.kip;
  }

  durum(): { kip: OncelikKipi; aciklama: string } {
    return { kip: this.kip, aciklama: aciklama(this.kip) };
  }

  ayarla(kip: OncelikKipi): ReturnType<Oncelik["durum"]> {
    this.kip = kip;
    if (this.o.sira.calisan() === null) {
      this.yaz();
    } else if (!this.bekliyor) {
      // Ajan model kaydı gibi: koşu sırasında yalnız belleği değiştir, sırada tek yazım beklet.
      this.bekliyor = true;
      // İş adlarıyla çakışmasın: silinen işin bekleyen yazımları ayrıca iptal edilir.
      this.o.sira.ekle(`${YAZ_ONEKI}ayar:oncelik`, async () => {
        this.bekliyor = false;
        this.yaz();
      }).catch(() => {
        this.bekliyor = false;
      });
    }
    return this.durum();
  }

  private yaz(): void {
    const gecici = `${this.yol}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.mkdirSync(this.o.isler, { recursive: true });
      fs.writeFileSync(gecici, JSON.stringify({ kip: this.kip }), { flag: "wx" });
      fs.renameSync(gecici, this.yol);
    } catch {
      // Yazım hatası bellekteki kipi bozmaz. Sonraki ayar değişikliğinde yeniden denenir.
      try {
        fs.rmSync(gecici, { force: true });
      } catch {
        /* Geçici dosya temizlenemedi. */
      }
    }
  }
}
