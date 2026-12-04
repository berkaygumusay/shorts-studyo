import Foundation
import Testing
@testable import StudyoCekirdek

/// `arayuz/ornekler/v3/*.json` sunucu testlerinde gerçek yanıtla aynı anahtar kümesine sahip olduğu doğrulanan örneklerdir
/// (`arayuz/test/v3-uclar.test.ts`). Burada istemci modellerinin bu gerçek biçimleri çözdüğü ve yeni alanları kaybetmediği sınanır.
/// Animasyon (B11) örnekleri sunucu dalı birleşene dek depoda olmayabilir: o testler örnekler gelince kendiliğinden koşar.
let animasyonOrnekleriVar: Bool = FileManager.default.fileExists(atPath: URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("arayuz/ornekler/v3/bolum.json").path)

let paOrnekleriVar: Bool = FileManager.default.fileExists(atPath: URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .appendingPathComponent("arayuz/ornekler/v3/pa-bolum.json").path)

struct SunucuOrnekSozlesmeTestleri {
    private func sunucuOrnegi(_ ad: String) throws -> Data {
        let url = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("arayuz/ornekler/v3").appendingPathComponent(ad)
        return try Data(contentsOf: url)
    }

    private func coz<T: Decodable>(_ tur: T.Type, _ ad: String) throws -> T {
        try StudyoJSON.coz(tur, try sunucuOrnegi(ad))
    }

    @Test func temelUclarCozulur() throws {
        _ = try coz(DurumYaniti.self, "durum.json")
        _ = try coz(Yetenekler.self, "yetenekler.json")
        _ = try coz(IsYaniti.self, "is.json")
        _ = try coz(KuyrukDurumu.self, "kuyruk.json")
        _ = try coz(TodoListesi.self, "todolar.json")
        _ = try coz(MuzikKitapligi.self, "muzik.json")
        _ = try coz(StilListesi.self, "stiller.json")
    }

    @Test func asama5VeYoutubeAlanlariKaybolmaz() throws {
        let yetenekler = try coz(Yetenekler.self, "yetenekler.json")
        for anahtar in ["uygulamadan_yukle", "canli_surec", "yayin_varyasyonlari", "oyun_kucuk_resmi", "paralel_uretim", "ayni_konu_coklu", "oncelik", "kanallar"] {
            #expect(yetenekler.ozellikler.contains(anahtar), "\(anahtar)")
        }

        let youtube = try coz(YoutubeDurumu.self, "youtube.json")
        #expect(!youtube.kanallar.isEmpty)
        #expect(youtube.kota.yuklemeMaliyeti > 0)

        let kesif = try coz(Kesif.self, "kesif.json")
        #expect(kesif.taramaBaslangici != nil)

        let olay = try coz(Olay.self, "olay.json")
        #expect(olay.ilerleme?.yuzde != nil)
        #expect(olay.ek != nil)

        let yayin = try coz(YayinPaketi.self, "yayin.json")
        #expect(yayin.varyasyonlar != nil)
        #expect(yayin.secim != nil)

        let turler = try coz([TurBilgisi].self, "turler.json")
        #expect(turler.contains { $0.oyun?.kucukResim != nil })

        let karsilastir = try coz(KarsilastirmaYaniti.self, "karsilastir.json")
        #expect(karsilastir.isler.count >= 2)

        let uretim = try coz(UretimAyari.self, "uretim.json")
        #expect(uretim.paralel != nil)

        _ = try coz(OncelikDurumu.self, "oncelik.json")
    }

    @Test func kanallarOrnegiCozulur() throws {
        let liste = try coz(KanalListesi.self, "kanallar.json")
        #expect(!liste.kanallar.isEmpty)
        for kanal in liste.kanallar {
            #expect(!kanal.kimlik.isEmpty && !kanal.ad.isEmpty)
            if let logo = kanal.logo { #expect(logo.hasPrefix("/api/kanal/")) }
        }
    }

    @Test(.enabled(if: paOrnekleriVar)) func paSunucuOrnekleriCozulur() throws {
        let bolum = try coz(PABolumu.self, "pa-bolum.json")
        #expect(bolum.akis == "pa")
        #expect(bolum.asama == "ucret" && bolum.durum == "hazir")
        #expect(bolum.metinOnayiBekliyor && !bolum.metinOnayli)
        #expect(bolum.stil.oneriler.count == 3)
        for stil in bolum.stil.oneriler {
            let anahtar = "stil-\(stil.id)"
            let adres = try #require(stil.ornek)
            #expect(adres == bolum.medya[anahtar])
            #expect(bolum.stilOrnekAnahtari(stil) == anahtar)
        }
        #expect(bolum.cumleler.count == 9)
        let ilkCumle = try #require(bolum.cumleler.first)
        #expect(ilkCumle.sesSn == nil)
        #expect(bolum.kontroller.map(\.ad) == ["check", "beatcheck", "factlint", "motioncheck", "voicecheck", "teslimcheck"])
        #expect(bolum.paket == nil)
        #expect(bolum.medyaVar("vurus-tik") && bolum.yerelMi("vurus-tik"))
        // Tek bağımsız kaynaklı f3 ekranda kullanılmaz; onay kapısını engellemez.
        #expect(bolum.metinOnayEngelleri.isEmpty)

        let bitti = try coz(PABolumu.self, "pa-bolum-bitti.json")
        #expect(bitti.paketHazir && bitti.metinOnayli)
        let paket = try #require(bitti.paket)
        #expect(!paket.caption.isEmpty && paket.yayinNo == bitti.kunye.yayinNo && !paket.eski)
        for anahtar in ["final", "kapak", "contact"] {
            #expect(bitti.teslimMedyasiVar(anahtar))
        }
        #expect(bitti.medyaVar("onizleme") && bitti.yerelMi("onizleme"))
        #expect(!bitti.teslimMedyasiVar("onizleme"))
        #expect(bitti.cumleler.first?.sesSn == 1)

        let uretimAsamalari = ["ses", "zamanlama", "kunye", "yapim", "kontroller", "seslendir", "paket"]
        let sunucuSirasi = ["arastirma", "stil", "sarki", "vurus", "metin", "dogrulama", "sahne", "ucret"] + uretimAsamalari
        let seritSirasi = ["sarki", "vurus", "arastirma", "stil", "metin", "dogrulama", "sahne", "ucret"] + uretimAsamalari
        #expect(bitti.adimlar.map(\.asama) == sunucuSirasi)
        #expect(bitti.adimlar.allSatisfy { $0.durum == "bitti" })
        for ornek in [bolum, bitti] {
            let serit = ornek.seritAdimlari
            #expect(serit.map { $0.asama.rawValue } == seritSirasi)
            let tamamlananlar = serit.filter { $0.durum == "bitti" }.map { $0.asama.rawValue }
            #expect(Set(tamamlananlar) == Set(ornek.adimlar.map(\.asama)))
        }

        let kanallar = try coz(KanalListesi.self, "kanallar.json")
        let kanal = try #require(kanallar.kanallar.first { $0.kimlik == bolum.kanal })
        #expect(kanal.akis == "pa" && kanal.uretimTuru == "animasyon")
        #expect(kanal.logo == "/api/kanal/plak-arkasi/logo")
    }

    @Test(.enabled(if: animasyonOrnekleriVar)) func animasyonHattiYetenegiBildirilir() throws {
        let yetenekler = try coz(Yetenekler.self, "yetenekler.json")
        #expect(yetenekler.iceriyor("animasyon_hatti"), "B11 sunucu örneğinde animasyon_hatti bulunmalı.")
    }

    @Test(.enabled(if: animasyonOrnekleriVar)) func animasyonSiniflariVeOneriOrnekleriCozulur() throws {
        let siniflar = try coz(AnimasyonSiniflari.self, "animasyon-siniflar.json")
        #expect(siniflar.siniflar.count == 6)
        let film = try #require(siniflar.siniflar.first)
        #expect(film.kimlik == "film-dizi" && film.programAdi == "Before the Premiere" && film.acik)
        #expect(siniflar.siniflar.last?.acik == false)

        let oneriler = try coz(AnimasyonOnerileri.self, "animasyon-oner.json")
        #expect(oneriler.oneriDurumu == .hazir)
        let oneri = try #require(oneriler.oneriler.first)
        #expect(oneri.tarih == "2027-01-05" && oneri.tarihKesin)
        #expect(oneri.kaynakAlanAdlari == ["example.com", "example.org"])
        #expect(oneri.neden == "Takvim duyuruldu")
    }

    @Test(.enabled(if: animasyonOrnekleriVar)) func animasyonSerisiVeBolumListesiOrnekleriCozulur() throws {
        let seri = try coz(AnimasyonSerisi.self, "animasyon-seri.json")
        #expect(seri.seri == "ornek-promiyer" && seri.durum == "onaylandi")
        #expect(seri.sorular.isEmpty)
        let plan = try #require(seri.plan)
        #expect(plan.bolumler.map(\.sira) == [1, 2])
        #expect(plan.bolumler.first?.onerilenYayinTarihi == "2027-01-02")
        #expect(plan.bolumler.last?.onerilenYayinTarihi == nil)
        #expect(plan.bolumler.last?.dogrulanamayan == ["Yayın tarihi"])

        let liste = try coz(AnimasyonBolumListesi.self, "bolumler.json")
        #expect(liste.bolumler.count == 1)
        let bolum = try #require(liste.bolumler.first)
        #expect(bolum.bolum == "ornek-promiyer-1-cagla" && bolum.seri == seri.seri)
        #expect(bolum.karakter == "Çağla" && bolum.sinif == "film-dizi")
        #expect(bolum.asama == "paket" && bolum.durum == "bitti")
        #expect(bolum.guncelleme == "2026-12-02T00:00:00.000Z")
    }

    @Test(.enabled(if: animasyonOrnekleriVar)) func animasyonBolumuOrnegiCozulur() throws {
        let bolum = try coz(AnimasyonBolumu.self, "bolum.json")
        // §4.24 (4 Ara): OCR kaldırıldı; ham yanıtta `ocr` alanı ve `ocr` adımı yok.
        let ham = try #require(try JSONSerialization.jsonObject(with: try sunucuOrnegi("bolum.json")) as? [String: Any])
        #expect(ham["ocr"] == nil)
        let hamAdimlar = try #require(ham["adimlar"] as? [[String: Any]])
        #expect(!hamAdimlar.contains { $0["asama"] as? String == "ocr" })
        let adimlar = bolum.adimlar
        #expect(adimlar.map(\.asama) == ["arastirma", "stil", "sahne", "metin", "ucret", "ses",
                                         "zamanlama", "muzik", "yapim", "karistir", "paket"])
        #expect(adimlar.allSatisfy { $0.durum == "bitti" })
        // "Gördüğünü onayla": sha'ya giren okunuş dosyası yanıtta da var.
        if bolum.metin.shaGirdileri.contains("script/say.json") { #expect(bolum.metin.okunus != nil) }
        #expect(bolum.metin.okunusTam)
        #expect(bolum.stil.oneriler.map(\.id) == ["ink", "paper", "ink-alt"])
        let stil = try #require(bolum.stil.oneriler.first)
        #expect(stil.lemoStil == "ink-wash" && stil.palet.vurgu == "#ff5500")
        #expect(stil.ornekKareT == 2 && stil.gerekce == "Clear silhouettes")
        #expect(bolum.stil.secim?.secen == "kullanici")
        #expect(bolum.stil.secim?.tarih == "2026-12-02T00:00:00.000Z")
        #expect(bolum.metin.narration?.baslik == "The Pilot")
        #expect(bolum.metin.narration?.lines.dropFirst().first?.facts == ["origin"])
        #expect(bolum.metin.narration?.lines.dropFirst().first?.say == "The character debuts in the pilot.")
        // Sha içeriğe (anlatım + okunuş) göre değişir; sabit değer değil biçim denetlenir.
        #expect(bolum.metin.sha.map { $0.range(of: "^[0-9a-f]{64}$", options: .regularExpression) != nil } == true)
        let ucret = try #require(bolum.metin.ucret)
        #expect(ucret.ucretliKarakter == 25 && ucret.onbellekKarakter == 7 && ucret.tahminiTutar == nil)
        #expect(bolum.medya["kare-5"] == "/api/bolum/ornek-promiyer-1-cagla/medya/kare-5")
        #expect(bolum.paketHazir && bolum.youtubeTeslimiHazir)
        for anahtar in ["youtube", "instagram", "kapak", "final", "contact"] {
            #expect(bolum.medyaVar(anahtar))
        }
    }
}
