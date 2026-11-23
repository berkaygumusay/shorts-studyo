import Foundation
import Testing
@testable import StudyoCekirdek

@MainActor
struct TekIstekTestleri {
    func istek(_ sayac: Sayac, kapi: Kapi? = nil, sonuc: ApiSonuc<Int>) -> @Sendable () async -> ApiSonuc<Int> {
        { sayac.artir(); await kapi?.bekle(); return sonuc }
    }

    @Test func cift_tik_tek_istek() async {
        let t = TekIstek()
        let sayac = Sayac()
        let kapi = Kapi()
        var basarilar: [Int] = []
        for _ in 0..<5 { t.gonder(istek(sayac, kapi: kapi, sonuc: .tamam(durum: 202, veri: 7))) { basarilar.append($0) } }
        #expect(t.bekliyor)
        #expect(await bekle { sayac.deger == 1 })
        await yarat()
        #expect(sayac.deger == 1)
        kapi.ac()
        #expect(await bekle { basarilar == [7] })
        await yarat()
        #expect(basarilar == [7] && sayac.deger == 1)
    }

    @Test func hata_kapiyi_acar_ve_ileti_gorunur() async {
        let t = TekIstek()
        let sayac = Sayac()
        var basari = 0
        t.gonder(istek(sayac, sonuc: .hata(durum: 409, ileti: "iş zaten var"))) { _ in basari += 1 }
        #expect(await bekle { t.hata != nil })
        #expect(t.hata == "iş zaten var" && t.hataDurumu == 409)
        #expect(!t.bekliyor)
        #expect(basari == 0)
        // Kapı açık: yeniden denenir, eski ileti temizlenir.
        let kapi = Kapi()
        t.gonder(istek(sayac, kapi: kapi, sonuc: .tamam(durum: 200, veri: 1))) { _ in basari += 1 }
        #expect(t.bekliyor && t.hata == nil && t.hataDurumu == nil)
        kapi.ac()
        #expect(await bekle { basari == 1 })
        #expect(sayac.deger == 2)
    }

    @Test func basari_anahtar_degisene_dek_kapali() async {
        let t = TekIstek()
        let sayac = Sayac()
        var basari = 0
        t.gonder(istek(sayac, sonuc: .tamam(durum: 200, veri: 1))) { _ in basari += 1 }
        #expect(await bekle { basari == 1 })
        #expect(t.bekliyor)   // başarıdan sonra da kapalı: kayıt henüz eski durumda
        t.gonder(istek(sayac, sonuc: .tamam(durum: 200, veri: 1))) { _ in basari += 1 }
        await yarat()
        #expect(sayac.deger == 1 && basari == 1)
        t.anahtarDegisti("yeni")
        #expect(!t.bekliyor)
        t.gonder(istek(sayac, sonuc: .tamam(durum: 200, veri: 1))) { _ in basari += 1 }
        #expect(await bekle { basari == 2 })
        #expect(sayac.deger == 2)
        t.anahtarDegisti("yeni")   // aynı anahtar kapıyı açmaz
        #expect(t.bekliyor)
        t.gonder(istek(sayac, sonuc: .tamam(durum: 200, veri: 1))) { _ in basari += 1 }
        await yarat()
        #expect(sayac.deger == 2)
    }

    @Test func eski_istegin_hatasi_yeni_istegin_kapisini_acmaz() async {
        let t = TekIstek()
        let sayac = Sayac()
        let eski = Kapi(), yeni = Kapi()
        t.gonder(istek(sayac, kapi: eski, sonuc: .hata(durum: 500, ileti: "eski"))) { _ in }
        #expect(await bekle { sayac.deger == 1 })
        t.anahtarDegisti("b")
        var basari = 0
        t.gonder(istek(sayac, kapi: yeni, sonuc: .tamam(durum: 200, veri: 1))) { _ in basari += 1 }
        #expect(await bekle { sayac.deger == 2 })
        eski.ac()
        await yarat()
        #expect(t.hata == nil && t.bekliyor)
        t.gonder(istek(sayac, sonuc: .tamam(durum: 200, veri: 1))) { _ in }
        await yarat()
        #expect(sayac.deger == 2)   // yeni istek sürerken kapı kapalı kaldı
        yeni.ac()
        #expect(await bekle { basari == 1 })
    }

    @Test func birakilan_istek_modeli_tutmaz() async {
        let kapi = Kapi()
        let sayac = Sayac()
        weak var zayif: TekIstek?
        do {
            let t = TekIstek()
            zayif = t
            t.gonder(istek(sayac, kapi: kapi, sonuc: .tamam(durum: 200, veri: 1))) { _ in }
            #expect(await bekle { sayac.deger == 1 })
        }
        #expect(await bekle { zayif == nil })
        kapi.ac()
    }
}
