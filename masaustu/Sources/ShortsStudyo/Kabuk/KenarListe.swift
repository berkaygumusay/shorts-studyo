import SwiftUI
import StudyoCekirdek

struct KenarSatirStili: ButtonStyle {
    let secili: Bool
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, secili: secili, basili: configuration.isPressed)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let secili: Bool
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.isEnabled) private var etkin
        var body: some View {
            icerik
                .padding(.horizontal, 8)
                .frame(maxWidth: .infinity, minHeight: 28, maxHeight: 28, alignment: .leading)
                .background(secili ? Tema.secimZemin : (basili ? Tema.secimZemin.opacity(0.5) : Color.clear), in: RoundedRectangle(cornerRadius: 6))
                .overlay(alignment: .leading) {
                    if secili { Rectangle().fill(Tema.gumus).frame(width: 2).padding(.vertical, 4) }
                }
                .overlay { if odakta { RoundedRectangle(cornerRadius: 6).strokeBorder(Tema.seciliCerceve, lineWidth: 1.5) } }
                .opacity(etkin ? 1 : 0.5)
                .contentShape(Rectangle())
        }
    }
}

private struct KenarSatiri: View {
    let isaret: DurumIsareti?
    let ad: String
    let etiket: String?
    let secili: Bool
    let eylem: () -> Void

    var body: some View {
        Button(action: eylem) {
            HStack(spacing: 8) {
                if let isaret { IsaretGorunumu(isaret: isaret).frame(width: 14) }
                Text(verbatim: ad).font(.system(size: 13)).foregroundStyle(secili ? Tema.parlak : Tema.orta).lineLimit(1).truncationMode(.tail)
                    .layoutPriority(2)
                Spacer(minLength: 4)
                if let etiket { Text(verbatim: etiket).font(Tema.kisayol).foregroundStyle(Tema.soluk).lineLimit(1).layoutPriority(1) }
            }
        }
        .buttonStyle(KenarSatirStili(secili: secili))
        .focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: [isaret?.erisilebilirlik, ad, etiket].compactMap { $0 }.joined(separator: ", ")))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }
}

struct KenarListe: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli

    private var anaSecili: Bool { model.rota == .ana }
    private var yeniSecili: Bool { if case .yeni = model.rota { return true } else { return false } }

    private func gezinme(_ ad: String, kisayol: String, secili: Bool, eylem: @escaping () -> Void) -> some View {
        Button(action: eylem) {
            HStack(spacing: 8) {
                Text(verbatim: ad).font(.system(size: 13)).foregroundStyle(secili ? Tema.parlak : Tema.orta)
                Spacer(minLength: 4)
                KisayolRozeti(metin: kisayol)
            }
        }
        .buttonStyle(KenarSatirStili(secili: secili)).focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: ad))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }

    var body: some View {
        let paketler = model.paketListesi
        let bolumler = kenarBolumleri(durum: model.durum, paketler: paketler.paketler)
        VStack(spacing: 0) {
            Color.clear.frame(height: 40)   // trafik ışıkları payı kaydırmanın dışında
            ScrollView {
            VStack(alignment: .leading, spacing: 2) {
                gezinme("Ana sayfa", kisayol: "⌘0", secili: anaSecili) { uygulama.git(.ana) }
                gezinme("Yeni video", kisayol: "⌘N", secili: yeniSecili) { uygulama.yeniKesif() }

                if bolumler.bos && model.durum != nil && paketler.yuklendi && paketler.hata == nil {
                    bos("Başlamak için Yeni video").padding(.top, 12)
                }
                ForEach(bolumler.dolular, id: \.bolum) { b in
                    bolum(b.bolum.baslik)
                    ForEach(b.kayitlar) { k in
                        KenarSatiri(isaret: k.isaret, ad: k.ad, etiket: k.durum, secili: model.rota == k.rota) { uygulama.git(k.rota) }
                            .help(Text(verbatim: "\(k.ad) · \(k.durum)"))
                    }
                }
                if let h = paketler.hata {
                    Text(verbatim: "önceki videolar okunamadı: \(h)").font(.system(size: 11.5)).foregroundStyle(Tema.hataMetin)
                        .lineLimit(1).truncationMode(.tail)
                        .padding(.horizontal, 8).padding(.vertical, 3)
                        .accessibilityLabel(Text(verbatim: "Hata: önceki videolar okunamadı: \(h)"))
                }
            }
            .padding(.horizontal, 8).padding(.top, 4).padding(.bottom, 10)
            }
        }
    }

    private func bolum(_ ad: String) -> some View {
        KenarBasligi(metin: ad).padding(.horizontal, 8).padding(.top, 12).padding(.bottom, 4)
    }

    private func bos(_ metin: String) -> some View {
        Text(verbatim: metin).font(.system(size: 12)).foregroundStyle(Tema.soluk).padding(.horizontal, 8).padding(.vertical, 3)
    }
}
