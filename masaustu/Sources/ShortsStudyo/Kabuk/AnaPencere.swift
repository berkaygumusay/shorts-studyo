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
        let paletAcik = uygulama.paletGorunur
        let rapor = kilitli ? nil : model.seciliRapor.flatMap { $0.acik ? $0 : nil }
        let raporAcik = rapor != nil
        ZStack {
            // Sabit genişlikli kenar + içerik. (`NavigationSplitView`'in AppKit kenar malzemesi ekran dışı çizimde
            // yakalanmıyor ve rengi `Tema`'dan gelmiyor; bu yüzden düz bir HStack.)
            HStack(spacing: 0) {
                KenarListe(uygulama: uygulama, model: model)
                    .frame(width: 232)
                    .background { KenarArkaplani() }
                Rectangle().fill(Tema.ustCizgi).frame(width: 1)
                Detay(uygulama: uygulama, model: model)
            }
            .ignoresSafeArea()
            // Kilitliyken altındaki her şey (kenar listesi, klavye dahil) devre dışı ve ekran okuyucudan gizli.
            .disabled(kilitli || paletAcik || raporAcik)
            .allowsHitTesting(!(kilitli || paletAcik || raporAcik))
            .accessibilityHidden(kilitli || paletAcik || raporAcik)

            if paletAcik && !kilitli {
                KomutPaleti(uygulama: uygulama, model: model)
            }
            // Rapor sayfası kabuk düzeyinde modal (palet gibi): kenar listesi ve üst çubuk dahil altı devre dışı; kilit perdesi üstte.
            if let r = rapor {
                KontrolRaporu(rapor: r) { r.kapat() }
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
            if model.seritGorunur { AdimSeridi(konum: model.seritKonumu) }
            let u = kabukUyarilari(durum: model.durum, ulasilamiyor: model.ulasilamiyor, hata: model.hata)
            if let d = u.disk { UyariSatiri(metin: d).padding(.horizontal, 16).padding(.bottom, 8) }
            if let b = u.baglanti { UyariSatiri(metin: b).padding(.horizontal, 16).padding(.bottom, 8) }
            if let e = uygulama.eylemHatasi {
                HStack(alignment: .top, spacing: 8) {
                    HataKutusu(ileti: e)
                    Button { uygulama.eylemHatasi = nil } label: { Text(verbatim: "Kapat") }
                        .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                }
                .padding(.horizontal, 16).padding(.bottom, 8)
            }
            EkranYonlendirici(model: model) { uygulama.git($0) }
        }
        .background(Tema.zemin)
        // Eylem hatası yalnız gösterildiği ekrana aittir: gezinme ya da model değişimi (sunucu yeniden denemesi) onu siler.
        .onChange(of: model.rota) { _, _ in uygulama.eylemHatasi = nil }
        .onChange(of: ObjectIdentifier(model)) { _, _ in uygulama.eylemHatasi = nil }
    }
}
