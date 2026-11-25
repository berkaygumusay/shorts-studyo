import SwiftUI
import StudyoCekirdek

/// ⌘K düğmesi: küçük arama alanıyla aynı dil (yüzey2, çizgi, odakta parlak çerçeve + soluk halka); gerçek bir düğmedir.
private struct KomutCubuguStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.aramaKucuk)
            icerik
                .padding(.leading, Tema.Bosluk.s + 2).padding(.trailing, Tema.Boy.aramaPayKucuk + 1)
                .frame(width: Tema.Boy.komutCubugu, height: Tema.Boy.aramaKucuk)
                .background(h.basili ? Tema.yuzey1 : Tema.yuzey2, in: sekil)
                .overlay { sekil.strokeBorder(h.odak ? Tema.parlak : (h.hover ? Tema.cizgiHover : Tema.cizgiBelirgin), lineWidth: h.odak ? 1.5 : 1) }
                .overlay { if h.odak { RoundedRectangle(cornerRadius: Tema.Kose.aramaKucuk + 4).strokeBorder(Tema.halkaSoluk, lineWidth: 4).padding(-4) } }
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}

/// Üst çubuk (52 pt): solda konum, sağda ⌘K düğmesi. Konum kayıtta iki ayrı yazıdır (ad, durum); dar pencerede durum önce düşer,
/// sonra ad kesilir; ⌘K her zaman kalır.
struct UstCubuk: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli

    var body: some View {
        let konum = konumParcalari(rota: model.rota, durum: model.durum, paketler: model.paketListesi.paketler)
        HStack(spacing: Tema.Bosluk.l) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: Tema.Bosluk.m) {
                    ad(konum.ad).fixedSize()
                    if let d = konum.durum { durum(d).fixedSize() }
                }
                ad(konum.ad)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(verbatim: [konum.ad, konum.durum].compactMap { $0 }.joined(separator: ", ")))
            .accessibilityAddTraits(.isHeader)

            Button { uygulama.paletDegistir() } label: {
                HStack(spacing: Tema.Bosluk.s + 2) {
                    Image(systemName: "magnifyingglass").font(.system(size: 13, weight: .medium)).foregroundStyle(Tema.solukGumus)
                    Text(verbatim: "Ara ya da komut yaz…").font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus).lineLimit(1)
                    Spacer(minLength: 0)
                    KisayolRozeti(metin: "⌘K")
                }
            }
            .buttonStyle(KomutCubuguStili()).focusEffectDisabled()
            .layoutPriority(1)
            .accessibilityLabel(Text(verbatim: "Komut paleti"))
            .accessibilityHint(Text(verbatim: "Kısayol ⌘K"))
        }
        .padding(.horizontal, Tema.Boy.kabukPayi)
        .frame(height: Tema.Boy.ustCubuk)
        .overlay(alignment: .bottom) { Rectangle().fill(Tema.cizgi).frame(height: 1) }
    }

    private func ad(_ s: String) -> some View {
        Text(verbatim: s).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.parlak).lineLimit(1).truncationMode(.tail)
    }
    private func durum(_ s: String) -> some View {
        Text(verbatim: s).font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus).lineLimit(1)
    }
}

/// Konum: kayıtta (keşif, iş, önceki video) kenar satırıyla aynı ad ve durum; ana sayfa ve yeni videoda tek yazı.
func konumParcalari(rota: Rota, durum: DurumYaniti?, paketler: [PaketOzeti]) -> (ad: String, durum: String?) {
    switch rota {
    case .ana, .yeni:
        return (konumBasligi(rota: rota, durum: durum), nil)
    case .kesif, .isKaydi, .paket:
        if let k = kenarBolumleri(durum: durum, paketler: paketler).tumu.first(where: { $0.rota == rota }) { return (k.ad, k.durum) }
        return (konumBasligi(rota: rota, durum: durum), nil)
    }
}
