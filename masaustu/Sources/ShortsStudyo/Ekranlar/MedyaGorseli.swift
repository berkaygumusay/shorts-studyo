import SwiftUI
import AppKit
import StudyoCekirdek

/// `Istemci.medya` ile okunan görsel (kanca karesi, kare sayfası). Bayt çekirdekte doğrulanır (boyut/tür); çözülemeyen ya da
/// reddedilen her görsel tek iletiyle görünür: "görsel yüklenemedi". Ekran dışı önizlemede ağa çıkılmaz (`gorselYukle` kapalı):
/// nötr yer tutucu çizilir. Kayıt değişince/ekran bırakılınca yükleme iptal edilir.
struct MedyaGorseli: View {
    let baslik: String
    let yukleyici: MedyaYukleyici
    /// En fazla bu yükseklikte (kare sayfası geniş, kanca karesi dikeydir; oran korunur).
    var enYukseklik: CGFloat = 150
    @Environment(\.gorselYukle) private var yukle
    @State private var resim: NSImage?
    @State private var cozulemedi = false

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(verbatim: baslik).font(Tema.kucuk).foregroundStyle(Tema.ikincil)
            ZStack {
                Rectangle().fill(Tema.yerTutucu)
                if let r = resim {
                    Image(nsImage: r).resizable().scaledToFit()
                        .accessibilityLabel(Text(verbatim: baslik))
                } else if cozulemedi || yukleyici.durum == .hata {
                    VStack(spacing: 6) {
                        Text(verbatim: GORSEL_YUKLENEMEDI).font(.system(size: 11.5)).foregroundStyle(Tema.ikincil)
                            .multilineTextAlignment(.center)
                        Button { cozulemedi = false; yukleyici.baslat() } label: { Text(verbatim: "Yeniden dene") }
                            .buttonStyle(IkincilDugmeStili()).focusEffectDisabled().controlSize(.small)
                    }
                    .padding(8)
                } else if yukleyici.durum == .yukleniyor {
                    ProgressView().controlSize(.small)
                } else {
                    Image(systemName: "photo").font(.system(size: 18)).foregroundStyle(Tema.soluk).accessibilityHidden(true)
                }
            }
            .frame(minWidth: 60, maxWidth: .infinity, minHeight: 60, maxHeight: enYukseklik)
            .frame(height: resim == nil ? min(enYukseklik, 90) : nil)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Tema.cizgi, lineWidth: 1) }
        }
        .onAppear { if yukle { yukleyici.baslat() } }
        .onDisappear { yukleyici.durdur() }
        // Çözümleme ana iş parçacığı dışında; sonuç yalnız hâlâ aynı veriyse uygulanır (kayıt/ekran değişimi geç sonucu yok sayar).
        .task(id: yukleyici.durum) {
            guard case .hazir(let veri) = yukleyici.durum else { resim = nil; cozulemedi = false; return }
            let r = await Task.detached(priority: .userInitiated) { NSImage(data: veri) }.value
            guard !Task.isCancelled else { return }
            if let r { resim = r; cozulemedi = false } else { resim = nil; cozulemedi = true }
        }
    }
}
