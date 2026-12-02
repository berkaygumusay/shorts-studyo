import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { ekJsonOku } from "../is-ekleri.js";
import { YAZ_ONEKI, type Sira } from "../sira.js";

const PASIFIK = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
const YuklemeKaydi = z.object({ video_id: z.string().regex(/^[A-Za-z0-9_-]{11}$/), zaman: z.iso.datetime({ offset: true }) });
const KotaKaydi = z.object({
  gun: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  harcanan: z.number().int().nonnegative(),
  yuklenenler: z.record(z.string(), YuklemeKaydi).optional(),
});

export class YoutubeKota {
  private kayit: z.infer<typeof KotaKaydi> | undefined;
  private readonly yol: string;
  private bekleyenYazim: Promise<void> | undefined;

  constructor(isler: string, private readonly sira: Sira, private readonly saat = () => new Date()) {
    this.yol = path.join(isler, ".arayuz-youtube.json");
    this.kayit = KotaKaydi.safeParse(ekJsonOku(this.yol, 5 * 1024 * 1024)).data;
  }

  bugun(): number {
    return this.kayit?.gun === PASIFIK.format(this.saat()) ? this.kayit.harcanan : 0;
  }

  harcananEkle(maliyet: number): void {
    const gun = PASIFIK.format(this.saat());
    const onceki = this.kayit?.gun === gun ? this.kayit.harcanan : 0;
    this.kayit = { ...this.kayit, gun, harcanan: onceki + maliyet };
    this.yazimiPlanla();
  }

  yuklemeVar(paket: string, olusturma: string): boolean {
    const yukleme = this.kayit?.yuklenenler?.[paket];
    return yukleme !== undefined && Date.parse(yukleme.zaman) >= Date.parse(olusturma);
  }

  yuklemeEkle(paket: string, video_id: string, zaman: string): Promise<void> | undefined {
    const kayit = this.kayit ??= { gun: PASIFIK.format(this.saat()), harcanan: 0 };
    const yuklenenler = kayit.yuklenenler ??= {};
    yuklenenler[paket] = { video_id, zaman };
    return this.yazimiPlanla();
  }

  private yazimiPlanla(): Promise<void> | undefined {
    if (this.bekleyenYazim !== undefined) return this.bekleyenYazim;
    if (this.sira.calisanlar().length === 0) {
      this.yaz();
      return;
    }
    this.bekleyenYazim = this.sira.ekle(`${YAZ_ONEKI}ayar:youtube`, async () => {
      this.bekleyenYazim = undefined;
      this.yaz();
    }).catch(() => { this.bekleyenYazim = undefined; });
    return this.bekleyenYazim;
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
