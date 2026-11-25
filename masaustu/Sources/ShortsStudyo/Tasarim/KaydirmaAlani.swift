import SwiftUI
import AppKit

/// Dikey kaydırma alanı: kaydırma çubuğu her zaman overlay (içeriğin üstünde, yer ayırmaz). Eski (kalıcı) çubuk 15 pt'lik bir oluk açıp
/// içeriğin sağ kenarını üst çubuktan ve alt çubuktan içeri çekiyordu; overlay'de içerik kenarı tek belirteçtir (`sayfaPayi`).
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
        override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); uygula() }
        override func viewDidMoveToSuperview() { super.viewDidMoveToSuperview(); uygula() }
        func uygula() {
            if let k = enclosingScrollView { Self.overlayYap(k) }
            DispatchQueue.main.async { [weak self] in if let k = self?.enclosingScrollView { Self.overlayYap(k) } }
        }
        static func overlayYap(_ k: NSScrollView) {
            if k.scrollerStyle != .overlay { k.scrollerStyle = .overlay }
            k.autohidesScrollers = true
        }
    }
}
