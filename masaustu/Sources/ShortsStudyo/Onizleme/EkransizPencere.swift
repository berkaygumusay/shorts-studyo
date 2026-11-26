import AppKit

/// Hiç sıralanmayan, ekrana hiçbir koşulda çıkmayan pencere (önizleme ve testler için).
/// Yalnız NSHostingView'u çizmeye yarar; `constrainFrameRect` kareyi ekrana geri çekmez.
final class EkransizPencere: NSWindow {
    init(boyut: CGSize) {
        NSApplication.shared.setActivationPolicy(.prohibited)
        super.init(contentRect: CGRect(x: -30000, y: -30000, width: boyut.width, height: boyut.height),
                   styleMask: [.borderless],
                   backing: .buffered, defer: false)
        isReleasedWhenClosed = false
        alphaValue = 0
        ignoresMouseEvents = true
        hasShadow = false
        collectionBehavior = [.transient, .ignoresCycle]
    }

    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    override func orderFront(_ sender: Any?) {}
    override func orderBack(_ sender: Any?) {}
    override func orderFrontRegardless() {}
    override func makeKeyAndOrderFront(_ sender: Any?) {}
    override func order(_ place: NSWindow.OrderingMode, relativeTo otherWin: Int) {}
    override func setIsVisible(_ flag: Bool) {}
    override func beginSheet(_ sheetWindow: NSWindow, completionHandler handler: ((NSApplication.ModalResponse) -> Void)? = nil) {}
    override func addChildWindow(_ childWin: NSWindow, ordered place: NSWindow.OrderingMode) {}

    /// Çizimden önce: sürecin hiçbir penceresi görünür olmamalı.
    @MainActor static func gorunurPencereVarMi() -> Bool { NSApp.windows.contains { $0.isVisible } }
}
