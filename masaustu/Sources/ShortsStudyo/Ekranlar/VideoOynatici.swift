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
    private(set) var bitti = false
    private(set) var hazir = false

    var sureSaniye: Double? {
        guard hazir, let sure = oynatici?.currentItem?.duration.seconds, sure.isFinite, sure > 0 else { return nil }
        return sure
    }

    @ObservationIgnored private var gozlem: NSKeyValueObservation?
    @ObservationIgnored private var bildirim: NSObjectProtocol?
    @ObservationIgnored private var bitisBildirimi: NSObjectProtocol?

    @ObservationIgnored private var videoVarligi: VideoVarligi?

    static func sureOku(url: URL, cerez: HTTPCookie?, okuyucu: KanalMedyaOkuyucu? = nil) async -> Double? {
        let video = VideoVarligi(url: url, cerez: cerez, okuyucu: okuyucu)
        defer { withExtendedLifetime(video) {} }
        guard let sure = try? await video.varlik.load(.duration), sure.seconds.isFinite, sure.seconds > 0 else { return nil }
        return sure.seconds
    }

    func ac(url: URL, cerez: HTTPCookie?, okuyucu: KanalMedyaOkuyucu? = nil, sessizDongu: Bool = false) {
        kapat()
        let video = VideoVarligi(url: url, cerez: cerez, okuyucu: okuyucu)
        videoVarligi = video
        let item = AVPlayerItem(asset: video.varlik)
        gozlem = item.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
            let durum = item.status, ileti = item.error?.localizedDescription
            Task { @MainActor in self?.durumDegisti(item, durum, ileti) }
        }
        // Oynatma ortasında kopma: `status` değişmez, bu bildirim gelir.
        bildirim = NotificationCenter.default.addObserver(forName: .AVPlayerItemFailedToPlayToEndTime, object: item, queue: .main) { [weak self] n in
            let ileti = (n.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? NSError)?.localizedDescription
            Task { @MainActor in self?.hataVer(item, ileti) }
        }
        bitisBildirimi = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: item, queue: .main) { [weak self] _ in
            Task { @MainActor in
                guard let self, let oynatici = self.oynatici, oynatici.currentItem === item else { return }
                if sessizDongu {
                    oynatici.seek(to: .zero)
                    oynatici.play()
                } else {
                    self.bitti = true
                }
            }
        }
        let p = AVPlayer(playerItem: item)
        p.allowsExternalPlayback = false            // AirPlay'e akmaz
        oynatici = p
        if sessizDongu {
            p.isMuted = true
            p.play()
        }
    }

    /// Geç gelen durum yalnız hâlâ geçerli öğe içinse uygulanır (kapat/yeniden aç arasında kalan eski öğe yok sayılır).
    private func durumDegisti(_ item: AVPlayerItem, _ durum: AVPlayerItem.Status, _ ileti: String?) {
        guard oynatici?.currentItem === item else { return }
        hazir = durum == .readyToPlay
        if durum == .failed { hataVer(item, ileti) }
    }

    private func hataVer(_ item: AVPlayerItem, _ ileti: String?) {
        guard oynatici?.currentItem === item else { return }
        hata = BittiOturumu.videoHataIletisi(ileti)
    }

    func kareIlerle() {
        oynatici?.pause()
        oynatici?.currentItem?.step(byCount: 1)
    }

    func kareGeri() {
        oynatici?.pause()
        oynatici?.currentItem?.step(byCount: -1)
    }

    func kapat() {
        gozlem?.invalidate(); gozlem = nil
        if let b = bildirim { NotificationCenter.default.removeObserver(b); bildirim = nil }
        if let b = bitisBildirimi { NotificationCenter.default.removeObserver(b); bitisBildirimi = nil }
        oynatici?.pause()
        oynatici?.replaceCurrentItem(with: nil)
        oynatici = nil
        videoVarligi = nil
        hata = nil
        bitti = false
        hazir = false
    }
}

/// macOS'un kendi oynatıcısı (satır içi denetimler). Görünüm kaldırılırken oynatıcı bırakılır.
struct OynaticiGorunumu: NSViewRepresentable {
    let oynatici: AVPlayer?
    var denetimler: AVPlayerViewControlsStyle = .inline
    var yerel = false

    func makeNSView(context: Context) -> AVPlayerView {
        let v = AVPlayerView()
        v.controlsStyle = denetimler
        v.videoGravity = .resizeAspect
        v.showsFullScreenToggleButton = false
        v.allowsPictureInPicturePlayback = false
        if yerel {
            v.showsSharingServiceButton = false
            v.allowsVideoFrameAnalysis = false
        }
        v.updatesNowPlayingInfoCenter = false       // Now Playing / medya tuşlarına kaydolmaz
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
