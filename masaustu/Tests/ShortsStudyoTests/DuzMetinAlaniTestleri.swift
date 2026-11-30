import SwiftUI
import AppKit
import Observation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

/// GERÇEK `DuzMetinAlani` (ekran dışı pencere + NSHostingView) ile görünüm ↔ model eşitliği.
/// Model, oturumun `yaz` anlamını taklit eder: aynı metin yok sayılır, farklı metin kutuyu sıfırlar.
@MainActor @Observable
final class DenemeModeli {
    var metin = "Base text here."
    var not = ""
    var salt = false
    var kutu = false
    var bilesim = false
    var goster = true
    var vurgula = false
    /// Çağrı sırası günlüğü: "yaz", "bilesim:true/false".
    @ObservationIgnored var gunluk: [String] = []
    @ObservationIgnored var yazimlar = 0
    func yaz(_ s: String) {
        yazimlar += 1
        gunluk.append("yaz")
        if salt || tamEsit(s, metin) { return }
        metin = s
        kutu = false
    }
    func notYaz(_ s: String) { not = utf16Sinirla(s, enCok: 10) }
}

private struct DenemeGorunumu: View {
    let m: DenemeModeli
    var body: some View {
        VStack {
            if m.goster {
                DuzMetinAlani(metin: m.metin, saltOkunur: m.salt, yaz: { m.yaz($0) }, etiket: "a", modelMetni: { m.metin },
                              bilesim: { _, a in
                                  m.bilesim = a
                                  m.gunluk.append("bilesim:\(a)")
                              }, vurgular: m.vurgula ? { (metin: String) -> [DuzMetinVurgusu] in
                                  cumleAraliklari(metin: metin, cumleler: ["Base text here."])[0].map {
                                      [DuzMetinVurgusu(aralik: $0, bilinmiyor: false)]
                                  } ?? []
                              } : nil)
                    .frame(height: 100)
            }
            DuzMetinAlani(metin: m.not, saltOkunur: m.salt, yaz: { m.notYaz($0) }, enCok: 10, etiket: "n", modelMetni: { m.not })
                .frame(height: 50)
            Text(verbatim: m.kutu ? "acik" : "kapali")
        }
    }
}

@MainActor
private final class Sahne {
    let m: DenemeModeli
    let pencere: EkransizPencere
    let editor: DuzTextView
    let not: DuzTextView

    init(m: DenemeModeli, pencere: EkransizPencere, editor: DuzTextView, not: DuzTextView) {
        self.m = m; self.pencere = pencere; self.editor = editor; self.not = not
    }

    static func kur() async -> Sahne {
        _ = NSApplication.shared
        let m = DenemeModeli()
        let pencere = EkransizPencere(boyut: CGSize(width: 400, height: 300))
        let host = NSHostingView(rootView: DenemeGorunumu(m: m))
        pencere.contentView = host
        for _ in 0..<5 { try? await Task.sleep(for: .milliseconds(30)) }
        var bulunan: [DuzTextView] = []
        func tara(_ v: NSView) { if let t = v as? DuzTextView { bulunan.append(t) }; v.subviews.forEach(tara) }
        tara(host)
        let editor = bulunan.first { $0.string.hasPrefix("Base") }!
        let not = bulunan.first { $0 !== editor }!
        pencere.makeFirstResponder(editor)
        return Sahne(m: m, pencere: pencere, editor: editor, not: not)
    }

    func spin() async { for _ in 0..<4 { try? await Task.sleep(for: .milliseconds(25)) } }

    func yaz(_ s: String, _ tv: DuzTextView? = nil) async {
        let t = tv ?? editor
        pencere.makeFirstResponder(t)
        t.insertText(s, replacementRange: t.selectedRange())
        await spin()
    }

    func esit() -> Bool { tamEsit(editor.string, m.metin) }
}

@MainActor
struct DuzMetinAlaniTestleri {
    @Test func vurgu_metni_ve_geri_alma_gecmisini_degistirmez() async throws {
        let sahne = await Sahne.kur()
        let yerlesim = try #require(sahne.editor.layoutManager)
        sahne.m.vurgula = true
        await sahne.spin()
        #expect(yerlesim.temporaryAttribute(.backgroundColor, atCharacterIndex: 0, effectiveRange: nil) != nil)
        #expect(sahne.editor.textStorage?.attribute(.backgroundColor, at: 0, effectiveRange: nil) == nil)
        #expect(sahne.m.yazimlar == 0 && sahne.editor.undoManager?.canUndo == false)
        sahne.editor.setSelectedRange(NSRange(location: 0, length: 4))
        await sahne.yaz("New")
        #expect(yerlesim.temporaryAttribute(.backgroundColor, atCharacterIndex: 0, effectiveRange: nil) == nil)
        #expect(sahne.editor.undoManager?.canUndo == true)
        sahne.editor.undoManager?.undo()
        await sahne.spin()
        #expect(yerlesim.temporaryAttribute(.backgroundColor, atCharacterIndex: 0, effectiveRange: nil) != nil)
        sahne.m.vurgula = false
        await sahne.spin()
        #expect(yerlesim.temporaryAttribute(.backgroundColor, atCharacterIndex: 0, effectiveRange: nil) == nil)
        #expect(sahne.esit())
    }

    @Test func yazma_geri_alma_yineleme_gorunum_model_esit_ve_kutu_sifirlanir() async {
        let s = await Sahne.kur()
        s.editor.setSelectedRange(NSRange(location: (s.editor.string as NSString).length, length: 0))
        await s.yaz(" ok")
        #expect(s.m.metin == "Base text here. ok" && s.esit())
        s.m.kutu = true
        s.editor.undoManager?.undo()
        await s.spin()
        #expect(s.m.metin == "Base text here." && s.esit())   // geri alma modele de gider
        #expect(!s.m.kutu)                                      // kutu sıfırlandı
        s.m.kutu = true
        s.editor.undoManager?.redo()
        await s.spin()
        #expect(s.m.metin == "Base text here. ok" && s.esit() && !s.m.kutu)
    }

    @Test func iki_yazim_arka_arkaya_geri_alma_hep_esit() async {
        let s = await Sahne.kur()
        s.editor.setSelectedRange(NSRange(location: 0, length: 0))
        await s.yaz("A")
        await s.yaz("B")
        for _ in 0..<3 { s.editor.undoManager?.undo(); await s.spin(); #expect(s.esit()) }
        for _ in 0..<3 { s.editor.undoManager?.redo(); await s.spin(); #expect(s.esit()) }
    }

    @Test func bunu_kullan_programatik_sonra_geri_alma() async {
        let s = await Sahne.kur()
        await s.yaz("x")
        s.m.metin = "HOOK text"          // "Bunu kullan"
        await s.spin()
        #expect(s.editor.string == "HOOK text")
        s.editor.undoManager?.undo()
        await s.spin()
        #expect(s.esit())                  // geri alma ne yaparsa yapsın görünüm = model
        s.editor.undoManager?.redo()
        await s.spin()
        #expect(s.esit())
    }

    @Test func salt_okunurken_geri_alma_etkisiz() async {
        let s = await Sahne.kur()
        await s.yaz("q")
        let once = s.m.metin
        s.m.salt = true
        await s.spin()
        s.editor.undoManager?.undo()
        await s.spin()
        #expect(s.editor.string == once && s.m.metin == once)
        #expect(s.editor.undoManager?.canUndo != true)
        s.m.salt = false
        await s.spin()
        #expect(s.esit())
    }

    @Test func giris_yontemi_bilesimi_modele_sizmaz_bitince_islenir() async {
        let s = await Sahne.kur()
        s.editor.setSelectedRange(NSRange(location: 4, length: 0))
        let once = s.m.metin
        s.editor.setMarkedText("kan", selectedRange: NSRange(location: 3, length: 0), replacementRange: NSRange(location: NSNotFound, length: 0))
        await s.spin()
        #expect(s.editor.hasMarkedText() && s.m.bilesim)
        #expect(s.m.metin == once)            // bileşen metin modele işlenmedi
        s.m.metin = "Model degisti"           // bileşim sürerken model→görünüm yazımı ertelenir
        await s.spin()
        #expect(s.editor.string.contains("kan"))
        s.editor.insertText("KAN", replacementRange: NSRange(location: NSNotFound, length: 0))
        await s.spin()
        #expect(!s.m.bilesim && !s.editor.hasMarkedText())
        #expect(s.esit())
    }

    @Test func sinir_bilesim_ve_geri_alma_cokmez() async {
        let s = await Sahne.kur()
        await s.yaz("012345678", s.not)
        s.not.setMarkedText("kanji", selectedRange: NSRange(location: 5, length: 0), replacementRange: NSRange(location: NSNotFound, length: 0))
        await s.spin()
        s.not.insertText("KANJI", replacementRange: NSRange(location: NSNotFound, length: 0))
        await s.spin()
        #expect(s.m.not.utf16.count <= 10 && tamEsit(s.not.string, s.m.not))
        s.not.undoManager?.undo(); await s.spin()
        #expect(tamEsit(s.not.string, s.m.not))
        s.not.undoManager?.redo(); await s.spin()
        #expect(tamEsit(s.not.string, s.m.not))
        await s.yaz(String(repeating: "z", count: 50), s.not)       // yapıştırma kısaltılır
        #expect(s.m.not.utf16.count <= 10 && tamEsit(s.not.string, s.m.not))
    }

    @Test func nfd_ve_crlf_bayt_bayt_korunur() async {
        let s = await Sahne.kur()
        let ozel = "e\u{301}x\r\ny\u{301} “q” -- ...\n"
        s.m.metin = ozel
        await s.spin()
        #expect(tamEsit(s.editor.string, ozel))
        s.editor.setSelectedRange(NSRange(location: (s.editor.string as NSString).length, length: 0))
        await s.yaz("Z")
        #expect(tamEsit(s.m.metin, ozel + "Z") && s.esit())
    }

    @Test func ayni_metin_guncellemesi_imleci_oynatmaz() async {
        let s = await Sahne.kur()
        s.editor.setSelectedRange(NSRange(location: 3, length: 2))
        s.m.kutu.toggle()                // ilgisiz güncelleme: görünüm yeniden değerlendirilir
        await s.spin()
        #expect(s.editor.selectedRange() == NSRange(location: 3, length: 2))
        s.m.metin = s.m.metin + " sonu"  // imleçten sonra programatik ekleme
        await s.spin()
        #expect(s.editor.selectedRange() == NSRange(location: 3, length: 2) && s.esit())
    }

    @Test func sistem_degistirmeleri_kapali_ve_textkit1() async {
        let s = await Sahne.kur()
        let t = s.editor
        #expect(t.textLayoutManager == nil)
        #expect(!t.isAutomaticQuoteSubstitutionEnabled && !t.isAutomaticDashSubstitutionEnabled && !t.isAutomaticTextReplacementEnabled)
        #expect(!t.isAutomaticSpellingCorrectionEnabled && !t.isRichText && t.allowsUndo)
    }

    private var bos: NSRange { NSRange(location: NSNotFound, length: 0) }

    @Test func onceden_isaret_yokken_bos_isaret_secimi_siler_model_esit() async {
        let s = await Sahne.kur()
        s.editor.setSelectedRange(NSRange(location: 0, length: 5))
        s.editor.setMarkedText("", selectedRange: NSRange(location: 0, length: 0), replacementRange: bos)
        await s.spin()
        #expect(s.editor.string == "text here." && s.esit() && !s.m.bilesim)
    }

    @Test func onceden_isaret_yokken_bos_isaret_replacementRange_ile_siler_model_esit() async {
        let s = await Sahne.kur()
        s.editor.setMarkedText("", selectedRange: NSRange(location: 0, length: 0), replacementRange: NSRange(location: 0, length: 5))
        await s.spin()
        #expect(s.editor.string == "text here." && s.esit())
    }

    @Test func unmark_ile_kesinlesme_once_yaz_sonra_bilesim_false() async {
        let s = await Sahne.kur()
        s.editor.setSelectedRange(NSRange(location: 0, length: 0))
        s.editor.setMarkedText("kan", selectedRange: NSRange(location: 3, length: 0), replacementRange: bos)
        await s.spin()
        s.m.gunluk = []
        s.editor.unmarkText()
        await s.spin()
        #expect(s.esit() && s.editor.string.hasPrefix("kan"))
        let yazIdx = s.m.gunluk.firstIndex(of: "yaz"), bilIdx = s.m.gunluk.firstIndex(of: "bilesim:false")
        #expect(yazIdx != nil && bilIdx != nil && yazIdx! < bilIdx!)
        #expect(!s.m.bilesim)
    }

    @Test func baska_yere_tiklama_ve_hepsini_sec_sil_bilesimi_kapatir_model_esit() async {
        let s = await Sahne.kur()
        s.editor.setSelectedRange(NSRange(location: 0, length: 0))
        s.editor.setMarkedText("kan", selectedRange: NSRange(location: 3, length: 0), replacementRange: bos)
        await s.spin()
        s.editor.setSelectedRange(NSRange(location: 4, length: 0))      // başka yere tıklama
        await s.spin()
        #expect(s.esit() && !s.m.bilesim)
        s.editor.setMarkedText("zz", selectedRange: NSRange(location: 2, length: 0), replacementRange: bos)
        await s.spin()
        s.editor.selectAll(nil)
        s.editor.deleteBackward(nil)
        await s.spin()
        #expect(s.esit() && !s.m.bilesim)
    }

    @Test func duzenleyici_kaldirilirken_model_degistiyse_eski_gorunum_ustune_yazmaz() async {
        let s = await Sahne.kur()
        let yazim = s.m.yazimlar
        s.m.metin = "ALINAN TASLAK"              // model ve düzenleyici kaldırılışı aynı güncellemede
        s.m.goster = false
        await s.spin()
        #expect(s.m.metin == "ALINAN TASLAK")
        #expect(s.m.yazimlar == yazim)
    }

    @Test func bilesim_sirasinda_kaldirilirsa_kesinlesmemis_metin_modele_gitmez() async {
        let s = await Sahne.kur()
        let once = s.m.metin
        s.editor.setSelectedRange(NSRange(location: 0, length: 0))
        s.editor.setMarkedText("kan", selectedRange: NSRange(location: 3, length: 0), replacementRange: NSRange(location: NSNotFound, length: 0))
        await s.spin()
        let yazim = s.m.yazimlar
        s.m.goster = false
        await s.spin()
        #expect(s.m.metin == once && s.m.yazimlar == yazim)
        #expect(!s.m.bilesim)                                    // yalnız kimlik bırakıldı (bileşim kapandı)
    }

    /// `isaretYok` çağrılarını sayar (özgün kanca korunur).
    private func isaretSayaci(_ tv: DuzTextView) -> () -> Int {
        var sayi = 0
        let asil = tv.isaretYok
        tv.isaretYok = { sayi += 1; asil?() }
        return { sayi }
    }

    @Test func unmark_ve_bos_isaret_metin_degismediyse_yayinlamaz() async {
        let s = await Sahne.kur()
        let sayi = isaretSayaci(s.editor)
        s.editor.setSelectedRange(NSRange(location: 3, length: 0))
        s.editor.unmarkText()                                  // işaret yok, metin aynı
        s.editor.setMarkedText("", selectedRange: NSRange(location: 0, length: 0), replacementRange: bos)   // boş seçim: silinen yok
        await s.spin()
        #expect(sayi() == 0 && s.esit())
        s.editor.setSelectedRange(NSRange(location: 0, length: 5))
        s.editor.setMarkedText("", selectedRange: NSRange(location: 0, length: 0), replacementRange: bos)   // seçimi siler: metin değişti
        await s.spin()
        #expect(sayi() == 1 && s.editor.string == "text here." && s.esit())
    }
}
