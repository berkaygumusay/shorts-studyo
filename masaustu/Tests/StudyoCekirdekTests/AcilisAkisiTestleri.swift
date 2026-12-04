import Foundation
import Testing
@testable import StudyoCekirdek

/// Elle sürülen sahte süreç: olaylar `olayVer` ile gelir; `durdur()` çağrıları sayılır.
final class SahteSurec: SunucuSureciArayuzu, @unchecked Sendable {
    private let kilit = NSLock()
    private var devam: AsyncStream<SunucuOlayi>.Continuation?
    private var _durdurSayisi = 0
    private var _baslatSayisi = 0
    private let durdurKapisi: Kapi?
    private let durdurCikisVerir: Bool

    init(durdurKapisi: Kapi? = nil, durdurCikisVerir: Bool = true) {
        self.durdurKapisi = durdurKapisi
        self.durdurCikisVerir = durdurCikisVerir
    }

    var durdurSayisi: Int { kilit.withLock { _durdurSayisi } }
    var baslatSayisi: Int { kilit.withLock { _baslatSayisi } }

    func baslat() -> AsyncStream<SunucuOlayi> {
        let (akis, c) = AsyncStream.makeStream(of: SunucuOlayi.self, bufferingPolicy: .unbounded)
        kilit.withLock { _baslatSayisi += 1; devam = c }
        return akis
    }

    func akisiBitir() { kilit.withLock { devam }?.finish() }
    func olayVer(_ o: SunucuOlayi) { kilit.withLock { devam }?.yield(o) }
    func hazirVer(port: Int = 4317) { olayVer(.hazir(port: port, belirtec: String(repeating: "a", count: 64))) }
    func ciktiVer(kod: Int32 = 1, _ satirlar: [String] = []) { olayVer(.cikti(kod: kod, stderrKuyrugu: satirlar)) }

    func durdur() async {
        kilit.withLock { _durdurSayisi += 1 }
        if let k = durdurKapisi { await k.bekle() }
        if durdurCikisVerir {
            let c = kilit.withLock { devam }
            c?.yield(.cikti(kod: 143, stderrKuyrugu: []))
            c?.finish()
        }
    }
}

/// `surecUret` / `istemciUret` / `modelUret` çağrılarını sayar; her deneme için sıradaki sahte süreci verir.
@MainActor
final class AkisKurulumu {
    let api = SahteAPI()
    let saat = SahteSaat()
    var surecler: [SahteSurec]
    var komutlar: [SunucuKomutu] = []
    var adresler: [URL] = []
    var modeller = 0
    let bekleme = Duration.milliseconds(500)

    init(surecler: [SahteSurec] = [SahteSurec()]) { self.surecler = surecler }

    func akis(depo: URL? = URL(fileURLWithPath: "/depo"), ortam: [String: String] = [:], ayarlar: StudyoAyarlari = StudyoAyarlari()) -> AcilisAkisi {
        AcilisAkisi(depo: depo, ortam: ortam, ayarlar: ayarlar, ev: "/ev",
                    dizinVar: { _ in true },
                    surecUret: { [self] k in
                        komutlar.append(k)
                        return surecler[min(komutlar.count, surecler.count) - 1]
                    },
                    istemciUret: { [self] u in adresler.append(u); return api },
                    ciktiBeklemesi: bekleme, uyu: saat.uyu,
                    modelUret: { [self] a, t in
                        modeller += 1
                        return StudyoModeli(api: a, aralik: .seconds(3), zamanAsimi: .seconds(10), uyu: saat.uyu, taslaklar: t)
                    })
    }
}

@MainActor
struct AcilisAkisiTestleri {
    func hazirOlana(_ k: AkisKurulumu, _ a: AcilisAkisi, surec: Int = 0) async {
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count > surec })
        k.surecler[surec].hazirVer()
        await t.value
    }

    @Test func sir_gecisi_ayar_dosyasi_sunucu_olmadan_cozulur() {
        let k = AkisKurulumu()
        #expect(k.akis(depo: nil).motorAyarDosyasi == nil)
        #expect(k.akis(ortam: ["MOTOR_DEPO": ""]).motorAyarDosyasi?.path == "/depo/ayar.json")
        #expect(k.akis(ortam: ["MOTOR_DEPO": "veri"]).motorAyarDosyasi?.path == "/depo/veri/ayar.json")
        #expect(k.akis(ortam: ["MOTOR_DEPO": "/veri"]).motorAyarDosyasi?.path == "/veri/ayar.json")
        #expect(k.komutlar.isEmpty)
    }

    @Test func depo_yoksa_acilamadi() async {
        let k = AkisKurulumu()
        let a = k.akis(depo: nil)
        await a.baslat()
        guard case .acilamadi(let h) = a.asama else { Issue.record("beklenen .acilamadi: \(a.asama)"); return }
        #expect(h.tur == .depoYok)
        #expect(k.komutlar.isEmpty)
        #expect(a.model == nil && a.istemci == nil)
    }

    @Test func depo_dizini_yoksa_acilamadi() async {
        let k = AkisKurulumu()
        let a = AcilisAkisi(depo: URL(fileURLWithPath: "/yok"), ortam: [:], ayarlar: StudyoAyarlari(), ev: "/ev",
                            dizinVar: { _ in false }, surecUret: { _ in SahteSurec() }, istemciUret: { _ in k.api })
        await a.baslat()
        guard case .acilamadi(let h) = a.asama else { Issue.record("beklenen .acilamadi"); return }
        #expect(h.tur == .depoYok)
    }

    @Test func duman_kosulu_eksik_acilamadi() async {
        let k = AkisKurulumu()
        let a = k.akis(ortam: ["STUDYO_SUNUCU": "duman"])
        await a.baslat()
        guard case .acilamadi(let h) = a.asama else { Issue.record("beklenen .acilamadi"); return }
        #expect(h.tur == .dumanKosulu)
        #expect(k.komutlar.isEmpty)
    }

    @Test func hazir_oturum_ve_model() async {
        let k = AkisKurulumu()
        let a = k.akis()
        await hazirOlana(k, a)
        #expect(a.asama == .hazir)
        #expect(k.api.cagri("oturumAc") == 1)
        #expect(k.api.belirtecler == [String(repeating: "a", count: 64)])
        #expect(k.adresler == [URL(string: "http://127.0.0.1:4317")!])
        #expect(a.model != nil && a.istemci != nil)
        #expect(k.komutlar.count == 1)
        #expect(k.komutlar[0].argumanlar.last == "arayuz")
        #expect(await bekle { a.model?.durum != nil })   // model yoklamayı başlattı
    }

    @Test func oturum_403_sunucuyu_durdurur() async {
        let k = AkisKurulumu()
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 403, ileti: "belirteç geçersiz"))
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        await t.value
        #expect(a.asama == .acilamadi(AcilisHatasi(tur: .diger, ileti: "belirteç geçersiz")))
        #expect(k.surecler[0].durdurSayisi == 1)
        #expect(a.model == nil && a.istemci == nil)
        #expect(k.modeller == 0)
    }

    @Test func kilit_cikisi_yeniden_denenemez() async {
        let k = AkisKurulumu()
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].ciktiVer(kod: 1, ["kanallar/easter-egg-lab/isler/.arayuz.kilitli var"])
        await t.value
        guard case .acilamadi(let h) = a.asama else { Issue.record("beklenen .acilamadi"); return }
        #expect(h.tur == .kilit && !h.yenidenDenenebilir)
        await a.yenidenDene()
        #expect(k.komutlar.count == 1)
        #expect(a.asama == .acilamadi(h))
    }

    @Test func hazirken_cikti_durdu() async {
        let k = AkisKurulumu()
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(calisan: "is1")))
        let a = k.akis()
        await hazirOlana(k, a)
        #expect(a.asama == .hazir)
        #expect(await bekle { a.cikisSorulmali })
        let model = a.model
        k.surecler[0].ciktiVer(kod: 9, ["bir hata"])
        #expect(await bekle { a.asama != .hazir })
        guard case .durdu(let h) = a.asama else { Issue.record("beklenen .durdu: \(a.asama)"); return }
        #expect(h.satirlar == ["bir hata"])
        #expect(a.model == nil && a.istemci == nil)
        #expect(!a.cikisSorulmali)
        // eski model artık yoklamıyor
        #expect(await bekle { k.saat.toplamBekleyen == 0 })
        let once = k.api.cagri("durum")
        await yarat()
        #expect(k.api.cagri("durum") == once)
        _ = model
    }

    @Test func hazirken_cokme_port_cakismasi_sayilmaz() async {
        let k = AkisKurulumu()
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let a = k.akis()
        await hazirOlana(k, a)
        k.surecler[0].ciktiVer(kod: 1, ["fetch failed: kullanımda"])
        #expect(await bekle { a.asama != .hazir })
        guard case .durdu(let h) = a.asama else { Issue.record("beklenen .durdu: \(a.asama)"); return }
        #expect(h.tur == .diger)
    }

    @Test func cokme_ve_yeniden_deneme_acik_rotayi_tasir() async {
        let k = AkisKurulumu(surecler: [SahteSurec(), SahteSurec()])
        let a = k.akis()
        await hazirOlana(k, a)
        a.model?.rota = .isKaydi("is-1")
        k.surecler[0].ciktiVer(kod: 9, ["çöktü"])
        #expect(await bekle { if case .durdu = a.asama { return true } else { return false } })
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { k.komutlar.count == 2 })
        k.surecler[1].hazirVer()
        await r.value
        #expect(a.asama == .hazir)
        #expect(a.model?.rota == .isKaydi("is-1"))
    }

    @Test func kapat_sureci_durdurur() async {
        let k = AkisKurulumu()
        let a = k.akis()
        await hazirOlana(k, a)
        await a.kapat()
        #expect(k.surecler[0].durdurSayisi == 1)
        #expect(a.asama == .kapandi)
        #expect(a.model == nil && !a.cikisSorulmali)
        await a.kapat()   // idempotent
        #expect(k.surecler[0].durdurSayisi == 1)
    }

    // MARK: yarışlar

    @Test func kapat_oturumAc_sirasinda_hazir_olmaz() async {
        let k = AkisKurulumu()
        let kapi = Kapi(iptalDuyarli: false)
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()), kapi: kapi, iptaliYoksay: true)
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.api.cagri("oturumAc") == 1 })
        await a.kapat()
        kapi.ac()   // oturum yanıtı kapatmadan sonra gelir
        await t.value
        await yarat()
        #expect(a.asama == .kapandi)
        #expect(a.model == nil && a.istemci == nil)
        #expect(k.modeller == 0)
        #expect(k.surecler[0].durdurSayisi == 1)
    }

    @Test func kapattan_sonra_baslat_surec_acmaz() async {
        let k = AkisKurulumu()
        let a = k.akis()
        await a.kapat()
        await a.baslat()
        await a.yenidenDene()
        #expect(k.komutlar.isEmpty)
        #expect(a.asama == .kapandi)
    }

    @Test func baslat_gorevi_baslamadan_kapat_surec_acmaz() async {
        let k = AkisKurulumu()
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }   // gövde, kapat'ın eşzamanlı kısmından sonra çalışır
        await a.kapat()
        await t.value
        #expect(k.komutlar.isEmpty)
        #expect(a.asama == .kapandi && a.model == nil)
    }

    @Test func eszamanli_kapatlar_hepsi_tamamlanmayi_bekler() async {
        let kapi = Kapi(iptalDuyarli: false)
        let k = AkisKurulumu(surecler: [SahteSurec(durdurKapisi: kapi)])
        let a = k.akis()
        await hazirOlana(k, a)
        let bitenler = Sayac()
        let t1 = Task { @MainActor in await a.kapat(); bitenler.artir() }
        let t2 = Task { @MainActor in await a.kapat(); bitenler.artir() }
        #expect(await bekle { k.surecler[0].durdurSayisi == 1 })
        await yarat()
        #expect(bitenler.deger == 0)   // durdur() bitmedi
        kapi.ac()
        await t1.value; await t2.value
        #expect(bitenler.deger == 2)
        #expect(k.surecler[0].durdurSayisi == 1)
    }

    @Test func cikti_hazirdan_once_acilamadi() async {
        let k = AkisKurulumu()
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].ciktiVer(kod: 2, ["port kullanımda"])
        await t.value
        guard case .acilamadi(let h) = a.asama else { Issue.record("beklenen .acilamadi"); return }
        #expect(h.tur == .portKullanimda)
        #expect(k.api.cagri("oturumAc") == 0)
    }

    @Test func cikti_oturumAc_sirasinda_gec_yanit_yok_sayilir() async {
        let k = AkisKurulumu()
        let kapi = Kapi(iptalDuyarli: false)
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()), kapi: kapi, iptaliYoksay: true)
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.api.cagri("oturumAc") == 1 })
        k.surecler[0].ciktiVer(kod: 1, ["kapandı"])
        await t.value   // oturum yanıtı beklenmeden çözülür
        guard case .acilamadi = a.asama else { Issue.record("beklenen .acilamadi: \(a.asama)"); return }
        kapi.ac()
        await yarat()
        guard case .acilamadi = a.asama else { Issue.record("geç oturum yanıtı durumu değiştirdi: \(a.asama)"); return }
        #expect(a.model == nil && k.modeller == 0)
    }

    @Test func yeniden_dene_sonrasi_eski_denemenin_gec_olayi_yok_sayilir() async {
        let eski = SahteSurec(), yeni = SahteSurec()
        let k = AkisKurulumu(surecler: [eski, yeni])
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        eski.ciktiVer(kod: 1, ["geçici"])
        await t.value
        guard case .acilamadi = a.asama else { Issue.record("beklenen .acilamadi"); return }
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { k.komutlar.count == 2 })
        yeni.hazirVer(port: 5000)
        await r.value
        #expect(a.asama == .hazir)
        // eski sürecin geç olayları hiçbir şeyi değiştirmez
        eski.hazirVer(port: 6000)
        eski.ciktiVer(kod: 7, ["eski"])
        await yarat()
        #expect(a.asama == .hazir)
        #expect(k.api.cagri("oturumAc") == 1)
        #expect(k.adresler == [URL(string: "http://127.0.0.1:5000")!])
        #expect(a.model != nil)
    }

    @Test func yeniden_dene_yalniz_acilamadi_ya_da_durduda() async {
        let k = AkisKurulumu()
        let a = k.akis()
        await hazirOlana(k, a)
        await a.yenidenDene()   // hazirken etkisiz
        #expect(k.komutlar.count == 1)
        #expect(a.asama == .hazir)
    }

    @Test func eszamanli_yeniden_denemeler_tek_deneme() async {
        let s0 = SahteSurec(), s1 = SahteSurec(), s2 = SahteSurec()
        let k = AkisKurulumu(surecler: [s0, s1, s2])
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        s0.ciktiVer(kod: 1, ["x"])
        await t.value
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r1 = Task { @MainActor in await a.yenidenDene() }
        let r2 = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { k.komutlar.count == 2 })
        await yarat()
        #expect(k.komutlar.count == 2)
        s1.hazirVer()
        await r1.value; await r2.value
        #expect(a.asama == .hazir)
        #expect(k.komutlar.count == 2)
        #expect(k.api.cagri("oturumAc") == 1)
    }

    @Test func durdudan_yeniden_denenir() async {
        let s0 = SahteSurec(), s1 = SahteSurec()
        let k = AkisKurulumu(surecler: [s0, s1])
        let a = k.akis()
        await hazirOlana(k, a)
        s0.ciktiVer(kod: 1, ["çöktü"])
        #expect(await bekle { a.asama != .hazir })
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { k.komutlar.count == 2 })
        s1.hazirVer()
        await r.value
        #expect(a.asama == .hazir)
        #expect(a.model != nil)
    }

    // MARK: düzeltme turu 1

    @Test func taslaklar_sunucu_cokunce_korunur() async {
        let s0 = SahteSurec(), s1 = SahteSurec()
        let k = AkisKurulumu(surecler: [s0, s1])
        let a = k.akis()
        await hazirOlana(k, a)
        a.model!.taslaklar.yaz("is1", sha: "s1", metin: "düzenlenmiş", gonderilen: "gönderilen")
        s0.ciktiVer(kod: 1, ["çöktü"])
        #expect(await bekle { a.asama != .hazir })
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { k.komutlar.count == 2 })
        s1.hazirVer()
        await r.value
        #expect(k.modeller == 2)
        #expect(a.model?.taslaklar.al("is1") == TaslakDeposu.Giris(sha: "s1", metin: "düzenlenmiş", gonderilen: "gönderilen"))
        #expect(a.model?.taslaklar === a.taslaklar)
    }

    @Test func kapat_durdur_surerken_merdiven_bir_kez() async {
        let kapi = Kapi(iptalDuyarli: false)
        let k = AkisKurulumu(surecler: [SahteSurec(durdurKapisi: kapi)])
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 403, ileti: "reddedildi"))
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.surecler[0].durdurSayisi == 1 })   // 403 yolu durdur() içinde
        let bitti = Sayac()
        let c = Task { @MainActor in await a.kapat(); bitti.artir() }
        await yarat()
        #expect(bitti.deger == 0)   // kapat, sürmekte olan durdurmayı bekler
        kapi.ac()
        await c.value; await t.value
        #expect(k.surecler[0].durdurSayisi == 1)
        #expect(a.asama == .kapandi)
    }

    @Test func oturum_ulasilamadi_sonra_cikti_siniflandirilir() async {
        let k = AkisKurulumu()
        let kapi = Kapi(iptalDuyarli: false)
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 0, ileti: "sunucuya ulaşılamıyor"), kapi: kapi)
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.api.cagri("oturumAc") == 1 })
        kapi.ac()                                       // HTTP hatası önce
        #expect(await bekle { k.saat.bekleyen(k.bekleme) == 1 })
        #expect(k.surecler[0].durdurSayisi == 0)        // süre dolmadan durdurulmaz
        k.surecler[0].ciktiVer(kod: 1, ["kanallar/easter-egg-lab/isler/.arayuz.kilitli var"])   // süreç kendiliğinden ölmüştü
        await t.value
        guard case .acilamadi(let h) = a.asama else { Issue.record("beklenen .acilamadi: \(a.asama)"); return }
        #expect(h.tur == .kilit)
    }

    @Test func oturum_ulasilamadi_cikti_gelmezse_http_iletisi() async {
        let k = AkisKurulumu()
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 0, ileti: "sunucuya ulaşılamıyor"))
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.saat.bekleyen(k.bekleme) == 1 })
        k.saat.birak(k.bekleme)
        await t.value
        // kendi durdurmamızın .cikti(143)'ü yanlış sınıflandırılmaz
        #expect(a.asama == .acilamadi(AcilisHatasi(tur: .diger, ileti: "sunucuya ulaşılamıyor")))
        #expect(k.surecler[0].durdurSayisi == 1)
    }

    @Test func yeniden_dene_eski_sureci_durdurmadan_yenisini_acmaz() async {
        let kapi = Kapi(iptalDuyarli: false)
        let s0 = SahteSurec(durdurKapisi: kapi), s1 = SahteSurec()
        let k = AkisKurulumu(surecler: [s0, s1])
        let a = k.akis()
        await hazirOlana(k, a)
        s0.ciktiVer(kod: 1, ["çöktü"])
        #expect(await bekle { a.asama != .hazir })
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { s0.durdurSayisi == 1 })
        await yarat()
        #expect(k.komutlar.count == 1)   // eski grup durmadan yenisi yok
        kapi.ac()
        #expect(await bekle { k.komutlar.count == 2 })
        s1.hazirVer()
        await r.value
        #expect(a.asama == .hazir)
    }

    @Test func yeniden_dene_durdurmasi_surerken_kapat() async {
        let kapi = Kapi(iptalDuyarli: false)
        let s0 = SahteSurec(durdurKapisi: kapi)
        let k = AkisKurulumu(surecler: [s0, SahteSurec()])
        let a = k.akis()
        await hazirOlana(k, a)
        s0.ciktiVer(kod: 1, ["çöktü"])
        #expect(await bekle { a.asama != .hazir })
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { s0.durdurSayisi == 1 })
        let c = Task { @MainActor in await a.kapat() }
        await yarat()
        kapi.ac()
        await r.value; await c.value
        #expect(k.komutlar.count == 1)
        #expect(s0.durdurSayisi == 1)
        #expect(a.asama == .kapandi)
    }

    @Test func akis_hicbir_cikti_vermeden_biterse_acilamadi() async {
        let k = AkisKurulumu()
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].akisiBitir()
        await t.value
        #expect(a.asama == .acilamadi(AcilisHatasi(tur: .diger, ileti: AcilisAkisi.BEKLENMEDIK_KAPANIS)))
    }

    @Test func akis_hazirken_biterse_durdu() async {
        let k = AkisKurulumu()
        let a = k.akis()
        await hazirOlana(k, a)
        k.surecler[0].akisiBitir()
        #expect(await bekle { a.asama != .hazir })
        #expect(a.asama == .durdu(AcilisHatasi(tur: .diger, ileti: AcilisAkisi.BEKLENMEDIK_KAPANIS)))
        #expect(a.model == nil)
    }

    @Test func eszamanli_ve_ikinci_baslat_tek_surec() async {
        let k = AkisKurulumu()
        let a = k.akis()
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let t1 = Task { @MainActor in await a.baslat() }
        let t2 = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        await t1.value; await t2.value
        #expect(a.asama == .hazir)
        await a.baslat()   // hazırken ikinci çağrı hemen döner, süreç açmaz
        #expect(k.komutlar.count == 1 && k.api.cagri("oturumAc") == 1)
    }

    @Test func kapattan_sonra_cikisSorulmali_false() async {
        let k = AkisKurulumu()
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(calisan: "is1")))
        let a = k.akis()
        await hazirOlana(k, a)
        #expect(await bekle { a.cikisSorulmali })
        await a.kapat()
        #expect(!a.cikisSorulmali)
    }

    // MARK: düzeltme turu (10b)

    @Test func cikti_beklemesi_varsayilan_3_sn() async {
        let k = AkisKurulumu()
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 0, ileti: "sunucuya ulaşılamıyor"))
        let a = AcilisAkisi(depo: URL(fileURLWithPath: "/depo"), ortam: [:], ayarlar: StudyoAyarlari(), ev: "/ev",
                            dizinVar: { _ in true }, surecUret: { _ in k.surecler[0] }, istemciUret: { _ in k.api }, uyu: k.saat.uyu)
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.surecler[0].baslatSayisi == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.saat.bekleyen(.seconds(3)) == 1 })
        k.saat.birak(.seconds(3))
        await t.value
    }

    @Test func oturum_hatasi_sonrasi_cikti_hatayi_durdurmadan_once_yayinlar() async {
        let kapi = Kapi(iptalDuyarli: false)
        let k = AkisKurulumu(surecler: [SahteSurec(durdurKapisi: kapi)])
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 0, ileti: "sunucuya ulaşılamıyor"))
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.saat.bekleyen(k.bekleme) == 1 })
        k.surecler[0].ciktiVer(kod: 1, ["kanallar/easter-egg-lab/isler/.arayuz.kilitli var"])
        // durdurma kapıda asılı olsa da sınıflandırılmış hata görünür
        #expect(await bekle { if case .acilamadi(let h) = a.asama { return h.tur == .kilit } else { return false } })
        kapi.ac()
        await t.value
    }

    @Test func kapat_baslar_baslamaz_kapandi() async {
        let kapi = Kapi(iptalDuyarli: false)
        let k = AkisKurulumu(surecler: [SahteSurec(durdurKapisi: kapi)])
        let a = k.akis()
        await hazirOlana(k, a)
        let c = Task { @MainActor in await a.kapat() }
        #expect(await bekle { k.surecler[0].durdurSayisi == 1 })
        #expect(a.asama == .kapandi)   // durdurma sürerken bile hazır/yeniden deneme görünmez
        kapi.ac()
        await c.value
    }

    @Test func yeniden_dene_durdurma_surerken_gelen_tiklama_dusmez() async {
        let kapi = Kapi(iptalDuyarli: false)
        let k = AkisKurulumu(surecler: [SahteSurec(durdurKapisi: kapi), SahteSurec()])
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 0, ileti: "sunucuya ulaşılamıyor"))
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.saat.bekleyen(k.bekleme) == 1 })
        k.surecler[0].ciktiVer(kod: 1, ["arayuz zaten açık"])   // yeniden denenebilir hata, durdurma kapıda asılı
        #expect(await bekle { if case .acilamadi(let h) = a.asama { return h.tur == .zatenAcik } else { return false } })
        #expect(await bekle { k.surecler[0].durdurSayisi == 1 })
        await t.value
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }   // hata görünür, eski görev hâlâ durduruyor
        await yarat()
        #expect(k.komutlar.count == 1)   // eski grup durmadan yenisi yok
        kapi.ac()
        #expect(await bekle { k.komutlar.count == 2 })   // tıklama sessizce düşmedi
        k.surecler[1].hazirVer()
        await r.value
        #expect(a.asama == .hazir)
        #expect(k.surecler[0].durdurSayisi == 1)
    }

    @Test func yeniden_dene_durdurma_surerken_kapat_yeni_surec_acmaz() async {
        let kapi = Kapi(iptalDuyarli: false)
        let k = AkisKurulumu(surecler: [SahteSurec(durdurKapisi: kapi), SahteSurec()])
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 0, ileti: "sunucuya ulaşılamıyor"))
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        #expect(await bekle { k.saat.bekleyen(k.bekleme) == 1 })
        k.surecler[0].ciktiVer(kod: 1, ["arayuz zaten açık"])
        #expect(await bekle { k.surecler[0].durdurSayisi == 1 })
        await t.value
        let r = Task { @MainActor in await a.yenidenDene() }
        await yarat()
        let c = Task { @MainActor in await a.kapat() }
        await yarat()
        kapi.ac()
        await r.value; await c.value
        #expect(k.komutlar.count == 1)
        #expect(a.asama == .kapandi)
    }
}
