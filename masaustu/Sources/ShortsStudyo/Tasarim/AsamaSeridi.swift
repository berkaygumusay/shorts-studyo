import SwiftUI

struct AsamaSeridi: View {
    enum Durum: Equatable {
        case bilinmiyor, bekliyor, tamam, etkin, hata, sonBilinenHata

        var erisilebilirlik: String {
            switch self {
            case .bilinmiyor: "Bilinmiyor"
            case .bekliyor: "Bekliyor"
            case .tamam: "Tamamlandı"
            case .etkin: "Etkin"
            case .hata: "Hata"
            case .sonBilinenHata: "Son bilinen aşama, hata"
            }
        }

        var hatali: Bool { self == .hata || self == .sonBilinenHata }
    }

    struct Asama {
        let ad: String
        let simge: String
        let durum: Durum
        var ayrinti: String? = nil
        var yardim: String? = nil
    }

    let asamalar: [Asama]
    let etiket: String
    var aralik = Tema.Bosluk.m

    var body: some View {
        HStack(alignment: .top, spacing: aralik) {
            ForEach(asamalar.indices, id: \.self) { sira in isaret(asamalar[sira]).id(sira) }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: etiket))
        .hareket(Tema.Hareket.kesifGecisi, deger: asamalar.map(\.durum), azaltincaDurgun: true)
    }

    private func isaret(_ asama: Asama) -> some View {
        let etkin = asama.durum == .etkin
        let tamam = asama.durum == .tamam
        let hatali = asama.durum.hatali
        let belirgin = etkin || hatali
        let vurgu = hatali ? Tema.hata : Tema.parlak
        let darSerit = asamalar.count > 8
        let tekKelime = asama.ad.split(whereSeparator: \.isWhitespace).count == 1
        let adYazisi = darSerit ? Tema.Yazi.kucuk : (belirgin ? Tema.Yazi.ikincilKalin : Tema.Yazi.ikincil)
        let erisilebilirDurum = [asama.durum.erisilebilirlik, asama.ayrinti].compactMap { $0 }.joined(separator: ", ")
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Image(systemName: hatali ? "exclamationmark" : (tamam ? "checkmark" : asama.simge))
                .font(Tema.Yazi.durumSimgesiKucuk)
                .foregroundStyle(belirgin ? vurgu : (tamam ? Tema.acik : Tema.solukGumus))
                .frame(width: Tema.Boy.kesifAsamaIsareti, height: Tema.Boy.kesifAsamaIsareti)
                .background(belirgin ? Tema.yuzey3 : Tema.yuzey1, in: Circle())
                .overlay { Circle().strokeBorder(belirgin ? vurgu : Tema.cizgiBelirgin, lineWidth: Tema.Boy.inceCizgi) }
            Capsule()
                .fill(belirgin ? vurgu : (tamam ? Tema.ortaGumus : Tema.cizgiBelirgin))
                .frame(height: Tema.Boy.ilerlemeCubuk)
                .shadow(color: etkin ? Tema.gumusParlama : .clear, radius: Tema.Boy.kesifParlama)
            Text(verbatim: asama.ad)
                .font(adYazisi)
                .foregroundStyle(etkin ? Tema.parlak : (hatali ? Tema.hataMetin : (tamam ? Tema.ortaGumus : Tema.solukGumus)))
                .lineLimit(darSerit && tekKelime ? 1 : 2)
                .minimumScaleFactor(darSerit ? 0.75 : 1)
                .allowsTightening(darSerit)
            if let ayrinti = asama.ayrinti {
                Text(verbatim: ayrinti)
                    .font(Tema.Yazi.kucuk.monospacedDigit()).foregroundStyle(Tema.solukGumus)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .help(Text(verbatim: asama.yardim ?? asama.ad))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: asama.ad))
        .accessibilityValue(Text(verbatim: erisilebilirDurum))
        .accessibilityHint(Text(verbatim: asama.yardim ?? ""))
    }
}
