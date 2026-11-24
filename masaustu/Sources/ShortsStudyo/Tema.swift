import SwiftUI
import AppKit

/// Bütün ham renkler yalnız burada yaşar (siyah + gümüş; kırmızı yalnız hata, kilit ve uyarı işareti).
enum Tema {
    // MARK: Renk belirteçleri
    static let zemin = Color(hex: 0x0A0A0B)
    static let kenar = Color(hex: 0x060607)
    static let yuzey = Color(hex: 0x111113)
    static let cizgi = Color(hex: 0x202023)
    static let girisZemin = Color(hex: 0x0E0E10)
    static let girisCizgi = Color(hex: 0x2A2A2E)
    static let secimZemin = Color(hex: 0x1E1E21)
    static let dugmeZemin = Color(hex: 0x18181B)
    static let dugmeCizgi = Color(hex: 0x2E2E33)
    static let ustCizgi = Color(hex: 0x1C1C1F)
    static let gumusAcik = LinearGradient(colors: [Color(hex: 0xF4F4F5), Color(hex: 0xC4C4C9)], startPoint: .top, endPoint: .bottom)
    static let birincilMetin = Color(hex: 0x09090B)
    static let parlak = Color(hex: 0xF4F4F5)
    static let metin = Color(hex: 0xE4E4E7)
    static let orta = Color(hex: 0xA1A1A8)
    static let ikincil = Color(hex: 0x7C7C84)
    static let soluk = Color(hex: 0x5C5C63)
    static let seciliCerceve = Color(hex: 0xA1A1AA)
    static let gumus = Color(hex: 0xD4D4D8)
    static let hata = Color(hex: 0xE5484D)
    static let golge = Color(hex: 0x000000)
    // Hata kutusu: hata kırmızısının soluk zemini/çerçevesi ve açık pembe metni (tema-gumus.html, 2. yön).
    static let hataZemin = Color(hex: 0xE5484D).opacity(0.08)
    static let hataCerceve = Color(hex: 0xE5484D).opacity(0.35)
    static let hataMetin = Color(hex: 0xF0A3A5)
    static let yerTutucu = LinearGradient(colors: [Color(hex: 0x1C1C1F), Color(hex: 0x2A2A2E)], startPoint: .topLeading, endPoint: .bottomTrailing)

    // MARK: AppKit karşılıkları (pencere zemini, simge)
    static let zeminNS = NSColor(srgbRed: 0x0A / 255, green: 0x0A / 255, blue: 0x0B / 255, alpha: 1)
    static let simgeUstNS = NSColor(srgbRed: 0xF4 / 255, green: 0xF4 / 255, blue: 0xF5 / 255, alpha: 1)
    static let simgeAltNS = NSColor(srgbRed: 0xC4 / 255, green: 0xC4 / 255, blue: 0xC9 / 255, alpha: 1)
    static let simgeZeminNS = NSColor(srgbRed: 0x06 / 255, green: 0x06 / 255, blue: 0x07 / 255, alpha: 1)

    // Düzenleyici (NSTextView): metin, imleç ve seçim rengi; belge yazısı New York 15 pt.
    static let metinNS = NSColor(srgbRed: 0xE4 / 255, green: 0xE4 / 255, blue: 0xE7 / 255, alpha: 1)
    static let imlecNS = NSColor(srgbRed: 0xF4 / 255, green: 0xF4 / 255, blue: 0xF5 / 255, alpha: 1)
    static let secimNS = NSColor(srgbRed: 0xA1 / 255, green: 0xA1 / 255, blue: 0xAA / 255, alpha: 0.35)
    static var belgeNS: NSFont {
        let taban = NSFont.systemFont(ofSize: 15)
        return taban.fontDescriptor.withDesign(.serif).flatMap { NSFont(descriptor: $0, size: 15) } ?? taban
    }

    // MARK: Yazı tipleri
    static let baslik = Font.system(size: 15, weight: .semibold)
    static let govde = Font.system(size: 13)
    static let govdeKalin = Font.system(size: 13, weight: .semibold)
    static let kucuk = Font.system(size: 11.5)
    static let etiket = Font.system(size: 10.5, weight: .semibold)
    static let kisayol = Font.system(size: 10.5)
    static let belge = Font.system(size: 15, design: .serif)
    static let gunluk = Font.system(.body, design: .monospaced)
    static let gunlukKucuk = Font.system(size: 11, design: .monospaced)
    static let isaret = Font.system(size: 11)
}

private extension Color {
    init(hex: UInt32) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: 1)
    }
}

// MARK: Düğme ve kart stilleri

private struct DugmeGovdesi<I: View>: View {
    let icerik: I
    let basili: Bool
    let birincil: Bool
    @Environment(\.isEnabled) private var etkin
    @Environment(\.isFocused) private var odakta

    var body: some View {
        icerik
            .font(.system(size: 12, weight: birincil ? .semibold : .medium))
            .foregroundStyle(birincil ? Tema.birincilMetin : Tema.gumus)
            .padding(.horizontal, 12).padding(.vertical, 6)
            .background {
                RoundedRectangle(cornerRadius: 6).fill(birincil ? AnyShapeStyle(Tema.gumusAcik) : AnyShapeStyle(Tema.dugmeZemin))
            }
            .overlay {
                RoundedRectangle(cornerRadius: 6).strokeBorder(birincil ? Color.clear : Tema.dugmeCizgi, lineWidth: 1)
            }
            .overlay {
                if odakta { RoundedRectangle(cornerRadius: 8).strokeBorder(Tema.seciliCerceve, lineWidth: 2).padding(-3) }
            }
            .opacity(etkin ? (basili ? 0.8 : 1) : 0.35)
            .contentShape(RoundedRectangle(cornerRadius: 6))
    }
}

struct BirincilDugmeStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        DugmeGovdesi(icerik: configuration.label, basili: configuration.isPressed, birincil: true)
    }
}

struct IkincilDugmeStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        DugmeGovdesi(icerik: configuration.label, basili: configuration.isPressed, birincil: false)
    }
}

struct KartStili: ViewModifier {
    var secili = false
    func body(content: Content) -> some View {
        content
            .padding(12)
            .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 10))
            .overlay {
                RoundedRectangle(cornerRadius: 10).strokeBorder(secili ? Tema.seciliCerceve : Tema.cizgi, lineWidth: 1)
            }
    }
}

extension View {
    func kart(secili: Bool = false) -> some View { modifier(KartStili(secili: secili)) }
}
