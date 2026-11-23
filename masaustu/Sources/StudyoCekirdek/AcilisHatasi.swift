import Foundation

/// Sunucu açılamadı: sınıf, kullanıcıya gösterilecek ileti ve (varsa) sunucunun stderr satırları.
/// İletiler "yeniden başlat" demez; kilit için yeniden deneme yoktur.
public struct AcilisHatasi: Equatable, Error, Sendable {
    public enum Tur: Equatable, Sendable { case kilit, zatenAcik, portKullanimda, zamanAsimi, depoYok, dumanKosulu, diger }

    public var tur: Tur
    public var ileti: String
    public var satirlar: [String]

    public init(tur: Tur, ileti: String, satirlar: [String] = []) {
        self.tur = tur
        self.ileti = ileti
        self.satirlar = satirlar
    }

    public var yenidenDenenebilir: Bool { tur != .kilit }
}

/// `SunucuSureci` bu satırı halkaya, açılış sınırı dolunca ekler (sınıflandırma buna bakar).
let zamanAsimiEki = "içinde açılmadı"
/// Süreç hiç başlatılamadıysa halkadaki tek satır.
let baslatilamadiSatiri = "sunucu başlatılamadı: betik ya da dizin bulunamadı"

public func acilisHatasiSiniflandir(kod: Int32, stderr: [String]) -> AcilisHatasi {
    let hepsi = stderr.joined(separator: "\n")
    func var_(_ parca: String) -> Bool { hepsi.contains(parca) }
    if var_(".arayuz.kilitli") {
        return AcilisHatasi(tur: .kilit, ileti: "isler/.arayuz.kilitli dosyasını incele, sil, sonra aç", satirlar: stderr)
    }
    if var_("zaten çalışıyor") || var_("zaten açık") {
        return AcilisHatasi(tur: .zatenAcik, ileti: "Başka bir Shorts Stüdyo ya da ./motor.sh arayuz açık; onu kapat.", satirlar: stderr)
    }
    if var_("kullanımda") {
        return AcilisHatasi(tur: .portKullanimda, ileti: "Port kullanımda; Ayarlar'dan başka port seç.", satirlar: stderr)
    }
    if var_(zamanAsimiEki) {
        let satir = stderr.last(where: { $0.contains(zamanAsimiEki) }) ?? "sunucu zamanında açılmadı"
        return AcilisHatasi(tur: .zamanAsimi, ileti: satir, satirlar: stderr)
    }
    if var_(baslatilamadiSatiri) {
        return AcilisHatasi(tur: .depoYok, ileti: "Sunucu betiği bulunamadı; depo yolunu denetle.", satirlar: stderr)
    }
    return AcilisHatasi(tur: .diger, ileti: "Sunucu açılamadı (çıkış kodu \(kod)).", satirlar: stderr)
}
