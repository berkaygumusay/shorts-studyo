import SwiftUI
import AppKit

/// Yalnız önizleme: düğme ve alan stillerinin zorla gösterdiği hâl (uygulamada nil).
enum ZorlananHal: String, CaseIterable, Sendable {
    case hover, basili, odak
}

private struct ZorlaHalAnahtari: EnvironmentKey { static let defaultValue: ZorlananHal? = nil }
private struct OnizlemePaletSorgusuAnahtari: EnvironmentKey { static let defaultValue: String? = nil }
private struct OnizlemeGorseliAnahtari: EnvironmentKey { static let defaultValue: ((String, CGFloat) -> NSImage?)? = nil }
private struct OnizlemeSecilemezKonularAcikAnahtari: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    /// Yalnız önizleme: palet bu sorguyla açılır (uygulamada nil).
    var onizlemePaletSorgusu: String? {
        get { self[OnizlemePaletSorgusuAnahtari.self] }
        set { self[OnizlemePaletSorgusuAnahtari.self] = newValue }
    }
    /// Yalnız önizleme: stiller bu hâli gerçek etkileşim yokmuş gibi çizer (uygulamada nil).
    var zorlaHal: ZorlananHal? {
        get { self[ZorlaHalAnahtari.self] }
        set { self[ZorlaHalAnahtari.self] = newValue }
    }
    /// Yalnız önizleme: (anahtar, en/boy oranı) -> yerel sentetik kare. Doluysa ağ yüklemesi yapılmaz (uygulamada nil).
    /// Anahtar: konu videosunun kimliği, iş adı ya da paket kimliği.
    var onizlemeGorseli: ((String, CGFloat) -> NSImage?)? {
        get { self[OnizlemeGorseliAnahtari.self] }
        set { self[OnizlemeGorseliAnahtari.self] = newValue }
    }
    /// Yalnız önizleme: seçilemez konular bölümü açık başlar.
    var onizlemeSecilemezKonularAcik: Bool {
        get { self[OnizlemeSecilemezKonularAcikAnahtari.self] }
        set { self[OnizlemeSecilemezKonularAcikAnahtari.self] = newValue }
    }
}
