import SwiftUI
import AppKit
import StudyoCekirdek

struct DuzMetinVurgusu: Equatable {
    let aralik: NSRange
    let bilinmiyor: Bool
}

/// Düz metin düzenleyici (`NSTextView`, TextKit 1): ajanın metni bayt bayt korunmalı, bu yüzden sistemin sessiz değiştirmeleri
/// kapalıdır (akıllı tırnak/tire, otomatik düzeltme, metin değiştirme, bağlantı/veri algılama, yazım denetimi, yazma araçları, öngörü).
///
/// Görünüm ile model her zaman aynı metni taşır:
/// - Her depolama düzenlemesi (yazma, yapıştırma, geri alma, yineleme) `NSTextStorage` temsilcisinden `yaz`'a gider. TextKit 2'de
///   geri alma/yineleme `textDidChange`/`shouldChangeText` göndermediği için bu yol TextKit 1 + depolama gözlemidir.
/// - Giriş yöntemi bileşimi (marked text) açıkken modele HİÇBİR ŞEY işlenmez ve model→görünüm yazımı ertelenir; bileşim bitince işlenir.
/// - Model→görünüm yazımı `string` atamasıyla DEĞİL, yalnız değişen aralığın değiştirilmesiyle yapılır; ardından geri alma geçmişi silinir
///   (bayat aralıklar çökmesin / yineleme bozulmasın). Her düzenleyicinin kendi `UndoManager`'ı vardır; salt okunurken geçmiş boştur.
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
    /// Modelin O ANKİ metni (yazımdan sonra görünümü yeniden hizalamak için); verilmezse `metin`.
    var modelMetni: (() -> String)?
    /// Canlı düzenleyici metnini veren işlevi bu düzenleyicinin kimliğiyle bağlar; kaldırılırken işlev nil gelir.
    /// Alıcı yalnız AYNI kimlikle bırakılanı bırakır (yeni düzenleyici eskisinden önce bağlanmış olabilir).
    var baglan: ((UUID, (() -> String?)?) -> Void)?
    /// Giriş yöntemi bileşimi açıldı/kapandı (düzenleyici kimliğiyle).
    var bilesim: ((UUID, Bool) -> Void)?
    var vurgular: ((String) -> [DuzMetinVurgusu])?
    var imlecDegisti: ((Int?) -> Void)?
    var gizli = false

    func makeCoordinator() -> Koordinator { Koordinator(self) }

    func makeNSView(context: Context) -> NSScrollView {
        let kaydirma = NSScrollView()
        kaydirma.isHidden = gizli
        kaydirma.drawsBackground = false
        kaydirma.borderType = .noBorder
        kaydirma.hasVerticalScroller = true
        kaydirma.autohidesScrollers = true
        kaydirma.appearance = NSAppearance(named: .darkAqua)

        let tv = DuzTextView(usingTextLayoutManager: false)   // TextKit 1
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

        let k = context.coordinator
        k.tv = tv
        tv.delegate = k
        tv.textStorage?.delegate = k
        tv.odakDegisti = { [weak k] acik in
            k?.ust.odakDegisti?(acik)
            k?.imlecYayininiPlanla()
        }
        tv.bilesimDegisti = { [weak k] in k?.bilesimDegisti() }
        tv.isaretYok = { [weak k] in k?.isaretYoksaYayinla() }
        k.stilUygula(tv, font: font)
        k.programatikYaz(tv, metin)
        tv.setSelectedRange(NSRange(location: 0, length: 0))
        tv.scrollRangeToVisible(NSRange(location: 0, length: 0))
        tv.isEditable = !saltOkunur
        tv.isSelectable = true
        k.sonSaltOkunur = saltOkunur
        kaydirma.documentView = tv
        k.vurgulariUygula(tv)
        // İlk yerleşimden sonra en üste: kısa kutuda ilk satır üst kenara yapışık kalmasın (üst iç boşluk görünsün).
        DispatchQueue.main.async { [weak kaydirma] in
            guard let kaydirma else { return }
            kaydirma.contentView.scroll(to: .zero)
            kaydirma.reflectScrolledClipView(kaydirma.contentView)
        }
        baglan?(k.kimlik, { [weak tv] in tv?.string })
        return kaydirma
    }

    func updateNSView(_ kaydirma: NSScrollView, context: Context) {
        guard let tv = kaydirma.documentView as? DuzTextView else { return }
        let k = context.coordinator
        k.ust = self
        kaydirma.isHidden = gizli
        tv.isEditable = !saltOkunur
        if k.sonSaltOkunur != saltOkunur {   // salt okunurken geri alınacak bir şey kalmaz
            k.sonSaltOkunur = saltOkunur
            k.geriAlma.removeAllActions()
        }
        tv.setAccessibilityLabel(etiket)
        baglan?(k.kimlik, { [weak tv] in tv?.string })   // her güncellemede yeniden bağlanır: bırakma yalnız kimlikle yapıldığı için zararsız
        k.senkronla(tv, hedef: metin)
        k.vurgulariUygula(tv)
        k.imlecYayininiPlanla()
        if tv.hasMarkedText() != k.bilesimAcik { k.yenidenDegerlendir() }
    }

    static func dismantleNSView(_ kaydirma: NSScrollView, coordinator k: Koordinator) {
        k.geriAlma.removeAllActions()
        k.ust.baglan?(k.kimlik, nil)
        if let tv = kaydirma.documentView as? DuzTextView {
            tv.delegate = nil
            tv.textStorage?.delegate = nil
            tv.odakDegisti = nil
            tv.bilesimDegisti = nil
            tv.isaretYok = nil
        }
        k.tv = nil
        k.bilesimAcik = false
        k.ust.bilesim?(k.kimlik, false)
    }

    final class Koordinator: NSObject, NSTextViewDelegate, NSTextStorageDelegate {
        var ust: DuzMetinAlani
        weak var tv: DuzTextView?
        /// Bu düzenleyiciye özel geri alma yöneticisi (paylaşılan pencere yöneticisi değil).
        let geriAlma = UndoManager()
        let kimlik = UUID()
        var sonSaltOkunur = false
        var bilesimAcik = false
        private var guncelleniyor = false
        private var uygulananVurgular: [DuzMetinVurgusu] = []
        private var vurgularBayat = false
        private var sonImlec: Int?
        init(_ u: DuzMetinAlani) { ust = u }

        func undoManager(for view: NSTextView) -> UndoManager? { geriAlma }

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

        func vurgulariUygula(_ tv: DuzTextView) {
            guard let yerlesim = tv.layoutManager else { return }
            let yeni = tv.hasMarkedText() ? [] : (ust.vurgular?(tv.string) ?? [])
            guard vurgularBayat || yeni != uygulananVurgular else { return }
            let uzunluk = tv.string.utf16.count
            let tumMetin = NSRange(location: 0, length: uzunluk)
            if !uygulananVurgular.isEmpty, uzunluk > 0 {
                yerlesim.removeTemporaryAttribute(.backgroundColor, forCharacterRange: tumMetin)
            }
            for vurgu in yeni where vurgu.aralik.location >= 0 && vurgu.aralik.location < uzunluk
                && vurgu.aralik.length > 0 && vurgu.aralik.length <= uzunluk - vurgu.aralik.location {
                yerlesim.addTemporaryAttribute(.backgroundColor,
                    value: vurgu.bilinmiyor ? Tema.bilinmiyorVurguZemin : Tema.vurguZemin,
                    forCharacterRange: vurgu.aralik)
            }
            if uzunluk > 0 { yerlesim.invalidateDisplay(forCharacterRange: tumMetin) }
            uygulananVurgular = yeni
            vurgularBayat = false
        }

        private var model: String { ust.modelMetni?() ?? ust.metin }

        /// Görünüm ≠ hedef ise hizalar; bileşim sürerken ertelenir (bileşim bitince `bilesimDegisti` işler).
        func senkronla(_ tv: DuzTextView, hedef: String) {
            guard !tv.hasMarkedText(), !tamEsit(tv.string, hedef) else { return }
            programatikYaz(tv, hedef)
        }

        /// Yalnız değişen orta aralık yazılır (imleç/seçim gereksiz oynamaz); `string` atanmaz; `yaz` çağrılmaz;
        /// ardından geri alma geçmişi silinir.
        func programatikYaz(_ tv: DuzTextView, _ yeni: String) {
            let eski = tv.string as NSString
            let yeniNS = yeni as NSString
            var bas = 0
            let enUzun = min(eski.length, yeniNS.length)
            while bas < enUzun, eski.character(at: bas) == yeniNS.character(at: bas) { bas += 1 }
            var son = 0
            while son < enUzun - bas, eski.character(at: eski.length - 1 - son) == yeniNS.character(at: yeniNS.length - 1 - son) { son += 1 }
            let degisen = NSRange(location: bas, length: eski.length - bas - son)
            let ek = yeniNS.substring(with: NSRange(location: bas, length: yeniNS.length - bas - son))
            guard degisen.length > 0 || !ek.isEmpty else { return }
            guncelleniyor = true
            geriAlma.disableUndoRegistration()
            tv.textStorage?.replaceCharacters(in: degisen, with: ek)
            stilUygula(tv, font: ust.font)
            geriAlma.enableUndoRegistration()
            geriAlma.removeAllActions()
            guncelleniyor = false
        }

        /// Her depolama düzenlemesi (kullanıcı, yapıştırma, geri alma, yineleme) buradan geçer; programatik yazım ve bileşim hariç.
        func textStorage(_ ts: NSTextStorage, didProcessEditing mask: NSTextStorageEditActions, range: NSRange, changeInLength delta: Int) {
            guard mask.contains(.editedCharacters) else { return }
            vurgularBayat = !uygulananVurgular.isEmpty
            guard !guncelleniyor, let tv else { return }
            yenidenDegerlendir()   // geri alma/silme bileşimi sessizce kaldırmış olabilir: işaret yeniden okunur
            guard !tv.hasMarkedText() else { return }
            yayinla(tv)
        }

        /// Bileşim işareti gerçekte ne ise ona göre güncellenir.
        func bilesimDegisti() {
            guard let tv else { return }
            let acik = tv.hasMarkedText()
            // Yalnız geçişte: kapanan bileşimin metni ÖNCE modele iner, SONRA `bilesim(false)` (kapılar bundan sonra açılır).
            // Normal yazımı depolama gözlemi zaten yayımlar.
            guard acik != bilesimAcik else { return }
            bilesimAcik = acik
            if !acik { yayinla(tv) }
            ust.bilesim?(kimlik, acik)
        }

        /// İşareti her olaydan SONRA okur (olay sırasında henüz güncellenmemiş olabilir).
        func yenidenDegerlendir() {
            DispatchQueue.main.async { [weak self] in
                guard let self, let tv = self.tv else { return }
                self.bilesimDegisti()
                self.vurgulariUygula(tv)
                self.imleciYayinla()
            }
        }

        func textViewDidChangeSelection(_ n: Notification) { yenidenDegerlendir() }

        func imlecYayininiPlanla() {
            guard ust.imlecDegisti != nil else { sonImlec = nil; return }
            DispatchQueue.main.async { [weak self] in self?.imleciYayinla() }
        }

        private func imleciYayinla() {
            guard let tv, let geriBildir = ust.imlecDegisti else { return }
            let secim = tv.selectedRange()
            let konum = tv.window?.firstResponder === tv && !tv.hasMarkedText() && secim.length == 0
                && secim.location != NSNotFound ? secim.location : nil
            guard konum != sonImlec else { return }
            sonImlec = konum
            geriBildir(konum)
        }

        /// Bileşim işareti kalmadıysa (bileşimsiz boş işaret, seçimi/aralığı silen `setMarkedText`) görünümdeki metin modele iner;
        /// eşitse hiçbir şey yapmaz.
        func isaretYoksaYayinla() {
            guard let tv, !tv.hasMarkedText() else { return }
            yayinla(tv)
        }

        private func yayinla(_ tv: DuzTextView) {
            let metin = tv.string
            if !tamEsit(metin, model) { ust.yaz(metin) }
            // Model metni farklı kabul ettiyse (kısaltma, ret) görünüm modele hizalanır; yeniden girişten kaçınmak için sonraya.
            DispatchQueue.main.async { [weak self, weak tv] in
                guard let self, let tv else { return }
                self.senkronla(tv, hedef: self.model)
                self.vurgulariUygula(tv)
            }
        }

        /// Sınır: yapıştırma/yazma sığan kısma kısaltılır (sunucu `not.trim().length <= 500`, JS UTF-16). Bileşim sırasında uygulanmaz
        /// (model sınırlar, bileşim bitince görünüm hizalanır).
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

/// Odak halkası için odak değişimini, IME bileşimi için bileşim değişimini bildirir.
final class DuzTextView: NSTextView {
    var odakDegisti: ((Bool) -> Void)?
    var bilesimDegisti: (() -> Void)?
    var isaretYok: (() -> Void)?
    /// `unmarkText` içindeki iç `setMarkedText` çağrısı ayrıca yayımlanmaz (kesinleşme tek kez, doğru sırayla yayımlanır).
    private var unmarkIcinde = false

    override func becomeFirstResponder() -> Bool {
        let s = super.becomeFirstResponder()
        if s { odakDegisti?(true) }
        return s
    }
    override func resignFirstResponder() -> Bool {
        let s = super.resignFirstResponder()
        if s {
            odakDegisti?(false)
            DispatchQueue.main.async { [weak self] in self?.bilesimDegisti?() }   // odak kaybı bileşimi kesinleştirir ya da atar
        }
        return s
    }
    override func setMarkedText(_ string: Any, selectedRange: NSRange, replacementRange: NSRange) {
        let once = self.string
        super.setMarkedText(string, selectedRange: selectedRange, replacementRange: replacementRange)
        guard !unmarkIcinde else { return }
        bilesimDegisti?()
        if !tamEsit(once, self.string) { isaretYok?() }   // önceden işaret yokken boş işaret seçimi/aralığı silmiş olabilir: yalnız metin değiştiyse yayımlanır
    }
    override func unmarkText() {
        let once = self.string
        unmarkIcinde = true
        super.unmarkText()
        unmarkIcinde = false
        bilesimDegisti?()   // geçişte metin önce yayımlanır, sonra bilesim(false)
        if !tamEsit(once, self.string) { isaretYok?() }
    }
    override func insertText(_ string: Any, replacementRange: NSRange) {
        let oncekiBilesim = hasMarkedText()
        super.insertText(string, replacementRange: replacementRange)
        if oncekiBilesim { bilesimDegisti?() }   // bileşimi kesinleştirir
    }
}
