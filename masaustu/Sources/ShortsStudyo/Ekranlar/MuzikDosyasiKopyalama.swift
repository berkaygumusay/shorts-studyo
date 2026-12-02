import Foundation
import StudyoCekirdek

/// Dosya seçicinin erişim izni sadece okuma ve kopya süresince açık kalır.
func gelenMuzikDosyasiniKopyala(_ kaynak: URL, dizin: String) throws -> String {
    let erisim = kaynak.startAccessingSecurityScopedResource()
    defer { if erisim { kaynak.stopAccessingSecurityScopedResource() } }

    let ad = kaynak.lastPathComponent
    let yonetici = FileManager.default
    let uzanti = kaynak.pathExtension
    try sesDosyasiniDogrula(kaynak, uzanti: uzanti)
    // Sunucu bu adları gelen listesine almaz.
    guard !ad.hasPrefix("."), !ad.contains(".."), !ad.contains("\\") else {
        throw MuzikKopyaHatasi(neden: "Dosya adı gelen klasörü için geçersiz.")
    }
    guard dizin.hasPrefix("/") else {
        throw MuzikKopyaHatasi(neden: "Gelen klasörünün yolu alınamadı.")
    }

    let hedef = URL(fileURLWithPath: dizin, isDirectory: true)
    try yonetici.createDirectory(at: hedef, withIntermediateDirectories: true)
    let hedefBilgisi = try hedef.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
    guard hedefBilgisi.isDirectory == true, hedefBilgisi.isSymbolicLink == false else {
        throw MuzikKopyaHatasi(neden: "Gelen klasörüne yazılamıyor.")
    }

    var mevcut = Set(try yonetici.contentsOfDirectory(atPath: hedef.path))
    // Sunucunun gelen listesi gizli adları atlar. Tam kopya hazır olunca aynı dizinde yayımla.
    let gecici = hedef.appendingPathComponent(".\(UUID().uuidString).kopya", isDirectory: false)
    defer { try? yonetici.removeItem(at: gecici) }
    try yonetici.copyItem(at: kaynak, to: gecici)
    try sesDosyasiniDogrula(gecici, uzanti: uzanti)
    while true {
        let secilen = gelenDosyaAdi(ad, mevcut: mevcut)
        do {
            try yonetici.moveItem(at: gecici, to: hedef.appendingPathComponent(secilen, isDirectory: false))
            return secilen
        } catch let hata as CocoaError where hata.code == .fileWriteFileExists {
            mevcut.insert(secilen)
        }
    }
}

private func sesDosyasiniDogrula(_ dosya: URL, uzanti: String) throws {
    let bilgiler = try dosya.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
    guard bilgiler.isSymbolicLink == false, bilgiler.isRegularFile == true else {
        throw MuzikKopyaHatasi(neden: "Normal bir ses dosyası seçin. Klasör ve sembolik bağ eklenemez.")
    }
    guard let boyut = bilgiler.fileSize, muzikDosyasiUygunMu(uzanti: uzanti, boyut: Int64(boyut)) else {
        throw MuzikKopyaHatasi(neden: "WAV, MP3, M4A, AIFF veya FLAC dosyası en fazla 100 MB olabilir.")
    }
}

private struct MuzikKopyaHatasi: LocalizedError {
    let neden: String
    var errorDescription: String? { neden }
}
