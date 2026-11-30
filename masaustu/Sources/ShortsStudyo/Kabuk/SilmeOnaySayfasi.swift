import SwiftUI
import StudyoCekirdek

struct SilmeOnaySayfasi: View {
    let oturum: SilmeOturumu
    let kapat: () -> Void
    @FocusState private var vazgecOdakta: Bool
    @State private var govdeYuksekligi: CGFloat?

    var body: some View {
        ZStack {
            Tema.modalPerde.ignoresSafeArea()
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                baslik
                    .padding(.horizontal, Tema.Bosluk.xs)
                KaydirmaAlani {
                    govde.onGeometryChange(for: CGFloat.self) { $0.size.height } action: { govdeYuksekligi = $0 }
                }
                .frame(maxHeight: govdeYuksekligi)
                dugmeler
                    .padding(.horizontal, Tema.Bosluk.xs)
            }
            .padding(.horizontal, Tema.Bosluk.xl - Tema.Bosluk.xs)
            .padding(.vertical, Tema.Bosluk.xl)
            .frame(maxWidth: Tema.Boy.silmeKartiEn)
            .yukseltiKabi()
            .padding(Tema.Bosluk.xl)
            .accessibilityElement(children: .contain)
            .accessibilityAddTraits(.isModal)
        }
        .onAppear { vazgecOdakta = true }
        .onExitCommand(perform: oturum.silme.bekliyor ? nil : kapat)
    }

    private var baslik: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: "“\(oturum.hedef.gorunenAd)” kalıcı olarak silinsin mi?")
                .font(Tema.baslik)
                .foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            Text(verbatim: "Geri alınamaz; çöp kutusu yoktur.")
                .font(Tema.Yazi.ikincil)
                .foregroundStyle(Tema.ortaGumus)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private var govde: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            switch oturum.onizleme.durum {
            case .yukleniyor:
                let etiket = "Silinecekler hesaplanıyor"
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    Text(verbatim: etiket)
                        .font(Tema.Yazi.ikincil)
                        .foregroundStyle(Tema.ortaGumus)
                        .accessibilityHidden(true)
                    IlerlemeCizgisi(deger: nil, etiket: etiket)
                }
            case .hata(let hata):
                HataKutusu(ileti: hata)
                Button("Yeniden dene") { oturum.onizleme.yenile() }
                    .dugme(.ikincil, .kucuk)
            case .gizli:
                BilgiKutusu(metin: "Bu sunucu silmeyi desteklemiyor.")
            case .hazir(let onizleme):
                silinecekler(onizleme)
                if let engel = oturum.engel { UyariSatiri(metin: engel) }
                onayAlani
            }
            if let hata = oturum.hata {
                HataKutusu(ileti: hata)
            }
        }
        .padding(Tema.Bosluk.xs)
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func silinecekler(_ onizleme: SilmeOnizlemesi) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            KenarBasligi(metin: "Silinecekler")
                .accessibilityAddTraits(.isHeader)
            if !onizleme.ogeler.isEmpty {
                KaydirmaAlani {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(onizleme.ogeler.indices, id: \.self) { sira in
                            dosyaSatiri(onizleme.ogeler[sira])
                        }
                    }
                }
                .frame(height: min(CGFloat(onizleme.ogeler.count) * Tema.Boy.silmeOgeSatiri, Tema.Boy.silmeListeYuk))
            }
            Text(verbatim: toplamMetni(onizleme))
                .font(Tema.Yazi.ikincilKalin)
                .foregroundStyle(Tema.acik)
            if onizleme.paketVar == true {
                Text(verbatim: "İnceleme paketi (paylaşıma hazır video) de silinir.")
                    .font(Tema.Yazi.ikincil)
                    .foregroundStyle(Tema.acik)
            }
            let uyarilar = onizleme.gosterilecekUyarilar
            ForEach(uyarilar.indices, id: \.self) { sira in
                BilgiKutusu(metin: uyarilar[sira])
            }
        }
    }

    private func dosyaSatiri(_ oge: SilmeOgesi) -> some View {
        HStack(spacing: Tema.Bosluk.s) {
            Image(systemName: oge.dizin ? "folder" : "doc")
                .font(Tema.Yazi.simge13)
                .foregroundStyle(Tema.solukGumus)
                .frame(width: Tema.Boy.simgeSutunu)
                .accessibilityHidden(true)
            Text(verbatim: oge.yol)
                .font(Tema.gunlukKucuk)
                .foregroundStyle(Tema.acik)
                .lineLimit(1)
                .truncationMode(.middle)
                .help(Text(verbatim: oge.yol))
            Spacer(minLength: Tema.Bosluk.s)
            Text(verbatim: oge.boyut.map(boyutBicimi) ?? "bilinmiyor")
                .font(Tema.Yazi.kucuk)
                .monospacedDigit()
                .foregroundStyle(Tema.ortaGumus)
                .fixedSize()
        }
        .frame(height: Tema.Boy.silmeOgeSatiri)
    }

    private func toplamMetni(_ onizleme: SilmeOnizlemesi) -> String {
        guard let toplam = onizleme.toplamBayt else { return "Toplam: bilinmiyor" }
        let niteleme = onizleme.ogeler.contains { $0.boyut == nil } ? "en az " : ""
        return "Toplam: \(niteleme)\(boyutBicimi(toplam))"
    }

    private var onayAlani: some View {
        @Bindable var oturum = self.oturum
        let hedefTuru = if case .is = oturum.hedef { "işin" } else { "videonun" }
        let etiket = "Onaylamak için \(hedefTuru) kimliğini aynen yaz:"
        let kimlik = oturum.hedef.kimlik
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text(verbatim: etiket)
                .font(Tema.Yazi.ikincil)
                .foregroundStyle(Tema.ortaGumus)
            Text(verbatim: kimlik)
                .font(Tema.gunlukKucuk)
                .foregroundStyle(Tema.acik)
                .textSelection(.enabled)
            TextField("", text: $oturum.onayMetni)
                .alan(yerTutucu: kimlik, bos: oturum.onayMetni.isEmpty)
                .autocorrectionDisabled()
                .accessibilityLabel(Text(verbatim: etiket))
                .disabled(oturum.silme.bekliyor)
        }
    }

    private var dugmeler: some View {
        HStack(spacing: Tema.Bosluk.s) {
            Spacer(minLength: 0)
            Button("Vazgeç", action: kapat)
                .dugme(.ikincil, .orta)
                .keyboardShortcut(.cancelAction)
                .focused($vazgecOdakta)
                .disabled(oturum.silme.bekliyor)
            Button("Kalıcı olarak sil") { oturum.sil() }
                .dugme(.tehlike, .orta)
                .onKeyPress(.return) { .handled }
                .disabled(!oturum.silinebilir)
            if oturum.silme.bekliyor {
                ProgressView().controlSize(.small)
                    .accessibilityLabel(Text(verbatim: "Siliniyor…"))
                Text(verbatim: "Siliniyor…")
                    .font(Tema.Yazi.kucuk)
                    .foregroundStyle(Tema.ortaGumus)
                    .accessibilityHidden(true)
            }
        }
    }
}
