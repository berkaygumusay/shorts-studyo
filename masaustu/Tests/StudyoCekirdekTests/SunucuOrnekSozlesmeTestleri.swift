import Foundation
import Testing
@testable import StudyoCekirdek

/// `arayuz/ornekler/v3/*.json` sunucu testlerinde gerçek yanıtla aynı anahtar kümesine sahip olduğu doğrulanan örneklerdir
/// (`arayuz/test/v3-uclar.test.ts`). Burada istemci modellerinin bu gerçek biçimleri çözdüğü ve yeni alanları kaybetmediği sınanır.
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
}
