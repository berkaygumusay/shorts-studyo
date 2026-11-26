import SwiftUI
import AppKit

enum CubukTercihi {
    static func stil(sistem: NSScroller.Style) -> NSScroller.Style { sistem }
    static func otomatikGizle(_ stil: NSScroller.Style) -> Bool { stil == .overlay }
}

/// Kaydırma çubuğu sistemin tercih ettiği stili izler (Her zaman göster → kalıcı çubuk; aksi hâlde içeriğin üstünde).
struct KaydirmaAlani<I: View>: View {
    @ViewBuilder let icerik: I
    var body: some View {
        ScrollView { icerik.background(OverlayCubuguYapistir()) }
    }
}

private struct OverlayCubuguYapistir: NSViewRepresentable {
    func makeNSView(context: Context) -> Yakalayici { Yakalayici() }
    func updateNSView(_ v: Yakalayici, context: Context) { v.uygula() }

    final class Yakalayici: NSView {
        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            let merkez = NotificationCenter.default
            merkez.removeObserver(self)
            guard window != nil else { return }
            merkez.addObserver(self, selector: #selector(tercihDegisti(_:)), name: NSScroller.preferredScrollerStyleDidChangeNotification, object: nil)
            uygula()
        }

        deinit { NotificationCenter.default.removeObserver(self) }

        @objc nonisolated func tercihDegisti(_: Notification) {
            DispatchQueue.main.async { [weak self] in self?.uygula() }
        }

        override func viewDidMoveToSuperview() { super.viewDidMoveToSuperview(); uygula() }
        func uygula() {
            if let k = enclosingScrollView { Self.cubuguAyarla(k) }
            DispatchQueue.main.async { [weak self] in if let k = self?.enclosingScrollView { Self.cubuguAyarla(k) } }
        }
        private static func cubuguAyarla(_ k: NSScrollView) {
            let stil = CubukTercihi.stil(sistem: NSScroller.preferredScrollerStyle)
            if k.scrollerStyle != stil { k.scrollerStyle = stil }
            k.autohidesScrollers = CubukTercihi.otomatikGizle(stil)
        }
    }
}
