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

    init(surecler: [SahteSurec] = [SahteSurec()]) { self.surecler = surecler }

    func akis(depo: URL? = URL(fileURLWithPath: "/depo"), ortam: [String: String] = [:], ayarlar: StudyoAyarlari = StudyoAyarlari()) -> AcilisAkisi {
        AcilisAkisi(depo: depo, ortam: ortam, ayarlar: ayarlar, ev: "/ev",
                    dizinVar: { _ in true },
                    surecUret: { [self] k in
                        komutlar.append(k)
                        return surecler[min(komutlar.count, surecler.count) - 1]
                    },
                    istemciUret: { [self] u in adresler.append(u); return api },
                    modelUret: { [self] a in
                        modeller += 1
                        return StudyoModeli(api: a, aralik: .seconds(3), zamanAsimi: .seconds(10), uyu: saat.uyu)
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
        k.surecler[0].ciktiVer(kod: 1, ["isler/.arayuz.kilitli var"])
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

    @Test func kapat_sureci_durdurur() async {
        let k = AkisKurulumu()
        let a = k.akis()
        await hazirOlana(k, a)
        await a.kapat()
        #expect(k.surecler[0].durdurSayisi == 1)
        #expect(a.asama != .hazir)
        #expect(a.model == nil)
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
        #expect(a.asama != .hazir)
        #expect(a.model == nil && a.istemci == nil)
        #expect(k.modeller == 0)
        #expect(k.surecler[0].durdurSayisi == 1)
    }

    @Test func kapat_baslatmadan_once_ve_hemen_sonra() async {
        let k = AkisKurulumu()
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        await a.kapat()
        await t.value
        #expect(a.asama != .hazir && a.model == nil)
        #expect(k.komutlar.count == k.surecler[0].durdurSayisi)   // süreç açıldıysa durduruldu
        await a.baslat()   // kapandıktan sonra yeniden başlamaz
        await a.yenidenDene()
        #expect(k.komutlar.count <= 1)
        #expect(a.asama != .hazir)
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

    @Test func belirtec_hata_iletisine_girmez() async {
        let k = AkisKurulumu()
        k.api.ekle("oturumAc", ApiSonuc<Bos>.hata(durum: 403, ileti: "reddedildi"))
        let a = k.akis()
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count == 1 })
        k.surecler[0].hazirVer()
        await t.value
        guard case .acilamadi(let h) = a.asama else { Issue.record("beklenen .acilamadi"); return }
        let belirtec = String(repeating: "a", count: 64)
        #expect(!h.ileti.contains(belirtec) && !h.satirlar.joined().contains(belirtec))
    }
}

