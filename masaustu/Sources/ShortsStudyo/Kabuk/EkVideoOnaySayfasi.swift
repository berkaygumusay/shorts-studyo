import SwiftUI
import StudyoCekirdek

struct EkVideoOnaySayfasi: View {
    let oturum: IsOturumu?
    let acilabilir: () -> Bool
    var bilinenAdlar: Set<String> = []
    let acilan: (String) -> Void
    let kapat: () -> Void

    @State private var istek = TekIstek()
    @State private var acildi = false
    @FocusState private var vazgecOdakta: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            Text("Aynı konudan bir video daha")
                .font(Tema.baslik)
                .foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            Text("Aynı konudan farklı açıyla yeni bir video açılır. Kaynaklar paylaşılır (yeniden indirme yok). Yeni metni ayrıca onaylayacaksın; ücretli seslendirme yalnız o onaydan sonra. Hepsini değil, en iyisini yüklemen önerilir.")
                .font(Tema.Yazi.govde)
                .foregroundStyle(Tema.acik)
                .fixedSize(horizontal: false, vertical: true)
            if let hata = istek.hata {
                HataKutusu(ileti: hata)
            }
            if acildi {
                BilgiKutusu(metin: "Yeni video açıldı. İş listesi yenileniyor.")
            }
            HStack(spacing: Tema.Bosluk.s) {
                Spacer(minLength: Tema.Bosluk.s)
                Button(acildi ? "Kapat" : "Vazgeç", action: kapat)
                    .dugme(.ikincil, .orta)
                    .focused($vazgecOdakta)
                    .disabled(istek.bekliyor)
                Button("Yeni video aç") {
                    guard acilabilir(), !acildi, let oturum else { return }
                    istek.gonder({ () async -> ApiSonuc<EkVideoYaniti> in
                        await oturum.ekVideoAc(ek: true, bilinenAdlar: bilinenAdlar)
                    }) { (yanit: EkVideoYaniti) in
                        acildi = true
                        istek.anahtarDegisti("acildi")
                        if let ad = yanit.ad { acilan(ad) }
                    }
                }
                .dugme(.birincil, .orta)
                .onKeyPress(.return) { .handled }
                .disabled(!acilabilir() || istek.bekliyor || acildi)
            }
        }
        .padding(Tema.Bosluk.xl)
        .frame(idealWidth: Tema.Boy.silmeKartiEn, maxWidth: Tema.Boy.silmeKartiEn)
        .yukseltiKabi()
        .background(Tema.tuval)
        .tint(Tema.acik)
        .preferredColorScheme(.dark)
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
        .onAppear { vazgecOdakta = true }
        .onExitCommand(perform: istek.bekliyor ? nil : kapat)
        .interactiveDismissDisabled(istek.bekliyor)
    }
}

struct IsKardesEylemleri: View {
    let model: StudyoModeli
    let oturum: IsOturumu
    let kayit: IsKaydi
    let git: (Rota) -> Void

    @State private var ayar: YetenekliOkuma<UretimAyari>
    @State private var karsilastirma: YetenekliOkuma<KarsilastirmaYaniti>?
    @State private var onayAcik = false

    init(model: StudyoModeli, oturum: IsOturumu, kayit: IsKaydi, git: @escaping (Rota) -> Void) {
        self.model = model
        self.oturum = oturum
        self.kayit = kayit
        self.git = git
        _ayar = State(initialValue: model.kardesUretimAyari())
    }

    private var kardesSayisi: Int {
        guard let kardes = kayit.kardes else { return 1 }
        let ozetler = model.kardesIsOzetleri(grup: kardes.grup).map(\.ad)
        let karsilastirilan = karsilastirma?.deger?.isler.map(\.ad) ?? []
        let sayi = Set(ozetler + karsilastirilan + [oturum.ad]).count
        return sayi > 1 || karsilastirma?.deger != nil ? sayi : max(2, kardes.sira)
    }

    private var yetenek: Bool { model.yetenek("ayni_konu_coklu") }

    private var acilabilir: Bool {
        ekVideoAcilabilir(ayar: ayar.deger, kardesSayisi: kardesSayisi, yetenek: yetenek, kilitli: model.kilitli)
    }

    private var neden: String? {
        if ayar.durum == .yukleniyor, !model.kilitli { return "Üretim ayarı okunuyor" }
        return ekVideoNedeni(ayar: ayar.deger, kardesSayisi: kardesSayisi, yetenek: yetenek, kilitli: model.kilitli)
    }

    var body: some View {
        HStack(spacing: Tema.Bosluk.s) {
            Spacer(minLength: Tema.Bosluk.s)
            Button("Aynı konudan bir video daha") {
                guard acilabilir else { return }
                onayAcik = true
            }
            .dugme(.ikincil, .kucuk)
            .disabled(!acilabilir)
            .help(Text(verbatim: neden ?? "Yeni video açma onayını göster"))
            if let kardes = kayit.kardes {
                Button("Kardeşleri karşılaştır (\(kardesSayisi))") { git(.karsilastir(kardes.grup)) }
                    .dugme(.ikincil, .kucuk)
            }
        }
        .hareket(deger: kayit.kardes?.grup)
        .onAppear { ayar.baslat() }
        .onChange(of: model.uretimAyariSurumu) { ayar.yenile() }
        .onChange(of: kayit.kardes?.grup, initial: true) { _, grup in
            karsilastirma?.durdur()
            karsilastirma = grup.map { model.konuKarsilastirmaOkumasi(grup: $0) }
            karsilastirma?.baslat()
        }
        .onChange(of: model.konuDurumImzasi(grup: kayit.kardes?.grup ?? oturum.ad, aday: kayit.aday)) {
            karsilastirma?.yenile()
        }
        .onDisappear {
            ayar.durdur()
            karsilastirma?.durdur()
        }
        .sheet(isPresented: $onayAcik, onDismiss: { ayar.yenile(); karsilastirma?.yenile() }) {
            EkVideoOnaySayfasi(oturum: oturum, acilabilir: { acilabilir }, bilinenAdlar: Set(karsilastirma?.deger?.isler.map(\.ad) ?? [])) { ad in
                onayAcik = false
                if model.rota == .isKaydi(oturum.ad) { git(.isKaydi(ad)) }
            } kapat: {
                onayAcik = false
            }
        }
    }
}
