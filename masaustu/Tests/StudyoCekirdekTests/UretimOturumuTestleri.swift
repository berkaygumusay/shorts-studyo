import Foundation
import CoreGraphics
import ImageIO
import Testing
@testable import StudyoCekirdek

@Suite(.serialized) @MainActor
struct UretimOturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()

    func modelKur(durum: DurumYaniti? = nil) async -> StudyoModeli {
        let m = StudyoModeli(api: api, uyu: saat.uyu)
        if let d = durum {
            api.ekle("durum", .tamam(durum: 200, veri: d))
            api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
            m.baslat()
            #expect(await bekle { m.durum != nil })
        }
        return m
    }

    func kur(_ m: StudyoModeli, _ k: IsKaydi, ad: String = "is-1", onayliMetin: String? = nil) async -> (IsOturumu, UretimOturumu) {
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: k, onayliMetin: onayliMetin, kontrolRaporu: "satir 1\nsatir 2")))
        let io = m.isOturumu(ad)
        io.baslat()
        #expect(await bekle { io.veri != nil })
        let o = io.uretimOturumu()
        o.yanitUygula()
        return (io, o)
    }

    // MARK: ilerleme ve adımlar

    @Test(arguments: ["tam", "eksik", "etkin-eksik", "asildi", "sirada", "bos"])
    func kalan_sure_tahmini(senaryo: String) {
        let render = AdimTahmini(adim: "kur", ortancaMs: 30_000, ornek: 3)
        let kontrol = AdimTahmini(adim: "kontrol", ortancaMs: 12_000, ornek: 2)
        let kalan: [Adim] = senaryo == "bos" ? [] : [.kur, .kontrol]
        let etkin: Adim? = senaryo == "sirada" || senaryo == "bos" ? nil : .kur
        let gecen: TimeInterval = senaryo == "asildi" ? 40 : 5
        let satir: (tahmin: [AdimTahmini], beklenen: TimeInterval?) = switch senaryo {
        case "tam": ([render, kontrol], 37)
        case "eksik": ([render], nil)
        case "etkin-eksik": ([kontrol], nil)
        case "asildi": ([render, kontrol], 12)
        case "sirada": ([render, kontrol], 42)
        default: ([], 0)
        }
        #expect(kalanSureTahmini(adimlar: kalan, tahmin: satir.tahmin, etkinAdim: etkin, gecen: gecen) == satir.beklenen)
    }

    private struct KalanSureOrnegi: Sendable {
        var durum: IsDurumu = .calisiyor
        var adimlar: [Adim] = [.kur, .kontrol]
        var tahmin: [AdimTahmini] = [AdimTahmini(adim: "kur", ortancaMs: 30_000, ornek: 3),
                                     AdimTahmini(adim: "kontrol", ortancaMs: 12_000, ornek: 2)]
        var etkinAdim: Adim? = .kur
        var gecen: TimeInterval? = 5
        let beklenen: String?
    }

    @Test(arguments: [
        KalanSureOrnegi(beklenen: "~1 dk kaldı (tahmini)"),
        KalanSureOrnegi(gecen: 30, beklenen: "~1 dk kaldı (tahmini)"),
        KalanSureOrnegi(gecen: 31, beklenen: "az kaldı (tahmini)"),
        KalanSureOrnegi(adimlar: [.kur], gecen: 30, beklenen: "az kaldı (tahmini)"),
        KalanSureOrnegi(adimlar: [.kur], tahmin: [AdimTahmini(adim: "kur", ortancaMs: 0, ornek: 1)],
                        etkinAdim: nil, gecen: nil, beklenen: "az kaldı (tahmini)"),
        KalanSureOrnegi(durum: .sirada, etkinAdim: nil, gecen: nil, beklenen: nil),
        KalanSureOrnegi(durum: .hata, beklenen: nil),
        KalanSureOrnegi(gecen: nil, beklenen: nil),
        KalanSureOrnegi(adimlar: [], beklenen: nil),
        KalanSureOrnegi(tahmin: [], beklenen: nil),
    ])
    private func kalan_sure_yazisi(_ ornek: KalanSureOrnegi) {
        #expect(kalanSureYazisi(durum: ornek.durum, adimlar: ornek.adimlar, tahmin: ornek.tahmin,
                                etkinAdim: ornek.etkinAdim, gecen: ornek.gecen) == ornek.beklenen)
    }

    @Test func yeniden_baslayan_adimin_suresi_eski_denemenin_suresi_degildir() throws {
        let ilk = "2026-11-25T18:00:00.000Z", bitis = "2026-11-25T18:00:30.000Z"
        let yeni = "2026-11-25T18:01:00.000Z"
        let eski = AdimSuresi(adim: "kur", deneme: 1, baslangic: ilk, bitis: bitis, sureMs: 30_000, sonuc: "bitti")
        let yeniBaslangic = Olay(sira: 2, zaman: yeni, tur: .adim, adim: .kur, ileti: "kur başlıyor")
        let json = #"{"sira":3,"zaman":"2026-11-25T18:01:34.000Z","tur":"adim","adim":"kur","ileti":"kur bitti","sure_ms":34000}"#
        let yeniBitis = try StudyoJSON.coz(Olay.self, Data(json.utf8))
        #expect(uretimAdimiBaslangici(.kur, sureler: [eski], olaylar: [yeniBaslangic]) == isoTarih(yeni))
        #expect(bitenUretimAdimiSuresi(.kur, sureler: [eski], olaylar: [yeniBaslangic]) == nil)
        #expect(bitenUretimAdimiSuresi(.kur, sureler: [eski], olaylar: [yeniBaslangic, yeniBitis]) == 34_000)
    }

    @Test func ilerleme_adimlar_ve_hata_iletisi() async {
        let m = await modelKur()
        var k = isOrnegi(adimlar: adimlarOrnegi(.bekliyor, [.onay: .bitti, .topla: .bitti, .metin: .bitti, .seslendir: .bitti, .sik: .bitti, .zaman: .bitti, .muzik: .bitti, .kurgu: .bitti, .kur: .suruyor]))
        k.hata = IsHatasi(adim: .kontrol, ileti: "ses bozuk")
        let (io, o) = await kur(m, k)
        #expect(o.ilerleme == IlerlemeSatiri(adimAdi: "Render", etiket: "adım 9 / 12", oran: 9.0 / 12.0))
        let a = o.adimlar
        #expect(a.count == 12)
        #expect(a[0].isaret == .tamam && a[0].ileti == nil)
        #expect(a[8].suruyor && a[8].isaret == .suruyor)
        // Hata bu adıma ait: adım `bekliyor` olsa da ✕ ve ileti görünür.
        #expect(a[9].isaret == .hata && a[9].ileti == "ses bozuk")
        #expect(a[10].isaret == .henuzDegil && a[10].ileti == nil)
        io.durdur()
    }

    @Test func hazirlikta_uc_adim() async {
        let m = await modelKur()
        let (io, o) = await kur(m, isOrnegi(asama: .hazirlik, adimlar: adimlarOrnegi(.bekliyor, [.onay: .bitti, .topla: .suruyor])))
        #expect(o.adimlar.map(\.adim) == [.onay, .topla, .metin])
        #expect(o.ilerleme?.etiket == "adım 2 / 3")
        io.durdur()
    }

    // MARK: "Şu an" yalnız çalışırken

    @Test func su_an_yalniz_calisiyor_ve_gunluk_saatli() async {
        var k: AsyncThrowingStream<[UInt8], Error>.Continuation!
        api.kaynak = SahteKaynak([.akis(AsyncThrowingStream<[UInt8], Error> { k = $0 })])
        let m = await modelKur()
        let (io, o) = await kur(m, isOrnegi(durum: .calisiyor))
        #expect(o.suAn == nil)
        k.yield(olayBlogu(1))
        #expect(await bekle { o.gunluk.count == 1 })
        #expect(o.suAn == "o1")
        #expect(saatBicimi(o.gunluk[0].zaman).count == 8)
        io.durdur()

        // Durmuş işte son olay "şu an" diye gösterilmez.
        var k2: AsyncThrowingStream<[UInt8], Error>.Continuation!
        api.kaynak = SahteKaynak([.akis(AsyncThrowingStream<[UInt8], Error> { k2 = $0 })])
        let (io2, o2) = await kur(m, isOrnegi(durum: .durduruldu), ad: "is-2")
        k2.yield(olayBlogu(1))
        #expect(await bekle { o2.gunluk.count == 1 })
        #expect(o2.suAn == nil)
        io2.durdur()
    }

    // MARK: durdur / sürdür

    @Test func bekleyen_varyant_baslarsa_durdurma_yaniti_bilgi_olarak_gorunur() async {
        let m = await modelKur(durum: durumYaniti(bekleyenler: ["varyant:is-1:v-1"]))
        let kayit = isOrnegi(asama: .bitti, durum: .bitti)
        let (io, _) = await kur(m, kayit)
        let uyari = "çalışan varyant durdurulmadı; ücretli seslendirme başlamış olabilir"
        let yanit = SahteProtokol.json(409, #"{"hata":"\#(uyari)","kod":"varyant_calisiyor"}"#)
        let istemci = Istemci(taban: IstemciTestleri.taban,
                              yapilandirma: SahteProtokol.yapilandirma(anahtar: UUID().uuidString, [yanit]))
        let o = UretimOturumu(ad: "is-1", api: istemci, model: m, yukleyici: io.yukleyici, rapor: io.rapor)
        #expect(o.durdurEtkin)

        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(calisan: "varyant:is-1:v-1")))
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: kayit)))
        o.durdur()
        #expect(await bekle { o.bilgi == uyari })
        #expect(o.hata == nil)
        #expect(await bekle { !o.durdurGorunur })
        o.durdurmaSirasiDegisti()
        #expect(!o.bekliyor && o.bilgi == uyari)
        io.durdur()
        m.durdur()
    }

    @Test func tik_yigini_tek_durdur_ve_anahtar_degisince_acilir() async {
        let m = await modelKur()
        let (io, o) = await kur(m, isOrnegi(durum: .calisiyor))
        #expect(o.durdurGorunur && o.durdurEtkin && !o.surdurGorunur)
        let kapi = Kapi()
        api.ekle("durdur", .tamam(durum: 202, veri: isOrnegi(durum: .durduruldu)), kapi: kapi)
        for _ in 0..<5 { o.durdur() }
        #expect(o.bekliyor && !o.durdurEtkin)
        await yarat()
        #expect(api.cagri("durdur") == 1)
        kapi.ac()
        #expect(await bekle { api.biten("durdur") == 1 })
        await yarat()
        o.durdur()
        await yarat()
        #expect(api.cagri("durdur") == 1)                      // yanıt henüz eski durumda: ikinci POST yok
        // Sunucu işi durdurdu (yeni yanıt): kapı açılır, sürdür görünür.
        var d = isOrnegi(durum: .durduruldu)
        d.guncelleme = "2026-11-23T10:50:00.000Z"
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: d)))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.durum == .durduruldu })
        o.yanitUygula()
        #expect(!o.bekliyor && !o.durdurGorunur && o.surdurGorunur && o.surdurEtkin)
        #expect(o.serit?.metin == "Durduruldu" && o.serit?.tur == .uyari)
        io.durdur()
    }

    @Test func hata_gorunur_kapi_acilir_ve_409_yeniden_okur() async {
        let m = await modelKur()
        let (io, o) = await kur(m, isOrnegi(durum: .durduruldu))
        api.ekle("surdur", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "iş değişti"))
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: isOrnegi(durum: .durduruldu))))
        o.surdur()
        #expect(await bekle { o.hata == "iş değişti" })
        #expect(!o.bekliyor && o.surdurEtkin)
        #expect(await bekle { api.cagri("isOku") == 2 })
        io.durdur()
    }

    @Test func yarim_seslendirme_ucret_gosterilmeden_ve_guncel_ozet_onaylanmadan_surmez() async throws {
        let m = await modelKur()
        var k = isOrnegi(durum: .durduruldu)
        k.onayliMetinSha = "guncel"
        let (io, o) = await kur(m, k, onayliMetin: " e\u{301}\r\n😀 \n")
        defer { io.durdur() }
        #expect(o.surdurUcretliMi && o.surdurOnayi == nil)

        o.surdur()
        o.surdur(metinSha: "guncel")
        await yarat()
        #expect(api.cagri("surdur") == 0 && api.cagri("surdur:guncel") == 0)

        o.surdurOnayiniAc()
        let onay = try #require(o.surdurOnayi)
        #expect(onay.metinSha == "guncel" && onay.karakterSayisi == 4)
        #expect(o.surdurOnayiEtkin)
        o.surdur(metinSha: "eski")
        await yarat()
        #expect(api.cagri("surdur:guncel") == 0 && api.cagri("surdur:eski") == 0)

        o.surdurOnayiniKapat()
        o.surdur(metinSha: onay.metinSha)
        await yarat()
        #expect(o.surdurOnayi == nil && api.cagri("surdur:guncel") == 0)

        o.surdurOnayiniAc()
        api.ekle("surdur:guncel", ApiSonuc<IsKaydi>.tamam(durum: 200, veri: k))
        o.surdur(metinSha: onay.metinSha)
        o.surdur(metinSha: onay.metinSha)
        #expect(await bekle { api.biten("surdur:guncel") == 1 })
        #expect(api.cagri("surdur") == 0 && api.cagri("surdur:guncel") == 1)
    }

    @Test(arguments: [true, false])
    func ses_bittiyse_veya_asama_uretim_degilse_surdur_govdesiz(sesBitti: Bool) async {
        let m = await modelKur()
        var k = isOrnegi(asama: sesBitti ? .uretim : .hazirlik, durum: .durduruldu)
        k.onayliMetinSha = "guncel"
        if sesBitti { k.adimlar[.seslendir] = .bitti }
        let (io, o) = await kur(m, k, onayliMetin: "Onaylı metin.")
        defer { io.durdur() }
        #expect(!o.surdurUcretliMi)
        o.surdurOnayiniAc()
        o.surdur(metinSha: "guncel")
        #expect(o.surdurOnayi == nil)
        api.ekle("surdur", ApiSonuc<IsKaydi>.tamam(durum: 200, veri: k))
        o.surdur()
        #expect(await bekle { api.biten("surdur") == 1 })
        #expect(api.cagri("surdur:guncel") == 0)
    }

    @Test(arguments: [nil, "", " \r\n"] as [String?])
    func onayli_metinden_karakter_sayisi_cikmazsa_onay_kapali(metin: String?) async throws {
        let m = await modelKur()
        var k = isOrnegi(durum: .yarida)
        k.onayliMetinSha = "guncel"
        let (io, o) = await kur(m, k, onayliMetin: metin)
        defer { io.durdur() }

        o.surdurOnayiniAc()
        let onay = try #require(o.surdurOnayi)
        #expect(onay.karakterSayisi == nil && !o.surdurOnayiEtkin)
        o.surdur(metinSha: onay.metinSha)
        await yarat()
        #expect(api.cagri("surdur") == 0 && api.cagri("surdur:guncel") == 0)
    }

    @Test(arguments: ["guncel", "yeni"])
    func kayit_degisince_acik_onay_gecersiz(sha: String) async {
        let m = await modelKur()
        var k = isOrnegi(durum: .yarida)
        k.onayliMetinSha = "guncel"
        let (io, o) = await kur(m, k, onayliMetin: "Onaylı metin.")
        defer { io.durdur() }
        o.surdurOnayiniAc()
        #expect(o.surdurOnayiEtkin)

        k.onayliMetinSha = sha
        k.baslik = "Yeni başlık"
        api.ekle("isOku", ApiSonuc<IsYaniti>.tamam(durum: 200, veri: IsYaniti(kayit: k, onayliMetin: "Onaylı metin.")))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.baslik == "Yeni başlık" })
        // Görünümün değişiklik bildirimi beklenmeden de eski düğme gönderemez.
        o.surdur(metinSha: "guncel")
        await yarat()
        #expect(o.surdurOnayi == nil && !o.surdurOnayiEtkin)
        #expect(api.cagri("surdur:guncel") == 0)
    }

    @Test func ucretli_surdur_409_sonrasi_kaydi_yeniden_okur_ve_yeni_onay_ister() async {
        let m = await modelKur()
        var k = isOrnegi(durum: .yarida)
        k.onayliMetinSha = "eski"
        let (io, o) = await kur(m, k, onayliMetin: "Eski metin.")
        defer { io.durdur() }

        k.onayliMetinSha = "yeni"
        let okumaKapisi = Kapi()
        api.ekle("isOku", ApiSonuc<IsYaniti>.tamam(durum: 200, veri: IsYaniti(kayit: k, onayliMetin: "Yeni metin!")), kapi: okumaKapisi)
        api.ekle("surdur:eski", ApiSonuc<IsKaydi>.hata(durum: 409, ileti: "onaylı metin değişti"))
        o.surdurOnayiniAc()
        o.surdur(metinSha: "eski")
        #expect(await bekle { o.hata == "onaylı metin değişti" && api.cagri("isOku") == 2 })
        o.surdurOnayiniAc()
        o.surdur(metinSha: "eski")
        await yarat()
        #expect(o.surdurOnayi == nil && api.cagri("surdur:eski") == 1)

        okumaKapisi.ac()
        #expect(await bekle { io.veri?.kayit.onayliMetinSha == "yeni" })
        #expect(api.cagri("isOku") == 2 && o.surdurOnayi == nil && !o.surdurOnayiEtkin)
        o.surdur(metinSha: "yeni")
        await yarat()
        #expect(api.cagri("surdur:yeni") == 0)
        o.surdurOnayiniAc()
        #expect(o.surdurOnayi?.metinSha == "yeni" && o.surdurOnayi?.karakterSayisi == 11)
    }

    @Test func ucretli_surdur_422_iletisini_gosterir() async {
        let m = await modelKur()
        var k = isOrnegi(durum: .yarida)
        k.onayliMetinSha = "guncel"
        let (io, o) = await kur(m, k, onayliMetin: "Onaylı metin.")
        defer { io.durdur() }
        api.ekle("surdur:guncel", ApiSonuc<IsKaydi>.hata(durum: 422, ileti: "Cartesia ücreti için açık onay gerekli"))
        o.surdurOnayiniAc()
        o.surdur(metinSha: "guncel")
        #expect(await bekle { o.hata == "Cartesia ücreti için açık onay gerekli" })
        #expect(o.surdurOnayi == nil && api.cagri("isOku") == 1)
    }

    @Test func kilitliyken_hicbir_eylem_gitmez() async {
        let m = await modelKur(durum: durumYaniti(kilitli: true))
        let (io, o) = await kur(m, isOrnegi(durum: .calisiyor))
        #expect(o.kilitli && !o.durdurEtkin)
        o.durdur()
        await yarat()
        #expect(api.cagri("durdur") == 0)
        io.durdur()
        let (io2, o2) = await kur(m, isOrnegi(durum: .durduruldu), ad: "is-2")
        o2.surdur()
        await yarat()
        #expect(api.cagri("surdur") == 0)
        io2.durdur()
    }

    @Test func kurcalanmis_is_surdurulmez_yeni_kesif_yalniz_tiklamayla() async {
        let m = await modelKur()
        m.rota = .isKaydi("is-1")
        let (io, o) = await kur(m, isOrnegi(durum: .hata, kurcalandi: true))
        #expect(!o.surdurGorunur && o.yeniKesifGorunur && o.serit?.tur == .hata)
        o.surdur()
        await yarat()
        #expect(api.cagri("surdur") == 0)
        #expect(m.rota == .isKaydi("is-1"))                    // kendiliğinden gitmez
        o.yeniKesif()
        #expect(m.rota == .yeni(oyun: nil))
        io.durdur()
    }

    // MARK: hata önceliği

    @Test func en_yeni_hata_gorunur_ve_basari_eskisini_temizler() async {
        let m = await modelKur()
        // Çalışan iş: durdur görünür. durdur hata verir.
        let (io, o) = await kur(m, isOrnegi(durum: .calisiyor))
        api.ekle("durdur", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "durdurma hatası"))
        o.durdur()
        #expect(await bekle { o.hata == "durdurma hatası" })
        io.durdur()
        // Durmuş iş: sürdür; önceki durdur hatası ayrı oturumda yok, aynı oturumda iki kapı: durdur hatası + sürdür hatası.
        let (io2, o2) = await kur(m, isOrnegi(durum: .calisiyor), ad: "is-2")
        api.ekle("durdur", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "birinci"))
        o2.durdur()
        #expect(await bekle { o2.hata == "birinci" })
        var d = isOrnegi(durum: .durduruldu)
        d.guncelleme = "2026-11-23T10:55:00.000Z"
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: d)))
        io2.yukleyici.yenile()
        #expect(await bekle { io2.veri?.kayit.durum == .durduruldu })
        o2.yanitUygula()
        api.ekle("surdur", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "ikinci"))
        o2.surdur()
        #expect(await bekle { o2.hata == "ikinci" })     // en yeni; eski "birinci" değil ve sürdür yeni istek: durdur hatası silindi
        #expect(o2.durdurIstegi.hata == nil)
        io2.durdur()
    }

    @Test func basari_sonrasi_bayat_hata_kalmaz() async {
        let m = await modelKur()
        let (io, o) = await kur(m, isOrnegi(durum: .durduruldu))
        api.ekle("surdur", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "ilk deneme"))
        o.surdur()
        #expect(await bekle { o.hata == "ilk deneme" })
        api.ekle("surdur", .tamam(durum: 202, veri: isOrnegi()))
        o.surdur()
        #expect(o.hata == nil)                                      // yeni istek gidince eski hata silinir
        #expect(await bekle { api.biten("surdur") == 2 })
        await yarat()
        #expect(o.hata == nil)
        io.durdur()
    }

    @Test func gec_durdur_basarisi_daha_yeni_surdur_hatasini_silmez() async {
        let m = await modelKur()
        let (io, o) = await kur(m, isOrnegi(durum: .calisiyor))
        let kapi = Kapi()
        api.ekle("durdur", .tamam(durum: 202, veri: isOrnegi(durum: .durduruldu)), kapi: kapi)
        o.durdur()
        #expect(await bekle { api.cagri("durdur") == 1 })
        // Kayıt ilerledi (kapılar açılır), kullanıcı sürdürmeyi dener ve o hata verir; geç durdur başarısı sonra gelir.
        var d = isOrnegi(durum: .durduruldu)
        d.guncelleme = "2026-11-23T10:57:00.000Z"
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: d)))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.durum == .durduruldu })
        o.yanitUygula()
        api.ekle("surdur", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "sürdür hatası"))
        o.surdur()
        #expect(await bekle { o.hata == "sürdür hatası" })
        kapi.ac()
        #expect(await bekle { api.biten("durdur") == 1 })
        await yarat()
        #expect(o.hata == "sürdür hatası")                          // daha yeni hata silinmedi
        io.durdur()
    }

    @Test func iki_kapida_da_hata_varsa_en_yenisi_gorunur() async {
        let m = await modelKur()
        let (io, o) = await kur(m, isOrnegi(durum: .calisiyor))
        let kapi = Kapi()
        api.ekle("durdur", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "geç durdur hatası"), kapi: kapi)
        o.durdur()
        #expect(await bekle { api.cagri("durdur") == 1 })
        var d = isOrnegi(durum: .durduruldu)
        d.guncelleme = "2026-11-23T10:58:00.000Z"
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: d)))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.durum == .durduruldu })
        o.yanitUygula()
        api.ekle("surdur", ApiSonuc<IsKaydi>.hata(durum: 500, ileti: "erken sürdür hatası"))
        o.surdur()
        #expect(await bekle { o.hata == "erken sürdür hatası" })
        kapi.ac()                                                    // durdur hatası SONRA gelir: iki kapıda da hata var
        #expect(await bekle { o.durdurIstegi.hata != nil })
        #expect(o.surdurIstegi.hata != nil && o.durdurIstegi.hataNo > o.surdurIstegi.hataNo)
        #expect(o.hata == "geç durdur hatası")                      // max(hataNo)
        io.durdur()
    }

    // MARK: rapor

    @Test(arguments: [true, false])
    func yapisal_kontrol_raporu_yalniz_yetenekli_hata_kaydinda_okunur(yetenekVar: Bool) async {
        let ozellikler: Set<String> = yetenekVar ? ["kontrol_yapisal"] : []
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ozellikler)))
        let m = await modelKur(durum: durumOrnegi())
        if yetenekVar { #expect(await bekle { m.yetenek("kontrol_yapisal") }) }
        var k = isOrnegi(asama: .uretim, durum: .hata, adimlar: adimlarOrnegi(.bitti, [.kontrol: .hata]))
        k.hata = IsHatasi(adim: .kontrol, ileti: "kontrol hatası")
        let (io, o) = await kur(m, k)
        let rapor = KontrolRaporuV3(varMi: true, video: nil, gecti: false, maddeler: [
            KontrolMaddesi(madde: "Biçim", sonuc: "HAYIR", ayrinti: "720x1280")
        ], liste: [], dusen: ["Biçim"], uyari: [])
        api.ekle("kontrolRaporu", .tamam(durum: 200, veri: rapor))
        #expect(!o.raporDugmesiGorunur)
        o.hataKontrolunuGuncelle()
        if yetenekVar { #expect(await bekle { o.hataKontrolRaporu == rapor }) }
        o.raporuAc()
        #expect(o.rapor.acik == yetenekVar)
        #expect(api.cagri("kontrolRaporu") == (yetenekVar ? 1 : 0))

        k.durum = .calisiyor
        k.hata = nil
        k.adimlar[.kontrol] = .suruyor
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: k)))
        io.yukleyici.yenile()
        #expect(await bekle { o.kayit?.durum == .calisiyor })
        o.yanitUygula()
        o.hataKontrolunuGuncelle()
        #expect(o.hataKontrolRaporu == nil && !o.rapor.acik)
        #expect(api.cagri("kontrolRaporu") == (yetenekVar ? 1 : 0))
        io.durdur()
        m.durdur()
    }

    @Test func gec_gelen_durum_acik_raporu_kapatir() async {
        let m = await modelKur()
        m.rota = .isKaydi("is-1")
        var k = isOrnegi(durum: .hata, adimlar: adimlarOrnegi(.bitti, [.kontrol: .hata]), tukendi: true)
        k.hata = IsHatasi(adim: .kontrol, ileti: "x")
        let (io, o) = await kur(m, k)
        o.raporuAc()
        #expect(o.rapor.acik && m.seciliRapor === o.rapor && m.raporAcik)   // kabuk pencere düzeyinde barındırır
        // Sunucu işi sürdürdü: şerit rapor sunmuyor.
        var d = isOrnegi(durum: .calisiyor)
        d.guncelleme = "2026-11-23T10:59:00.000Z"
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: d)))
        io.yukleyici.yenile()
        #expect(await bekle { io.veri?.kayit.durum == .calisiyor })
        o.yanitUygula()
        #expect(!o.rapor.acik && o.rapor.kareler == nil && !m.raporAcik)
        io.durdur()
        #expect(m.seciliRapor == nil)
    }

    @Test func rapor_yalniz_tukenen_kontrolde_ve_metin_bilinmiyor() async {
        let m = await modelKur()
        var k = isOrnegi(durum: .hata, adimlar: adimlarOrnegi(.bitti, [.kontrol: .hata]), tukendi: true)
        k.hata = IsHatasi(adim: .kontrol, ileti: "x")
        let (io, o) = await kur(m, k)
        #expect(o.raporDugmesiGorunur && !o.rapor.acik)
        o.raporuAc()
        #expect(o.rapor.acik && o.rapor.metin == "satir 1\nsatir 2" && o.rapor.kareler?.anahtar == .kareler)
        o.raporuKapat()
        #expect(!o.rapor.acik && o.rapor.kareler == nil)
        io.durdur()

        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: k)))
        let io2 = m.isOturumu("is-2")
        io2.baslat()
        #expect(await bekle { io2.veri != nil })
        #expect(io2.uretimOturumu().rapor.metin == "rapor bilinmiyor")
        io2.durdur()

        let (io3, o3) = await kur(m, isOrnegi(durum: .durduruldu), ad: "is-3")
        o3.raporuAc()
        #expect(!o3.rapor.acik)                              // şerit rapor sunmuyorsa açılmaz
        io3.durdur()
    }
}

@Suite(.serialized) @MainActor
struct BittiOturumuTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()

    final class Kayit: @unchecked Sendable {
        var kopyalanan: [String] = []
        var gosterilen: [URL] = []
        var kopyaBasarili = true
    }

    func eylemler(_ k: Kayit, var_: Bool) -> BittiEylemleri {
        BittiEylemleri(klasorVar: { _ in var_ },
                       kopyala: { k.kopyalanan.append($0); return k.kopyaBasarili },
                       goster: { k.gosterilen.append($0) })
    }

    func kur(_ y: IsYaniti, _ e: BittiEylemleri) async -> (IsOturumu, BittiOturumu) {
        let m = StudyoModeli(api: api, uyu: saat.uyu)
        api.ekle("isOku", .tamam(durum: 200, veri: y))
        let io = m.isOturumu("is-1")
        io.baslat()
        #expect(await bekle { io.veri != nil })
        return (io, io.bittiOturumu(eylemler: e))
    }

    @Test func kare_uyarilari_satir_olarak_gorunur() async {
        #expect(BittiOturumu.kareUyariSatiri(KareUyarisi(zaman: 3.5, neden: "bulanık kare")) == "0:03 · bulanık kare")
        #expect(BittiOturumu.kareUyariSatiri(KareUyarisi(zaman: 75, neden: "kanca karası")) == "1:15 · kanca karası")
        #expect(BittiOturumu.kareUyariSatiri(KareUyarisi(zaman: 0, neden: "son bakış: kanca karesi kara")) == "son bakış: kanca karesi kara")
        #expect(BittiOturumu.kareUyariSatiri(KareUyarisi(zaman: .nan, neden: "x")) == "x")
        #expect(BittiOturumu.kareUyariSatiri(KareUyarisi(zaman: 2, neden: "  ")) == "0:02 · bilinmiyor")
        var k = isOrnegi(asama: .bitti, durum: .bitti, paket: "/p/is-1")
        k.kareUyarilari = [KareUyarisi(zaman: 3.5, neden: "bulanık kare"), KareUyarisi(zaman: 0, neden: "son bakış: kara")]
        let (io, o) = await kur(IsYaniti(kayit: k), eylemler(Kayit(), var_: true))
        #expect(o.kareUyarilari == ["0:03 · bulanık kare", "son bakış: kara"])
        io.durdur()
        let (io2, o2) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p/is-1")), eylemler(Kayit(), var_: true))
        #expect(o2.kareUyarilari.isEmpty)
        io2.durdur()
    }

    @Test func finder_ve_kopyala_paket_varsa() async {
        let k = Kayit()
        let (io, o) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p/is-1")), eylemler(k, var_: true))
        #expect(o.paketVar)
        o.finderdaGoster()
        #expect(k.gosterilen == [URL(fileURLWithPath: "/p/is-1")] && o.eylemSonucu == nil)
        o.yoluKopyala()
        #expect(k.kopyalanan == ["/p/is-1"] && o.eylemSonucu == EylemSonucu(tamam: true, ileti: "Kopyalandı"))
        k.kopyaBasarili = false
        o.yoluKopyala()
        #expect(o.eylemSonucu?.tamam == false && o.eylemSonucu?.ileti.hasPrefix("Kopyalanamadı:") == true)
        io.durdur()
    }

    @Test func klasor_yoksa_gorunur_hata_ve_acilmaz() async {
        let k = Kayit()
        let (io, o) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p/yok")), eylemler(k, var_: false))
        o.finderdaGoster()
        #expect(k.gosterilen.isEmpty)
        #expect(o.eylemSonucu == EylemSonucu(tamam: false, ileti: "Finder'da gösterilemedi: paket klasörü yok: /p/yok"))
        o.yoluKopyala()
        #expect(k.kopyalanan.isEmpty && o.eylemSonucu?.ileti == "Kopyalanamadı: paket klasörü yok: /p/yok")
        io.durdur()
    }

    @Test func paket_yoksa_finder_kopyala_yok_ve_video_yok_iletisi() async {
        let k = Kayit()
        let (io, o) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: nil)), eylemler(k, var_: true))
        #expect(!o.paketVar)
        o.finderdaGoster(); o.yoluKopyala()
        #expect(k.gosterilen.isEmpty && k.kopyalanan.isEmpty && o.eylemSonucu == nil)
        #expect(o.videoYokIletisi == "video bulunamadı: bu işin paketi yok")
        io.durdur()
        let (io2, o2) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "")), eylemler(k, var_: true))
        #expect(!o2.paketVar)
        io2.durdur()
    }

    @Test func yayin_metinleri_ve_bilinmiyor() async {
        let k = Kayit()
        let (io, o) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p"), ekranYazilari: [],
                                         yayin: nil), eylemler(k, var_: true))
        #expect(o.yayinMetinleri.bilinmiyor)
        io.durdur()
        let y = Yayin(basliklar: ["b1"], aciklama: "a", sabitYorum: "s")
        let (io2, o2) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p"), ekranYazilari: ["e"], yayin: y), eylemler(k, var_: true))
        #expect(o2.yayinMetinleri == YayinMetinleri(basliklar: ["b1"], aciklama: "a", sabitYorum: "s", ekranYazilari: ["e"], bilinmiyor: false))
        io2.durdur()
    }

    @Test func kapat_gorselleri_ve_raporu_birakir() async {
        let k = Kayit()
        let (io, o) = await kur(IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p")), eylemler(k, var_: true))
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("medya", .tamam(durum: 200, veri: MedyaYukleyiciTestleri.jpeg), kapi: kapi)
        o.kanca.baslat()
        o.raporuAc()
        await yarat()
        o.kapat()
        #expect(o.kanca.durum == .bos && o.kareler.durum == .bos && !o.rapor.acik && o.rapor.kareler == nil)
        kapi.ac()
        await yarat()
        #expect(o.kanca.durum == .bos)                           // geç sonuç yok sayıldı
        io.durdur()
    }

    @Test func paketlenmemis_isin_paketi_finder_kopyala_sunmaz() async {
        let k = Kayit()
        let (io, o) = await kur(IsYaniti(kayit: isOrnegi(asama: .uretim, durum: .calisiyor, paket: "/p/yarim")), eylemler(k, var_: true))
        #expect(!o.paketVar && !o.videoAcik && o.videoYokIletisi == "video bulunamadı: iş henüz bitmedi")
        o.finderdaGoster(); o.yoluKopyala()
        #expect(k.gosterilen.isEmpty && k.kopyalanan.isEmpty)
        io.durdur()
    }

    @Test func finder_hatasi_ve_klasor_denetimi() throws {
        #expect(finderdaGostermeHatasi("/yok/yok", klasorVar: { _ in false }) == "Finder'da gösterilemedi: paket klasörü yok: /yok/yok")
        #expect(finderdaGostermeHatasi("/x", klasorVar: { _ in true }) == nil)
        let d = FileManager.default.temporaryDirectory.appendingPathComponent("paket-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: d) }
        #expect(paketKlasoruVar(d.path) && finderdaGostermeHatasi(d.path) == nil)
        let dosya = d.appendingPathComponent("a.txt")
        try Data("x".utf8).write(to: dosya)
        #expect(!paketKlasoruVar(dosya.path))                       // dosya klasör değildir
        #expect(!paketKlasoruVar(d.appendingPathComponent("yok").path))
    }

    @Test func saat_bicimi_yalniz_saat() {
        let dilim = TimeZone(identifier: "Europe/Istanbul")!
        #expect(saatBicimi("2026-11-23T10:00:05.000Z", saatDilimi: dilim) == "13:00:05")
        #expect(tarihBicimi("2026-11-23T10:00:05.000Z", saatDilimi: dilim) == "23.11.2026 13:00:05")
        #expect(saatBicimi("bozuk") == "bozuk")
    }

    @Test func kilit_oynaticiyi_kapatir() async {
        let k = Kayit()
        let m = StudyoModeli(api: api, uyu: saat.uyu)
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(kilitli: true)))
        api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
        m.baslat()
        #expect(await bekle { m.durum != nil })
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p"))))
        let io = m.isOturumu("is-1")
        io.baslat()
        #expect(await bekle { io.veri != nil })
        #expect(!io.bittiOturumu(eylemler: eylemler(k, var_: true)).videoAcik)
        io.durdur()
        m.durdur()
    }

    @Test func palet_finder_yalniz_bitmis_paketli_isle() async {
        let m = StudyoModeli(api: api, uyu: saat.uyu)
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi(isler: [isOzetiOrnegi(ad: "is-1", durum: .bitti, asama: .bitti)])))
        api.ekle("turler", ApiSonuc<[TurBilgisi]>.tamam(durum: 200, veri: []))
        m.baslat()
        #expect(await bekle { m.durum != nil })
        m.rota = .isKaydi("is-1")
        api.ekle("isOku", .tamam(durum: 200, veri: IsYaniti(kayit: isOrnegi(asama: .bitti, durum: .bitti, paket: "/p/is-1"))))
        let io = m.isOturumu("is-1")
        #expect(m.seciliIsPaketi == nil)
        io.baslat()
        #expect(await bekle { io.veri != nil })
        #expect(m.seciliIsPaketi?.ad == "is-1" && m.seciliIsPaketi?.paket == "/p/is-1")
        let komutlar = paletKomutlari(durum: m.durum, isPaketi: m.seciliIsPaketi)
        #expect(komutlar.contains { $0.eylem == .finderdaGoster("/p/is-1") })
        m.rota = .yeni(oyun: nil)
        #expect(m.seciliIsPaketi == nil)
        m.rota = .isKaydi("is-1")
        io.durdur()
        #expect(m.seciliIsPaketi == nil)
        m.durdur()
    }
}

@Suite(.serialized) @MainActor
struct MedyaYukleyiciTestleri {
    let api = SahteAPI()
    static let jpeg = Data([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10])
    static let png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D])

    @Test func gecerli_jpeg_ve_png_hazir() async {
        api.ekle("medya", .tamam(durum: 200, veri: Self.jpeg))
        let y = MedyaYukleyici(api: api, ad: "is-1", anahtar: .kanca)
        y.baslat(); y.baslat()
        #expect(y.durum == .yukleniyor || y.durum == .hazir(Self.jpeg))
        #expect(await bekle { y.durum == .hazir(Self.jpeg) })
        #expect(api.cagri("medya") == 1)
        api.ekle("medya", .tamam(durum: 200, veri: Self.png))
        let p = MedyaYukleyici(api: api, ad: "is-1", anahtar: .kareler)
        p.baslat()
        #expect(await bekle { p.durum == .hazir(Self.png) })
    }

    @Test func tur_boyut_ve_ag_hatasi_gorsel_yuklenemedi() async {
        #expect(GORSEL_YUKLENEMEDI == "görsel yüklenemedi")
        #expect(!gorselVerisiGecerli(Data()))
        #expect(!gorselVerisiGecerli(Data("<html>".utf8)))                                  // tür
        #expect(!gorselVerisiGecerli(Self.jpeg + Data(count: GORSEL_EN_COK)))               // boyut
        #expect(gorselVerisiGecerli(Self.jpeg))
        api.ekle("medya", .tamam(durum: 200, veri: Data("<html>".utf8)))
        let a = MedyaYukleyici(api: api, ad: "is-1", anahtar: .kanca)
        a.baslat()
        #expect(await bekle { a.durum == .hata })
        api.ekle("medya", ApiSonuc<Data>.hata(durum: 404, ileti: "medya bulunamadı"))
        let b = MedyaYukleyici(api: api, ad: "is-1", anahtar: .kanca)
        b.baslat()
        #expect(await bekle { b.durum == .hata })
        // Hata sonrası yeniden denenebilir.
        api.ekle("medya", .tamam(durum: 200, veri: Self.jpeg))
        b.baslat()
        #expect(await bekle { b.durum == .hazir(Self.jpeg) })
    }

    static let kucukPNG = Data(base64Encoded: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")!

    static func buyukPNG(genislik: Int, yukseklik: Int) -> Data? {
        guard let b = CGContext(data: nil, width: genislik, height: yukseklik, bitsPerComponent: 8, bytesPerRow: 0,
                                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let g = { b.setFillColor(CGColor(red: 0.2, green: 0.4, blue: 0.8, alpha: 1)); b.fill(CGRect(x: 0, y: 0, width: genislik, height: yukseklik)); return b.makeImage() }()
        else { return nil }
        let veri = NSMutableData()
        guard let h = CGImageDestinationCreateWithData(veri, "public.png" as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(h, g, nil)
        return CGImageDestinationFinalize(h) ? veri as Data : nil
    }

    @Test func gorsel_cozme_gecerli_ve_bozuk() {
        let g = gorselCoz(Self.kucukPNG)
        #expect(g?.width == 1 && g?.height == 1)
        // Geçerli imza + bozuk gövde: `NSImage(data:)` bunu tembelce kabul edebilirdi; ImageIO nil verir.
        let bozukPNG = Self.png + Data(repeating: 0x41, count: 200)
        let bozukJPEG = Self.jpeg + Data(repeating: 0x41, count: 200)
        #expect(gorselVerisiGecerli(bozukPNG) && gorselVerisiGecerli(bozukJPEG))      // imza/boyut denetimini geçer
        #expect(gorselCoz(bozukPNG) == nil)
        #expect(gorselCoz(bozukJPEG) == nil)
        #expect(gorselCoz(Data()) == nil)
        // Büyük görsel küçültülür: üretilmiş 2400×1200 görsel varsayılan sınıra (1600 px) iner, en-boy oranı korunur.
        let buyuk = Self.buyukPNG(genislik: 2400, yukseklik: 1200)
        #expect(buyuk != nil)
        let kucuk = gorselCoz(buyuk ?? Data())
        #expect(kucuk != nil && max(kucuk!.width, kucuk!.height) <= 1600 && max(kucuk!.width, kucuk!.height) > 1000)
        #expect(kucuk?.width == 1600 && kucuk?.height == 800)
    }

    @Test func yeniden_yukle_yuklu_olsa_da_yeniden_ceker() async {
        api.ekle("medya", .tamam(durum: 200, veri: Self.png + Data(repeating: 0x41, count: 50)))
        let y = MedyaYukleyici(api: api, ad: "is-1", anahtar: .kanca)
        y.baslat()
        #expect(await bekle { if case .hazir = y.durum { return true } else { return false } })
        y.baslat()                                                  // yüklüyken sessizce hiçbir şey yapmaz
        #expect(api.cagri("medya") == 1)
        api.ekle("medya", .tamam(durum: 200, veri: Self.kucukPNG))
        y.yenidenYukle()
        #expect(y.durum == .yukleniyor)
        #expect(await bekle { y.durum == .hazir(Self.kucukPNG) })
        #expect(api.cagri("medya") == 2)
    }

    @Test func durdurma_yuklemeyi_iptal_eder_ve_sonucu_yok_sayar() async {
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("medya", .tamam(durum: 200, veri: Self.jpeg), kapi: kapi)
        let y = MedyaYukleyici(api: api, ad: "is-1", anahtar: .kanca)
        y.baslat()
        await yarat()
        y.durdur()
        #expect(y.durum == .bos)
        kapi.ac()
        #expect(await bekle { api.biten("medya") == 1 })
        await yarat()
        #expect(y.durum == .bos)                                                             // geç sonuç yazılmadı
    }
}
