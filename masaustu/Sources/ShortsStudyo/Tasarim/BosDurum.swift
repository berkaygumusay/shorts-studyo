import SwiftUI

/// Boş ekran: simge, başlık, açıklama, isteğe bağlı eylem (boşluk bir davettir).
struct BosDurum: View {
    let simge: String
    let baslik: String
    var aciklama: String?
    var eylem: AramaEylemi?

    var body: some View {
        VStack(spacing: Tema.Bosluk.l) {
            Image(systemName: simge)
                .font(.system(size: 18, weight: .regular)).foregroundStyle(Tema.ortaGumus)
                .frame(width: 44, height: 44)
                .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
                .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(Tema.cizgi, lineWidth: 1) }
                .accessibilityHidden(true)
            VStack(spacing: Tema.Bosluk.xs + 2) {
                Text(verbatim: baslik).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak).multilineTextAlignment(.center)
                    .accessibilityAddTraits(.isHeader)
                if let aciklama {
                    Text(verbatim: aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).multilineTextAlignment(.center)
                        .frame(maxWidth: 360)
                }
            }
            if let eylem {
                Button(action: eylem.calistir) { Text(verbatim: eylem.baslik) }.dugme(.ikincil, .orta)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, Tema.Bosluk.xxl)
        .accessibilityElement(children: .contain)
    }
}

/// Yükleniyor: statik iskelet (parlama yok); satırlar farklı genişlikte.
struct YukleniyorDurumu: View {
    var satir = 3
    var kareli = false
    private let genislikler: [CGFloat] = [0.62, 0.9, 0.46, 0.74]

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            ForEach(0..<satir, id: \.self) { i in
                HStack(spacing: Tema.Bosluk.m) {
                    if kareli {
                        RoundedRectangle(cornerRadius: Tema.Kose.kare).fill(Tema.yuzey2).aspectRatio(16.0 / 9.0, contentMode: .fit).frame(width: 64)
                    }
                    GeometryReader { g in
                        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                            Capsule().fill(Tema.yuzey2).frame(width: g.size.width * genislikler[i % genislikler.count], height: 10)
                            Capsule().fill(Tema.yuzey1).overlay { Capsule().strokeBorder(Tema.cizgi, lineWidth: 1) }
                                .frame(width: g.size.width * genislikler[(i + 2) % genislikler.count] * 0.7, height: 8)
                        }
                    }
                    .frame(height: 28)
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "Yükleniyor"))
    }
}
