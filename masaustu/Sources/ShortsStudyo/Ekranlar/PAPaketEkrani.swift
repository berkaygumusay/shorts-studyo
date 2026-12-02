import SwiftUI

struct PAPaketEkrani: View {
    let sarki: PASarkiTaslagi
    let paket: PAPaketTaslagi

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Instagram paketi")
            Text(verbatim: paket.kunye.metin(seri: paket.seriKunyeAdi))
                .font(Tema.Yazi.govdeKalin.monospacedDigit()).foregroundStyle(Tema.acik)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 180, maximum: 250), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                AnimasyonPaketMedyaKarti(ad: "final.mp4") {
                    PAOrnekKare(cizim: .plak, sarki: sarki)
                    Text(verbatim: "Yalnız Türkçe anlatım sesi")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
                AnimasyonPaketMedyaKarti(ad: "Şarkılı önizleme") {
                    PAOrnekKare(cizim: .plak, sarki: sarki)
                    Text(verbatim: "Yalnız bu bilgisayarda, yayına girmez")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
                AnimasyonPaketMedyaKarti(ad: "Kapak") {
                    PAOrnekKare(cizim: .plak, sarki: sarki, kapak: true)
                }
            }.frame(maxWidth: 744, alignment: .leading)
            Rozet(metin: "Müziksiz — şarkıyı Instagram'da sen ekleyeceksin", simge: "music.note")
            AnimasyonPaketMetni(ad: "Reels açıklaması", metin: paket.aciklama, kopyalanabilir: true)
            senkronAdimlari
            BilgiKutusu(metin: "Instagram paylaşımını sen yaparsın.")
        }
    }

    private var senkronAdimlari: some View {
        let adimlar = [
            "final.mp4 dosyasını Reels’e yükle.",
            "Instagram kütüphanesinde aynı sürümü seç ve şarkıyı en baştan ekle.",
            "Paylaşmadan önce Reels’i önizle.",
            "Görüntü ile şarkı arasında kayma varsa zamanını bildir.",
        ]
        return AnimasyonPanel {
            SayfaBolumu(metin: "Reels senkron adımları")
            ForEach(adimlar.indices, id: \.self) { sira in
                HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                    Text(verbatim: "\(sira + 1).").font(Tema.Yazi.govdeKalin.monospacedDigit())
                    Text(verbatim: adimlar[sira]).font(Tema.Yazi.govde)
                }
                .foregroundStyle(Tema.acik)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

// Taslak medyasının ağsız, prosedürel kareleri. Kanal logosu içermez.
struct PAOrnekKare: View {
    let cizim: PAStilOnerisi.Cizim
    var palet: [String] = []
    var sarki: PASarkiTaslagi? = nil
    var kapak = false

    var body: some View {
        Rectangle().fill(renk(0, Tema.yuzey2))
            .aspectRatio(9.0 / 16.0, contentMode: .fit)
            .overlay {
                Canvas { baglam, boyut in
                    switch cizim {
                    case .plak: plak(baglam, boyut)
                    case .baski: baski(baglam, boyut)
                    case .iz: iz(baglam, boyut)
                    }
                }
            }
            .overlay(alignment: kapak ? .topLeading : .bottomLeading) {
                if let sarki {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: sarki.ad).font(kapak ? Tema.Yazi.baslik1 : Tema.Yazi.baslik2)
                            .foregroundStyle(Tema.parlak)
                        Text(verbatim: "\(sarki.sanatci) · \(sarki.yil)").font(Tema.Yazi.kucuk)
                            .foregroundStyle(Tema.acik)
                    }
                    .padding(Tema.Bosluk.m)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(kapak ? Color.clear : Tema.tuval)
                    .padding(kapak ? .top : .bottom, kapak ? Tema.Bosluk.xxl * 2 : Tema.Bosluk.xxl)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            .accessibilityHidden(true)
    }

    private func renk(_ sira: Int, _ varsayilan: Color) -> Color {
        guard palet.indices.contains(sira) else { return varsayilan }
        return Tema.hexRenk(palet[sira]) ?? varsayilan
    }

    private func plak(_ baglam: GraphicsContext, _ boyut: CGSize) {
        let merkez = CGPoint(x: boyut.width * 0.56, y: boyut.height * 0.44)
        for sira in 0..<16 {
            let yaricap = boyut.width * (0.14 + CGFloat(sira) * 0.023)
            let cerceve = CGRect(x: merkez.x - yaricap, y: merkez.y - yaricap,
                                 width: yaricap * 2, height: yaricap * 2)
            baglam.stroke(Path(ellipseIn: cerceve), with: .color(sira.isMultiple(of: 4) ? renk(1, Tema.ortaGumus) : Tema.cizgiHover))
        }
        let yan = boyut.width * 0.11
        baglam.fill(Path(ellipseIn: CGRect(x: merkez.x - yan / 2, y: merkez.y - yan / 2, width: yan, height: yan)),
                    with: .color(renk(2, Tema.yuzey3)))
    }

    private func baski(_ baglam: GraphicsContext, _ boyut: CGSize) {
        for sira in 0..<7 {
            let katman = CGFloat(sira)
            let x = boyut.width * (0.11 + katman * 0.081)
            let y = boyut.height * (0.73 - katman * 0.061)
            let kesit = Path { yol in
                yol.move(to: CGPoint(x: x, y: y))
                yol.addLine(to: CGPoint(x: x + boyut.width * 0.23, y: y))
                yol.addLine(to: CGPoint(x: x + boyut.width * 0.35, y: y - boyut.height * 0.11))
                yol.addLine(to: CGPoint(x: x + boyut.width * 0.12, y: y - boyut.height * 0.11))
                yol.closeSubpath()
            }
            baglam.fill(kesit, with: .color(sira.isMultiple(of: 2) ? renk(1, Tema.acik) : renk(2, Tema.ortaGumus)))
        }
    }

    private func iz(_ baglam: GraphicsContext, _ boyut: CGSize) {
        for sira in 0..<38 {
            let oran = CGFloat(sira) / 37
            let x = boyut.width * (0.12 + 0.76 * oran)
            let orta = boyut.height * (0.48 + 0.08 * sin(oran * 9))
            let genlik = boyut.height * (0.03 + 0.15 * abs(sin(oran * 15) * cos(oran * 28)))
            let kesit = Path { yol in
                yol.move(to: CGPoint(x: x, y: orta - genlik))
                yol.addLine(to: CGPoint(x: x, y: orta + genlik))
            }
            baglam.stroke(kesit, with: .color(sira.isMultiple(of: 4) ? renk(1, Tema.parlak) : renk(2, Tema.solukGumus)))
        }
    }
}
