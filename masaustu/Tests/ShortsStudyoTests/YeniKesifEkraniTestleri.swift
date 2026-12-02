import Foundation
import Testing
@testable import ShortsStudyo

@MainActor
struct YeniKesifEkraniTestleri {
    @Test func turSimgesiBilinenVeBilinmeyen() {
        #expect(turSimgesi("gizem") == "questionmark.circle")
        #expect(turSimgesi("easter-egg") == "sparkles")
        #expect(turSimgesi("zzz") == "square.grid.2x2")
    }

    @Test func canliKaynaklarDisBaglantiAcmaz() throws {
        let ekranlar = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar")
        for dosya in ["YeniKesifEkrani.swift", "UretimEkrani.swift"] {
            let kod = try String(contentsOf: ekranlar.appendingPathComponent(dosya), encoding: .utf8)
            for yasak in ["NSWorkspace", "openURL", "Link("] { #expect(!kod.contains(yasak)) }
        }
    }

    @Test func kaynakTaramasiKapiKurallari() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/YeniKesifEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains(".keyboardShortcut"))
        #expect(!kod.contains("defaultAction"))
        #expect(kod.components(separatedBy: "taramayiBaslat()").count == 2)
        #expect(kod.contains(#"Button { oturum.taramayiBaslat() } label: { Text(verbatim: "Taramayı başlat") }"#))
        #expect(kod.contains(".disabled(!oturum.taramaEtkin)"))
        #expect(kod.components(separatedBy: "oturum.oyunSec(").count == 2)
        #expect(kod.contains("Button { oturum.oyunSec(b.ad) }"))
        #expect(kod.components(separatedBy: "oturum.turIsaretle(").count == 2)
        #expect(kod.contains("Button { oturum.turIsaretle(t.anahtar) }"))
        #expect(kod.range(of: #"\.foregroundStyle\(Tema\.filigran\)\s*\.opacity\(Tema\.filigranOpaklik\)"#,
                          options: .regularExpression) != nil)
        #expect(!kod.contains(".ara("))
        #expect(!kod.contains("onTapGesture(count: 2"))
        #expect(!kod.contains("Video bu bilgisayarda üretilir"))
        #expect(!kod.contains("Film ve dizi yakında"))
    }
}
