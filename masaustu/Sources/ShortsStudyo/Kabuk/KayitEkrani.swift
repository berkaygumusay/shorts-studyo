import SwiftUI
import StudyoCekirdek

private struct GorselYukleAnahtari: EnvironmentKey { static let defaultValue = true }
private struct KaynaklarAcikAnahtari: EnvironmentKey { static let defaultValue = false }
private struct KesifKancasiAnahtari: EnvironmentKey { static let defaultValue: (@MainActor (KesifOturumu) -> Void)? = nil }

extension EnvironmentValues {
    /// Uzak küçük resimler yüklensin mi. Ekran dışı önizlemede kapalı: ağa çıkılmaz, nötr yer tutucu çizilir.
    var gorselYukle: Bool {
        get { self[GorselYukleAnahtari.self] }
        set { self[GorselYukleAnahtari.self] = newValue }
    }
    /// Yalnız önizleme: ek kaynağı olan konu kartları açık başlar.
    var kaynaklarAcik: Bool {
        get { self[KaynaklarAcikAnahtari.self] }
        set { self[KaynaklarAcikAnahtari.self] = newValue }
    }
    /// Yalnız önizleme: keşif verisi yüklenince seçim gibi başlangıç durumunu kurar (uygulamada nil).
    var kesifKancasi: (@MainActor (KesifOturumu) -> Void)? {
        get { self[KesifKancasiAnahtari.self] }
        set { self[KesifKancasiAnahtari.self] = newValue }
    }
}

/// Seçili rotaya göre ekranı kurar. Ekran seçimi çekirdekten gelir (`ekranSec`); her kayıt kendi sahne görünümünde yaşar:
/// kayıt değişince (`.id`) sahne, onunla yükleyici, SSE akışı ve istek kapıları bırakılır.
struct EkranYonlendirici: View {
    let model: StudyoModeli

    var body: some View {
        switch model.rota {
        case .yeni(let oyun):
            YeniKesifEkrani(model: model, onek: oyun).id(model.rota)
        case .kesif(let kimlik):
            KesifSahnesi(model: model, kimlik: kimlik).id(model.rota)
        case .isKaydi(let ad):
            IsSahnesi(model: model, ad: ad).id(model.rota)
        }
    }
}

private struct KesifSahnesi: View {
    @State private var oturum: KesifOturumu
    @Environment(\.kesifKancasi) private var kanca

    init(model: StudyoModeli, kimlik: String) {
        _oturum = State(initialValue: model.kesifOturumu(kimlik))
        self.model = model
    }
    let model: StudyoModeli

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let h = oturum.yukleyici.hata { HataKutusu(ileti: h).padding(.horizontal, 16).padding(.bottom, 8) }
            if let k = oturum.veri {
                switch ekranSec(rota: .kesif(oturum.kimlik), kesif: k, is: nil) {
                case .konu: KonuKartlariEkrani(oturum: oturum, kesif: k)
                default: KesifSurecEkrani(oturum: oturum, model: model, kesif: k)
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .onAppear { oturum.baslat() }
        .onDisappear { oturum.durdur() }
        // Bağlanırken mevcut değer bildirilir ("" = satır/kayıt henüz yok): yükleyici ve istek kapısı temel çizgiyi bilir.
        .onChange(of: oturum.imza, initial: true) { _, y in oturum.yukleyici.imzaDegisti(y) }
        .onChange(of: oturum.istekAnahtari, initial: true) { _, a in oturum.anahtarDegisti(a) }
        .onChange(of: oturum.veri, initial: true) { _, v in if v != nil { kanca?(oturum) } }
    }
}

/// İş ekranları: metin onayı bağlı; üretim ve bitmiş video sonraki görevlerde buraya bağlanır. Yükleyici ve adım şeridi kaynağı bağlı.
private struct IsSahnesi: View {
    @State private var oturum: IsOturumu

    init(model: StudyoModeli, ad: String) {
        _oturum = State(initialValue: model.isOturumu(ad))
    }

    var body: some View {
        let ekran = ekranSec(rota: .isKaydi(oturum.ad), kesif: nil, is: oturum.veri)
        VStack(spacing: 8) {
            if let h = oturum.yukleyici.hata { HataKutusu(ileti: h).padding(.horizontal, 16) }
            switch ekran {
            case .metin:
                MetinOnayiEkrani(isOturumu: oturum)
            default:
                let ad: String = {
                    switch ekran {
                    case .yeni: return "yeni keşif"
                    case .kesif: return "keşif"
                    case .konu: return "konu seçimi"
                    case .metin: return "metin onayı"
                    case .uretim: return "üretim"
                    case .bitti: return "bitmiş video"
                    }
                }()
                Text(verbatim: "yakında: \(ad)").font(Tema.govde).foregroundStyle(Tema.soluk)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onAppear { oturum.baslat() }
        .onDisappear { oturum.durdur() }
        .onChange(of: oturum.imza, initial: true) { _, y in oturum.yukleyici.imzaDegisti(y) }
    }
}
