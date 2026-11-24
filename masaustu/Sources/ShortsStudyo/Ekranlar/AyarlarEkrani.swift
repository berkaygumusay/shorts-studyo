import SwiftUI
import AppKit
import StudyoCekirdek

/// Ayarlar penceresi. Sunucu hazır değilken de temel ayarlar görünür; ajan modelleri yalnız bağlantı varsa.
struct AyarlarEkrani: View {
    @Bindable var ayarlar: AyarlarModeli
    let ajanModelleri: AjanModelleriModeli?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 12) {
                    BolumBasligi(metin: "Sunucu")
                    alanSatiri("Ajan kipi", alan: ayarlar.ajanAlani) {
                        Picker(selection: $ayarlar.ajanKipi) {
                            ForEach(AyarlarModeli.AJAN_KIPLERI, id: \.self) { Text(verbatim: AyarlarModeli.ajanKipiEtiketi($0)).tag($0) }
                        } label: { Text(verbatim: "Ajan kipi") }
                        .labelsHidden().frame(width: 320, alignment: .leading)
                        .disabled(ayarlar.ajanAlani.saltOkunur)
                    }
                    alanSatiri("Senaryo dizini", alan: ayarlar.senaryoAlani) {
                        HStack(spacing: 8) {
                            TextField("", text: $ayarlar.senaryoDizini).alan()
                                .accessibilityLabel(Text(verbatim: "Senaryo dizini"))
                                .disabled(ayarlar.senaryoAlani.saltOkunur)
                            Button { dizinSec() } label: { Text(verbatim: "Seç…") }
                                .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                                .disabled(ayarlar.senaryoAlani.saltOkunur)
                        }
                    }
                    alanSatiri("Port", alan: ayarlar.portAlani) {
                        VStack(alignment: .leading, spacing: 4) {
                            TextField("", text: $ayarlar.port).alan().frame(width: 120)
                                .accessibilityLabel(Text(verbatim: "Port"))
                                .disabled(ayarlar.portAlani.saltOkunur)
                            if let h = ayarlar.portHatasi { UyariSatiri(metin: h) }
                        }
                    }
                    Text(verbatim: AyarlarModeli.NOT).font(Tema.kucuk).foregroundStyle(Tema.ikincil)
                }
                if let ajanModelleri { AjanModelleriBolumu(model: ajanModelleri) }
            }
            .padding(24)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .background(Tema.zemin)
        .tint(Tema.gumus)
        .preferredColorScheme(.dark)
        .frame(width: 560)
        .frame(minHeight: 360, idealHeight: 700, maxHeight: 700)
    }

    private func alanSatiri<C: View>(_ ad: String, alan: AyarAlani, @ViewBuilder _ icerik: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(verbatim: ad).font(Tema.govdeKalin).foregroundStyle(Tema.metin)
            icerik().opacity(alan.saltOkunur ? 0.55 : 1)
            if let o = alan.ortamdan {
                Text(verbatim: "ortamdan: \(o)").font(Tema.kucuk).foregroundStyle(Tema.ikincil)
            }
        }
    }

    private func dizinSec() {
        let p = NSOpenPanel()
        p.canChooseDirectories = true
        p.canChooseFiles = false
        p.allowsMultipleSelection = false
        p.prompt = "Seç"
        if p.runModal() == .OK, let u = p.url { ayarlar.senaryoDizini = u.path }
    }
}

/// `Settings` sahnesinin içeriği: uygulama düzeyindeki modelleri okur.
struct AyarlarSahnesi: View {
    let uygulama: UygulamaModeli

    var body: some View {
        AyarlarEkrani(ayarlar: uygulama.ayarlar, ajanModelleri: uygulama.acilis.ajanModelleri)
            .task(id: uygulama.acilis.ajanModelleri.map { ObjectIdentifier($0) }) {
                await uygulama.acilis.ajanModelleri?.yukle()
            }
    }
}
