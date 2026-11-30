import SwiftUI
import StudyoCekirdek

/// Ekranı çekirdek seçer (`kabukEkrani`); burada yalnız çizilir.
struct AnaPencere: View {
    let uygulama: UygulamaModeli
    @Environment(\.openSettings) private var ayarlariAc

    var body: some View {
        ZStack {
            Tema.zemin.ignoresSafeArea()
            switch kabukEkrani(asama: uygulama.acilis.asama) {
            case .aciliyor:
                VStack(spacing: Tema.Bosluk.m) {
                    IlerlemeCizgisi(deger: nil).frame(width: Tema.Boy.acilisIz)
                    Text(verbatim: "Sunucu açılıyor…").font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
                }
                .accessibilityElement(children: .ignore)   // tek okunur
                .accessibilityLabel(Text(verbatim: "Sunucu açılıyor"))
            case .hata(let h, let durdu, let yenidenDene):
                SunucuAcilamadi(hata: h, durdu: durdu, yenidenDene: yenidenDene) {
                    Task { await uygulama.acilis.yenidenDene() }
                }
            case .ana:
                if let m = uygulama.acilis.model { KabukIcerigi(uygulama: uygulama, model: m) }
            case .kapaniyor:
                Text(verbatim: "Kapanıyor…").font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
            }
        }
        .tint(Tema.gumus)
        .preferredColorScheme(.dark)
        .onAppear { uygulama.ayarAcici = { ayarlariAc() } }
        .frame(minWidth: 900, minHeight: 560)
        .ignoresSafeArea()
    }
}

private struct KabukIcerigi: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    @Namespace private var kapsam
    @Environment(\.resetFocus) private var odakSifirla

    var body: some View {
        let kilitli = uygulama.kilitli
        let paletAcik = uygulama.paletGorunur
        let bolumler = kenarBolumleri(durum: model.durum, paketler: model.paketListesi.paketler)   // bir kez; kenar ve üst çubuk paylaşır
        let rapor = kilitli ? nil : model.seciliRapor.flatMap { $0.acik ? $0 : nil }
        let silme = kilitli ? nil : model.silmeOnayi
        let silmeAcik = silme != nil
        let kabukEngelli = kilitli || paletAcik || rapor != nil || silmeAcik
        ZStack {
            // Sabit genişlikli kenar + içerik. (`NavigationSplitView`'in AppKit kenar malzemesi ekran dışı çizimde
            // yakalanmıyor ve rengi `Tema`'dan gelmiyor; bu yüzden düz bir HStack.)
            HStack(spacing: 0) {
                KenarListe(uygulama: uygulama, model: model, bolumler: bolumler)
                    .frame(width: Tema.Boy.kenarGenislik)
                    .background { KenarArkaplani() }
                Rectangle().fill(Tema.cizgi).frame(width: 1)
                Detay(uygulama: uygulama, model: model, bolumler: bolumler)
            }
            .focusScope(kapsam)
            .ignoresSafeArea()
            .disabled(kabukEngelli)
            .allowsHitTesting(!kabukEngelli)
            .accessibilityHidden(kabukEngelli)

            if paletAcik && !kilitli {
                KomutPaleti(uygulama: uygulama, model: model)
                    .disabled(silmeAcik)
                    .allowsHitTesting(!silmeAcik)
                    .accessibilityHidden(silmeAcik)
            }
            if let r = rapor {
                KontrolRaporu(rapor: r) { r.kapat() }
                    .disabled(silmeAcik)
                    .allowsHitTesting(!silmeAcik)
                    .accessibilityHidden(silmeAcik)
            }
            if let silme {
                SilmeOnaySayfasi(oturum: silme, kapat: model.silmeyiKapat)
            }
            if kilitli {
                KilitPerdesi(neden: model.durum?.kilitNedeni)
            }
        }
        .onChange(of: kabukEngelli) { _, engelli in
            if !engelli { odakSifirla(in: kapsam) }
        }
    }
}

private struct Detay: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    let bolumler: KenarBolumleri

    var body: some View {
        GeometryReader { g in
            icerik(pay: sayfaPayi(genislik: g.size.width)).environment(\.sayfaPayi, sayfaPayi(genislik: g.size.width))
                .frame(width: g.size.width, height: g.size.height)
        }
    }

    private func icerik(pay sayfaPayiAyar: CGFloat) -> some View {
        VStack(spacing: 0) {
            UstCubuk(uygulama: uygulama, model: model, bolumler: bolumler)
            if model.seritGorunur { AdimSeridi(konum: model.seritKonumu, tamam: seritTamam(rota: model.rota, durum: model.durum)) }
            let u = kabukUyarilari(durum: model.durum, ulasilamiyor: model.ulasilamiyor, hata: model.hata)
            // Ana sayfada disk ve ulaşılamıyor nedeni kahramanın altında bir kez yazılır; kabuk satırı yinelenmez (sunucu hatası görünür kalır).
            if model.rota != .ana, let d = u.disk { UyariSatiri(metin: d).padding(.horizontal, sayfaPayiAyar).padding(.top, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.s) }
            if !(model.rota == .ana && model.ulasilamiyor), let b = u.baglanti { UyariSatiri(metin: b).padding(.horizontal, sayfaPayiAyar).padding(.top, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.s) }
            if let e = uygulama.eylemHatasi {
                HStack(alignment: .top, spacing: 8) {
                    HataKutusu(ileti: e)
                    Button { uygulama.eylemHatasi = nil } label: { Text(verbatim: "Kapat") }
                        .dugme(.ikincil, .kucuk)
                }
                .padding(.horizontal, sayfaPayiAyar).padding(.top, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.s)
            }
            EkranYonlendirici(model: model) { uygulama.git($0) }
        }
        .background(Tema.zemin)
        // Eylem hatası yalnız gösterildiği ekrana aittir: gezinme ya da model değişimi (sunucu yeniden denemesi) onu siler.
        .onChange(of: model.rota) { _, _ in uygulama.eylemHatasi = nil }
        .onChange(of: ObjectIdentifier(model)) { _, _ in uygulama.eylemHatasi = nil }
    }
}
