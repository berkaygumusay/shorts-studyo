import SwiftUI
import StudyoCekirdek

/// Şerit hesapları (saf): konum aralığa sıkıştırılır, her adım eşit bölümdür.
enum SeritGeometrisi {
    static func konum(_ k: Int, adet: Int) -> Int { adet <= 0 ? 0 : min(max(k, 0), adet - 1) }
    static func bolumGenisligi(_ toplam: CGFloat, adet: Int) -> CGFloat { adet <= 0 ? 0 : max(toplam, 0) / CGFloat(adet) }
    /// Bölümün sol kenarı: tik, playhead ve ad buradan başlar.
    static func x(_ konum: Int, toplam: CGFloat, adet: Int) -> CGFloat { bolumGenisligi(toplam, adet: adet) * CGFloat(max(konum, 0)) }
}

/// Zaman cetveli: Oyun · Tür · Konu · Metin · Üretim · Video, 6 eşit bölüm. Biten kısım parlak çizgi, bulunulan bölümün başında
/// playhead ve parlak ad, gelecek soluk. Ana sayfada ve paket ekranında gösterilmez (kabuk karar verir).
struct AdimSeridi: View {
    let konum: Int

    var body: some View {
        let adimlar = SERIT_ADIMLARI
        let n = adimlar.count
        let k = SeritGeometrisi.konum(konum, adet: n)
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            GeometryReader { g in
                let w = g.size.width
                let tik = SeritGeometrisi.bolumGenisligi(w, adet: n)
                ZStack(alignment: .leading) {
                    Capsule().fill(Tema.cizgiBelirgin).frame(height: 2)
                    Capsule().fill(Tema.acik).frame(width: SeritGeometrisi.x(k, toplam: w, adet: n), height: 2)
                    ForEach(0..<n, id: \.self) { i in
                        Rectangle().fill(i <= k ? Tema.acik : Tema.cizgiBelirgin).frame(width: 1, height: Tema.Boy.adimTik)
                            .offset(x: tik * CGFloat(i))
                    }
                    Capsule().fill(Tema.parlak).frame(width: Tema.Boy.playheadKalinlik, height: Tema.Boy.adimIz)
                        .offset(x: SeritGeometrisi.x(k, toplam: w, adet: n))
                }
                .frame(width: w, height: g.size.height, alignment: .leading)
                .hareket(Tema.Hareket.yay, deger: k)
            }
            .frame(height: Tema.Boy.adimIz)
            .accessibilityHidden(true)

            HStack(spacing: 0) {
                ForEach(Array(adimlar.enumerated()), id: \.offset) { i, ad in
                    let bitti = i < k, simdi = i == k
                    Text(verbatim: ad)
                        .font(simdi ? Tema.Yazi.kucukKalin : Tema.Yazi.kucuk)
                        .foregroundStyle(simdi ? Tema.parlak : (bitti ? Tema.ortaGumus : Tema.solukGumus))
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel(Text(verbatim: "\(ad), \(bitti ? "tamam" : (simdi ? "şimdiki adım" : "henüz değil"))"))
                }
            }
        }
        .padding(.horizontal, Tema.Boy.kabukPayi).padding(.top, Tema.Bosluk.s - 2).padding(.bottom, Tema.Bosluk.xs)
        .accessibilityElement(children: .contain)
    }
}
