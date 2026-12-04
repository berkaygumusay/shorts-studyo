import SwiftUI
import StudyoCekirdek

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
        var gecenBaslangici: Date? = nil
    }

    let asamalar: [Asama]
    let etiket: String?
    var aralik = Tema.Bosluk.m
    var adlarBelirgin = false
    var secili: Int? = nil
    var sec: ((Int) -> Void)? = nil
    var siraAraligi: Range<Int>? = nil

    nonisolated static func satirAraliklari(adimSayisi: Int) -> [Range<Int>] {
        guard adimSayisi > AnimasyonAsamasi.allCases.count else { return [0..<adimSayisi] }
        let orta = (adimSayisi + 1) / 2
        return [0..<orta, orta..<adimSayisi]
    }

    @ViewBuilder var body: some View {
        if let etiket {
            satir.accessibilityElement(children: .contain)
                .accessibilityLabel(Text(verbatim: etiket))
        } else {
            satir
        }
    }

    private var satir: some View {
        HStack(alignment: .top, spacing: aralik) {
            ForEach(siraAraligi ?? asamalar.indices, id: \.self) { sira in
                if let sec {
                    Button { sec(sira) } label: {
                        isaret(asamalar[sira])
                            .contentShape(Rectangle())
                            .background {
                                if secili == sira {
                                    RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
                                        .strokeBorder(Tema.cizgiEylem)
                                        .padding(-Tema.Bosluk.xs)
                                }
                            }
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(secili == sira ? .isSelected : [])
                    .accessibilitySortPriority(Double(asamalar.count - sira))
                    .id(sira)
                } else {
                    isaret(asamalar[sira]).id(sira)
                }
            }
        }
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
        let adYazisi = darSerit && !adlarBelirgin ? Tema.Yazi.kucuk : (belirgin ? Tema.Yazi.ikincilKalin : Tema.Yazi.ikincil)
        let adRengi = etkin ? Tema.parlak : (hatali ? Tema.hataMetin : (tamam || adlarBelirgin ? Tema.ortaGumus : Tema.solukGumus))
        let canli = asama.gecenBaslangici != nil
        let erisilebilirDurum = [asama.durum.erisilebilirlik, canli ? nil : asama.ayrinti].compactMap { $0 }.joined(separator: ", ")
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Image(systemName: hatali ? "exclamationmark" : (tamam ? "checkmark" : asama.simge))
                .font(Tema.Yazi.durumSimgesiKucuk)
                .foregroundStyle(belirgin ? vurgu : (tamam ? Tema.acik : Tema.solukGumus))
                .frame(width: Tema.Boy.kesifAsamaIsareti, height: Tema.Boy.kesifAsamaIsareti)
                .background(belirgin ? Tema.yuzey3 : Tema.yuzey1, in: Circle())
                .overlay { Circle().strokeBorder(belirgin ? vurgu : Tema.cizgiBelirgin, lineWidth: Tema.Boy.inceCizgi) }
                .accessibilityHidden(true)
            Capsule()
                .fill(belirgin ? vurgu : (tamam ? Tema.ortaGumus : Tema.cizgiBelirgin))
                .frame(height: Tema.Boy.ilerlemeCubuk)
                .shadow(color: etkin ? Tema.gumusParlama : .clear, radius: Tema.Boy.kesifParlama)
                .accessibilityHidden(true)
            Text(verbatim: asama.ad)
                .font(adYazisi)
                .foregroundStyle(adRengi)
                .lineLimit(darSerit && tekKelime ? 1 : 2)
                .minimumScaleFactor(darSerit ? 0.75 : 1)
                .allowsTightening(darSerit)
                .accessibilityHidden(true)
            Group {
                if let baslangic = asama.gecenBaslangici {
                    GecenSureYazisi(baslangic: baslangic, tahmin: asama.ayrinti)
                } else if let ayrinti = asama.ayrinti {
                    Text(verbatim: ayrinti)
                }
            }
            .font(Tema.Yazi.kucuk.monospacedDigit()).foregroundStyle(Tema.solukGumus)
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .help(Text(verbatim: asama.yardim ?? asama.ad))
        .accessibilityElement(children: canli ? .contain : .ignore)
        .accessibilityLabel(Text(verbatim: asama.ad))
        .accessibilityValue(Text(verbatim: erisilebilirDurum))
        .accessibilityHint(Text(verbatim: asama.yardim ?? ""))
    }
}

struct GecenSureYazisi: View {
    let baslangic: Date
    var onEk = ""
    var tahmin: String? = nil

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { zaman in
            let gecen = max(0, zaman.date.timeIntervalSince(baslangic))
            let sure = sureBicimi(ms: Int(gecen.rounded(.down)) * 1_000)
            let ek = tahmin.map { "\n\($0)" } ?? ""
            Text(verbatim: onEk + sure + ek)
                .accessibilityLabel(Text(verbatim: "Geçen: " + sure + ek))
        }
    }
}

struct CanliKalanSureYazisi: View {
    let tahmin: CanliSureTahmini
    var onEk = ""
    var sonEk = ""

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { zaman in
            let saniye = tahmin.kalan(simdi: zaman.date).rounded(.up)
            let miktar = saniye < 60 ? saniye : (saniye / 60).rounded()
            let birim = saniye < 60 ? "sn" : "dk"
            Text(verbatim: "\(onEk)~\(miktar.formatted(.number.precision(.fractionLength(0)))) \(birim)\(sonEk)")
                .font(Tema.Yazi.ikincil.monospacedDigit()).foregroundStyle(Tema.ortaGumus)
                .fixedSize()
        }
    }
}
