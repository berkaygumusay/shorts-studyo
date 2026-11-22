import { act, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KayitEkrani } from "../src/bilesenler/KayitEkrani";
import { MetinOnayi } from "../src/ekranlar/MetinOnayi";
import { duzenlemeAl, duzenlemeSil, duzenlemeYaz } from "../src/taslak-deposu";
import type { IsYaniti, MetinCiktisi } from "../src/tipler";
import { rotaCoz } from "../src/yonlendirme";
import { UygulamaSaglayici } from "../src/durum";
import { SahteEventSource, durumOrnegi, ekranCiz, isOrnegi, isYanitiOrnegi, sahteFetch } from "./yardimci";

const AD = "gta6-ghost";
const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const METIN = "Bu tren yok. Kimse bilmiyor. Rockstar sustu.";
const cikti = (p: Partial<MetinCiktisi> = {}): MetinCiktisi => ({
  goruntu_yetersiz: null,
  metin: METIN,
  iddialar: [
    { iddia: "Gece görülüyor", kaynak: "KdiQCp0mqqk", zaman: 42, durum: "kanit" },
    { iddia: "Rockstar açıklama yapmadı", kaynak: null, zaman: null, durum: "bilinmiyor" },
  ],
  kanca_varyantlari: ["Bu tren yok.", "Kimse binmiyor.", "Üçte bekle."],
  ...p,
});
const bilinmiyorsuz = (): MetinCiktisi => cikti({ iddialar: [{ iddia: "Gece görülüyor", kaynak: "KdiQCp0mqqk", zaman: 42, durum: "kanit" }] });
const isYaniti = (c: MetinCiktisi = cikti(), kayit: Parameters<typeof isOrnegi>[0] = {}, sha = SHA_A): IsYaniti =>
  isYanitiOrnegi({ kayit: isOrnegi({ asama: "metin_onayi", durum: "bekliyor", baslik: "Hayalet Tren", tur: "gizem", ...kayit }), taslak: { cikti: c, sha } });

const bekle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const postlar = (f: { cagrilar: { yontem: string; yol: string; govde: unknown }[] }) => f.cagrilar.filter((c) => c.yontem === "POST");
const metinKutusu = () => screen.getByLabelText("Metin") as HTMLTextAreaElement;
const onayDugmesi = () => screen.getByRole("button", { name: "Onayla ve üret" }) as HTMLButtonElement;
const yenidenYaz = () => screen.getByRole("button", { name: "Yeniden yaz" }) as HTMLButtonElement;
const ONAY = `/api/is/${AD}/metin-onayla`;
const DUZELT = `/api/is/${AD}/metin-duzelt`;
const KAYIT_202 = { durum: 202, govde: isOrnegi({ asama: "metin_onayi", durum: "sirada" }) };
/** Uyarıların üretildiği (en son gönderilen) metni kayda yazar: gerçek akışta 202'den sonra yazılır. */
const uyariMetniKaydet = (m: string = METIN): void => duzenlemeYaz(AD, SHA_A, m, m);
const ciz = (y: IsYaniti, yenile: () => void = () => {}) => ekranCiz(<MetinOnayi ad={AD} is={y} olaylar={[]} yenile={yenile} />);

beforeEach(() => {
  SahteEventSource.kur();
  sessionStorage.clear();
  duzenlemeSil(AD);
  window.location.hash = "";
});

describe("metin onayı", () => {
  it("baslikta_katalog_adi: tür anahtarı yerine katalog adı; ad yoksa anahtar", async () => {
    sahteFetch({ "/api/turler": () => ({ durum: 200, govde: [{ anahtar: "gizem", ad: "Gizem", aciklama: "x", uretilebilir: true }] }) });
    ciz(isYaniti());
    await bekle();
    expect(screen.getByText("Hayalet Tren · GTA 6 · Gizem")).toBeTruthy();
    cleanup();
    sahteFetch({ "/api/turler": () => ({ durum: 200, govde: [] }) });
    ciz(isYaniti());
    await bekle();
    expect(screen.getByText("Hayalet Tren · GTA 6 · gizem")).toBeTruthy();
  });

  it("gonderim_surerken_kutu_salt_okunur: yazılan kaybolmaz, kancalar da kapanır", async () => {
    sahteFetch({ [ONAY]: () => KAYIT_202 });
    ciz(isYaniti(bilinmiyorsuz()));
    expect(metinKutusu().readOnly).toBe(false);
    fireEvent.click(onayDugmesi());
    expect(metinKutusu().readOnly).toBe(true);
    fireEvent.change(metinKutusu(), { target: { value: "gönderim sırasında yazıldı" } });
    expect(metinKutusu().value).toBe(METIN);
    for (const b of screen.getAllByRole("button", { name: "Bunu kullan" })) expect((b as HTMLButtonElement).disabled).toBe(true);
    await bekle();
    expect(duzenlemeAl(AD)?.metin).toBe(METIN);
  });

  it("metin_onayi_bekliyor", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    const yenile = vi.fn();
    ciz(isYaniti(), yenile);
    expect(screen.getByText("Hayalet Tren · GTA 6 · gizem")).toBeTruthy();
    expect(screen.getByText("3 sn tahmini · 7 kelime")).toBeTruthy();
    expect(metinKutusu().value).toBe(METIN);
    expect(screen.getByText("Gece görülüyor")).toBeTruthy();
    expect(screen.getByText("KdiQCp0mqqk · 0:42").className).toContain("rozet-ok");
    expect(screen.getByText("bilinmiyor", { selector: "span" }).className).toContain("rozet-bil");
    fireEvent.click(onayDugmesi());
    // Kapı: bilinmiyor iddia var; onay kutusu çıkar, henüz POST yok.
    expect(postlar(f)).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Evet, onayla" }));
    await bekle();
    expect(postlar(f)).toHaveLength(1);
    expect(postlar(f)[0]!.yol).toBe(ONAY);
    expect(postlar(f)[0]!.govde).toEqual({ metin: METIN, taslak_sha: SHA_A });
    expect(yenile).toHaveBeenCalled();
    expect(onayDugmesi().disabled).toBe(true);
  });

  it("bilinmiyor_iddia_onay_ister", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    ciz(isYaniti());
    expect(screen.queryByText(/kanıtsız/)).toBeNull();
    fireEvent.click(onayDugmesi());
    expect(screen.getByText("1 iddia kanıtsız ('bilinmiyor'). Yine de onayla?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    await bekle();
    expect(postlar(f)).toHaveLength(0);
    expect(screen.queryByText(/kanıtsız/)).toBeNull();
    fireEvent.click(onayDugmesi());
    fireEvent.click(screen.getByRole("button", { name: "Evet, onayla" }));
    await bekle();
    expect(postlar(f)).toHaveLength(1);
    expect(postlar(f)[0]!.govde).toEqual({ metin: METIN, taslak_sha: SHA_A });
    expect("uyarilari_kabul" in (postlar(f)[0]!.govde as object)).toBe(false);
  });

  it("bilinmiyor yoksa onay kutusu çıkmaz, tek tıkla gider", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    ciz(isYaniti(bilinmiyorsuz()));
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(screen.queryByText(/kanıtsız/)).toBeNull();
    expect(postlar(f)).toHaveLength(1);
  });

  it("duzenleme_gider", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    ciz(isYaniti(bilinmiyorsuz()));
    fireEvent.change(metinKutusu(), { target: { value: "Benim metnim. Tamam." } });
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)[0]!.govde).toEqual({ metin: "Benim metnim. Tamam.", taslak_sha: SHA_A });
  });

  it("uyarilara_ragmen_onayla", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    uyariMetniKaydet();
    ciz(isYaniti(bilinmiyorsuz(), { metin_uyarilari: [{ cumle: "Kimse bilmiyor.", neden: "kaynakta yok" }] }));
    const mark = document.querySelector("mark") as HTMLElement;
    expect(mark.textContent).toBe("Kimse bilmiyor.");
    expect(screen.getByText("kaynakta yok")).toBeTruthy();
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Uyarılara rağmen onayla" }));
    await bekle();
    expect(postlar(f)).toHaveLength(1);
    expect(postlar(f)[0]!.govde).toEqual({ metin: METIN, taslak_sha: SHA_A, uyarilari_kabul: true });
  });

  it("iki kapı sırayla; vazgeçmek POST göndermez", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    uyariMetniKaydet();
    ciz(isYaniti(cikti(), { metin_uyarilari: [{ cumle: "Kimse bilmiyor.", neden: "kaynakta yok" }] }));
    fireEvent.click(onayDugmesi());
    expect(screen.getByText(/kanıtsız/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Uyarılara rağmen onayla" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Evet, onayla" }));
    expect(screen.queryByText(/kanıtsız/)).toBeNull();
    expect(screen.getByRole("button", { name: "Uyarılara rağmen onayla" })).toBeTruthy();
    expect(postlar(f)).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
    await bekle();
    expect(postlar(f)).toHaveLength(0);
    // Baştan: iki onay da gerekir.
    fireEvent.click(onayDugmesi());
    fireEvent.click(screen.getByRole("button", { name: "Evet, onayla" }));
    fireEvent.click(screen.getByRole("button", { name: "Uyarılara rağmen onayla" }));
    await bekle();
    expect(postlar(f)).toHaveLength(1);
    expect(postlar(f)[0]!.govde).toEqual({ metin: METIN, taslak_sha: SHA_A, uyarilari_kabul: true });
  });

  it("geri_donus_seridi", () => {
    ciz(isYaniti(cikti(), { geri_donus_nedeni: "taslak değişti" }));
    expect(screen.getByText("Üretim metni geri gönderdi: taslak değişti")).toBeTruthy();
  });

  it("duzenleme_yeniden_yuklemede_korunur", async () => {
    sahteFetch({ [ONAY]: () => KAYIT_202 });
    const ilk = ciz(isYaniti(bilinmiyorsuz()));
    fireEvent.change(metinKutusu(), { target: { value: "Düzenlenmiş metin. Evet." } });
    fireEvent.click(onayDugmesi());
    await bekle();
    ilk.unmount();
    ciz(isYaniti(bilinmiyorsuz(), { metin_uyarilari: [{ cumle: "Evet.", neden: "x" }], geri_donus_nedeni: "uyarı" }));
    expect(metinKutusu().value).toBe("Düzenlenmiş metin. Evet.");
  });

  it("farklı sha'da kalan düzenleme kaybolmaz: çakışma paneli açılır", async () => {
    const ilk = ciz(isYaniti(bilinmiyorsuz()));
    fireEvent.change(metinKutusu(), { target: { value: "Eski düzenleme." } });
    ilk.unmount();
    const yeni = bilinmiyorsuz();
    yeni.metin = "Sunucunun yeni taslağı.";
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    ciz(isYaniti(yeni, {}, SHA_B));
    expect(screen.getByText(/metin bu arada değişti/)).toBeTruthy();
    expect((screen.getByLabelText("Senin düzenlemen") as HTMLTextAreaElement).value).toBe("Eski düzenleme.");
    expect((screen.getByLabelText("Yeni taslak") as HTMLTextAreaElement).value).toBe("Sunucunun yeni taslağı.");
    expect(onayDugmesi().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Yeni taslağı al" }));
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)[0]!.govde).toEqual({ metin: "Sunucunun yeni taslağı.", taslak_sha: SHA_B });
  });

  it("çakışma: sha yenilenince düzenleme varken onay kapalı, eski sha gönderilmez", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    const yeni = bilinmiyorsuz();
    yeni.metin = "Yeni taslak.";
    const ilk = ekranCiz(<MetinOnayi ad={AD} is={isYaniti(bilinmiyorsuz())} olaylar={[]} yenile={() => {}} />);
    fireEvent.change(metinKutusu(), { target: { value: "Benim düzenlemem." } });
    ilk.unmount();
    // Aynı ağaçta sha değişimi: önce eski sha ile kur, sonra yeni taslakla yeniden çiz.
    const sar = ekranCiz(<MetinOnayi ad={AD} is={isYaniti(bilinmiyorsuz())} olaylar={[]} yenile={() => {}} />);
    sar.rerender(
      <UygulamaSaglayici durum={durumOrnegi()} yenile={() => {}}>
        <MetinOnayi ad={AD} is={isYaniti(yeni, {}, SHA_B)} olaylar={[]} yenile={() => {}} />
      </UygulamaSaglayici>,
    );
    expect(screen.getByText(/metin bu arada değişti/)).toBeTruthy();
    expect(onayDugmesi().disabled).toBe(true);
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)).toHaveLength(0);
  });

  it("uyarilari_kabul yalnız uyarıların üretildiği metinle gider", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    const uy = [{ cumle: "Kimse bilmiyor.", neden: "kaynakta yok" }];
    uyariMetniKaydet();
    ciz(isYaniti(bilinmiyorsuz(), { metin_uyarilari: uy }));
    fireEvent.change(metinKutusu(), { target: { value: "Yeni cümle eklendi. Kimse bilmiyor." } });
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)).toHaveLength(1);
    expect(postlar(f)[0]!.govde).toEqual({ metin: "Yeni cümle eklendi. Kimse bilmiyor.", taslak_sha: SHA_A });
  });

  it("yeniden kurulumda uyarılar son gönderilen metne aittir", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    const uy = [{ cumle: "Kimse bilmiyor.", neden: "kaynakta yok" }];
    duzenlemeYaz(AD, SHA_A, "Gönderilen. Kimse bilmiyor.", "Gönderilen. Kimse bilmiyor.");
    const ilk = ciz(isYaniti(bilinmiyorsuz(), { metin_uyarilari: uy }));
    fireEvent.click(onayDugmesi());
    fireEvent.click(screen.getByRole("button", { name: "Uyarılara rağmen onayla" }));
    await bekle();
    expect(postlar(f)[0]!.govde).toEqual({ metin: "Gönderilen. Kimse bilmiyor.", taslak_sha: SHA_A, uyarilari_kabul: true });
    ilk.unmount();
    ciz(isYaniti(bilinmiyorsuz(), { metin_uyarilari: uy }));
    fireEvent.change(metinKutusu(), { target: { value: "Değişti. Kimse bilmiyor." } });
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)[1]!.govde).toEqual({ metin: "Değişti. Kimse bilmiyor.", taslak_sha: SHA_A });
  });

  it("gönderim başarısızsa uyarılar yeni metne ait sayılmaz", async () => {
    let durum = 409;
    const f = sahteFetch({ [ONAY]: () => ({ durum, govde: durum === 409 ? { hata: "bu iş için metin onayı zaten sürüyor" } : KAYIT_202.govde }) });
    const uy = [{ cumle: "Kimse bilmiyor.", neden: "kaynakta yok" }];
    const E = "Düzenlendi. Kimse bilmiyor.";
    uyariMetniKaydet();
    ciz(isYaniti(bilinmiyorsuz(), { metin_uyarilari: uy }));
    fireEvent.change(metinKutusu(), { target: { value: E } });
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(screen.getByRole("alert").textContent).toContain("zaten sürüyor");
    // Düzenlenmiş metne eski uyarılar kabul edilmiş sayılmaz: kutu yok, kabul bayrağı yok.
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(screen.queryByRole("button", { name: "Uyarılara rağmen onayla" })).toBeNull();
    expect(postlar(f)).toHaveLength(2);
    for (const p of postlar(f)) expect(p.govde).toEqual({ metin: E, taslak_sha: SHA_A });
    // Başarılı gönderimden sonra (202) o metin uyarıların sahibi olur.
    durum = 202;
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(duzenlemeAl(AD)?.gonderilen).toBe(E);
  });

  it("kayıt yokken dokunulmamış taslak uyarılı sayılmaz", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    ciz(isYaniti(bilinmiyorsuz(), { metin_uyarilari: [{ cumle: "Kimse bilmiyor.", neden: "x" }] }));
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)[0]!.govde).toEqual({ metin: METIN, taslak_sha: SHA_A });
  });

  it("yenileme onay kutusunu kapatır: yeni bilinmiyor iddiası kapıyı atlatmaz", () => {
    const ilk = ciz(isYaniti(bilinmiyorsuz()));
    fireEvent.click(onayDugmesi());
    expect(screen.queryByRole("group")).toBeNull();
    // bilinmiyor yok -> gönderir; kutu senaryosu için bilinmiyorlu taslakta aç, sonra guncelleme değiştir
    ilk.unmount();
    const sar = ciz(isYaniti());
    fireEvent.click(onayDugmesi());
    expect(screen.getByText(/kanıtsız/)).toBeTruthy();
    sar.rerender(
      <UygulamaSaglayici durum={durumOrnegi()} yenile={() => {}}>
        <MetinOnayi ad={AD} is={isYaniti(cikti(), { guncelleme: "2026-11-23T11:00:00.000Z" })} olaylar={[]} yenile={() => {}} />
      </UygulamaSaglayici>,
    );
    expect(screen.queryByText(/kanıtsız/)).toBeNull();
  });

  it("kanca_isareti_ve_kullan", async () => {
    const f = sahteFetch({});
    ciz(isYaniti(bilinmiyorsuz()));
    const satir = (m: string) => screen.getByText(m).closest("li") as HTMLElement;
    expect(satir("Bu tren yok.").textContent).toContain("✓");
    expect(satir("Kimse binmiyor.").textContent).not.toContain("✓");
    fireEvent.click(within(satir("Kimse binmiyor.")).getByRole("button", { name: "Bunu kullan" }));
    expect(metinKutusu().value).toBe("Kimse binmiyor. Kimse bilmiyor. Rockstar sustu.");
    expect(satir("Kimse binmiyor.").textContent).toContain("✓");
    expect(satir("Bu tren yok.").textContent).not.toContain("✓");
    await bekle();
    expect(postlar(f)).toHaveLength(0);
  });

  it("yeniden_yaz", async () => {
    const f = sahteFetch({ [DUZELT]: () => ({ durum: 200, govde: isOrnegi({ durum: "sirada" }) }) });
    ciz(isYaniti());
    expect(yenidenYaz().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Düzeltme notu"), { target: { value: "   " } });
    expect(yenidenYaz().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Düzeltme notu"), { target: { value: "Rockstar cümlesini çıkar" } });
    expect(yenidenYaz().disabled).toBe(false);
    fireEvent.click(yenidenYaz());
    await bekle();
    expect(postlar(f)).toHaveLength(1);
    expect(postlar(f)[0]!.yol).toBe(DUZELT);
    expect(postlar(f)[0]!.govde).toEqual({ not: "Rockstar cümlesini çıkar" });
  });

  it("cift_tik_tek_istek", async () => {
    const f = sahteFetch({ [ONAY]: () => KAYIT_202 });
    ciz(isYaniti(bilinmiyorsuz()));
    fireEvent.click(onayDugmesi());
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)).toHaveLength(1);
  });

  it("kilitliyken_dugmeler_kapali", () => {
    ekranCiz(<MetinOnayi ad={AD} is={isYaniti()} olaylar={[]} yenile={() => {}} />, { durum: { kilitli: true } });
    fireEvent.change(screen.getByLabelText("Düzeltme notu"), { target: { value: "not" } });
    expect(onayDugmesi().disabled).toBe(true);
    expect(yenidenYaz().disabled).toBe(true);
  });

  it("onay hatası ekranda görünür ve kapı yeniden açılır", async () => {
    const f = sahteFetch({ [ONAY]: () => ({ durum: 400, govde: { hata: "metin 1-3000 karakter olmalı" } }) });
    ciz(isYaniti(bilinmiyorsuz()));
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(screen.getByRole("alert").textContent).toBe("metin 1-3000 karakter olmalı");
    expect(onayDugmesi().disabled).toBe(false);
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)).toHaveLength(2);
  });

  it("ajan_metni_duz_metin", () => {
    const kotu = "<img src=x onerror=1>";
    ciz(
      isYaniti(
        cikti({
          metin: `${kotu} Sonra.`,
          iddialar: [{ iddia: kotu, kaynak: kotu, zaman: 1, durum: "kanit" }],
          kanca_varyantlari: [kotu, "<b>x</b>", "y"],
        }),
        { metin_uyarilari: [{ cumle: "Sonra.", neden: kotu }], geri_donus_nedeni: kotu },
      ),
    );
    expect(document.querySelector("img")).toBeNull();
    expect([...document.querySelectorAll("b")].some((b) => b.textContent === "x")).toBe(false);
    expect(screen.getAllByText(new RegExp("<img src=x onerror=1>")).length).toBeGreaterThan(0);
  });
});

describe("metin onayı: çakışma ve bağlama", () => {
  const rota = `#/is/${AD}`;

  it("kayit_ekrani_baglar", async () => {
    sahteFetch({ [`/api/is/${AD}`]: () => ({ durum: 200, govde: isYaniti() }) });
    ekranCiz(<KayitEkrani rota={rotaCoz(rota)} />, { hash: rota });
    expect(await screen.findByLabelText("Metin")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Onayla ve üret" })).toBeTruthy();
  });

  it("cakisma_yan_yana", async () => {
    const yeni = bilinmiyorsuz();
    yeni.metin = "Tamamen yeni taslak metni.";
    let okuma = 0;
    const f = sahteFetch({
      [`/api/is/${AD}`]: () => ({ durum: 200, govde: okuma++ === 0 ? isYaniti(bilinmiyorsuz(), {}, SHA_A) : isYaniti(yeni, {}, SHA_B) }),
      [ONAY]: () => ({ durum: 409, govde: { hata: "taslak değişti; yeniden oku" } }),
    });
    ekranCiz(<KayitEkrani rota={rotaCoz(rota)} />, { hash: rota });
    await screen.findByLabelText("Metin");
    fireEvent.change(metinKutusu(), { target: { value: "Benim düzenlemem." } });
    fireEvent.click(onayDugmesi());
    await bekle();
    await bekle();
    expect(await screen.findByText(/metin bu arada değişti/)).toBeTruthy();
    expect((screen.getByLabelText("Senin düzenlemen") as HTMLTextAreaElement).value).toBe("Benim düzenlemem.");
    const yeniKutu = screen.getByLabelText("Yeni taslak") as HTMLTextAreaElement;
    expect(yeniKutu.value).toBe("Tamamen yeni taslak metni.");
    expect(yeniKutu.readOnly).toBe(true);
    expect(screen.getByText("taslak değişti; yeniden oku")).toBeTruthy();
    expect(onayDugmesi().disabled).toBe(true);
    const onceki = postlar(f).length;
    fireEvent.click(onayDugmesi());
    await bekle();
    expect(postlar(f)).toHaveLength(onceki);
    fireEvent.click(screen.getByRole("button", { name: "Yeni taslağı al" }));
    expect(screen.queryByText(/metin bu arada değişti/)).toBeNull();
    expect(metinKutusu().value).toBe("Tamamen yeni taslak metni.");
    const f2 = sahteFetch({ [ONAY]: () => KAYIT_202 });
    fireEvent.click(onayDugmesi());
    await bekle();
    const son = postlar(f2).at(-1)!;
    expect(son.govde).toEqual({ metin: "Tamamen yeni taslak metni.", taslak_sha: SHA_B });
  });

  it("cakisma_ayni_sha", async () => {
    sahteFetch({
      [`/api/is/${AD}`]: () => ({ durum: 200, govde: isYaniti(bilinmiyorsuz()) }),
      [ONAY]: () => ({ durum: 409, govde: { hata: "bu iş için metin onayı zaten sürüyor" } }),
    });
    ekranCiz(<KayitEkrani rota={rotaCoz(rota)} />, { hash: rota });
    await screen.findByLabelText("Metin");
    fireEvent.click(onayDugmesi());
    await bekle();
    await bekle();
    expect(await screen.findByText("bu iş için metin onayı zaten sürüyor")).toBeTruthy();
    expect(screen.queryByText(/metin bu arada değişti/)).toBeNull();
    expect(screen.queryByLabelText("Yeni taslak")).toBeNull();
  });
});
