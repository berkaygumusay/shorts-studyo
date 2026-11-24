import Foundation
import Testing
@testable import StudyoCekirdek

struct BelirtecSatiriTestleri {
    static let hex = String(repeating: "0123456789abcdef", count: 4)

    @Test func gecerli_satir() {
        let s = belirtecSatiriCoz("http://127.0.0.1:4317/?b=\(Self.hex)")
        #expect(s?.port == 4317)
        #expect(s?.belirtec == Self.hex)
    }

    @Test func gecersiz_satirlar_nil() {
        let hex = Self.hex
        let kotu = [
            "> arayuz@ basla",
            "açılış: 0 iş, 0 keşif yarıda işaretlendi; okunamayan kayıt: 0",
            "geçici dizin: /tmp/x",
            "http://127.0.0.1:4317/?b=\(hex) ",
            " http://127.0.0.1:4317/?b=\(hex)",
            "http://127.0.0.1:4317/?b=\(hex)\n",
            "http://127.0.0.1:4317/?b=\(hex)\r",
            "http://127.0.0.1:4317/?b=\(hex.dropLast())",
            "http://127.0.0.1:4317/?b=\(hex)0",
            "http://127.0.0.1:4317/?b=\(hex.uppercased())",
            "http://localhost:4317/?b=\(hex)",
            "http://127.0.0.1:0/?b=\(hex)",
            "http://127.0.0.1:70000/?b=\(hex)",
            "http://127.0.0.1:123456/?b=\(hex)",
            "http://127.0.0.1:/?b=\(hex)",
            "http://127.0.0.1:٤٣١٧/?b=\(hex)",
            "https://127.0.0.1:4317/?b=\(hex)",
            "",
        ]
        for k in kotu { #expect(belirtecSatiriCoz(k) == nil, "kabul edilmemeliydi (uzunluk \(k.count))") }
    }

    @Test func sinir_portlari() {
        #expect(belirtecSatiriCoz("http://127.0.0.1:1/?b=\(Self.hex)")?.port == 1)
        #expect(belirtecSatiriCoz("http://127.0.0.1:65535/?b=\(Self.hex)")?.port == 65535)
        #expect(belirtecSatiriCoz("http://127.0.0.1:65536/?b=\(Self.hex)") == nil)
    }
}
