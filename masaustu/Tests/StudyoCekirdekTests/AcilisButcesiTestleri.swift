import Testing
@testable import StudyoCekirdek

struct AcilisButcesiTestleri {
    @Test func birden_fazla_araci_isteginin_suresi_butceden_duser() {
        var butce = AcilisButcesi(normalSinir: .seconds(60))
        var saat = Duration.zero
        #expect(butce.kalan(gecen: saat) == .seconds(60))
        saat += .seconds(20)
        butce.araciDurumuDegisti(true, gecen: saat)
        saat += .seconds(45)
        #expect(butce.kalan(gecen: saat) == .seconds(235))
        butce.araciDurumuDegisti(false, gecen: saat)
        #expect(butce.kalan(gecen: saat) == .seconds(40))
        saat += .seconds(10)
        butce.araciDurumuDegisti(true, gecen: saat)
        saat += .seconds(12)
        butce.araciDurumuDegisti(false, gecen: saat)
        #expect(butce.kalan(gecen: saat) == .seconds(30))
        saat += .seconds(30)
        #expect(butce.kalan(gecen: saat) == .zero)
    }

    @Test func biten_ve_suren_istekler_toplam_siniri_asamaz() {
        var butce = AcilisButcesi(normalSinir: .seconds(60))
        butce.araciDurumuDegisti(true, gecen: .seconds(5))
        #expect(butce.kalan(gecen: .seconds(299)) == .seconds(1))
        #expect(butce.kalan(gecen: .seconds(300)) == .zero)
        butce.araciDurumuDegisti(false, gecen: .seconds(299))
        #expect(butce.kalan(gecen: .seconds(299)) == .seconds(1))
        #expect(butce.kalan(gecen: .seconds(300)) == .zero)
    }

    @Test func butce_dolduktan_sonra_gelen_istek_sure_eklemez() {
        var butce = AcilisButcesi(normalSinir: .seconds(60))
        #expect(butce.kalan(gecen: .seconds(59)) == .seconds(1))
        butce.araciDurumuDegisti(true, gecen: .seconds(60))
        #expect(butce.kalan(gecen: .seconds(60)) == .zero)
        butce.araciDurumuDegisti(false, gecen: .seconds(90))
        #expect(butce.kalan(gecen: .seconds(90)) == .zero)
    }
}
