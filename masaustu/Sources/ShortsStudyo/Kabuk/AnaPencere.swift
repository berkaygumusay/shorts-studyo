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
            case .hata(let hata, let durdu, let yenidenDene):
                SunucuAcilamadi(hata: hata, durdu: durdu, yenidenDene: yenidenDene,
                                sirAyariniAc: sirAyariEylemi(hata, durdu: durdu)) {
                    Task { await uygulama.acilis.yenidenDene() }
                }
            case .ana:
                if let m = uygulama.acilis.model { KabukIcerigi(uygulama: uygulama, model: m).id(m.kanalNesli).id(ObjectIdentifier(m)) }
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

    @MainActor
    private func sirAyariEylemi(_ hata: AcilisHatasi, durdu: Bool) -> (() -> Void)? {
        guard hata.sirAyariDugmesiGorunur(durdu: durdu, ayarAcilebilir: uygulama.sirGecisi != nil) else { return nil }
        return { uygulama.sirAyarlariniAc() }
    }
}

@MainActor
private struct KabukIcerigi: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    @Namespace private var kapsam
    @State private var kenarKapatma: Task<Void, Never>?
    @State private var kenarinIcinde = false
    @State private var todoOturumu: TodoOturumu
    @Environment(\.resetFocus) private var odakSifirla

    init(uygulama: UygulamaModeli, model: StudyoModeli) {
        self.uygulama = uygulama
        self.model = model
        _todoOturumu = State(initialValue: model.todoOturumu())
    }

    var body: some View {
        let kilitli = uygulama.kilitli
        let paletAcik = uygulama.paletGorunur
        let bolumler = model.kesitAkisi ? kenarBolumleri(durum: model.durum, paketler: model.paketListesi.paketler)
            : kenarBolumleri(durum: nil, paketler: [])   // bir kez; kenar ve üst çubuk paylaşır
        let rapor: RaporOturumu? = kilitli ? nil : model.seciliRapor.flatMap { (oturum: RaporOturumu) -> RaporOturumu? in
            oturum.acik ? oturum : nil
        }
        let silme = kilitli ? nil : model.silmeOnayi
        let kabukEngelli = kilitli || paletAcik || rapor != nil || silme != nil
        let gorunum = kenarGorunumu(sabit: uygulama.kenarSabit, gecici: uygulama.kenarGecici && !kabukEngelli)
        ZStack {
            KabukDuzeni(
                uygulama: uygulama, model: model, bolumler: bolumler, gorunum: gorunum,
                engelli: kabukEngelli, kapsam: kapsam, kenarHover: kenarHover, todoOturumu: todoOturumu
            )
            ModalKatmanlar(
                uygulama: uygulama, model: model, paletAcik: paletAcik && !kilitli,
                rapor: rapor, silme: silme, kilitli: kilitli
            )
        }
        .onChange(of: gorunum != .gizli, initial: true) { _, gorunur in
            model.kenarIlerlemesiGorunur(gorunur)
        }
        .onChange(of: gorunum) { (_: KenarGorunumu, yeni: KenarGorunumu) in
            if yeni != .ustte {
                kenarKapatma?.cancel()
                kenarKapatma = nil
                kenarinIcinde = false
            }
        }
        .onChange(of: uygulama.kanalMenusuAcik) { kenarHover(kenarinIcinde) }
        .onChange(of: kabukEngelli, initial: true) { (onceki: Bool, engelli: Bool) in
            if engelli { uygulama.kenarGeciciKapat() }
            else if onceki { odakSifirla(in: kapsam) }
        }
        .onAppear { todoOturumu.okuma.baslat() }
        .onChange(of: model.yetenek("todolar")) { todoOturumu.okuma.baslat() }
        .onChange(of: model.durum) { todoOturumu.okuma.yenile() }
        .onDisappear {
            todoOturumu.okuma.durdur()
            model.kenarIlerlemesiGorunur(false)
            kenarKapatma?.cancel()
            uygulama.kenarGeciciKapat()
        }
    }

    private func kenarHover(_ icinde: Bool) {
        kenarKapatma?.cancel()
        kenarKapatma = nil
        kenarinIcinde = icinde
        guard !icinde, uygulama.kenarGecici, !uygulama.kanalMenusuAcik else { return }
        kenarKapatma = Task<Void, Never> { @MainActor [uygulama] in
            try? await Task.sleep(for: .milliseconds(300))
            guard !Task.isCancelled, !uygulama.kanalMenusuAcik else { return }
            uygulama.kenarGeciciKapat()
        }
    }
}

@MainActor
private struct KabukDuzeni: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    let bolumler: KenarBolumleri
    let gorunum: KenarGorunumu
    let engelli: Bool
    let kapsam: Namespace.ID
    let kenarHover: @MainActor (Bool) -> Void
    let todoOturumu: TodoOturumu
    @State private var todoAcik = false
    @Environment(\.accessibilityReduceMotion) private var hareketiAzalt

    var body: some View {
        let animasyon: Animation? = hareketiAzalt ? nil : Tema.Hareket.yay
        let cikisEylemi: (() -> Void)? = gorunum == .ustte && !uygulama.kanalMenusuAcik
            ? { uygulama.kenarGeciciKapat() } : nil
        HStack(spacing: 0) {
            if gorunum == .sutun {
                kenarSutunu
            }
            Detay(uygulama: uygulama, model: model, bolumler: bolumler, kenarGorunumu: gorunum,
                  todoOturumu: todoOturumu, todoAcik: $todoAcik)
        }
        .overlay(alignment: .leading) { kenarKaplamasi }
        .animation(animasyon, value: gorunum)
        .onExitCommand(perform: cikisEylemi)
        .focusScope(kapsam)
        .ignoresSafeArea()
        .disabled(engelli)
        .allowsHitTesting(!engelli)
        .accessibilityHidden(engelli)
        .onChange(of: model.rota) { todoAcik = false }
        .onChange(of: model.yetenek("todolar")) { todoAcik = false }
        .onChange(of: engelli) { if engelli { todoAcik = false } }
    }

    @ViewBuilder private var kenarSutunu: some View {
        KenarListe(uygulama: uygulama, model: model, bolumler: bolumler, todolar: todoOturumu.okuma)
            .frame(width: Tema.Boy.kenarGenislik)
            .background { KenarArkaplani() }
        Rectangle().fill(Tema.cizgi).frame(width: 1)
    }

    @ViewBuilder private var kenarKaplamasi: some View {
        if gorunum == .ustte {
            kenarUstKatmani
        } else if gorunum == .gizli && !engelli {
            kenarAlgiSeridi
        }
    }

    @ViewBuilder private var kenarUstKatmani: some View {
        KenarListe(uygulama: uygulama, model: model, bolumler: bolumler, todolar: todoOturumu.okuma)
            .frame(width: Tema.Boy.kenarGenislik)
            .frame(maxHeight: .infinity)
            .background(Tema.yuzey1)
            .overlay(alignment: .trailing) { Rectangle().fill(Tema.cizgi).frame(width: 1) }
            .shadow(color: Tema.golge.opacity(0.4), radius: 24, x: 8)
            .onHover { (icinde: Bool) in kenarHover(icinde) }
            .transition(MoveTransition(edge: .leading))
    }

    @ViewBuilder private var kenarAlgiSeridi: some View {
        Color.clear
            .frame(width: Tema.Boy.kenarAlgilama)
            .contentShape(Rectangle())
            .accessibilityHidden(true)
            .onHover { (icinde: Bool) in
                if icinde { uygulama.kenarGeciciAc() }
            }
    }
}

@MainActor
private struct ModalKatmanlar: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    let paletAcik: Bool
    let rapor: RaporOturumu?
    let silme: SilmeOturumu?
    let kilitli: Bool

    private var silmeAcik: Bool { silme != nil }

    var body: some View {
        Group {
            if paletAcik {
                paletKatmani
            }
            if let rapor {
                raporKatmani(rapor)
            }
            if let silme {
                SilmeOnaySayfasi(oturum: silme, kapat: model.silmeyiKapat)
            }
            if kilitli {
                KilitPerdesi(neden: model.kilitNedeni)
            }
        }
    }

    @ViewBuilder private var paletKatmani: some View {
        KomutPaleti(uygulama: uygulama, model: model)
            .disabled(silmeAcik)
            .allowsHitTesting(!silmeAcik)
            .accessibilityHidden(silmeAcik)
    }

    private func raporKatmani(_ rapor: RaporOturumu) -> some View {
        KontrolRaporu(rapor: rapor) { rapor.kapat() }
            .disabled(silmeAcik)
            .allowsHitTesting(!silmeAcik)
            .accessibilityHidden(silmeAcik)
    }
}

private struct Detay: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    let bolumler: KenarBolumleri
    let kenarGorunumu: KenarGorunumu
    let todoOturumu: TodoOturumu
    @Binding var todoAcik: Bool

    var body: some View {
        GeometryReader { g in
            icerik(pay: sayfaPayi(genislik: g.size.width)).environment(\.sayfaPayi, sayfaPayi(genislik: g.size.width))
                .frame(width: g.size.width, height: g.size.height)
        }
    }

    private func icerik(pay sayfaPayiAyar: CGFloat) -> some View {
        VStack(spacing: 0) {
            UstCubuk(uygulama: uygulama, model: model, bolumler: bolumler, kenarGorunumu: kenarGorunumu,
                     todoOturumu: todoOturumu, todoAcik: $todoAcik)
            if model.kesitAkisi && model.seritGorunur { AdimSeridi(konum: model.seritKonumu, tamam: seritTamam(rota: model.rota, durum: model.durum)) }
            let u = kabukUyarilari(durum: model.durum, ulasilamiyor: model.ulasilamiyor, hata: model.hata)
            // Ana sayfada disk ve ulaşılamıyor nedeni kahramanın altında bir kez yazılır; kabuk satırı yinelenmez (sunucu hatası görünür kalır).
            if (model.rota != .ana || !model.kesitAkisi), let d = u.disk { UyariSatiri(metin: d).padding(.horizontal, sayfaPayiAyar).padding(.top, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.s) }
            if !(model.rota == .ana && model.kesitAkisi && model.ulasilamiyor), let b = u.baglanti { UyariSatiri(metin: b).padding(.horizontal, sayfaPayiAyar).padding(.top, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.s) }
            if let e = uygulama.eylemHatasi {
                HStack(alignment: .top, spacing: 8) {
                    HataKutusu(ileti: e)
                    Button { uygulama.eylemHatasi = nil } label: { Text(verbatim: "Kapat") }
                        .dugme(.ikincil, .kucuk)
                }
                .padding(.horizontal, sayfaPayiAyar).padding(.top, Tema.Bosluk.m).padding(.bottom, Tema.Bosluk.s)
            }
            EkranYonlendirici(model: model, uygulama: uygulama, todoOturumu: todoOturumu, bolumler: bolumler,
                             todolariGoster: { todoAcik = true })
                .environment(\.kanalMedyaOkuyucu, model.kanalMedyaOkuyucu())
        }
        .background(Tema.zemin)
        // Eylem hatası yalnız gösterildiği ekrana aittir: gezinme ya da model değişimi (sunucu yeniden denemesi) onu siler.
        .onChange(of: model.rota) { _, _ in uygulama.eylemHatasi = nil }
        .onChange(of: ObjectIdentifier(model)) { _, _ in uygulama.eylemHatasi = nil }
    }
}
