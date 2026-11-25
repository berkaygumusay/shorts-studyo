import SwiftUI
import AppKit
import Testing
@testable import ShortsStudyo

@MainActor
struct EkransizPencereTestleri {
    @Test func pencere_hic_gorunmez_hicbir_ekranla_kesismez_ve_uygulama_aktif_olmaz() {
        let p = EkransizPencere(boyut: CGSize(width: 640, height: 480))
        p.contentView = NSHostingView(rootView: Text(verbatim: "x"))
        p.setFrame(CGRect(x: 10, y: 10, width: 640, height: 480), display: false)
        p.setFrameOrigin(CGPoint(x: -30000, y: -30000))
        p.orderFront(nil); p.orderBack(nil); p.orderFrontRegardless(); p.makeKeyAndOrderFront(nil); p.order(.above, relativeTo: 0)
        let kare = p.constrainFrameRect(p.frame, to: NSScreen.screens.first)
        #expect(kare == p.frame)
        #expect(NSScreen.screens.allSatisfy { !$0.frame.intersects(p.frame) })
        #expect(!p.isVisible)
        #expect(p.alphaValue == 0 && p.ignoresMouseEvents)
        #expect(p.collectionBehavior == [.transient, .ignoresCycle])
        #expect(!NSApp.isActive)
        #expect(NSApp.windows.allSatisfy { !$0.isVisible })
    }

    @Test func gorunur_yapan_diger_yollar_da_etkisizdir() {
        let p = EkransizPencere(boyut: CGSize(width: 320, height: 200))
        let ek = EkransizPencere(boyut: CGSize(width: 100, height: 100))
        p.setIsVisible(true)
        #expect(!p.isVisible)
        p.beginSheet(ek) { _ in }
        #expect(p.attachedSheet == nil && !ek.isVisible && !ek.isSheet)
        p.addChildWindow(ek, ordered: .above)
        #expect(p.childWindows?.isEmpty ?? true)
        #expect(ek.parent == nil && !ek.isVisible && !p.isVisible)
        #expect(NSApp.windows.allSatisfy { !$0.isVisible })
    }
}
