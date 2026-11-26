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
    @Environment(\.onizlemeGorseli) private var onizlemeGorseli
    @State private var resim: NSImage?
    /// Son sonuç hata mıydı (indirme ya da çözümleme): yeniden deneme sürerken de görünür kalır, yeni başarıyla silinir.
    @State private var basarisiz = false

    /// Önizlemede yerel sentetik kare (kanca dikey, kare sayfası yatay); uygulamada nil.
    private var onizlemeResmi: NSImage? {
        guard let kanca = onizlemeGorseli else { return nil }
        let anahtar: String
        switch yukleyici.kaynak {
        case .isKaydi(let ad): anahtar = ad
        case .paket(let kimlik): anahtar = kimlik
        }
        return kanca(anahtar, yukleyici.anahtar == .kanca ? 9.0 / 16.0 : 16.0 / 9.0)
    }

    var body: some View {
        let gosterilen = resim ?? onizlemeResmi
        VStack(alignment: .leading, spacing: 5) {
            Text(verbatim: baslik).font(Tema.kucuk).foregroundStyle(Tema.ikincil)
            ZStack {
                Rectangle().fill(Tema.yerTutucu)
                if let r = gosterilen {
                    Image(nsImage: r).resizable().scaledToFit()
                        .accessibilityLabel(Text(verbatim: baslik))
                } else if basarisiz || yukleyici.durum == .hata {
                    VStack(spacing: 6) {
                        Text(verbatim: GORSEL_YUKLENEMEDI).font(.system(size: 11.5)).foregroundStyle(Tema.ikincil)
                            .multilineTextAlignment(.center)
                        if yukleyici.durum == .yukleniyor {
                            ProgressView().controlSize(.small)
                        } else {
                            Button { yukleyici.yenidenYukle() } label: { Text(verbatim: "Yeniden dene") }
                                .buttonStyle(IkincilDugmeStili()).focusEffectDisabled().controlSize(.small)
                        }
                    }
                    .padding(8)
                } else if yukleyici.durum == .yukleniyor {
                    ProgressView().controlSize(.small)
                } else {
                    Image(systemName: "photo").font(.system(size: 18)).foregroundStyle(Tema.soluk).accessibilityHidden(true)
                }
            }
            .frame(minWidth: 60, maxWidth: .infinity, minHeight: 60, maxHeight: enYukseklik)
            .frame(height: gosterilen == nil ? min(enYukseklik, 90) : nil)
            .clipShape(RoundedRectangle(cornerRadius: 6))
            .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Tema.cizgi, lineWidth: 1) }
        }
        .onAppear { if yukle && onizlemeGorseli == nil { yukleyici.baslat() } }
        .onDisappear { yukleyici.durdur() }
        // Çözümleme ana iş parçacığı dışında (ImageIO, hemen çözülür); geç sonuç iptal edilmiş görevde uygulanmaz.
        .task(id: yukleyici.durum) {
            switch yukleyici.durum {
            case .hazir(let veri):
                let g = await Task.detached(priority: .userInitiated) { gorselCoz(veri) }.value
                guard !Task.isCancelled else { return }
                if let g { resim = NSImage(cgImage: g, size: NSSize(width: g.width, height: g.height)); basarisiz = false } else { resim = nil; basarisiz = true }
            case .hata:
                resim = nil; basarisiz = true
            case .bos, .yukleniyor:
                break   // eski sonuç (hata ya da görsel) yeni sonuç gelene dek görünür kalır
            }
        }
    }
}

/// Görsel pakette yoksa (`yukleyici == nil`) hata değil "görsel bilinmiyor": yükleyici kurulmaz, istek atılmaz.
struct GorselAlani: View {
    let baslik: String
    let yukleyici: MedyaYukleyici?
    var enYukseklik: CGFloat = 150

    var body: some View {
        if let y = yukleyici {
            MedyaGorseli(baslik: baslik, yukleyici: y, enYukseklik: enYukseklik)
        } else {
            VStack(alignment: .leading, spacing: 5) {
                Text(verbatim: baslik).font(Tema.kucuk).foregroundStyle(Tema.ikincil)
                Text(verbatim: "görsel bilinmiyor").font(.system(size: 11.5)).foregroundStyle(Tema.soluk)
                    .multilineTextAlignment(.center)
                    .frame(minWidth: 60, maxWidth: .infinity, minHeight: 60, maxHeight: min(enYukseklik, 90))
                    .background(Tema.yerTutucu, in: RoundedRectangle(cornerRadius: 6))
                    .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Tema.cizgi, lineWidth: 1) }
            }
            .accessibilityElement(children: .combine)
        }
    }
}
