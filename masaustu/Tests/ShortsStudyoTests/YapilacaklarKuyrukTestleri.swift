import Foundation
import StudyoCekirdek
import Testing
@testable import ShortsStudyo

struct YapilacaklarKuyrukTestleri {
    private var kaynaklar: URL {
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources")
    }

    private func kaynak(_ yol: String) throws -> String {
        try String(contentsOf: kaynaklar.appendingPathComponent(yol), encoding: .utf8)
    }

    @Test func kaynakTaramasi() throws {
        let todolar = try kaynak("ShortsStudyo/Ekranlar/YapilacaklarEkrani.swift")
        let kuyruk = try kaynak("ShortsStudyo/Ekranlar/AnaKuyrukKarti.swift")
        let siralama = try kaynak("ShortsStudyo/Kabuk/KuyrukSiralama.swift")

        for (ad, kod) in [("Yapılacaklar", todolar), ("Sürüyor", kuyruk + siralama)] {
            for yasak in ["keyboardShortcut", "confirmationDialog", "alert(", "Timer", "Task.sleep"] {
                #expect(!kod.contains(yasak), "\(ad): \(yasak)")
            }
        }
        for yasak in ["onayla", "devamEt", "konuSec", "metinOnayla", "durdur(", "iptal("] {
            #expect(!(kuyruk + siralama).contains(yasak), "\(yasak)")
        }
        #expect(todolar.components(separatedBy: ".dugme(.birincil").count - 1 <= 1)
        #expect(!kuyruk.contains(".dugme(.birincil"))
    }

    @Test func videoDugmesiYetenekliIsRotasindaVeSilmeSatirOnayinda() throws {
        let cubuk = try kaynak("ShortsStudyo/Kabuk/UstCubuk.swift")
        let ekran = try kaynak("ShortsStudyo/Ekranlar/YapilacaklarEkrani.swift")
        let panel = try kaynak("ShortsStudyo/Ekranlar/VideoTodoPaneli.swift")
        #expect(cubuk.range(of: #"if (model\.kesitAkisi, )?model\.yetenek\("todolar"\), case \.isKaydi\(let ad\) = model\.rota \{\s*videoTodoDugmesi\(ad\)"#,
                            options: .regularExpression) != nil)
        #expect(cubuk.contains(".popover("))
        #expect(panel.contains("TodoSatiri("))
        #expect(ekran.contains("if kip == .silme { silmeOnayi }"))
        #expect(ekran.components(separatedBy: "oturum.sil(").count == 2)
        #expect(!panel.contains("oturum.sil("))
        #expect(ekran.range(of: #"private var silmeOnayi:[\s\S]+?Button\("Sil"\) \{\s*oturum\.sil\(todo\)"#,
                            options: .regularExpression) != nil)
    }

    @Test func kuyrugun_ayri_ekrani_ve_rotasi_yok() throws {
        let dosyalar = try #require(FileManager.default.enumerator(at: kaynaklar, includingPropertiesForKeys: nil))
        for case let dosya as URL in dosyalar where dosya.pathExtension == "swift" {
            #expect(dosya.lastPathComponent != "KuyrukEkrani.swift")
            let kod = try String(contentsOf: dosya, encoding: .utf8)
            for yasak in ["KuyrukEkrani", "Rota.kuyruk", "EkranAdi.kuyruk", "case kuyruk", "baslik: \"Kuyruk\""] {
                #expect(!kod.contains(yasak), "\(dosya.lastPathComponent): \(yasak)")
            }
            #expect(kod.range(of: #"\.kuyruk\b(?!\s*\()"#, options: .regularExpression) == nil, "\(dosya.lastPathComponent): .kuyruk")
        }
    }

    @Test func ana_kuyruk_sunucu_sirasini_ve_eslesmeyen_kayitlari_korur() throws {
        let fikstur = OnizlemeVerileri.anaKuyruk
        let durum = OnizlemeVerileri.anaDurum(senaryo: "ana-kuyruk")
        let bolumler = kenarBolumleri(durum: durum, paketler: [])
        let ilk = try #require(fikstur.bekleyenler.first)
        let bekleyenler = Array(fikstur.bekleyenler.dropFirst().reversed())
        let liste = KuyrukDurumu(calisan: fikstur.calisan, bekleyenler: bekleyenler)
        let icerik = AnaKuyrukIcerigi(kayitlar: bolumler.tumu, liste: liste, yetenekVar: true)

        #expect(icerik.canliKayit?.rota == .isKaydi("is-rdr2-gizem"))
        #expect(icerik.satirlar.map { $0.oge?.etiket } == bekleyenler.map { Optional($0.etiket) } + [nil])
        #expect(icerik.satirlar.last?.kayit?.rota == kuyrukRotasi(ilk))
        #expect(icerik.satirlar.contains { $0.oge?.tur == "bakim" && $0.kayit == nil })
        #expect(icerik.adet == bekleyenler.count + 1)
    }

    @Test func ana_kuyruk_bagimsiz_calisani_ve_yeteneksiz_yedegi_gosterir() throws {
        let bolumler = kenarBolumleri(durum: OnizlemeVerileri.anaDurum(senaryo: "ana"), paketler: [])
        let bakim = KuyrukOgesi(etiket: "bakim:temizle", tur: "bakim", ad: nil, baslik: "Geçici dosyalar",
                               sira: 0, asama: nil, tahminMs: nil)
        let icerik = AnaKuyrukIcerigi(kayitlar: bolumler.tumu, liste: KuyrukDurumu(calisan: bakim, bekleyenler: []), yetenekVar: true)
        #expect(icerik.canliKayit == nil && icerik.canliOge == bakim && icerik.adet == 1)
        let yedek = AnaKuyrukIcerigi(kayitlar: bolumler.tumu, liste: nil, yetenekVar: false)
        #expect(yedek.canliKayit?.rota == .isKaydi("is-rdr2-gizem"))
        #expect(yedek.satirlar.map { $0.kayit?.rota } == [.isKaydi("is-gta6-yeni"), .kesif("kesif-c3")])
        #expect(yedek.adet == 3)
    }

    @Test func paralel_ana_kuyrukta_iki_canli_satir_ve_yalniz_bekleyen_tutamagi() throws {
        let durum = try #require(OnizlemeVerileri.anaDurum(senaryo: "ana-paralel"))
        let icerik = AnaKuyrukIcerigi(kayitlar: kenarBolumleri(durum: durum, paketler: []).tumu,
                                     liste: OnizlemeVerileri.paralelKuyruk, yetenekVar: true, sira: durum.sira, paralelVar: true)
        #expect(icerik.canlilar.map { $0.oge?.serit } == ["ajan", "motor"])
        #expect(icerik.canlilar.allSatisfy { $0.oge?.siralanabilir == false })
        #expect(icerik.satirlar.allSatisfy { $0.oge?.siralanabilir == true })
    }

    @Test func onizlemelerKayitli() {
        for ad in ["todolar", "todolar-bos", "todo-panel", "bitti-todo", "ana", "ana-kuyruk", "ana-kuyruk-surukle"] {
            #expect(Onizleme.ekranlar.contains(ad), "\(ad)")
        }
        #expect(!Onizleme.ekranlar.contains("kuyruk"))
    }
}
