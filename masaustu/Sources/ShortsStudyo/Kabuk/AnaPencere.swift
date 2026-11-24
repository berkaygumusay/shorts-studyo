import SwiftUI
import StudyoCekirdek

/// Ekranı çekirdek seçer (`kabukEkrani`); burada yalnız çizilir.
struct AnaPencere: View {
    let uygulama: UygulamaModeli

    var body: some View {
        ZStack {
            Tema.zemin.ignoresSafeArea()
            switch kabukEkrani(asama: uygulama.acilis.asama) {
            case .aciliyor:
                VStack(spacing: 12) {
                    ProgressView().controlSize(.small).tint(Tema.gumus)
                    Text(verbatim: "Sunucu açılıyor…").font(Tema.govde).foregroundStyle(Tema.ikincil)
                }
            case .hata(let h, let durdu, let yenidenDene):
                SunucuAcilamadi(hata: h, durdu: durdu, yenidenDene: yenidenDene) {
                    Task { await uygulama.acilis.yenidenDene() }
                }
            case .ana:
                if let m = uygulama.acilis.model { KabukIcerigi(uygulama: uygulama, model: m) }
            case .kapaniyor:
                Text(verbatim: "Kapanıyor…").font(Tema.govde).foregroundStyle(Tema.ikincil)
            }
        }
        // Her aşamada bağlı kalır: sunucu durup yeniden açılınca palet kendiliğinden geri gelmez.
        .onChange(of: uygulama.komutlar.paletEtkin) { uygulama.kilitDegisti() }
        .tint(Tema.gumus)
        .preferredColorScheme(.dark)
        .frame(minWidth: 900, minHeight: 560)
        .ignoresSafeArea()
    }
}

private struct KabukIcerigi: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli

    var body: some View {
        let kilitli = uygulama.kilitli
        ZStack {
            // Sabit genişlikli kenar + içerik. (`NavigationSplitView`'in AppKit kenar malzemesi ekran dışı çizimde
            // yakalanmıyor ve rengi `Tema`'dan gelmiyor; bu yüzden düz bir HStack.)
            HStack(spacing: 0) {
                KenarListe(uygulama: uygulama, model: model)
                    .frame(width: 214)
                Rectangle().fill(Tema.ustCizgi).frame(width: 1)
                Detay(uygulama: uygulama, model: model)
            }
            .ignoresSafeArea()
            // Kilitliyken altındaki her şey (kenar listesi, klavye dahil) devre dışı ve ekran okuyucudan gizli.
            .disabled(kilitli)
            .allowsHitTesting(!kilitli)
            .accessibilityHidden(kilitli)

            if uygulama.paletGorunur && !kilitli {
                KomutPaleti(uygulama: uygulama, model: model)
            }
            if kilitli {
                KilitPerdesi(neden: model.durum?.kilitNedeni)
            }
        }
    }
}

private struct Detay: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli

    var body: some View {
        VStack(spacing: 0) {
            UstCubuk(uygulama: uygulama, model: model)
            AdimSeridi(konum: seritKonumuOzetten(rota: model.rota, durum: model.durum))
            if model.diskAz, let gb = model.durum?.diskBosGb {
                UyariSatiri(metin: "Disk az: \(String(format: "%.1f", gb)) GB boş; yeni keşif ve üretim başlatılamaz")
                    .padding(.horizontal, 16).padding(.bottom, 8)
            }
            if model.ulasilamiyor {
                UyariSatiri(metin: "Sunucuya ulaşılamıyor; yeniden deneniyor").padding(.horizontal, 16).padding(.bottom, 8)
            } else if let h = model.hata {
                UyariSatiri(metin: h).padding(.horizontal, 16).padding(.bottom, 8)
            }
            EkranYonlendirici(rota: model.rota)
        }
        .background(Tema.zemin)
    }
}

/// Görev 12–14 gerçek ekranları buraya bağlar.
struct EkranYonlendirici: View {
    let rota: Rota

    var body: some View {
        let ad: String = {
            switch ekranSec(rota: rota, kesif: nil, is: nil) {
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
