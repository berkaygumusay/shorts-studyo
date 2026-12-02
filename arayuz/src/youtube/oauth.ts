import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { z } from "zod";
import { Bulunamadi, Cakisma, GecersizGirdi } from "../hatalar.js";
import { anahtarZinciri } from "./anahtar-zinciri.js";
import { Google, KanalKimligi, YoutubeApi, type YetkiliIstek, type YoutubeKanal } from "./api.js";
import { YoutubeHatasi, youtubeHatasi, type YoutubeHataGovdesi } from "./hata.js";

const DONUS_YOLU = "/oauth2callback";
const BAGLAMA_MS = 5 * 60_000;
const KAPSAMLAR = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"];
const KimlikBilgisi = z.object({ client_id: z.string().regex(/^[!-~]{1,512}$/), client_secret: z.string().regex(/^[!-~]{1,512}$/) });
const MasaustuIstemcisi = z.strictObject({ installed: KimlikBilgisi });
const IstemciDeposu = KimlikBilgisi.extend({ kanallar: z.array(KanalKimligi) });
const Jeton = z.string().regex(/^[!-~]{1,4096}$/);
const JetonYaniti = z.object({ access_token: Jeton, refresh_token: Jeton.optional() });
const KanalDeposu = z.object({
  kanal_kimligi: KanalKimligi,
  baslik: z.string(),
  etiket: z.string().regex(/^@[A-Za-z0-9._-]{1,100}$/),
  client_id: KimlikBilgisi.shape.client_id,
  refresh_token: Jeton,
});
type Istemci = z.infer<typeof IstemciDeposu>;
type KayitliKanal = z.infer<typeof KanalDeposu>;
type BaglamaDurumu = { durum: "yok" | "bekliyor" | "bitti" | "hata"; hata: YoutubeHataGovdesi | null };

export class YoutubeOAuth {
  private readonly zincir;
  private readonly erisim = new Map<string, string>();
  private readonly yenilemeler = new Map<string, Promise<string>>();
  private readonly kaldirilanlar = new Set<string>();
  private readonly omur = new AbortController();
  private baglama: BaglamaDurumu = { durum: "yok", hata: null };
  private baglamayiBitir?: (durum: BaglamaDurumu) => void;

  constructor(
    env: NodeJS.ProcessEnv,
    private readonly google: Google,
    private readonly api: YoutubeApi,
    private readonly baglamaMs = BAGLAMA_MS,
  ) {
    this.zincir = anahtarZinciri(env);
  }

  istemciVar(): boolean {
    return this.istemciOku() !== null;
  }

  kanallar(): YoutubeKanal[] {
    return (this.istemciOku()?.kanallar ?? []).flatMap((kimlik) => {
      const kayit = this.kanalOku(kimlik);
      if (kayit === null) return [];
      const { kanal_kimligi, baslik, etiket } = kayit;
      return [{ kanal_kimligi, baslik, etiket }];
    });
  }

  istemciYaz(ham: string): void {
    const istemci = MasaustuIstemcisi.safeParse(jsonCoz(ham)).data?.installed;
    if (istemci === undefined || istemci.client_id.includes(istemci.client_secret)) throw new GecersizGirdi("geçerli bir YouTube masaüstü istemci JSON'u gerekli");
    if (this.baglama.durum === "bekliyor") throw new Cakisma("YouTube kanal bağlantısı sürüyor", "kullanimda");
    this.google.sirEkle(istemci.client_secret);
    const eski = this.istemciOku();
    this.zincir.yaz("istemci", JSON.stringify({ ...istemci, kanallar: eski?.kanallar ?? [] }));
    if (eski?.client_id !== istemci.client_id || eski.client_secret !== istemci.client_secret) this.erisim.clear();
  }

  durum(): BaglamaDurumu {
    return this.baglama;
  }

  baglamayiIptalEt(): void {
    const durum = { durum: "yok", hata: null } as const;
    this.baglamayiBitir?.(durum);
    this.baglama = durum;
  }

  async bagla(): Promise<string> {
    if (this.omur.signal.aborted) throw new YoutubeHatasi("ag_hatasi");
    if (this.baglama.durum === "bekliyor") this.baglamayiIptalEt();
    const istemci = this.istemciGerekli();
    const yetki = this.google.adres("GOOGLE_YETKI_URL");
    this.google.adres("GOOGLE_JETON_URL");
    this.google.adres("YOUTUBE_API_URL");
    let dogrulayici = randomBytes(32).toString("base64url");
    let state = randomBytes(32).toString("base64url");
    this.google.sirEkle(dogrulayici);

    const denetci = new AbortController();
    let geriDonus: string | undefined;
    let alindi = false;
    const sunucu = createServer((req, res) => {
      const kod = donusKodu(req, res, geriDonus, state, alindi);
      if (kod === undefined) return;
      alindi = true;
      sunucu.close();
      if (kod === null) {
        res.once("finish", () => bitir(new YoutubeHatasi("yetki_gerekli", "YouTube kanal bağlantısı onaylanmadı.")));
        return;
      }
      this.google.sirEkle(kod);
      void this.baglantiyiKaydet(istemci, kod, dogrulayici, geriDonus!, denetci.signal).then(() => bitir(), bitir);
    });
    this.baglama = { durum: "bekliyor", hata: null };
    const zamanlayici = setTimeout(() => bitir(new YoutubeHatasi("yetki_gerekli", "YouTube kanal bağlantısı zaman aşımına uğradı.")), this.baglamaMs);
    zamanlayici.unref();
    const kapat = (durum: BaglamaDurumu): void => {
      if (denetci.signal.aborted) return;
      denetci.abort();
      clearTimeout(zamanlayici);
      sunucu.close();
      sunucu.closeAllConnections();
      this.google.sirSil(dogrulayici);
      dogrulayici = "";
      state = "";
      geriDonus = undefined;
      this.baglamayiBitir = undefined;
      this.baglama = durum;
    };
    const bitir = (hata?: unknown) => kapat(hata === undefined ? { durum: "bitti", hata: null } : { durum: "hata", hata: youtubeHatasi(hata).govde() });
    this.baglamayiBitir = kapat;
    try {
      await new Promise<void>((coz, red) => {
        sunucu.on("error", red);
        denetci.signal.addEventListener("abort", () => red(new YoutubeHatasi("ag_hatasi")), { once: true });
        sunucu.listen(0, "127.0.0.1", coz);
      });
      denetci.signal.throwIfAborted();
      const adres = sunucu.address();
      if (adres === null || typeof adres === "string") throw new YoutubeHatasi("ag_hatasi");
      geriDonus = `http://127.0.0.1:${adres.port}${DONUS_YOLU}`;
      const parametreler = {
        client_id: istemci.client_id,
        redirect_uri: geriDonus,
        response_type: "code",
        scope: KAPSAMLAR.join(" "),
        access_type: "offline",
        prompt: "consent",
        state,
        code_challenge: createHash("sha256").update(dogrulayici).digest("base64url"),
        code_challenge_method: "S256",
      };
      yetki.search = "";
      for (const [ad, deger] of Object.entries(parametreler)) yetki.searchParams.set(ad, deger);
      return yetki.href;
    } catch (hata) {
      bitir(hata);
      throw youtubeHatasi(hata);
    }
  }

  async kaldir(kimlik: string): Promise<void> {
    const kanal = this.kanalOku(kimlik);
    if (kanal === null) throw new Bulunamadi("bağlı YouTube kanalı bulunamadı");
    if (this.kaldirilanlar.has(kimlik)) throw new Cakisma("YouTube kanalı kaldırılıyor", "kullanimda");
    this.kaldirilanlar.add(kimlik);
    try {
      const yanit = await this.formGonder("GOOGLE_IPTAL_URL", { token: kanal.refresh_token }, this.omur.signal);
      if (!yanit.ok) {
        const govde = await yanit.json().catch(() => null);
        if (yanit.status !== 400 || govde?.error !== "invalid_token") throw new YoutubeHatasi("ag_hatasi");
      } else {
        await yanit.body?.cancel();
      }
      this.zincir.sil(`kanal:${kimlik}`);
      this.erisim.delete(kimlik);
      const istemci = this.istemciGerekli();
      this.zincir.yaz("istemci", JSON.stringify({ ...istemci, kanallar: istemci.kanallar.filter((k) => k !== kimlik) }));
    } finally {
      this.kaldirilanlar.delete(kimlik);
    }
  }

  yetkiliIstek(kimlik: string, sinyal: AbortSignal): YetkiliIstek {
    const istemci = this.istemciGerekli();
    const kanal = this.kanalOku(kimlik);
    if (kanal === null || kanal.client_id !== istemci.client_id || this.kaldirilanlar.has(kimlik)) throw new YoutubeHatasi("yetki_gerekli");
    let yenilendi = false;
    let erisim = this.erisim.get(kimlik);
    return async (url, girdi) => {
      const gonder = (jeton: string) => {
        sinyal.throwIfAborted();
        if (this.kaldirilanlar.has(kimlik) || this.kanalOku(kimlik) === null) throw new YoutubeHatasi("yetki_gerekli");
        const istek = girdi();
        const headers = new Headers(istek.headers);
        headers.set("Authorization", `Bearer ${jeton}`);
        return this.google.istek(url, { ...istek, headers, signal: sinyal });
      };
      if (erisim === undefined) erisim = await this.yenile(kimlik);
      const yanit = await gonder(erisim);
      if (yanit.status !== 401) return yanit;
      await yanit.body?.cancel();
      const guncel = this.erisim.get(kimlik);
      if (guncel === erisim) this.erisim.delete(kimlik);
      if (yenilendi) throw new YoutubeHatasi("yetki_gerekli");
      yenilendi = true;
      try {
        erisim = (guncel !== undefined && guncel !== erisim) ? guncel : await this.yenile(kimlik);
      } catch {
        throw new YoutubeHatasi("yetki_gerekli");
      }
      const tekrar = await gonder(erisim);
      if (tekrar.status !== 401) return tekrar;
      await tekrar.body?.cancel();
      if (this.erisim.get(kimlik) === erisim) this.erisim.delete(kimlik);
      throw new YoutubeHatasi("yetki_gerekli");
    };
  }

  kapat(): void {
    this.omur.abort();
    this.baglamayiBitir?.({ durum: "hata", hata: new YoutubeHatasi("ag_hatasi").govde() });
    this.erisim.clear();
  }

  private istemciOku(): Istemci | null {
    const istemci = IstemciDeposu.safeParse(jsonCoz(this.zincir.oku("istemci"))).data ?? null;
    this.google.sirEkle(istemci?.client_secret);
    return istemci;
  }

  private istemciGerekli(): Istemci {
    const istemci = this.istemciOku();
    if (istemci === null) throw new YoutubeHatasi("istemci_yok");
    return istemci;
  }

  private kanalOku(kimlik: string): KayitliKanal | null {
    const kanal = KanalDeposu.safeParse(jsonCoz(this.zincir.oku(`kanal:${kimlik}`))).data;
    if (kanal === undefined || kanal.kanal_kimligi !== kimlik) return null;
    this.google.sirEkle(kanal.refresh_token);
    return kanal;
  }

  private async baglantiyiKaydet(istemci: Istemci, kod: string, dogrulayici: string, geriDonus: string, sinyal: AbortSignal): Promise<void> {
    const jeton = await this.jetonAl(istemci, {
      code: kod, code_verifier: dogrulayici, redirect_uri: geriDonus, grant_type: "authorization_code",
    }, sinyal);
    if (!jeton.refresh_token) throw new YoutubeHatasi("yetki_gerekli");
    const kanal = await this.api.kanal(jeton.access_token, sinyal);
    sinyal.throwIfAborted();
    const kimlik = kanal.kanal_kimligi;
    if (this.kaldirilanlar.has(kimlik)) throw new YoutubeHatasi("yetki_gerekli");
    const guncel = this.istemciGerekli();
    if (!guncel.kanallar.includes(kimlik)) {
      this.zincir.yaz("istemci", JSON.stringify({ ...guncel, kanallar: [...guncel.kanallar, kimlik] }));
    }
    this.zincir.yaz(`kanal:${kimlik}`, JSON.stringify({ ...kanal, client_id: istemci.client_id, refresh_token: jeton.refresh_token }));
    this.erisim.set(kimlik, jeton.access_token);
  }

  private yenile(kimlik: string): Promise<string> {
    const surec = this.yenilemeler.get(kimlik);
    if (surec !== undefined) return surec;
    const yeni = this.kanaliYenile(kimlik).finally(() => this.yenilemeler.delete(kimlik));
    this.yenilemeler.set(kimlik, yeni);
    return yeni;
  }

  private async kanaliYenile(kimlik: string): Promise<string> {
    const istemci = this.istemciGerekli();
    const kanal = this.kanalOku(kimlik);
    if (kanal === null || kanal.client_id !== istemci.client_id) throw new YoutubeHatasi("yetki_gerekli");
    const jeton = await this.jetonAl(istemci, { refresh_token: kanal.refresh_token, grant_type: "refresh_token" }, this.omur.signal);
    this.omur.signal.throwIfAborted();
    const guncel = this.istemciGerekli();
    if (this.kaldirilanlar.has(kimlik) || this.kanalOku(kimlik)?.refresh_token !== kanal.refresh_token ||
        guncel.client_id !== istemci.client_id || guncel.client_secret !== istemci.client_secret) throw new YoutubeHatasi("yetki_gerekli");
    if (jeton.refresh_token !== undefined) {
      this.zincir.yaz(`kanal:${kimlik}`, JSON.stringify({ ...kanal, refresh_token: jeton.refresh_token }));
    }
    this.erisim.set(kimlik, jeton.access_token);
    return jeton.access_token;
  }

  private async jetonAl(istemci: Istemci, alanlar: Record<string, string>, sinyal: AbortSignal) {
    const { client_id, client_secret } = istemci;
    const yanit = await this.formGonder("GOOGLE_JETON_URL", { client_id, client_secret, ...alanlar }, sinyal);
    const ham = await yanit.json().catch(() => null);
    if (!yanit.ok) {
      if (ham?.error === "invalid_grant" || yanit.status === 401) throw new YoutubeHatasi("yetki_gerekli");
      throw new YoutubeHatasi(yanit.status >= 500 ? "ag_hatasi" : "youtube_reddetti");
    }
    const jeton = JetonYaniti.safeParse(ham).data;
    if (jeton === undefined) throw new YoutubeHatasi("yetki_gerekli");
    this.google.sirEkle(jeton.access_token, jeton.refresh_token);
    return jeton;
  }

  private formGonder(uc: "GOOGLE_JETON_URL" | "GOOGLE_IPTAL_URL", alanlar: Record<string, string>, sinyal: AbortSignal): Promise<Response> {
    return this.google.istek(this.google.adres(uc), { method: "POST", body: new URLSearchParams(alanlar), signal: sinyal });
  }
}

function jsonCoz(ham: string | null): unknown {
  try {
    return ham === null ? null : JSON.parse(ham);
  } catch {
    return null;
  }
}

function donusKodu(req: IncomingMessage, res: ServerResponse, adres: string | undefined, state: string, alindi: boolean): string | null | undefined {
  const cevap = (durum: number, metin: string) => res.writeHead(durum, {
    "Content-Type": "text/plain; charset=utf-8", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'", Connection: "close",
  }).end(metin);
  const ham = req.url ?? "";
  if (alindi || adres === undefined || req.method !== "GET" || req.headers.host !== new URL(adres).host || !ham.startsWith("/")) {
    cevap(404, "YouTube dönüşü bulunamadı.");
    return undefined;
  }
  const url = URL.parse(ham, adres);
  if (url === null || url.origin !== new URL(adres).origin || url.pathname !== DONUS_YOLU) {
    cevap(404, "YouTube dönüşü bulunamadı.");
    return undefined;
  }
  const beklenen = Buffer.from(state);
  const gelen = Buffer.from(url.searchParams.get("state") ?? "");
  if (url.searchParams.getAll("state").length !== 1 || gelen.length !== beklenen.length || !timingSafeEqual(gelen, beklenen)) {
    cevap(400, "YouTube dönüşü doğrulanamadı.");
    return undefined;
  }
  const kod = url.searchParams.get("code");
  if (url.searchParams.has("error") || url.searchParams.getAll("code").length !== 1 || !Jeton.safeParse(kod).success) {
    cevap(400, "YouTube kanal bağlantısı onaylanmadı.");
    return null;
  }
  cevap(200, "YouTube kanal bağlantısı işleniyor. Shorts Stüdyo'ya dönebilirsiniz.");
  return kod;
}
