import Foundation

/// Sunucunun tek belirteç satırı: `http://127.0.0.1:<port>/?b=<64 küçük hex>` (tam satır; başka hiçbir şey).
/// Port 1–65535. Eşleşmeyen her satır (npm başlığı, "açılış: …", ek dizin iletileri) nil döner.
public func belirtecSatiriCoz(_ satir: String) -> (port: Int, belirtec: String)? {
    let onEk = "http://127.0.0.1:"
    let ayrac = "/?b="
    guard satir.hasPrefix(onEk) else { return nil }
    let govde = Array(satir.utf8.dropFirst(onEk.utf8.count))
    guard let ayracYeri = govde.firstIndex(of: UInt8(ascii: "/")) else { return nil }
    let portBaytlari = govde[..<ayracYeri]
    guard (1...5).contains(portBaytlari.count), portBaytlari.allSatisfy({ $0 >= 0x30 && $0 <= 0x39 }) else { return nil }
    let kalan = govde[ayracYeri...]
    let beklenen = Array(ayrac.utf8)
    guard kalan.starts(with: beklenen) else { return nil }
    let belirtecBaytlari = kalan.dropFirst(beklenen.count)
    guard belirtecBaytlari.count == 64,
          belirtecBaytlari.allSatisfy({ ($0 >= 0x30 && $0 <= 0x39) || ($0 >= 0x61 && $0 <= 0x66) })
    else { return nil }
    guard let port = Int(String(decoding: portBaytlari, as: UTF8.self)), (1...65535).contains(port) else { return nil }
    return (port, String(decoding: belirtecBaytlari, as: UTF8.self))
}
