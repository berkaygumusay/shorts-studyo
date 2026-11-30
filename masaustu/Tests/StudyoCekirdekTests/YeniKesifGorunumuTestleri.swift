import Foundation
import Testing
@testable import StudyoCekirdek

struct YeniKesifGorunumuTestleri {
    let turler = [
        KesifTuru(anahtar: "easter-egg", ad: "Easter egg", aciklama: "a", kilitli: false),
        KesifTuru(anahtar: "gizem", ad: "Gizem", aciklama: "b", kilitli: false),
        KesifTuru(anahtar: "ipucu", ad: "İpucu", aciklama: "c", kilitli: true),
    ]

    @Test func giris() {
        #expect(yeniKesifGorunumu(kesif: nil, sira: nil) == .giris)
    }

    @Test func kesifAsamasiDurumVeAdimTablosu() {
        let tablo: [(KesifDurumu, Int)] = [
            (.calisiyor, 0),
            (.oyunBekliyor, 0),
            (.turBekliyor, 0),
            (.taraniyor, 1),
            (.konuBekliyor, 4),
            (.hata, 0),
        ]
        let adimlar: [Adim?] = [nil] + Adim.allCases.map { Optional($0) }
        for (durum, beklenen) in tablo {
            #expect(kesifAsamasi(durum: durum, olaylar: []) == beklenen)
            for adim in adimlar {
                let olay = Olay(sira: 1, zaman: "", tur: .adim, adim: adim,
                                ileti: "Videoları ele → Konuları kümele → Hazır")
                #expect(kesifAsamasi(durum: durum, olaylar: [olay]) == beklenen,
                        "\(durum.rawValue), adım: \(String(describing: adim))")
            }
        }
    }

    @Test func kesif_calisiyor_sirada() {
        let s = Sira(calisan: "is-x", bekleyenler: ["kesif:k1"])
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.calisiyor), sira: s) == .calisiyor(sirada: true))
    }

    @Test func kesif_calisiyor_donen() {
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.calisiyor), sira: nil) == .calisiyor(sirada: false))
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.calisiyor), sira: Sira(calisan: "kesif:k1", bekleyenler: ["kesif:baska"])) == .calisiyor(sirada: false))
    }

    @Test func oyun_bekliyor() {
        let b = [Belirsiz(ad: "RDR", aciklama: "ilk"), Belirsiz(ad: "RDR2", aciklama: "ikinci")]
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.oyunBekliyor, belirsiz: b), sira: nil) == .oyunSecimi(b))
    }

    @Test func tur_bekliyor() {
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.turBekliyor, turler: turler), sira: nil) == .turSecimi(ornekOyun, turler))
    }

    @Test func taraniyor() {
        let k = kesifOrnegi(.taraniyor, turler: turler, secilenTur: "gizem")
        #expect(yeniKesifGorunumu(kesif: k, sira: nil) == .taraniyor(turAdi: "Gizem", sirada: false))
        // Tür listede yoksa anahtar gösterilir; hiç yoksa boş.
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.taraniyor, secilenTur: "x"), sira: nil) == .taraniyor(turAdi: "x", sirada: false))
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.taraniyor), sira: nil) == .taraniyor(turAdi: "", sirada: false))
    }

    @Test func taraniyor_sirada() {
        let k = kesifOrnegi(.taraniyor, turler: turler, secilenTur: "gizem")
        let s = Sira(calisan: "is-x", bekleyenler: ["kesif:k1"])
        #expect(yeniKesifGorunumu(kesif: k, sira: s) == .taraniyor(turAdi: "Gizem", sirada: true))
    }

    @Test func kesif_hata() {
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.hata, hata: "ajan yanıt vermedi"), sira: nil) == .hata("ajan yanıt vermedi"))
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.hata), sira: nil) == .hata("bilinmeyen hata"))
    }

    @Test func kesif_iptal_gri() {
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.hata, hata: "tarama aşaması iptal edildi"), sira: nil) == .iptalEdildi)
        #expect(yeniKesifGorunumu(kesif: kesifOrnegi(.hata, hata: "başlangıç aşaması iptal edildi"), sira: nil) == .iptalEdildi)
    }

    @Test func bos_metinde_ara_kapali() {
        #expect(!araEtkin(metin: "", diskAz: false, kilitli: false, bekliyor: false))
        #expect(!araEtkin(metin: "  \n\t ", diskAz: false, kilitli: false, bekliyor: false))
        #expect(araEtkin(metin: " rdr2 ", diskAz: false, kilitli: false, bekliyor: false))
    }

    @Test func disk_az_ara_kapali() {
        #expect(!araEtkin(metin: "rdr2", diskAz: true, kilitli: false, bekliyor: false))
    }

    @Test func kilitliyken_kapali() {
        #expect(!araEtkin(metin: "rdr2", diskAz: false, kilitli: true, bekliyor: false))
        #expect(!araEtkin(metin: "rdr2", diskAz: false, kilitli: false, bekliyor: true))
        #expect(!taramaEtkin(secilenTur: "gizem", turler: turler, kilitli: true, bekliyor: false))
        #expect(!taramaEtkin(secilenTur: "gizem", turler: turler, kilitli: false, bekliyor: true))
        #expect(taramaEtkin(secilenTur: "gizem", turler: turler, kilitli: false, bekliyor: false))
    }

    @Test func tarama_tur_secilmeden_kapali() {
        #expect(!taramaEtkin(secilenTur: nil, turler: turler, kilitli: false, bekliyor: false))
        #expect(!taramaEtkin(secilenTur: "yok", turler: turler, kilitli: false, bekliyor: false))
        #expect(!taramaEtkin(secilenTur: "ipucu", turler: turler, kilitli: false, bekliyor: false))
    }
}
