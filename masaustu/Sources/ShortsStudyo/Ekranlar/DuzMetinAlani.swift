import SwiftUI
import AppKit
import StudyoCekirdek

/// Düz metin düzenleyici (`NSTextView`): ajanın metni bayt bayt korunmalı, bu yüzden sistemin sessiz değiştirmeleri kapalıdır
/// (akıllı tırnak/tire, otomatik düzeltme, metin değiştirme, bağlantı/veri algılama, yazım denetimi, yazma araçları, öngörü).
/// Geri alma çalışır. Modelden gelen metin değişimi yalnız değişen aralığı yazar (imleç gereksiz oynamaz) ve `yaz`'ı çağırmaz.
struct DuzMetinAlani: NSViewRepresentable {
    let metin: String
    let saltOkunur: Bool
    /// Yalnız kullanıcı düzenlemesinde çağrılır (programatik güncelleme çağırmaz).
    let yaz: (String) -> Void
    var font: NSFont = Tema.belgeNS
    /// UTF-16 üst sınırı (sunucuyla aynı sayım); aşan düzenleme/yapıştırma sığan kısma kısaltılır.
    var enCok: Int?
    var etiket: String
    var odakDegisti: ((Bool) -> Void)?

    func makeCoordinator() -> Koordinator { Koordinator(self) }

    func makeNSView(context: Context) -> NSScrollView {
        let kaydirma = NSScrollView()
        kaydirma.drawsBackground = false
        kaydirma.borderType = .noBorder
        kaydirma.hasVerticalScroller = true
        kaydirma.autohidesScrollers = true
        kaydirma.appearance = NSAppearance(named: .darkAqua)

        let tv = DuzTextView(frame: .zero)
        tv.minSize = NSSize(width: 0, height: 0)
        tv.maxSize = NSSize(width: CGFloat.greatestFiniteMagnitude, height: CGFloat.greatestFiniteMagnitude)
        tv.isVerticallyResizable = true
        tv.isHorizontallyResizable = false
        tv.autoresizingMask = [.width]
        tv.textContainer?.widthTracksTextView = true
        tv.textContainerInset = NSSize(width: 8, height: 8)
        tv.drawsBackground = false
        tv.appearance = NSAppearance(named: .darkAqua)

        tv.isRichText = false
        tv.importsGraphics = false
        tv.allowsUndo = true
        tv.isAutomaticQuoteSubstitutionEnabled = false
        tv.isAutomaticDashSubstitutionEnabled = false
        tv.isAutomaticTextReplacementEnabled = false
        tv.isAutomaticSpellingCorrectionEnabled = false
        tv.isAutomaticTextCompletionEnabled = false
        tv.isAutomaticLinkDetectionEnabled = false
        tv.isAutomaticDataDetectionEnabled = false
        tv.smartInsertDeleteEnabled = false
        tv.isContinuousSpellCheckingEnabled = false
        tv.isGrammarCheckingEnabled = false
        tv.inlinePredictionType = .no
        if #available(macOS 15.0, *) { tv.writingToolsBehavior = .none }
        tv.usesFindBar = false
        tv.usesRuler = false
        tv.usesFontPanel = false

        tv.insertionPointColor = Tema.imlecNS
        tv.selectedTextAttributes = [.backgroundColor: Tema.secimNS, .foregroundColor: Tema.imlecNS]
        tv.setAccessibilityLabel(etiket)
        tv.delegate = context.coordinator
        tv.odakDegisti = { [weak koordinator = context.coordinator] acik in koordinator?.ust.odakDegisti?(acik) }
        context.coordinator.stilUygula(tv, font: font)
        tv.string = metin
        context.coordinator.stilUygula(tv, font: font)
        tv.isEditable = !saltOkunur
        tv.isSelectable = true
        kaydirma.documentView = tv
        return kaydirma
    }

    func updateNSView(_ kaydirma: NSScrollView, context: Context) {
        guard let tv = kaydirma.documentView as? DuzTextView else { return }
        context.coordinator.ust = self
        tv.isEditable = !saltOkunur
        tv.setAccessibilityLabel(etiket)
        if !tamEsit(tv.string, metin) { context.coordinator.programatikYaz(tv, metin) }
    }

    final class Koordinator: NSObject, NSTextViewDelegate {
        var ust: DuzMetinAlani
        private var guncelleniyor = false
        init(_ u: DuzMetinAlani) { ust = u }

        func stilUygula(_ tv: NSTextView, font: NSFont) {
            let paragraf = NSMutableParagraphStyle()
            paragraf.lineSpacing = 3
            tv.font = font
            tv.textColor = Tema.metinNS
            tv.defaultParagraphStyle = paragraf
            tv.typingAttributes = [.font: font, .foregroundColor: Tema.metinNS, .paragraphStyle: paragraf]
            if let ts = tv.textStorage, ts.length > 0 {
                ts.addAttributes([.font: font, .foregroundColor: Tema.metinNS, .paragraphStyle: paragraf], range: NSRange(location: 0, length: ts.length))
            }
        }

        /// Yalnız değişen orta aralık yazılır: imleç/seçim gereksiz yere oynamaz; geri alma kaydı tutulur; `yaz` çağrılmaz.
        func programatikYaz(_ tv: NSTextView, _ yeni: String) {
            let eski = tv.string as NSString
            let yeniNS = yeni as NSString
            var bas = 0
            let enUzunBas = min(eski.length, yeniNS.length)
            while bas < enUzunBas, eski.character(at: bas) == yeniNS.character(at: bas) { bas += 1 }
            var son = 0
            while son < enUzunBas - bas, eski.character(at: eski.length - 1 - son) == yeniNS.character(at: yeniNS.length - 1 - son) { son += 1 }
            let degisen = NSRange(location: bas, length: eski.length - bas - son)
            let ek = yeniNS.substring(with: NSRange(location: bas, length: yeniNS.length - bas - son))
            guncelleniyor = true
            defer { guncelleniyor = false }
            if tv.shouldChangeText(in: degisen, replacementString: ek) {
                tv.textStorage?.replaceCharacters(in: degisen, with: ek)
                tv.didChangeText()
            } else {
                tv.string = yeni
            }
            stilUygula(tv, font: ust.font)
        }

        func textDidChange(_ n: Notification) {
            guard !guncelleniyor, let tv = n.object as? NSTextView else { return }
            if let en = ust.enCok, !tv.hasMarkedText(), tv.string.utf16.count > en {
                // Yapıştırma dışı bir yoldan (ör. giriş yöntemi) sınır aşıldıysa kısaltılır.
                let kisa = utf16Sinirla(tv.string, enCok: en)
                guncelleniyor = true
                tv.string = kisa
                guncelleniyor = false
                stilUygula(tv, font: ust.font)
            }
            ust.yaz(tv.string)
        }

        /// Sınır: yapıştırma/yazma sığan kısma kısaltılır (sunucu `not.trim().length <= 500`, JS UTF-16).
        func textView(_ tv: NSTextView, shouldChangeTextIn aralik: NSRange, replacementString yeni: String?) -> Bool {
            guard let en = ust.enCok, let yeni, !tv.hasMarkedText() else { return true }
            let mevcut = tv.string.utf16.count
            if mevcut - aralik.length + yeni.utf16.count <= en { return true }
            let sigan = sinirliEkleme(mevcut: mevcut, silinen: aralik.length, yeni: yeni, enCok: en)
            if sigan.isEmpty && aralik.length == 0 { NSSound.beep(); return false }
            tv.insertText(sigan, replacementRange: aralik)   // yeniden `shouldChange`: artık sığar
            return false
        }
    }
}

/// Odak halkası için odak değişimini bildirir.
final class DuzTextView: NSTextView {
    var odakDegisti: ((Bool) -> Void)?
    override func becomeFirstResponder() -> Bool {
        let s = super.becomeFirstResponder()
        if s { odakDegisti?(true) }
        return s
    }
    override func resignFirstResponder() -> Bool {
        let s = super.resignFirstResponder()
        if s { odakDegisti?(false) }
        return s
    }
}
