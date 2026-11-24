import AppKit
import StudyoCekirdek

/// Sunucu ömrü pencereden bağımsızdır: açılış `applicationDidFinishLaunching`'te başlar, çıkış burada kapanır.
final class UygulamaTemsilcisi: NSObject, NSApplicationDelegate {
    private var sinyalKaynaklari: [DispatchSourceSignal] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        signal(SIGPIPE, SIG_IGN)
        NSApp.appearance = NSAppearance(named: .darkAqua)
        sinyalleriKur()
        let m = UygulamaModeli.ortak
        Task { @MainActor in await m.acilis.baslat() }
    }

    /// Pencere öne gelince önceki videolar listesi yeniden okunur (3 sn'lik yoklamadan bağımsız).
    func applicationDidBecomeActive(_ notification: Notification) {
        MainActor.assumeIsolated { UygulamaModeli.ortak.acilis.model?.pencereOneGeldi() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        // Pencere araması yok: görünür pencere yoksa SwiftUI `Window` sahnesini kendisi geri getirir.
        // (Yalnız Ayarlar açıkken ana pencerenin dönüp dönmediği çalıştırılarak doğrulanmadı.)
        true
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        MainActor.assumeIsolated {
            let m = UygulamaModeli.ortak
            // Kapatma başka bir yoldan başlamışsa bu çağrı ikinci bir `reply` göndermez: sürüyorsa `.terminateLater`
            // (o yol çıkışı tamamlar), bitmişse `.terminateNow`.
            if m.kapanis.basladi {
                return m.kapanis.basla() == .bitti ? .terminateNow : .terminateLater
            }
            if m.acilis.cikisSorulmali && !Self.cikisiOnayla() { return .terminateCancel }
            _ = m.kapanis.basla()
            Task { @MainActor in
                await m.acilis.kapat()
                m.kapanis.bitir()
                NSApp.reply(toApplicationShouldTerminate: true)
            }
            return .terminateLater
        }
    }

    /// İlk düğme "Vazgeç" (varsayılan, Return); ikincisi "Çık".
    @MainActor private static func cikisiOnayla() -> Bool {
        let a = NSAlert()
        a.messageText = CIKIS_SORUSU
        a.addButton(withTitle: "Vazgeç")
        a.addButton(withTitle: "Çık")
        return a.runModal() == .alertSecondButtonReturn
    }

    /// SIGTERM/SIGINT: sormadan aynı kapanış (alt süreç `kapat()` ile durur), sonra doğrudan çıkış.
    private func sinyalleriKur() {
        for s in [SIGTERM, SIGINT] {
            signal(s, SIG_IGN)
            let k = DispatchSource.makeSignalSource(signal: s, queue: .main)
            k.setEventHandler {
                MainActor.assumeIsolated {
                    let m = UygulamaModeli.ortak
                    switch m.kapanis.basla() {
                    case .bitti: exit(0)
                    case .suruyor: break   // başka bir yol kapatıyor; o çıkışı tamamlar
                    case .ilk:
                        Task { @MainActor in
                            await m.acilis.kapat()
                            m.kapanis.bitir()
                            exit(0)
                        }
                    }
                }
            }
            k.resume()
            sinyalKaynaklari.append(k)
        }
    }
}
