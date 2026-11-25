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

    private var yeniSecili: Bool { if case .yeni = model.rota { return true } else { return false } }

    var body: some View {
        VStack(spacing: 0) {
            Color.clear.frame(height: 40)   // trafik ışıkları payı kaydırmanın dışında
            ScrollView {
            VStack(alignment: .leading, spacing: 2) {
                Button { uygulama.yeniKesif() } label: {
                    HStack(spacing: 8) {
                        Text(verbatim: "＋ Yeni keşif").font(.system(size: 13)).foregroundStyle(yeniSecili ? Tema.parlak : Tema.orta)
                        Spacer(minLength: 4)
                        KisayolRozeti(metin: "⌘N")
                    }
                }
                .buttonStyle(KenarSatirStili(secili: yeniSecili)).focusEffectDisabled()
                .accessibilityLabel(Text(verbatim: "Yeni keşif"))
                .accessibilityAddTraits(yeniSecili ? .isSelected : [])
                .padding(.bottom, 4)

                bolum("Keşifler")
                let kesifler = model.durum?.kesifler ?? []
                if kesifler.isEmpty { bos("Henüz keşif yok") }
                ForEach(kesifler, id: \.kimlik) { k in
                    KenarSatiri(isaret: kesifIsareti(k.durum), ad: k.oyun?.kisaAd ?? k.girdi, etiket: kesifEtiketi(k.durum),
                                secili: model.rota == .kesif(k.kimlik)) { uygulama.git(.kesif(k.kimlik)) }
                }

                bolum("İşler")
                let isler = model.durum?.isler ?? []
                if isler.isEmpty { bos("Henüz iş yok") }
                ForEach(isler, id: \.ad) { i in
                    KenarSatiri(isaret: isIsareti(i.durum), ad: i.baslik, etiket: isEtiketi(durum: i.durum, asama: i.asama),
                                secili: model.rota == .isKaydi(i.ad)) { uygulama.git(.isKaydi(i.ad)) }
                }

                let onceki = model.paketListesi
                if onceki.gorunur {
                    bolum("Önceki videolar")
                    if let h = onceki.hata {
                        Text(verbatim: "önceki videolar okunamadı: \(h)").font(.system(size: 11.5)).foregroundStyle(Tema.hataMetin)
                            .lineLimit(1).truncationMode(.tail)
                            .padding(.horizontal, 8).padding(.vertical, 3)
                            .accessibilityLabel(Text(verbatim: "Hata: önceki videolar okunamadı: \(h)"))
                    }
                    ForEach(onceki.paketler, id: \.kimlik) { p in
                        KenarSatiri(isaret: .bitti, ad: p.ad, etiket: paketTarihiBicimi(p.tarih),
                                    secili: model.rota == .paket(p.kimlik)) { uygulama.git(.paket(p.kimlik)) }
                    }
                }

                Text(verbatim: "Galeri · Plan 3").font(.system(size: 13)).foregroundStyle(Tema.soluk.opacity(0.7))
                    .padding(.horizontal, 8).padding(.top, 18)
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
