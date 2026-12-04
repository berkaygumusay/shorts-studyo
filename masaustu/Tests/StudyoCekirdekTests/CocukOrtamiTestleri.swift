import Foundation
import Testing
@testable import StudyoCekirdek

struct CocukOrtamiTestleri {
    let depo = URL(fileURLWithPath: "/depo/x")

    func ortam(_ surec: [String: String], ayar: StudyoAyarlari = StudyoAyarlari(), kip: SunucuKipi = .motor) -> [String: String] {
        cocukOrtami(surec: surec, ayarlar: ayar, depo: depo, ev: "/Users/ben", kip: kip)
    }

    @Test func gizli_degiskenler_gecmez_PATH_sabit() {
        let o = ortam(["GIZLI": "1", "CARTESIA_API_KEY": "x", "PATH": "/tuhaf", "HOME": "/Users/ben"])
        #expect(o["GIZLI"] == nil)
        #expect(o["CARTESIA_API_KEY"] == nil)
        #expect(o["PATH"] == "/Users/ben/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin")
        #expect(o["HOME"] == "/Users/ben")
    }

    @Test func izinli_degiskenler_aynen_gecer() {
        let o = ortam(["MOTOR_ISLER": "/g/isler", "UV_OFFLINE": "1", "ARAYUZ_TEST": "1", "MOTOR_DEPO": "/d", "LANG": "tr_TR.UTF-8", "TMPDIR": "/t/"])
        #expect(o["MOTOR_ISLER"] == "/g/isler")
        #expect(o["UV_OFFLINE"] == "1")
        #expect(o["ARAYUZ_TEST"] == "1")
        #expect(o["MOTOR_DEPO"] == "/d")
        #expect(o["LANG"] == "tr_TR.UTF-8")
        #expect(o["TMPDIR"] == "/t/")
    }

    @Test func sunucu_ortami_ve_sirlar() {
        // Süreçte sır ya da sahte fd bildirim anahtarı olsa bile çocuğa geçmez.
        let surec = ["HOME": "/Users/ben", "USER": "ben", "LOGNAME": "ben", "ANTHROPIC_API_KEY": "gizli", "CLAUDE_CODE_OAUTH_TOKEN": "gizli",
                     "CARTESIA_API_KEY": "gizli", "ANTHROPIC_AUTH_TOKEN": "gizli", "STUDYO_SIR_FD": "9"]
        let o = ortam(surec)
        #expect(o["HOME"] == "/Users/ben" && o["USER"] == "ben" && o["LOGNAME"] == "ben")
        #expect(o["PATH"]?.contains("/usr/bin") == true && o["PATH"]?.contains("/opt/homebrew/bin") == true)
        #expect(o["ARAYUZ_TEST"] == nil, "test kipi kendiliğinden açılmaz; gerçek ajan onu reddeder")
        for ad in ["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "CARTESIA_API_KEY", "ANTHROPIC_AUTH_TOKEN"] { #expect(o[ad] == nil, "\(ad)") }
        #expect(!o.values.contains("gizli"))
        #expect(o["STUDYO_SIR_FD"] == nil)
        #expect(ortam(surec, kip: .duman)["STUDYO_SIR_FD"] == nil)
        // HOME eksikse ev dizini verilir
        #expect(ortam([:])["HOME"] == "/Users/ben")
    }

    /// Sahte kip kaldırıldı: üst süreçte tanımlı olsa bile çocuğa ne ARAYUZ_AJAN ne ARAYUZ_SENARYO geçer; ayarda da karşılığı yoktur.
    @Test func sahte_kip_degiskenleri_cocuga_gecmez() {
        for surec in [["ARAYUZ_AJAN": "sahte", "ARAYUZ_SENARYO": "/ortam/senaryo"], ["ARAYUZ_AJAN": "gercek", "ARAYUZ_SENARYO": ""],
                      ["ARAYUZ_AJAN": "", "ARAYUZ_SENARYO": "/x"], ["ARAYUZ_AJAN": "sahte2"], [:]] {
            for kip in [SunucuKipi.motor, .duman] {
                let o = ortam(surec, kip: kip)
                #expect(o["ARAYUZ_AJAN"] == nil, "\(surec) \(kip)")
                #expect(o["ARAYUZ_SENARYO"] == nil, "\(surec) \(kip)")
            }
        }
        // eski ayar değeri ("sahte") StudyoAyarlari'nda artık yoktur; okunan ayar hiçbir ortam değişkeni üretmez
        let geriKalan = geciciAlan { d -> [String: String] in
            d.set("sahte", forKey: "studyo.ajanKipi")
            d.set("/eski", forKey: "studyo.senaryoDizini")
            return ortam([:], ayar: StudyoAyarlari.oku(d))
        }
        #expect(geriKalan["ARAYUZ_AJAN"] == nil && geriKalan["ARAYUZ_SENARYO"] == nil)
        #expect(!geriKalan.values.contains("sahte"))
    }

    @Test func duman_kilitle_yalniz_duman_kipinde() {
        let s = ["DUMAN_KILITLE_SN": "5"]
        #expect(ortam(s, kip: .motor)["DUMAN_KILITLE_SN"] == nil)
        #expect(ortam(s, kip: .duman)["DUMAN_KILITLE_SN"] == "5")
    }

    @Test func oncelik_ortam_ayar_varsayilan() {
        var ayar = StudyoAyarlari()
        ayar.port = 4400
        #expect(ortam(["ARAYUZ_PORT": "5000"], ayar: ayar)["ARAYUZ_PORT"] == "5000")
        #expect(ortam([:], ayar: ayar)["ARAYUZ_PORT"] == "4400")
        #expect(ortam([:])["ARAYUZ_PORT"] == "4317")
    }

    @Test func gecersiz_ortam_portu_sunucuya_aynen_gecer() {
        var ayar = StudyoAyarlari()
        ayar.port = 4400
        #expect(ortam(["ARAYUZ_PORT": "abc"], ayar: ayar)["ARAYUZ_PORT"] == "abc")
        #expect(ortam(["ARAYUZ_PORT": "70000"], ayar: ayar)["ARAYUZ_PORT"] == "70000")
        #expect(ortam(["ARAYUZ_PORT": ""], ayar: ayar)["ARAYUZ_PORT"] == "4400")
    }

    @Test func sunucu_kipi() {
        #expect(sunucuKipiCoz([:]) == .success(.motor))
        #expect(sunucuKipiCoz(["STUDYO_SUNUCU": "duman", "ARAYUZ_TEST": "1", "UV_OFFLINE": "1"]) == .success(.duman))
        for eksik in ["ARAYUZ_TEST", "UV_OFFLINE"] {
            var o = ["STUDYO_SUNUCU": "duman", "ARAYUZ_TEST": "1", "UV_OFFLINE": "1"]
            o[eksik] = nil
            guard case .failure(let h) = sunucuKipiCoz(o) else { Issue.record("\(eksik) eksikken hata beklenirdi"); continue }
            #expect(h.tur == .dumanKosulu)
        }
        guard case .failure(let h) = sunucuKipiCoz(["STUDYO_SUNUCU": "baska"]) else { Issue.record("hata beklenirdi"); return }
        #expect(h.tur == .dumanKosulu)
    }

    @Test func ayarlar_gidis_donus() {
        geciciAlan { d in
            #expect(StudyoAyarlari.oku(d) == StudyoAyarlari())
            var a = StudyoAyarlari()
            a.port = 4400
            a.yaz(d)
            #expect(d.integer(forKey: "studyo.port") == 4400)
            #expect(StudyoAyarlari.oku(d) == a)
            StudyoAyarlari().yaz(d)
            #expect(d.object(forKey: "studyo.port") == nil)
        }
    }

    @Test func komutlar() {
        let depo = URL(fileURLWithPath: "/depo/x")
        let m = SunucuKomutu.motor(depo: depo, ortam: ["A": "b", "MOTOR_DEPO": "../veri", "MOTOR_ISLER": "/isler"])
        #expect(m.calistirilabilir.path == "/bin/bash")
        #expect(m.argumanlar == ["/depo/x/masaustu/sunucu-bekcisi.sh", "/depo/x/motor.sh", "arayuz"])
        #expect(m.ortam == ["A": "b", "MOTOR_DEPO": "../veri", "MOTOR_ISLER": "/isler"])
        #expect(m.dizin.path == "/depo/x")
        let d = SunucuKomutu.duman(depo: depo, ortam: [:])
        #expect(d.argumanlar == ["/depo/x/masaustu/sunucu-bekcisi.sh", "npm", "--prefix", "/depo/x/arayuz", "run", "duman:sunucu"])
    }

    @Test func siniflandirma_yalniz_son_satirlara_bakar() {
        let eski = ["eski: port 4317 kullanımda"] + (0..<12).map { "satır \($0)" }
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: eski).tur == .diger)          // 13. satır geride kaldı
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: Array(eski.dropFirst()) + ["port kullanımda"]).tur == .portKullanimda)
    }

    @Test func hazirdiktan_sonra_cokme_port_cakismasi_degildir() {
        let h = acilisHatasiSiniflandir(kod: 1, stderr: ["port 4317 kullanımda"], hazirdiktanSonra: true)
        #expect(h.tur == .diger)
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: ["arayuz zaten açık"], hazirdiktanSonra: true).tur == .diger)
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: ["x/.arayuz.kilitli"], hazirdiktanSonra: true).tur == .kilit)
    }

    @Test func eel_tasima_uyarilari_yalniz_acilista_siniflandirilir() {
        let ornekler: [(satir: String, tur: AcilisHatasi.Tur, ileti: String, komutlar: [String])] = [
            (
                "EEL verisi eski konumda; önce python3 bin/eel_tasi.py --kuru, sonra --uygula",
                .eelEskiKonum,
                "EEL verisi eski konumda. Terminalde depo kökünde önce denetle, sonra taşı. Uygulama taşımayı kendisi yapmaz.",
                ["python3 bin/eel_tasi.py --kuru", "python3 bin/eel_tasi.py --uygula"]
            ),
            (
                "EEL verisi iki konumda; eski ve yeni kökü elle karşılaştır, sonra bin/eel_tasi.py --kuru",
                .eelIkiKonum,
                "EEL verisi hem eski hem yeni konumda. Eski ve yeni kökü elle karşılaştır, sonra denetle. Uygulama hiçbir şeyi silmez ya da taşımaz.",
                ["python3 bin/eel_tasi.py --kuru"]
            ),
            (
                "EEL taşıması yarım kaldı; python3 bin/eel_tasi.py --geri",
                .eelYarimTasima,
                "EEL taşıması yarım kalmış. Terminalde depo kökünde taşımayı geri al. Uygulama bunu kendisi yapmaz.",
                ["python3 bin/eel_tasi.py --geri"]
            ),
        ]
        let depoSatiri = "Denetlenen depo (MOTOR_DEPO): /depo/ornek-depo"
        for (satir, tur, ileti, komutlar) in ornekler {
            let varsayilan = acilisHatasiSiniflandir(kod: 1, stderr: [satir])
            #expect(varsayilan == AcilisHatasi(tur: tur, ileti: ileti, satirlar: [satir], komutlar: komutlar))
            #expect(varsayilan.ekBilgi == nil)
            let stderr = ["arayuz: \(satir)", depoSatiri]
            let hata = acilisHatasiSiniflandir(kod: 1, stderr: stderr)
            #expect(hata == AcilisHatasi(tur: tur, ileti: ileti, satirlar: stderr, komutlar: komutlar, ekBilgi: depoSatiri))
            #expect(hata.yenidenDenenebilir)
            #expect(acilisHatasiSiniflandir(kod: 1, stderr: stderr + ["arayuz zaten açık"]).tur == tur)
            #expect(acilisHatasiSiniflandir(kod: 1, stderr: stderr + ["kanallar/easter-egg-lab/isler/.arayuz.kilitli var"]).tur == .kilit)
            let durdu = acilisHatasiSiniflandir(kod: 1, stderr: stderr, hazirdiktanSonra: true)
            #expect(durdu.tur == .diger && durdu.komutlar.isEmpty && durdu.ekBilgi == nil)
        }
    }

    @Test func eel_kok_hatalari_yalniz_eslesen_satiri_gosterir() {
        let ornekler = [
            "EEL taşıma bildirimi okunamadı",
            "EEL kökü sembolik bağ ya da dizin olmayan bir girdi içeriyor: /depo/kanallar/easter-egg-lab",
            "EEL veri kökleri denetlenemedi: /depo/isler",
        ]
        let depoSatiri = "Denetlenen depo (MOTOR_DEPO): /depo/ornek-depo"
        for satir in ornekler {
            let varsayilan = acilisHatasiSiniflandir(kod: 1, stderr: [satir])
            #expect(varsayilan == AcilisHatasi(tur: .eelKokHatasi, ileti: satir, satirlar: [satir]))
            #expect(varsayilan.ekBilgi == nil)
            let stderr = ["arayuz: \(satir)\u{07}", "sonraki ayrıntı", depoSatiri + "\t"]
            let hata = acilisHatasiSiniflandir(kod: 1, stderr: stderr)
            #expect(hata == AcilisHatasi(tur: .eelKokHatasi, ileti: "arayuz: \(satir)", satirlar: stderr, ekBilgi: depoSatiri))
            #expect(acilisHatasiSiniflandir(kod: 1, stderr: stderr + ["port kullanımda"]).tur == .eelKokHatasi)
            let durdu = acilisHatasiSiniflandir(kod: 1, stderr: stderr, hazirdiktanSonra: true)
            #expect(durdu.tur == .diger && durdu.komutlar.isEmpty && durdu.ekBilgi == nil)
        }
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: ["EEL verisi okunamadı; bkz. bin/eel_tasi.py --kuru"]).tur == .diger)
    }

    @Test func motor_kilit_mesaji_eel_hatasindan_once_gelir() {
        let satir = "arayuz kilitli: /depo/x/kanallar/easter-egg-lab/isler/.arayuz.kilitli dosyasını incele, sil, sonra aç"
        let stderr = [satir, "EEL veri kökleri denetlenemedi", "Denetlenen depo (MOTOR_DEPO): /depo/x"]
        let kilit = acilisHatasiSiniflandir(kod: 1, stderr: stderr)
        #expect(kilit == AcilisHatasi(tur: .kilit, ileti: KILIT_PERDESI_ILETISI, satirlar: stderr))
        #expect(!kilit.yenidenDenenebilir)
    }

    @Test func acilis_siniflandirma() {
        let kilit = acilisHatasiSiniflandir(kod: 1, stderr: ["arayuz kilitli: /x/.arayuz.kilitli dosyasını incele, sil, sonra aç"])
        #expect(kilit.tur == .kilit)
        #expect(kilit.yenidenDenenebilir == false)
        let zaten = acilisHatasiSiniflandir(kod: 1, stderr: ["sunucu zaten çalışıyor (pid 9): /x/.arayuz.kilit"])
        #expect(zaten.tur == .zatenAcik)
        #expect(zaten.yenidenDenenebilir)
        let zaten2 = acilisHatasiSiniflandir(kod: 1, stderr: ["arayuz zaten açık (pid 9)"])
        #expect(zaten2.tur == .zatenAcik)
        let port = acilisHatasiSiniflandir(kod: 1, stderr: ["port 4317 kullanımda; ARAYUZ_PORT ile başka bir port seçin"])
        #expect(port.tur == .portKullanimda)
        let diger = acilisHatasiSiniflandir(kod: 1, stderr: ["bir şey oldu"])
        #expect(diger.tur == .diger)
        #expect(diger.satirlar == ["bir şey oldu"])
        for h in [kilit, zaten, zaten2, port, diger] {
            #expect(!h.ileti.lowercased().contains("yeniden başlat"))
            #expect(!h.ileti.isEmpty)
            #expect(h.komutlar.isEmpty)
        }
        #expect(kilit.ileti.contains(".arayuz.kilitli dosyasını incele, sil, sonra aç"))
    }
}
