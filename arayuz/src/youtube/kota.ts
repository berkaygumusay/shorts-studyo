import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ekJsonOku } from "../is-ekleri.js";
import { YAZ_ONEKI, type Sira } from "../sira.js";

const PASIFIK = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
const KotaKaydi = z.object({ gun: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), harcanan: z.number().int().nonnegative() });

export class YoutubeKota {
  private kayit: z.infer<typeof KotaKaydi> | undefined;
  private readonly yol: string;
  private bekliyor = false;

  constructor(isler: string, private readonly sira: Sira, private readonly saat = () => new Date()) {
    this.yol = path.join(isler, ".arayuz-youtube.json");
    this.kayit = KotaKaydi.safeParse(ekJsonOku(this.yol)).data;
  }

  bugun(): number {
    return this.kayit?.gun === PASIFIK.format(this.saat()) ? this.kayit.harcanan : 0;
  }

  harcananEkle(maliyet: number): void {
    const gun = PASIFIK.format(this.saat());
    const onceki = this.kayit?.gun === gun ? this.kayit.harcanan : 0;
    this.kayit = { gun, harcanan: onceki + maliyet };
    if (this.bekliyor) return;
    if (this.sira.calisanlar().length === 0) {
      this.yaz();
    } else {
      this.bekliyor = true;
      void this.sira.ekle(`${YAZ_ONEKI}ayar:youtube`, async () => {
        this.bekliyor = false;
        this.yaz();
      }).catch(() => { this.bekliyor = false; });
    }
  }

  private yaz(): void {
    const gecici = `${this.yol}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(gecici, JSON.stringify(this.kayit), { flag: "wx", mode: 0o600 });
      fs.renameSync(gecici, this.yol);
    } catch {
      try { fs.rmSync(gecici, { force: true }); } catch { /* Sonraki harcamada yeniden denenir. */ }
    }
  }
}
