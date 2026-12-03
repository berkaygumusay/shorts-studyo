import Foundation
import Testing
@testable import StudyoCekirdek

struct CanliOlayCozumTestleri {
    private func coz(_ alanlar: String) throws -> Olay {
        try StudyoJSON.coz(Olay.self, Data(#"{"sira":0,"zaman":"2026-11-25T18:00:08Z","tur":"motor","ileti":"canlı"\#(alanlar)}"#.utf8))
    }

    @Test func bilinenEklerVeAcikKume() throws {
        let video = try coz(#","ek":{"cesit":"bulunan_video","id":"abcdefghijk","baslik":"Video","kanal":"Kanal","url":"https://www.youtube.com/watch?v=abcdefghijk","kucuk_resim_url":"https://example.invalid/kare"}"#)
        guard case .bulunanVideo(let bulunan)? = video.ek else { Issue.record("video eki yok"); return }
        #expect(bulunan.baslik == "Video")
        #expect(bulunan.kanal == "Kanal")
        #expect(bulunan.kucukResimURL == URL(string: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg"))
        let asama = try coz(#","ek":{"cesit":"kesif_asamasi","asama":"yeni-asama"}"#)
        #expect(asama.ek == .kesifAsamasi("yeni-asama"))
        let kare = try coz(#","ek":{"cesit":"son_kare","medya_anahtari":"son-kare","uretim_zamani":"2026-11-25T18:00:07.950Z"}"#)
        #expect(kare.ek == .sonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:07.950Z"))
        let ses = try coz(#","ek":{"cesit":"ses_zarfi","ornek_araligi_ms":50,"tepe_degerleri":[0,0.5,1]}"#)
        #expect(ses.ek == .sesZarfi(aralikMs: 50, tepeler: [0, 0.5, 1]))
        let yeniEk = try coz(#","ek":{"cesit":"gelecek","bilgi":[1,2]}"#)
        #expect(yeniEk.ek == .bilinmeyen("gelecek"))
        #expect(try StudyoJSON.coz(Olay.self, JSONEncoder().encode(kare)) == kare)
    }

    @Test(arguments: [
        #"{"cesit":"bulunan_video","id":"abcdefghijk","baslik":3}"#,
        #"{"cesit":"kesif_asamasi"}"#,
        #"{"cesit":"son_kare","medya_anahtari":"../son-kare","uretim_zamani":"2026-11-25T18:00:08Z"}"#,
        #"{"cesit":"son_kare","medya_anahtari":"son-kare","uretim_zamani":"dün"}"#,
        #"{"cesit":"ses_zarfi","ornek_araligi_ms":0,"tepe_degerleri":[0.5]}"#,
        #"{"cesit":"ses_zarfi","ornek_araligi_ms":50,"tepe_degerleri":["x"]}"#,
        #"{"cesit":2}"#, #"[]"#, #"null"#,
    ])
    func bozukEkOlayiDusurmez(ek: String) throws {
        let olay = try coz(#","ek":\#(ek),"ilerleme":{"yuzde":40,"kalan_sure_tahmini_ms":null}"#)
        #expect(olay.ek == nil)
        #expect(olay.ilerleme == OlayIlerlemesi(yuzde: 40))
        #expect(olay.ileti == "canlı")
    }

    @Test func ilerlemeNullVeBozukAlanlar() throws {
        let bos = try coz(#","ilerleme":{"yuzde":null,"kalan_sure_tahmini_ms":null}"#)
        #expect(bos.ilerleme == OlayIlerlemesi())
        let yari = try coz(#","ilerleme":{"yuzde":"40","kalan_sure_tahmini_ms":500.5}"#)
        #expect(yari.ilerleme == OlayIlerlemesi(kalanSureTahminiMs: 500.5))
        let bozuk = try coz(#","ilerleme":2"#)
        #expect(bozuk.ilerleme == nil)
    }

    @Test func sesZarfiAltiYuzleSinirliVeTepelerKirpilir() throws {
        let tepeler = (["-0.5", "1.3"] + Array(repeating: "0.5", count: 599)).joined(separator: ",")
        let olay = try coz(#","ek":{"cesit":"ses_zarfi","ornek_araligi_ms":50,"tepe_degerleri":[\#(tepeler)]}"#)
        #expect(olay.ek == .sesZarfi(aralikMs: 50, tepeler: [0, 1] + Array(repeating: 0.5, count: 598)))
    }

    @Test func kesifKaydiYeniAlanlariCozebilir() throws {
        let kayit = try StudyoJSON.coz(Kesif.self, Data(#"{"kimlik":"k1","girdi":"x","durum":"taraniyor","belirsiz":[],"turler":[],"konular":[],"reddedilen":[],"olusturma":"t","kesif_asamasi":"yeni","tarama_baslangici":"2026-11-25T18:00:08Z","hata_asamasi":"dogrulama","kalan_sure_tahmini_ms":3000.5}"#.utf8))
        #expect(kayit.kesifAsamasi == "yeni")
        #expect(kayit.taramaBaslangici == "2026-11-25T18:00:08Z")
        #expect(kayit.hataAsamasi == "dogrulama")
        #expect(kayit.kalanSureTahminiMs == 3000.5)
        #expect(try StudyoJSON.coz(Kesif.self, ornek("kesif-tur-bekliyor.json")).kesifAsamasi == nil)
    }
}

@MainActor
struct CanliSurecTestleri {
    private func blok(_ olay: Olay) throws -> [UInt8] {
        let kimlik = olay.sira == 0 ? "" : "id: \(olay.sira)\n"
        let json = String(decoding: try JSONEncoder().encode(olay), as: UTF8.self)
        return Array("\(kimlik)event: olay\ndata: \(json)\n\n".utf8)
    }

    @Test func kesifOturumuCanliVeriyiYetenekleGosterir() async throws {
        try await kesifCanliSenaryosu(yetenekVar: true)
    }

    @Test func kesifOturumuYeteneksizCanliVeriGostermez() async throws {
        try await kesifCanliSenaryosu(yetenekVar: false)
    }

    private func kesifCanliSenaryosu(yetenekVar: Bool) async throws {
        let api = SahteAPI()
        let akisCifti = AsyncThrowingStream<[UInt8], Error>.makeStream()
        let gonder = akisCifti.continuation
        api.kaynak = SahteKaynak([.akis(akisCifti.stream)])
        let model = StudyoModeli(api: api)
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: yetenekVar ? ["canli_surec"] : [])))
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi()))
        model.baslat()
        defer { gonder.finish() }
        defer { model.durdur() }
        let tamam1 = await bekle { api.biten("yetenekler") == 1 && (!yetenekVar || model.yetenek("canli_surec")) }
        try #require(tamam1)
        let kayit = Kesif(kimlik: "k1", girdi: "x", durum: .taraniyor, olusturma: "t", kesifAsamasi: "dogrulama", kalanSureTahminiMs: 20_000)
        api.ekle("kesifOku", .tamam(durum: 200, veri: kayit))
        let oturum = model.kesifOturumu("k1")
        oturum.baslat()
        defer { oturum.durdur() }
        let tamam2 = await bekle { oturum.veri != nil }
        try #require(tamam2)
        #expect(oturum.asama == (yetenekVar ? "dogrulama" : nil))
        #expect(((oturum.kalanSure(simdi: .now) ?? 0) > 10) == yetenekVar)

        var olaylar = [Olay(sira: 0, zaman: "2026-11-25T18:00:08Z", tur: .motor, ileti: "eski", ek: .kesifAsamasi("tarama"))]
        gonder.yield(try blok(olaylar[0]))
        let tamam3 = await bekle { oturum.yukleyici.canli.asama != nil }
        try #require(tamam3)
        #expect(oturum.asama == (yetenekVar ? "dogrulama" : nil))

        olaylar = (0..<26).map { sira in
            let id = String(format: "video%06d", sira)
            return Olay(sira: sira + 1, zaman: Date.now.ISO8601Format(), tur: .motor, ileti: "bulundu",
                        ek: .bulunanVideo(BulunanVideo(id: id, baslik: id, kanal: "Kanal", url: "https://example.invalid", kucukResimUrl: "https://example.invalid")))
        }
        var yineleme = olaylar[10]
        yineleme.sira = 27
        olaylar.append(yineleme)
        olaylar.append(Olay(sira: 0, zaman: Date.now.addingTimeInterval(1).ISO8601Format(), tur: .ajan, ileti: "sıralama",
                            ilerleme: OlayIlerlemesi(yuzde: 40, kalanSureTahminiMs: 4_000), ek: .kesifAsamasi("siralama")))
        gonder.yield(try olaylar.flatMap { try blok($0) })
        let tamam4 = await bekle { oturum.yukleyici.canli.ilerleme?.deger.yuzde == 40 }
        try #require(tamam4)
        #expect(oturum.asama == (yetenekVar ? "siralama" : nil))
        #expect(oturum.yuzde == (yetenekVar ? 40 : nil))
        #expect(oturum.bulunanVideolar.map(\.id) == (yetenekVar ? (2..<26).map { String(format: "video%06d", $0) } : []))
        if yetenekVar {
            let kalan = try #require(oturum.kalanSure(simdi: .now))
            #expect(kalan > 0 && kalan <= 4)
            #expect(oturum.kalanSure(simdi: .now.addingTimeInterval(99)) == 0)
        } else {
            #expect(oturum.kalanSure(simdi: .now) == nil)
        }
        let bilinmeyen = Olay(sira: 0, zaman: Date.now.ISO8601Format(), tur: .motor, ileti: "tahmin yok",
                              ilerleme: OlayIlerlemesi())
        gonder.yield(try blok(bilinmeyen))
        let tamam5 = await bekle { oturum.yukleyici.canli.ilerleme?.deger == OlayIlerlemesi() }
        try #require(tamam5)
        #expect(oturum.yuzde == nil)
        #expect(((oturum.kalanSure(simdi: .now) ?? 0) > 10) == yetenekVar)
        #expect(api.cagri("kesifOku") == 1)
    }

    @Test func numarasizOlaylarGunlukVeBaglantiImleciniDegistirmez() async throws {
        let olay = Olay(sira: 0, zaman: "2026-11-25T18:00:08Z", tur: .motor, ileti: "render",
                        ilerleme: OlayIlerlemesi(yuzde: 40), ek: .sonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:08Z"))
        let kaynak = SahteKaynak([.parcalar([olayBlogu(8) + (try blok(olay))], hataIle: true)])
        let akis = OlayAkisi(kaynak: kaynak, uyu: { _ in })
        akis.baslat()
        defer { akis.durdur() }
        let tamam6 = await bekle { kaynak.sonralar.count >= 2 && akis.canli.sonKare != nil }
        try #require(tamam6)
        #expect(kaynak.sonralar.prefix(2).elementsEqual([0, 8]))
        #expect(akis.olaylar.map(\.sira) == [8])
        #expect(akis.canli.ilerleme?.deger.yuzde == 40)
    }

    @Test func numaraliSesZarfiAyniIsinYenidenAcilmasindaKorunur() async throws {
        let gecmis = OlayGecmisi()
        let zaman = "2026-11-25T18:00:08Z"
        let ses = Olay(sira: 8, zaman: zaman, tur: .motor, ileti: "anlatım ses zarfı", ek: .sesZarfi(aralikMs: 50, tepeler: [0.5]))
        let kare = Olay(sira: 0, zaman: zaman, tur: .motor, ileti: "render", ek: .sonKare(anahtar: "son-kare", zaman: zaman))
        let kaynak = SahteKaynak([.parcalar([try blok(ses) + blok(kare)], hataIle: false)])
        let ilk = OlayAkisi(kaynak: kaynak, gecmis: gecmis)
        ilk.baslat()
        defer { ilk.durdur() }
        let tamam7 = await bekle { ilk.canli.sesZarfi == [0.5] && ilk.canli.sonKare != nil }
        try #require(tamam7)
        ilk.durdur()

        let sonrakiKaynak = SahteKaynak([])
        let sonraki = OlayAkisi(kaynak: sonrakiKaynak, gecmis: gecmis)
        sonraki.baslat()
        defer { sonraki.durdur() }
        let tamam8 = await bekle { sonrakiKaynak.sonralar == [8] }
        try #require(tamam8)
        #expect(sonraki.canli.sesZarfi == [0.5])
        #expect(sonraki.canli.sonKare == nil)
    }

    private func sonKareJPEG() throws -> Data {
        try #require(Data(base64Encoded: "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAEAAQBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAABP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AO//Z"))
    }

    @Test func mesgulkenYalnizEnYeniKareyiTamamlanincaYukler() async throws {
        let api = SahteAPI()
        let jpeg = try sonKareJPEG()
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("isMedyasi", ApiSonuc<Data>.hata(durum: 404, ileti: "kare yok"), kapi: kapi)
        api.ekle("isMedyasi", .tamam(durum: 200, veri: jpeg))
        let yukleyici = SonKareYukleyici(api: api, ad: "is-1")
        let son = SonKare(anahtar: "kare-2", zaman: "2026-11-25T18:00:12Z")

        yukleyici.yukle(SonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:08Z"))
        try #require(await bekle { api.cagri("isMedyasi") == 1 })
        yukleyici.yukle(SonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:10Z"))
        yukleyici.yukle(son)
        yukleyici.yukle(son)
        yukleyici.yukle(SonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:11Z"))
        await yarat()
        #expect(api.cagri("isMedyasi") == 1)

        kapi.ac()
        try #require(await bekle { !yukleyici.yukleniyor })
        #expect(api.cagri("isMedyasi") == 2)
        #expect(yukleyici.gosterilen == son)
    }

    @Test func sonKareHataVeIptaldeOncekiJpegiKorur() async throws {
        let api = SahteAPI()
        let jpeg = try sonKareJPEG()
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("isMedyasi", .tamam(durum: 200, veri: jpeg))
        api.ekle("isMedyasi", .tamam(durum: 200, veri: Data([0xFF, 0xD8, 0xFF])))
        api.ekle("isMedyasi", .tamam(durum: 200, veri: jpeg), kapi: kapi, iptaliYoksay: true)
        let yukleyici = SonKareYukleyici(api: api, ad: "is-1")
        let ilk = SonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:08Z")
        yukleyici.yukle(ilk)
        let tamam9 = await bekle { yukleyici.gosterilen == ilk && !yukleyici.yukleniyor }
        try #require(tamam9)
        #expect(yukleyici.gorsel != nil)

        yukleyici.yukle(SonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:10Z"))
        let tamam10 = await bekle { api.biten("isMedyasi") == 2 && !yukleyici.yukleniyor }
        try #require(tamam10)
        #expect(yukleyici.gosterilen == ilk)

        yukleyici.yukle(SonKare(anahtar: "son-kare", zaman: "2026-11-25T18:00:12Z"))
        let tamam11 = await bekle { api.cagri("isMedyasi") == 3 }
        try #require(tamam11)
        let bekleyen = SonKare(anahtar: "kare-2", zaman: "2026-11-25T18:00:14Z")
        yukleyici.yukle(bekleyen)
        #expect(api.cagri("isMedyasi") == 3)
        yukleyici.durdur()
        let tamam12 = await bekle { api.biten("isMedyasi") == 3 && !yukleyici.yukleniyor }
        try #require(tamam12)
        #expect(yukleyici.gosterilen == ilk)
        #expect(api.cagri("isMedyasi") == 3)

        api.ekle("isMedyasi", .tamam(durum: 200, veri: jpeg))
        yukleyici.yukle(bekleyen)
        try #require(await bekle { !yukleyici.yukleniyor })
        #expect(api.cagri("isMedyasi") == 4)
        #expect(yukleyici.gosterilen == bekleyen)
    }
}
