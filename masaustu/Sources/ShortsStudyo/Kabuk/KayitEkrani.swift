import SwiftUI
import StudyoCekirdek

private struct GorselYukleAnahtari: EnvironmentKey { static let defaultValue = true }
private struct KaynaklarAcikAnahtari: EnvironmentKey { static let defaultValue = false }
private struct KesifKancasiAnahtari: EnvironmentKey { static let defaultValue: (@MainActor (KesifOturumu) -> Void)? = nil }
private struct UretimKancasiAnahtari: EnvironmentKey { static let defaultValue: (@MainActor (UretimOturumu) -> Void)? = nil }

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
    /// Yalnız önizleme: üretim kaydı gelince başlangıç sayfasını açar (uygulamada nil).
    var uretimKancasi: (@MainActor (UretimOturumu) -> Void)? {
        get { self[UretimKancasiAnahtari.self] }
        set { self[UretimKancasiAnahtari.self] = newValue }
    }
}

/// Seçili rotaya göre ekranı kurar. Ekran seçimi çekirdekten gelir (`ekranSec`); her kayıt kendi sahne görünümünde yaşar:
/// kayıt değişince (`.id`) sahne, onunla yükleyici, SSE akışı ve istek kapıları bırakılır.
struct EkranYonlendirici: View {
    let model: StudyoModeli
    let uygulama: UygulamaModeli
    let todoOturumu: TodoOturumu
    let bolumler: KenarBolumleri
    let todolariGoster: () -> Void

    @State private var paDosyaHatasi: (nesil: Int, bolum: String, ileti: String)?

    var body: some View {
        if model.rotaKullanilabilir(model.rota) {
            ekran
        } else {
            anaSayfa
        }
    }

    @ViewBuilder private var anaSayfa: some View {
        if model.kesitAkisi {
            AnaSayfaEkrani(model: model, uygulama: uygulama).id(model.rota)
        } else if model.paAkisi, let kanal = model.seciliKanal {
            PAAnaEkrani(kanalAdi: kanal.ad, oturum: model.paAnaOturumu(), bolumler: model.paBolumleri,
                        listeHatasi: model.hata, bolumAcildi: { bolum in
                paDosyaHatasi = bolum.dosyaHatasi.map { (model.kanalNesli, bolum.kimlik, $0) }
                uygulama.git(.bolum(bolum.kimlik))
                model.yenile()
            }, bolumuGoster: { uygulama.git(.bolum($0.bolum)) })
            .id(model.kanalNesli)
        } else if model.animasyonAkisi, let kanal = model.seciliKanal {
            AnimasyonAnaEkrani(kanalAdi: kanal.ad, oturum: model.animasyonAnaOturumu(), git: uygulama.git,
                               bolumler: model.animasyonBolumleri)
                // Animasyon kanalından ötekine geçişte oturum yeniden kurulsun (eski kanal neslinde kalmasın).
                .id(model.kanalNesli)
        } else if model.kanalHazir, let kanal = model.seciliKanal {
            AnimasyonAnaYerTutucu(kanal: kanal, hatVar: false)
        } else if !model.kanalHazir {
            IlerlemeCizgisi(deger: nil).frame(width: Tema.Boy.acilisIz)
                .accessibilityLabel(Text(verbatim: "Kanallar okunuyor"))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
        } else {
            Color.clear
        }
    }

    @ViewBuilder private var ekran: some View {
        let git = uygulama.git
        switch model.rota {
        case .ana:
            anaSayfa
        case .seri(let kimlik):
            AnimasyonSeriEkrani(oturum: model.seriOturumu(kimlik), kapat: { git(.ana) }).id(model.rota)
        case .bolum(let kimlik):
            if model.paAkisi {
                let kayit = paDosyaHatasi
                let hata = kayit?.nesil == model.kanalNesli && kayit?.bolum == kimlik ? kayit?.ileti : nil
                PABolumEkrani(oturum: model.paBolumOturumu(kimlik, ilkHata: hata),
                              model: model, depo: uygulama.acilis.depoDizini, geri: { git(.ana) })
                    .id(model.kanalNesli)
                    .id(model.rota)
                    .onAppear { paDosyaHatasi = nil }
            } else {
                AnimasyonBolumEkrani(oturum: model.bolumOturumu(kimlik), model: model, depo: uygulama.acilis.depoDizini).id(model.rota)
            }
        case .galeri:
            GaleriEkrani(model: model, git: git, adlandir: uygulama.kenardaBaslikDuzenle).id(model.rota)
        case .karsilastir(let grup):
            if model.yetenek("ayni_konu_coklu") {
                KonuKarsilastirmaEkrani(model: model, grup: grup, git: git).id(model.rota)
            }
        case .kitaplik:
            KitaplikEkrani(model: model).id(model.rota)
        case .yapilacaklar:
            YapilacaklarEkrani(model: model, oturum: todoOturumu, bolumler: bolumler, git: git).id(model.rota)
        case .yeni(let oyun):
            YeniKesifEkrani(model: model, onek: oyun).id(model.rota)
        case .kesif(let kimlik):
            KesifSahnesi(model: model, kimlik: kimlik).id(model.rota)
        case .isKaydi(let ad):
            IsSahnesi(model: model, ad: ad, git: git, todoOturumu: model.yetenek("todolar") ? todoOturumu : nil,
                      todolariGoster: todolariGoster).id(model.rota)
        case .paket(let kimlik):
            PaketSahnesi(model: model, kimlik: kimlik).id(model.rota)
        }
    }
}

/// Önceki video (uygulamanın üretmediği inceleme paketi): tek GET, olay akışı ve yoklama yok; ekran bitmiş video düzenidir.
private struct PaketSahnesi: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    @State private var oturum: PaketOturumu

    init(model: StudyoModeli, kimlik: String) {
        _oturum = State(initialValue: model.paketOturumu(kimlik, eylemler: .sistem))
    }

    var body: some View {
        VStack(spacing: 8) {
            if let h = oturum.yukleyici.hata { HataKutusu(ileti: h).padding(.horizontal, sayfaPayi) }
            BittiEkrani(paketOturumu: oturum)
        }
        .padding(.top, 8)   // adım şeridi yok: başlık üst çubuğa yapışmasın
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onAppear { oturum.baslat() }
        .onDisappear { oturum.durdur() }
    }
}

private struct KesifSahnesi: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    @State private var oturum: KesifOturumu
    @Environment(\.kesifKancasi) private var kanca

    init(model: StudyoModeli, kimlik: String) {
        _oturum = State(initialValue: model.kesifOturumu(kimlik))
        self.model = model
    }
    let model: StudyoModeli

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if let h = oturum.yukleyici.hata { HataKutusu(ileti: h).padding(.horizontal, sayfaPayi).padding(.bottom, 8) }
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

/// İş ekranları: metin onayı, üretim ve bitmiş video. Yükleyici ve adım şeridi kaynağı bağlı; ekranı çekirdek seçer.
private struct IsSahnesi: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    @State private var oturum: IsOturumu
    let model: StudyoModeli
    let git: (Rota) -> Void
    let todoOturumu: TodoOturumu?
    let todolariGoster: () -> Void

    init(model: StudyoModeli, ad: String, git: @escaping (Rota) -> Void, todoOturumu: TodoOturumu?, todolariGoster: @escaping () -> Void) {
        _oturum = State(initialValue: model.isOturumu(ad))
        self.model = model
        self.git = git
        self.todoOturumu = todoOturumu
        self.todolariGoster = todolariGoster
    }

    var body: some View {
        let ekran = ekranSec(rota: .isKaydi(oturum.ad), kesif: nil, is: oturum.veri)
        VStack(spacing: 8) {
            if let h = oturum.yukleyici.hata { HataKutusu(ileti: h).padding(.horizontal, sayfaPayi) }
            // Kayıt düzeyindeki ileti (ör. 409 sonrası ekran değişti): metin ekranı kendi iletisini gösterir, diğerlerinde bu satır kalır.
            if ekran != .metin, let h = oturum.bildirilenHata {
                HStack(alignment: .top, spacing: 8) {
                    HataKutusu(ileti: h)
                    Button { oturum.bildirilenHatayiKapat() } label: { Text(verbatim: "Kapat") }
                        .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                }
                .padding(.horizontal, sayfaPayi)
            }
            if model.yetenek("ayni_konu_coklu"), let kayit = oturum.veri?.kayit {
                IsKardesEylemleri(model: model, oturum: oturum, kayit: kayit, git: git)
                    .padding(.horizontal, sayfaPayi)
            }
            switch ekran {
            case .metin:
                MetinOnayiEkrani(isOturumu: oturum)
            case .bitti:
                BittiEkrani(isOturumu: oturum, todoOturumu: todoOturumu, todolariGoster: todolariGoster)
            case .uretim:
                UretimEkrani(isOturumu: oturum)
            case .galeri: Color.clear // f3b: GaleriEkrani
            case .ana, .karsilastir, .kitaplik, .yapilacaklar, .yeni, .kesif, .konu, .paket, .seri, .bolum:
                EmptyView()   // iş rotasında ekranSec bunları döndürmez
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onAppear { oturum.baslat() }
        .onDisappear { oturum.durdur() }
        .onChange(of: oturum.imza, initial: true) { _, y in oturum.yukleyici.imzaDegisti(y) }
        .onChange(of: oturum.yukleyici.okumaSayisi) { _, _ in oturum.yanitGeldi() }
    }
}
