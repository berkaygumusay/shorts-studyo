import Foundation

/// `masaustu/Ornekler/<ad>` dosyasını okur.
func ornek(_ ad: String) -> Data {
    let url = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("Ornekler").appendingPathComponent(ad)
    do { return try Data(contentsOf: url) } catch { fatalError("örnek okunamadı: \(url.path)") }
}
