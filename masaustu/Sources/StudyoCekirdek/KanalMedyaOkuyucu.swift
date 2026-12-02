import Foundation

/// AVFoundation aralıklarına bağlı kanal seçimini oynatıcı ömrü boyunca tutar.
public struct KanalMedyaOkuyucu: Sendable {
    let istemci: Istemci
    let nesil: Int
    public let kimlik: String

    public struct Parca: Sendable {
        public let veri: Data
        public let uzunluk: Int64
        public let mimeTuru: String
    }

    public func parca(url: URL, baslangic: Int64, son: Int64) async throws -> Parca {
        try await istemci.medyaParcasi(url: url, kanal: self, baslangic: baslangic, son: son)
    }
}
