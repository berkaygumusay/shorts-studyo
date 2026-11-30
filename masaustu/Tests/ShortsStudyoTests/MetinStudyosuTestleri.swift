import Foundation
import Testing

struct MetinStudyosuTestleri {
    @Test func kaynakTaramasiKapiKurallari() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/MetinOnayiEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)

        #expect(!kod.contains("keyboardShortcut"))
        #expect(!kod.contains("defaultAction"))
        #expect(!kod.contains("onSubmit"))
        #expect(kod.components(separatedBy: "o.onayla()").count == 2)
        #expect(kod.components(separatedBy: "\"Onayla ve üret\"").count == 2)
        #expect(!kod.contains("Önizleme"))
        let onayBlogu = try #require(kod.components(separatedBy: "private var onayDugmesi: some View {").dropFirst().first)
        let onay = try #require(onayBlogu.components(separatedBy: "\n    }\n}").first)
        #expect(onay.contains("Button { o.onayla() } label: { Text(verbatim: \"Onayla ve üret\") }"))
        #expect(onay.contains(".disabled(!o.onaylaEtkin)"))
        #expect(onay.contains(".focusable(false)"))
        #expect(kod.contains("Button { o.yenidenYaz() } label: { Text(verbatim: \"Notla yeniden yaz\") }"))
        #expect(kod.contains(".disabled(!o.duzeltEtkin)"))
        #expect(kod.contains(".help(metin)"))
    }

    @Test func sekmeDegisimiPanelKimliginiSifirlamaz() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/MetinOnayiEkrani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)
        #expect(!kod.contains(".id(sekme)"))
    }

    @Test func kanit_vurgusu_yalniz_gecici_ozenitelik() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Ekranlar/DuzMetinAlani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)
        let vurguBlogu = try #require(kod.components(separatedBy: "func vurgulariUygula(").dropFirst().first)
        let vurgu = try #require(vurguBlogu.components(separatedBy: "private var model:").first)
        #expect(vurgu.contains("addTemporaryAttribute"))
        #expect(vurgu.contains("removeTemporaryAttribute"))
        #expect(!vurgu.contains(".addAttribute") && !vurgu.contains(".setAttributes"))
    }
}
