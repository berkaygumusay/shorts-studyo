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

    @Test func gercek_kip_ortami() {
        var ayar = StudyoAyarlari()
        ayar.ajanKipi = "gercek"
        // Süreçte sır olsa bile çocuğa geçmez: jetonu sunucu kendisi Anahtar Zinciri'nden okur.
        let surec = ["HOME": "/Users/ben", "USER": "ben", "LOGNAME": "ben", "ANTHROPIC_API_KEY": "gizli", "CLAUDE_CODE_OAUTH_TOKEN": "gizli",
                     "CARTESIA_API_KEY": "gizli", "ANTHROPIC_AUTH_TOKEN": "gizli", "ARAYUZ_SENARYO": ""]
        let o = ortam(surec, ayar: ayar)
        #expect(o["ARAYUZ_AJAN"] == "gercek")
        #expect(o["HOME"] == "/Users/ben" && o["USER"] == "ben" && o["LOGNAME"] == "ben")
        #expect(o["PATH"]?.contains("/usr/bin") == true && o["PATH"]?.contains("/opt/homebrew/bin") == true)
        #expect(o["ARAYUZ_TEST"] == nil, "test kipi kendiliğinden açılmaz; gerçek ajan onu reddeder")
        for ad in ["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "CARTESIA_API_KEY", "ANTHROPIC_AUTH_TOKEN"] { #expect(o[ad] == nil, "\(ad)") }
        #expect(!o.values.contains("gizli"))
        // ARAYUZ_SENARYO her kipte dolu gelir (gerçek ajan onu yok sayar); HOME eksikse ev dizini verilir
        #expect(o["ARAYUZ_SENARYO"] == "/depo/x/arayuz/test/kayitlar")
        #expect(ortam([:], ayar: ayar)["HOME"] == "/Users/ben")
        // kayıtlı kip varsayılan "sahte"yi ezer; ortamdaki dolu değer kayıtlıyı ezer
        #expect(ortam(["ARAYUZ_AJAN": "sahte"], ayar: ayar)["ARAYUZ_AJAN"] == "sahte")
        #expect(ortam([:])["ARAYUZ_AJAN"] == "sahte")
    }

    @Test func duman_kilitle_yalniz_duman_kipinde() {
        let s = ["DUMAN_KILITLE_SN": "5"]
        #expect(ortam(s, kip: .motor)["DUMAN_KILITLE_SN"] == nil)
        #expect(ortam(s, kip: .duman)["DUMAN_KILITLE_SN"] == "5")
    }

    @Test func oncelik_ortam_ayar_varsayilan() {
        var ayar = StudyoAyarlari()
        ayar.port = 4400
        ayar.ajanKipi = "gercek"
        ayar.senaryoDizini = "/ayar/senaryo"
        let a = ortam(["ARAYUZ_PORT": "5000", "ARAYUZ_AJAN": "sahte2", "ARAYUZ_SENARYO": "/ortam/senaryo"], ayar: ayar)
        #expect(a["ARAYUZ_PORT"] == "5000")
        #expect(a["ARAYUZ_AJAN"] == "sahte2")
        #expect(a["ARAYUZ_SENARYO"] == "/ortam/senaryo")
        let b = ortam([:], ayar: ayar)
        #expect(b["ARAYUZ_PORT"] == "4400")
        #expect(b["ARAYUZ_AJAN"] == "gercek")
        #expect(b["ARAYUZ_SENARYO"] == "/ayar/senaryo")
        let c = ortam([:])
        #expect(c["ARAYUZ_PORT"] == "4317")
        #expect(c["ARAYUZ_AJAN"] == "sahte")
        #expect(c["ARAYUZ_SENARYO"] == "/depo/x/arayuz/test/kayitlar")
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

    @Test func ayarlar_gidis_donus() throws {
        let ad = "studyo.test.\(UUID().uuidString)"
        let d = try #require(UserDefaults(suiteName: ad))
        defer { d.removePersistentDomain(forName: ad) }
        #expect(StudyoAyarlari.oku(d) == StudyoAyarlari())
        #expect(StudyoAyarlari().ajanKipi == "sahte")
        var a = StudyoAyarlari()
        a.ajanKipi = "gercek"; a.senaryoDizini = "/x"; a.port = 4400
        a.yaz(d)
        #expect(d.string(forKey: "studyo.ajanKipi") == "gercek")
        #expect(d.string(forKey: "studyo.senaryoDizini") == "/x")
        #expect(d.integer(forKey: "studyo.port") == 4400)
        #expect(StudyoAyarlari.oku(d) == a)
        StudyoAyarlari().yaz(d)
        #expect(d.object(forKey: "studyo.port") == nil)
        #expect(d.object(forKey: "studyo.senaryoDizini") == nil)
    }

    @Test func komutlar() {
        let depo = URL(fileURLWithPath: "/depo/x")
        let m = SunucuKomutu.motor(depo: depo, ortam: ["A": "b"])
        #expect(m.calistirilabilir.path == "/bin/bash")
        #expect(m.argumanlar == ["/depo/x/masaustu/sunucu-bekcisi.sh", "/depo/x/motor.sh", "arayuz"])
        #expect(m.ortam == ["A": "b"])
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
        }
        #expect(kilit.ileti.contains(".arayuz.kilitli dosyasını incele, sil, sonra aç"))
    }
}
