import Foundation

/// Sunucu açılamadı: sınıf, kullanıcıya gösterilecek ileti, ek bilgi, komutlar ve sunucunun stderr satırları.
/// İletiler "yeniden başlat" demez; kilit için yeniden deneme yoktur.
public struct AcilisHatasi: Equatable, Error, Sendable {
    public enum Tur: Equatable, Sendable {
        case kilit, eelEskiKonum, eelIkiKonum, eelYarimTasima, eelKokHatasi
        case zatenAcik, portKullanimda, zamanAsimi, depoYok, dumanKosulu, ajanKosulu, diger
    }

    public var tur: Tur
    public var ileti: String
    public var satirlar: [String]
    public var komutlar: [String]
    public var ekBilgi: String?

    public init(tur: Tur, ileti: String, satirlar: [String] = [], komutlar: [String] = [], ekBilgi: String? = nil) {
        self.tur = tur
        self.ileti = ileti
        self.satirlar = satirlar
        self.komutlar = komutlar
        self.ekBilgi = ekBilgi
    }

    public var yenidenDenenebilir: Bool { tur != .kilit }

    public func sirAyariDugmesiGorunur(durdu: Bool, ayarAcilebilir: Bool) -> Bool {
        !durdu && ayarAcilebilir && tur == .ajanKosulu && ileti.contains("Sırları taşı")
    }
}

/// Gerçek ajanın ön koşul iletileri (`arayuz/src/ana.ts`): sunucu bunlardan biriyle, kilit almadan çıkar.
/// Satırlar sabit Türkçe iletilerdir ve jeton içermez; kullanıcıya olduğu gibi gösterilir.
let ajanKosuluIletileri = [
    "test kipinde gerçek ajan başlatılamaz",
    "gerçek ajan yalnız macOS'ta",
    "sandbox-exec bulunamadı",
    "Claude Code ikilisi bulunamadı",
    "Claude jetonu Anahtar Zinciri'nde yok",
    "ayar.json > ajan gerekli",
    "ayar.json biçimi geçersiz (ajan)",
    "sahte ajan kipi kaldırıldı",
]

/// Kullanıcıya gösterilen tek stderr satırı: denetim karakterleri atılır, en çok 300 karakter.
let gosterilenAzamiKarakter = 300
func gosterilecekSatir(_ satir: String) -> String {
    let temiz = String(String.UnicodeScalarView(satir.unicodeScalars.filter { $0.properties.generalCategory != .control }))
    return String(temiz.prefix(gosterilenAzamiKarakter))
}

/// `SunucuSureci` bu satırı halkaya, açılış sınırı dolunca ekler (sınıflandırma buna bakar).
let zamanAsimiEki = "içinde açılmadı"
/// Süreç hiç başlatılamadıysa halkadaki tek satır.
let baslatilamadiSatiri = "sunucu başlatılamadı: betik ya da dizin bulunamadı"

/// Sınıflandırmanın baktığı son stderr satırı sayısı: eski uyarı satırları (örn. bir önceki çalışmanın "kullanımda" iletisi) kararı bozmasın.
let siniflandirmaSatiri = 12

/// `hazirdiktanSonra`: sunucu `.hazir` olduktan sonra çöktü; taşıma, port ve başka örnek denetimleri yalnız açılışta geçerlidir.
public func acilisHatasiSiniflandir(kod: Int32, stderr: [String], hazirdiktanSonra: Bool = false) -> AcilisHatasi {
    let sonSatirlar = stderr.suffix(siniflandirmaSatiri)
    let hepsi = sonSatirlar.joined(separator: "\n")
    func var_(_ parca: String) -> Bool { hepsi.contains(parca) }
    if var_(".arayuz.kilitli") {
        return AcilisHatasi(tur: .kilit, ileti: KILIT_PERDESI_ILETISI, satirlar: stderr)
    }
    if !hazirdiktanSonra {
        let ekBilgi = sonSatirlar.last(where: { $0.hasPrefix("Denetlenen depo (MOTOR_DEPO): ") }).map(gosterilecekSatir)
        if var_("EEL verisi eski konumda") {
            return AcilisHatasi(
                tur: .eelEskiKonum,
                ileti: "EEL verisi eski konumda. Terminalde depo kökünde önce denetle, sonra taşı. Uygulama taşımayı kendisi yapmaz.",
                satirlar: stderr,
                komutlar: ["python3 bin/eel_tasi.py --kuru", "python3 bin/eel_tasi.py --uygula"],
                ekBilgi: ekBilgi
            )
        }
        if var_("EEL verisi iki konumda") {
            return AcilisHatasi(
                tur: .eelIkiKonum,
                ileti: "EEL verisi hem eski hem yeni konumda. Eski ve yeni kökü elle karşılaştır, sonra denetle. Uygulama hiçbir şeyi silmez ya da taşımaz.",
                satirlar: stderr,
                komutlar: ["python3 bin/eel_tasi.py --kuru"],
                ekBilgi: ekBilgi
            )
        }
        if var_("EEL taşıması yarım kaldı; python3 bin/eel_tasi.py --geri") {
            return AcilisHatasi(
                tur: .eelYarimTasima,
                ileti: "EEL taşıması yarım kalmış. Terminalde depo kökünde taşımayı geri al. Uygulama bunu kendisi yapmaz.",
                satirlar: stderr,
                komutlar: ["python3 bin/eel_tasi.py --geri"],
                ekBilgi: ekBilgi
            )
        }
        let kokHatasiParcalari = [
            "EEL taşıma bildirimi okunamadı",
            "EEL kökü sembolik bağ ya da dizin olmayan bir girdi içeriyor",
            "EEL veri kökleri denetlenemedi",
        ]
        if let satir = sonSatirlar.last(where: { s in kokHatasiParcalari.contains { s.contains($0) } }) {
            return AcilisHatasi(tur: .eelKokHatasi, ileti: gosterilecekSatir(satir), satirlar: stderr, ekBilgi: ekBilgi)
        }
    }
    if !hazirdiktanSonra, var_("zaten çalışıyor") || var_("zaten açık") {
        return AcilisHatasi(tur: .zatenAcik, ileti: "Başka bir Shorts Stüdyo ya da ./motor.sh arayuz açık; onu kapat.", satirlar: stderr)
    }
    if !hazirdiktanSonra, var_("kullanımda") {
        return AcilisHatasi(tur: .portKullanimda, ileti: "Port kullanımda; Ayarlar'dan başka port seç, sonra uygulamayı kapatıp aç.", satirlar: stderr)
    }
    if let satir = sonSatirlar.last(where: { s in ajanKosuluIletileri.contains { s.contains($0) } }) {
        return AcilisHatasi(tur: .ajanKosulu, ileti: gosterilecekSatir(satir), satirlar: stderr)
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
