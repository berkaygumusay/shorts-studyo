import SwiftUI
import StudyoCekirdek

/// Şerit hesapları (saf): konum aralığa sıkıştırılır, her adım eşit bölümdür.
enum SeritGeometrisi {
    static func konum(_ k: Int, adet: Int) -> Int { adet <= 0 ? 0 : min(max(k, 0), adet - 1) }
    static func bolumGenisligi(_ toplam: CGFloat, adet: Int) -> CGFloat { adet <= 0 ? 0 : max(toplam, 0) / CGFloat(adet) }
    /// Bölümün sol kenarı: tik, playhead ve ad buradan başlar.
    static func x(_ konum: Int, toplam: CGFloat, adet: Int) -> CGFloat { bolumGenisligi(toplam, adet: adet) * CGFloat(max(konum, 0)) }
    /// Playhead'in sol kenarı: tamamlanmış işte sağ uçta (cetvel %100), değilse bölümün başında.
    static func playheadX(_ konum: Int, tamam: Bool, toplam: CGFloat, adet: Int, kalinlik: CGFloat) -> CGFloat {
        tamam ? max(toplam - kalinlik, 0) : x(konum, toplam: toplam, adet: adet)
    }
    /// Biten (parlak) izin genişliği.
    static func bitenGenislik(_ konum: Int, tamam: Bool, toplam: CGFloat, adet: Int) -> CGFloat {
        tamam ? max(toplam, 0) : x(konum, toplam: toplam, adet: adet)
    }
    /// Ekran okuyucu etiketi: "Adım 3 / 6, Konu".
    static func etiket(_ konum: Int, tamam: Bool, adimlar: [String]) -> String {
        let k = Self.konum(konum, adet: adimlar.count)
        guard adimlar.indices.contains(k) else { return "" }
        return "Adım \(k + 1) / \(adimlar.count), \(adimlar[k])" + (tamam ? ", tamamlandı" : "")
    }
}

/// Bitmiş iş: cetvel tamamdır (video hazır). Önceki video paketinde şerit zaten gösterilmez.
func seritTamam(rota: Rota, durum: DurumYaniti?) -> Bool {
    guard case .isKaydi(let ad) = rota else { return false }
    return durum?.isler.first { $0.ad == ad }?.durum == .bitti
}

/// Zaman cetveli: Oyun · Tür · Konu · Metin · Üretim · Video, 6 eşit bölüm. İz 1 pt, biten kısım 2 pt parlak, her bölüm başında 1x6 tik,
/// bulunulan bölümün başında 2x16 playhead ve parlak ad, gelecek soluk. Ana sayfada ve paket ekranında gösterilmez (kabuk karar verir).
struct AdimSeridi: View {
    let konum: Int
    var tamam = false
    @Environment(\.sayfaPayi) private var sayfaPayi

    var body: some View {
        let adimlar = SERIT_ADIMLARI
        let n = adimlar.count
        let k = SeritGeometrisi.konum(konum, adet: n)
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs - 1) {
            GeometryReader { g in
                let w = g.size.width
                let tik = SeritGeometrisi.bolumGenisligi(w, adet: n)
                ZStack(alignment: .leading) {
                    Rectangle().fill(Tema.cizgiBelirgin).frame(height: Tema.Boy.adimIz)
                    Capsule().fill(Tema.acik).frame(width: SeritGeometrisi.bitenGenislik(k, tamam: tamam, toplam: w, adet: n), height: Tema.Boy.adimBitenIz)
                    ForEach(0..<n, id: \.self) { i in
                        Rectangle().fill(i <= k ? Tema.acik : Tema.cizgiBelirgin).frame(width: 1, height: Tema.Boy.adimTik)
                            .offset(x: tik * CGFloat(i))
                    }
                    Capsule().fill(Tema.parlak).frame(width: Tema.Boy.playheadKalinlik, height: Tema.Boy.adimPlayhead)
                        .offset(x: SeritGeometrisi.playheadX(k, tamam: tamam, toplam: w, adet: n, kalinlik: Tema.Boy.playheadKalinlik))
                }
                .frame(width: w, height: g.size.height, alignment: .leading)
                .hareket(Tema.Hareket.yay, deger: k)
                .hareket(Tema.Hareket.yay, deger: tamam)
            }
            .frame(height: Tema.Boy.adimPlayhead)

            HStack(spacing: 0) {
                ForEach(Array(adimlar.enumerated()), id: \.offset) { i, ad in
                    let bitti = i < k, simdi = i == k
                    Text(verbatim: ad)
                        .font(simdi ? Tema.Yazi.kucukKalin : Tema.Yazi.kucuk)
                        .foregroundStyle(simdi ? Tema.parlak : (bitti ? Tema.ortaGumus : Tema.solukGumus))
                        .lineLimit(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .padding(.horizontal, sayfaPayi).padding(.top, Tema.Bosluk.xs).padding(.bottom, Tema.Bosluk.m)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: SeritGeometrisi.etiket(k, tamam: tamam, adimlar: adimlar)))
    }
}
