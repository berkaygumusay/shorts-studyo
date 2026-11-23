import Foundation
import Testing
@testable import StudyoCekirdek

@MainActor
struct TaslakDeposuTestleri {
    @Test func yaz_al_sil() {
        let d = TaslakDeposu()
        #expect(d.al("a") == nil)
        d.yaz("a", sha: "s1", metin: "m1")
        #expect(d.al("a") == TaslakDeposu.Giris(sha: "s1", metin: "m1", gonderilen: nil))
        d.sil("a")
        #expect(d.al("a") == nil)
        d.sil("yok")
    }

    @Test func gonderilen_verilmezse_korunur() {
        let d = TaslakDeposu()
        d.yaz("a", sha: "s1", metin: "m1", gonderilen: "g")
        d.yaz("a", sha: "s2", metin: "m2")
        #expect(d.al("a") == TaslakDeposu.Giris(sha: "s2", metin: "m2", gonderilen: "g"))
        d.yaz("a", sha: "s3", metin: "m3", gonderilen: "h")
        #expect(d.al("a")?.gonderilen == "h")
        d.yaz("a", sha: "s4", metin: "m4", gonderilen: .some(nil))   // açıkça temizle
        #expect(d.al("a")?.gonderilen == nil)
    }

    @Test func isler_birbirinden_ayri_ve_depolar_ayri() {
        let d = TaslakDeposu(), e = TaslakDeposu()
        d.yaz("a", sha: "1", metin: "x")
        d.yaz("b", sha: "2", metin: "y")
        #expect(d.al("a")?.metin == "x" && d.al("b")?.metin == "y")
        #expect(e.al("a") == nil)   // yalnız bellek: örnekler arası paylaşım yok
    }

    @Test func diske_yazmaz() {
        let ad = "taslak-deposu-testi-\(UUID().uuidString)"
        let d = TaslakDeposu()
        d.yaz(ad, sha: "1", metin: "gizli-metin-\(ad)")
        let tum = UserDefaults.standard.dictionaryRepresentation()
        #expect(!tum.keys.contains { $0.contains(ad) })
        #expect(!String(describing: tum).contains("gizli-metin-\(ad)"))
    }
}
