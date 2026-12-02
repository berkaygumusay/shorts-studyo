import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { duzDosyaOku } from "./duz-dosya.js";
import { YAZ_ONEKI, type Sira } from "./sira.js";

const UretimKaydi = z.strictObject({ ayni_konu_en_cok: z.literal([1, 2, 3]), paralel: z.boolean() });
const KayitOkumaSemasi = UretimKaydi.extend({ paralel: UretimKaydi.shape.paralel.default(false) });
export const UretimGirdisi = UretimKaydi.partial().refine(
  (g) => g.ayni_konu_en_cok !== undefined || g.paralel !== undefined,
  "en az bir üretim ayarı gerekli",
);
type UretimDurumu = z.infer<typeof UretimKaydi>;

export class UretimAyari {
  private ayar: UretimDurumu = { ayni_konu_en_cok: 1, paralel: false };
  private bekliyor = false;
  private readonly yol: string;

  constructor(private readonly o: { isler: string; sira: Pick<Sira, "calisan" | "ekle"> }) {
    this.yol = path.join(o.isler, ".arayuz-uretim.json");
    const kayit = duzDosyaOku(this.yol);
    if (kayit.tur !== "dosya") return;
    try {
      const sonuc = KayitOkumaSemasi.safeParse(JSON.parse(kayit.bytes.toString("utf8")));
      if (sonuc.success) this.ayar = sonuc.data;
    } catch {
      /* Bozuk kayıt: varsayılan ayar kullanılır. */
    }
  }

  durum(): UretimDurumu {
    return { ...this.ayar };
  }

  ayarla(ayar: z.infer<typeof UretimGirdisi>): UretimDurumu {
    this.ayar = {
      ayni_konu_en_cok: ayar.ayni_konu_en_cok ?? this.ayar.ayni_konu_en_cok,
      paralel: ayar.paralel ?? this.ayar.paralel,
    };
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
