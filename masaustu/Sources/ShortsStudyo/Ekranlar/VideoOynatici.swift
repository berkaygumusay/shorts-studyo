import SwiftUI
import AVKit
import AppKit
import StudyoCekirdek

// SwiftUI `VideoPlayer` kullanılmaz: SwiftPM yürütülebilirinde AVKit meta verisi yüklenmeden çökebiliyor. Bunun yerine
// AVKit'in `AVPlayerView`'u bir `NSViewRepresentable` içinde; `import AVKit` çerçeveyi bağlar.

/// Oynatıcı ömrü: hazırlanır (otomatik oynatma yok), hata görünür, kapatılınca (ekran bırakılınca, kayıt değişince, kilit
/// perdesi gelince) durdurulur ve öğesi bırakılır. Oturum çerezi yalnız bellekte, `AVURLAssetHTTPCookiesKey` ile verilir.
@MainActor @Observable
final class VideoYoneticisi {
    private(set) var oynatici: AVPlayer?
    private(set) var hata: String?
    @ObservationIgnored private var gozlem: NSKeyValueObservation?

    func ac(url: URL, cerez: HTTPCookie?) {
        kapat()
        let secenekler: [String: Any]? = cerez.map { [AVURLAssetHTTPCookiesKey: [$0]] }
        let item = AVPlayerItem(asset: AVURLAsset(url: url, options: secenekler))
        gozlem = item.observe(\.status, options: [.new]) { [weak self] item, _ in
            let durum = item.status, ileti = item.error?.localizedDescription
            Task { @MainActor in self?.durumDegisti(durum, ileti) }
        }
        oynatici = AVPlayer(playerItem: item)
    }

    private func durumDegisti(_ durum: AVPlayerItem.Status, _ ileti: String?) {
        guard oynatici != nil else { return }
        if durum == .failed { hata = BittiOturumu.videoHataIletisi(ileti) }
    }

    func kapat() {
        gozlem?.invalidate(); gozlem = nil
        oynatici?.pause()
        oynatici?.replaceCurrentItem(with: nil)
        oynatici = nil
        hata = nil
    }
}

/// macOS'un kendi oynatıcısı (satır içi denetimler). Görünüm kaldırılırken oynatıcı bırakılır.
struct OynaticiGorunumu: NSViewRepresentable {
    let oynatici: AVPlayer?

    func makeNSView(context: Context) -> AVPlayerView {
        let v = AVPlayerView()
        v.controlsStyle = .inline
        v.videoGravity = .resizeAspect
        v.showsFullScreenToggleButton = false
        v.allowsPictureInPicturePlayback = false
        v.player = oynatici
        return v
    }

    func updateNSView(_ v: AVPlayerView, context: Context) {
        if v.player !== oynatici { v.player = oynatici }
    }

    static func dismantleNSView(_ v: AVPlayerView, coordinator: ()) {
        v.player?.pause()
        v.player = nil
    }
}
