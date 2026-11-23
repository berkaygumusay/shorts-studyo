import Foundation
import Testing
@testable import StudyoCekirdek

struct KonuSecimiTestleri {
    let a = konuOrnegi("a"), b = konuOrnegi("b"), soluk = konuOrnegi("s", tiklanabilir: false)

    @Test func tiklanamayan_secilemez() {
        var s = KonuSecimi()
        s.sec(soluk)
        #expect(s.secili == nil)
        s.sec(a)
        #expect(s.secili == "a")
        s.sec(soluk)
        #expect(s.secili == "a")
        s.sec(b)
        #expect(s.secili == "b")
    }

    @Test func devam_disk_az_kilitli_bekliyor_kapali() {
        let k = kesifOrnegi(.konuBekliyor, konular: [a, b])
        var s = KonuSecimi()
        #expect(!s.devamEtkin(kesif: k, kilitli: false, diskAz: false, bekliyor: false))
        s.sec(a)
        #expect(s.devamEtkin(kesif: k, kilitli: false, diskAz: false, bekliyor: false))
        #expect(!s.devamEtkin(kesif: k, kilitli: true, diskAz: false, bekliyor: false))
        #expect(!s.devamEtkin(kesif: k, kilitli: false, diskAz: true, bekliyor: false))
        #expect(!s.devamEtkin(kesif: k, kilitli: false, diskAz: false, bekliyor: true))
    }

    @Test func secim_kesif_degisince_duser() {
        var s = KonuSecimi()
        s.sec(a)
        s.kesifGuncellendi(kesifOrnegi(.konuBekliyor, konular: [a, b]))
        #expect(s.secili == "a")
        s.kesifGuncellendi(kesifOrnegi(.konuBekliyor, konular: [b]))
        #expect(s.secili == nil)
        s.sec(b)
        s.kesifGuncellendi(kesifOrnegi(.konuBekliyor, konular: [konuOrnegi("b", tiklanabilir: false)]))
        #expect(s.secili == nil)
    }

    @Test func tiklanabilir_konu_yok_devam_kapali() {
        let k = kesifOrnegi(.konuBekliyor, konular: [soluk])
        var s = KonuSecimi()
        s.sec(soluk)
        #expect(!s.devamEtkin(kesif: k, kilitli: false, diskAz: false, bekliyor: false))
        // Seçim sunucudaki listede yoksa (eski seçim) devam kapalı kalır.
        s.sec(a)
        #expect(!s.devamEtkin(kesif: k, kilitli: false, diskAz: false, bekliyor: false))
    }
}
