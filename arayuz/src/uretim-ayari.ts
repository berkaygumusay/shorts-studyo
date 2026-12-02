import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { duzDosyaOku } from "./duz-dosya.js";
import { YAZ_ONEKI, type Sira } from "./sira.js";

export const UretimGirdisi = z.strictObject({ ayni_konu_en_cok: z.literal([1, 2, 3]) });
type UretimDurumu = z.infer<typeof UretimGirdisi>;

export class UretimAyari {
  private ayar: UretimDurumu = { ayni_konu_en_cok: 1 };
  private bekliyor = false;
  private readonly yol: string;

  constructor(private readonly o: { isler: string; sira: Pick<Sira, "calisan" | "ekle"> }) {
    this.yol = path.join(o.isler, ".arayuz-uretim.json");
    const kayit = duzDosyaOku(this.yol);
    if (kayit.tur !== "dosya") return;
    try {
      const sonuc = UretimGirdisi.safeParse(JSON.parse(kayit.bytes.toString("utf8")));
      if (sonuc.success) this.ayar = sonuc.data;
    } catch {
      /* Bozuk kayıt: varsayılan ayar kullanılır. */
    }
  }

  durum(): UretimDurumu {
    return { ...this.ayar };
  }

  ayarla(ayar: UretimDurumu): UretimDurumu {
    this.ayar = { ...ayar };
    if (this.o.sira.calisan() === null) {
      this.yaz();
    } else if (!this.bekliyor) {
      // Koşu sırasında ayar bellekte değişir; sıradaki tek yazım son değeri kaydeder.
      this.bekliyor = true;
      this.o.sira.ekle(`${YAZ_ONEKI}ayar:uretim`, async () => {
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
      fs.writeFileSync(gecici, JSON.stringify(this.ayar), { flag: "wx" });
      fs.renameSync(gecici, this.yol);
    } catch {
      // Yazım hatası bellekteki ayarı bozmaz; sonraki değişiklikte yeniden denenir.
      try {
        fs.rmSync(gecici, { force: true });
      } catch {
        /* Geçici dosya temizlenemedi. */
      }
    }
  }
}
