import SwiftUI
import StudyoCekirdek

/// Kenar satırı zemini: seçili satırda yüzey3 ve soldaki playhead (satırlar arasında kayar), hover'da yüzey2, odakta 2 pt halka.
/// Devre dışı (palet açık) satır soluklaşmaz: karartmayı palet perdesi yapar.
struct KenarSatirStili: ButtonStyle {
    let secili: Bool
    let alan: Namespace.ID
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, secili: secili, alan: alan, basili: configuration.isPressed)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let secili: Bool
        let alan: Namespace.ID
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
            icerik
                .padding(.horizontal, Tema.Bosluk.s)
                .frame(maxWidth: .infinity, minHeight: Tema.Boy.kenarSatir, alignment: .leading)
                .background(zemin(h), in: sekil)
                .overlay { if h.odak { sekil.strokeBorder(Tema.acik, lineWidth: Tema.Boy.halkaKalinlik) } }
                .oynatmaKenari(aktif: secili, alan: alan)
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }

        private func zemin(_ h: EtkilesimHali) -> Color {
            if h.basili { return Tema.yuzeBasili }
            if secili { return Tema.yuzey3 }
            return h.hover ? Tema.yuzey2 : Color.clear
        }
    }
}

/// Soldaki 16 pt simge sütunu: ad her satırda aynı x'ten başlar.
private struct SimgeSutunu<I: View>: View {
    @ViewBuilder let icerik: I
    var body: some View { icerik.frame(width: Tema.Boy.simgeSutunu, height: Tema.Boy.simgeSutunu) }
}

/// Gezinme satırı: simge, ad ve sağda sayaç ya da kısayol.
private struct GezinmeSatiri: View {
    let simge: String
    let ad: String
    let kisayol: String
    let secili: Bool
    let alan: Namespace.ID
    var sayac: Int? = nil
    var sayacAciklamasi = "bekleyen"
    let eylem: () -> Void

    private var gorunenSayac: Int? {
        guard let sayac, sayac > 0 else { return nil }
        return sayac
    }

    var body: some View {
        Button(action: eylem) {
            HStack(spacing: Tema.Bosluk.s) {
                SimgeSutunu { Image(systemName: simge).font(Tema.Yazi.simge13).foregroundStyle(secili ? Tema.parlak : Tema.ortaGumus) }
                Text(verbatim: ad).font(Tema.Yazi.ikincil).foregroundStyle(secili ? Tema.parlak : Tema.acik).lineLimit(1)
                Spacer(minLength: Tema.Bosluk.xs)
                if let n = gorunenSayac {
                    Text(verbatim: "\(n)").font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(Tema.solukGumus)
                        .accessibilityHidden(true)
                } else if !kisayol.isEmpty {
                    Text(verbatim: kisayol).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).accessibilityHidden(true)
                }
            }
        }
        .buttonStyle(KenarSatirStili(secili: secili, alan: alan)).focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: gorunenSayac.map { "\(ad), \($0) \(sayacAciklamasi)" } ?? ad))
        .accessibilityHint(Text(verbatim: kisayol.isEmpty ? "" : "Kısayol \(kisayol)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }
}

/// Kayıt satırı: iki satırlı gezinme düğmesinin üzerinde ayrı bir eylem menüsü.
private struct KayitSatiri: View {
    let model: StudyoModeli
    let kayit: KenarKaydi
    let menu: KenarMenusu?
    let kuyruk: KuyrukOturumu
    let kuyrukOgesi: KuyrukOgesi?
    let gorunenEtiketler: [String]
    let secili: Bool
    let alan: Namespace.ID
    let eylem: () -> Void
    @Environment(\.zorlaHal) private var zorla
    @State private var uzerinde = false
    @FocusState private var odak: Odak?

    private enum Odak: Hashable { case satir, eylemler }

    private var etkilesimVar: Bool { uzerinde || odak != nil || zorla == .hover || zorla == .odak }
    private var siralanabilir: Bool { kuyrukOgesi?.siralanabilir == true }
    private var menuVar: Bool { menu != nil || siralanabilir }
    private var menuGorunur: Bool { menuVar && etkilesimVar }
    private var tutamakEtkin: Bool { siralanabilir && kuyruk.siralamaYapilabilir }
    private var durumYazisi: String {
        if let kuyrukOgesi, siralanabilir { return siraYazisi(kuyrukOgesi.sira) }
        return kayit.durum
    }

    var body: some View {
        VStack(spacing: 0) {
            gezinme
                .overlay(alignment: .leading) {
                    if tutamakEtkin, let kuyrukOgesi {
                        KuyrukTutamagi(etiket: kuyrukOgesi.etiket, gorunur: etkilesimVar)
                            .padding(.leading, Tema.Bosluk.s - (Tema.Boy.kuyrukTutamak - Tema.Boy.simgeSutunu) / 2)
                    }
                }
                .overlay(alignment: .trailing) { if menuVar { menuDugmesi } }
            if kayit.bolum == .suren, kayit.kayitIsareti == .suruyor,
               let oran = IlerlemeCizgisi.temizle(model.anaSayfa.ilerleme(kayit: kayit)?.oran) {
                GeometryReader { alan in
                    Capsule().fill(Tema.yuzey3)
                        .overlay(alignment: .leading) {
                            Capsule().fill(Tema.acik).frame(width: alan.size.width * oran)
                        }
                }
                .frame(height: Tema.Boy.kuyrukCizgi)
                .padding(.horizontal, Tema.Bosluk.s)
                .accessibilityHidden(true)
            }
        }
        .contentShape(Rectangle())
        .contextMenu { menuOgeleri() }
        .onHover { uzerinde = $0 }
        .kuyrukBirakma(kuyruk, oge: kuyrukOgesi)
    }

    private var gezinme: some View {
        Button(action: eylem) {
            HStack(spacing: Tema.Bosluk.s) {
                SimgeSutunu { KayitIsaretiGorunumu(isaret: kayit.kayitIsareti) }
                    .opacity(tutamakEtkin && etkilesimVar ? 0 : 1)
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.ikincil).foregroundStyle(secili ? Tema.parlak : Tema.acik)
                        .lineLimit(1).truncationMode(.tail)
                    Text(verbatim: durumYazisi).font(Tema.Yazi.kucuk).monospacedDigit()
                        .foregroundStyle(secili ? Tema.ortaGumus : Tema.solukGumus).lineLimit(1)
                }
                Spacer(minLength: 0)
            }
            .padding(.trailing, menuGorunur ? Tema.Boy.kenarMenu + Tema.Bosluk.xs : 0)
            .frame(minHeight: Tema.Boy.kenarSatirIki)
        }
        .buttonStyle(KenarSatirStili(secili: secili, alan: alan)).focusEffectDisabled()
        .focused($odak, equals: .satir)
        .help(Text(verbatim: kayit.ad))
        .accessibilityLabel(Text(verbatim: "\(kayit.ad), \(durumYazisi)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
        .accessibilityActions { menuOgeleri(yalnizEtkin: true) }
    }

    @ViewBuilder
    private func menuOgeleri(yalnizEtkin: Bool = false) -> some View {
        kuyrukSiralamaEylemleri(kuyruk, oge: kuyrukOgesi, yalnizEtkin: yalnizEtkin,
                               gorunenEtiketler: gorunenEtiketler)
        if let menu {
            kenarMenuOgeleri(menu, model: model, adlandir: model.baslikDuzenlemeyiAc(ad:), yalnizEtkin: yalnizEtkin)
        }
    }

    private var menuDugmesi: some View {
        let etiket = "\(kayit.ad) için eylemler"
        let ipucu = menu?.silmeNedeni.map { "\(etiket)\n\($0)" } ?? etiket
        return Menu {
            menuOgeleri()
        } label: {
            Image(systemName: "ellipsis")
                .font(Tema.Yazi.simge13)
                .foregroundStyle(Tema.acik)
                .frame(width: Tema.Boy.kenarMenu, height: Tema.Boy.kenarMenu)
        }
        .menuStyle(.borderlessButton)
        .menuIndicator(.hidden)
        .fixedSize()
        .focused($odak, equals: .eylemler)
        .frame(width: Tema.Boy.kenarMenu, height: Tema.Boy.kenarMenu)
        .padding(.trailing, Tema.Bosluk.s)
        .opacity(menuGorunur ? 1 : 0)
        .allowsHitTesting(menuGorunur)
        .disabled(!menuGorunur)
        .accessibilityHidden(!menuGorunur)
        .accessibilityLabel(Text(verbatim: etiket))
        .help(Text(verbatim: ipucu))
    }
}

@MainActor @ViewBuilder
func kenarMenuOgeleri(_ menu: KenarMenusu, model: StudyoModeli, adlandir: @escaping (String) -> Void,
                    yalnizEtkin: Bool = false) -> some View {
    if menu.yenidenAdlandir, case .is(let ad, _) = menu.hedef {
        yenidenAdlandirDugmesi(ad, adlandir: adlandir)
    }
    if let uygunluk = menu.sil, !yalnizEtkin || uygunluk == .uygun {
        if !yalnizEtkin { Divider() }
        silmeDugmesi(menu, model: model, baslik: "Sil…")
            .disabled(uygunluk != .uygun)
        if !yalnizEtkin, let neden = menu.silmeNedeni {
            Text(verbatim: neden).disabled(true)
        }
    }
}

@MainActor
func yenidenAdlandirDugmesi(_ ad: String, adlandir: @escaping (String) -> Void) -> some View {
    let baslik = "Yeniden adlandır"
    return Button { adlandir(ad) } label: {
        Label(baslik, systemImage: "pencil")
    }
}

@MainActor
private func silmeDugmesi(_ menu: KenarMenusu, model: StudyoModeli, baslik: String) -> some View {
    Button(role: .destructive) { model.silmeyiAc(menu.hedef) } label: {
        Label(baslik, systemImage: "trash")
    }
}

/// Alt şerit: disk boş alanı (yalnız okunan değer, uydurma yok) ve Ayarlar.
struct KenarAlti: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    let alan: Namespace.ID

    var body: some View {
        VStack(spacing: 0) {
            Rectangle().fill(Tema.cizgi).frame(height: 1)
            VStack(alignment: .leading, spacing: 2) {
                if let gb = model.durum?.diskBosGb { disk(gb) }
                GezinmeSatiri(simge: "gearshape", ad: "Ayarlar", kisayol: "⌘,", secili: false, alan: alan) {
                    uygulama.kenarGeciciKapat()
                    uygulama.ayarlariAc()
                }
            }
            .padding(Tema.Bosluk.s)
        }
    }

    private func disk(_ gb: Double) -> some View {
        let az = gb < DISK_ESIGI_GB
        let metin = "\(diskBicimi(gb)) boş"
        return HStack(spacing: Tema.Bosluk.s) {
            SimgeSutunu { Image(systemName: "internaldrive").font(Tema.Yazi.kucuk).foregroundStyle(az ? Tema.hata : Tema.solukGumus) }
            Text(verbatim: metin).font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(az ? Tema.hataMetin : Tema.solukGumus).lineLimit(1)
        }
        .padding(.horizontal, Tema.Bosluk.s).frame(height: Tema.Boy.kenarDisk)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: az ? "Disk az: \(metin)" : "Disk: \(metin)"))
    }
}

/// Kenar listesindeki kaydırma kimlikleri.
enum KenarKimligi: Hashable { case ana, yeni, sayfa(Rota), kayit(KenarListeOgesi.Kimlik) }

/// Her rota geçişinden sonra seçili satır listede ilk göründüğünde bir kez kaydırılır.
/// Aradaki rotanın satırı olmasa da geri dönüşte karar sıfırlanır.
struct KenarKaydirma: Equatable {
    private(set) var son: Rota?
    private(set) var kaydirilan: Rota?
    mutating func gerekli(rota: Rota, satirVar: Bool) -> Bool {
        if son != rota {
            son = rota
            kaydirilan = nil
        }
        guard satirVar, kaydirilan != rota else { return false }
        kaydirilan = rota
        return true
    }
}

struct KenarListe: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    /// Bir kez hesaplanıp kenar ve üst çubuk arasında paylaşılır.
    let bolumler: KenarBolumleri
    let todolar: YetenekliOkuma<TodoListesi>
    @Namespace private var oynatma
    @State private var kaydirma = KenarKaydirma()
    @State private var kuyruk: KuyrukOturumu

    init(uygulama: UygulamaModeli, model: StudyoModeli, bolumler: KenarBolumleri, todolar: YetenekliOkuma<TodoListesi>) {
        self.uygulama = uygulama
        self.model = model
        self.bolumler = bolumler
        self.todolar = todolar
        _kuyruk = State(initialValue: model.kuyrukOturumu())
    }

    private var anaSecili: Bool { model.rota == .ana }
    private var yeniSecili: Bool { if case .yeni = model.rota { return true } else { return false } }

    /// Üst satır: trafik ışıkları + sağda yalnız sabitle/gizle düğmesi (kullanıcı kararı b).
    private var sabitlemeDugmesi: some View {
        let sabit = uygulama.kenarSabit
        let etiket = sabit ? "Kenar çubuğunu gizle" : "Kenar çubuğunu sabitle"
        return Button { uygulama.kenarSabitliginiDegistir() } label: {
            Image(systemName: sabit ? "sidebar.left" : "pin").font(Tema.Yazi.simge13)
        }
        .dugme(.simge, .kucuk, ozelYukseklik: Tema.Boy.kenarDugmesi)
        .help(Text(verbatim: "\(etiket) (⌃⌘S)"))
        .accessibilityLabel(Text(verbatim: etiket))
        .fixedSize()
        .padding(.trailing, Tema.Bosluk.s)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .frame(height: Tema.Boy.trafikPayi)
    }

    /// Trafik ışıklarının altında, "Ana sayfa"nın üstünde tam genişlik hesap değiştirici satırı.
    @ViewBuilder private var hesapSatiri: some View {
        if model.yetenek("kanallar"), let liste = model.kanalListesi, !liste.kanallar.isEmpty {
            HesapDegistirici(uygulama: uygulama, model: model, liste: liste, secili: model.seciliKanal)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, Tema.Bosluk.s)
                .padding(.bottom, Tema.Bosluk.xs)
        }
    }

    private var acikSayisi: Int? {
        guard let liste = todolar.deger else { return nil }
        return liste.ogeler.filter { !$0.bitti }.count + liste.oneriler.count
    }

    private var seciliKimlik: KenarKimligi? {
        if anaSecili { return .ana }
        if yeniSecili { return .yeni }
        if model.rota == .yapilacaklar { return model.yetenek("todolar") ? .sayfa(.yapilacaklar) : nil }
        if case .bolum(let kimlik) = model.rota,
           model.animasyonBolumleri.contains(where: { $0.bolum == kimlik }) || model.paBolumleri.contains(where: { $0.bolum == kimlik }) {
            return .sayfa(model.rota)
        }
        guard let kayit = bolumler.tumu.first(where: { $0.rota == model.rota }) else { return nil }
        return .kayit(KenarListeOgesi.kayit(kayit).id)
    }

    var body: some View {
        let paketler = model.paketListesi
        let sirada = siraliKenarKayitlari
        let gorunenEtiketler = sirada.kayitlar.compactMap { kayit -> String? in
            guard let oge = sirada.ogeler[kayit.rota], oge.siralanabilir else { return nil }
            return oge.etiket
        }
        let kuyrukSonu = sirada.ogeler.values.contains(where: { $0.sira != 0 }) ? sirada.kayitlar.last?.rota : nil
        VStack(spacing: 0) {
            sabitlemeDugmesi
            hesapSatiri
            ScrollViewReader { okuyucu in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 2) {
                        GezinmeSatiri(simge: "house", ad: "Ana sayfa", kisayol: "⌘0", secili: anaSecili, alan: oynatma) { gezin(.ana) }.id(KenarKimligi.ana)
                        if model.kesitAkisi {
                            GezinmeSatiri(simge: "plus", ad: "Yeni video", kisayol: "⌘N", secili: yeniSecili, alan: oynatma) {
                                uygulama.yeniKesif()
                                uygulama.kenarGeciciKapat()
                            }
                            .id(KenarKimligi.yeni)
                            GezinmeSatiri(simge: "square.grid.2x2", ad: "Galeri", kisayol: "", secili: model.rota == .galeri, alan: oynatma) { gezin(.galeri) }
                                .accessibilityHint(Text(verbatim: ""))
                        }
                        if !model.animasyonKanali && (model.yetenek("muzik_kitapligi") || (model.kesitAkisi && (model.yetenek("stil_hazir") || model.yetenek("marka_seti")))) {
                            GezinmeSatiri(simge: "books.vertical", ad: "Kitaplık", kisayol: "", secili: model.rota == .kitaplik, alan: oynatma) { gezin(.kitaplik) }
                        }
                        if !model.animasyonKanali && model.kanalHazir && model.yetenek("todolar") {
                            GezinmeSatiri(simge: "checklist", ad: "Yapılacaklar", kisayol: "", secili: model.rota == .yapilacaklar,
                                          alan: oynatma, sayac: acikSayisi, sayacAciklamasi: "açık") { gezin(.yapilacaklar) }
                                .id(KenarKimligi.sayfa(.yapilacaklar))
                        }
                        if model.kesitAkisi && bolumler.bos && model.durum != nil && paketler.yuklendi && paketler.hata == nil {
                            Text(verbatim: "Başlamak için Yeni video").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                                .padding(.horizontal, Tema.Bosluk.s).padding(.top, Tema.Bosluk.l)
                        }
                        if model.paAkisi && !model.paBolumleri.isEmpty {
                            KenarBasligi(metin: "Bölümler").padding(.top, Tema.Bosluk.m)
                            ForEach(model.paBolumleri) { bolum in
                                paSatiri(bolum)
                            }
                        }
                        if !model.animasyonBolumleri.isEmpty {
                            KenarBasligi(metin: "Bölümler").padding(.top, Tema.Bosluk.m)
                            ForEach(model.animasyonBolumleri) { bolum in
                                animasyonSatiri(bolum)
                            }
                        }
                        ForEach(model.animasyonKanali ? [] : listeOgeleri(suren: sirada.kayitlar)) { oge in
                            switch oge {
                            case .baslik(let b, let adet):
                                bolum(b.baslik, adet: adet)
                            case .kayit(let k):
                                VStack(spacing: 0) {
                                    kayitSatiri(k, kuyrukOgesi: sirada.ogeler[k.rota], gorunenEtiketler: gorunenEtiketler)
                                    if k.rota == kuyrukSonu {
                                        KuyrukSonBirakmaAlani(kuyruk: kuyruk, satirYuksekligi: Tema.Boy.kenarSatirIki)
                                    }
                                }
                                .id(KenarKimligi.kayit(oge.id))
                            }
                        }
                        if model.kesitAkisi, let h = paketler.hata {
                            Text(verbatim: "önceki videolar okunamadı: \(h)").font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin)
                                .lineLimit(2).padding(.horizontal, Tema.Bosluk.s).padding(.vertical, Tema.Bosluk.xs)
                                .accessibilityLabel(Text(verbatim: "Hata: önceki videolar okunamadı: \(h)"))
                        }
                    }
                    .padding(.horizontal, Tema.Bosluk.s).padding(.bottom, Tema.Bosluk.m)
                }
                .scrollIndicators(.never)
                // Seçili satır kaydırma alanının dışındaysa görünür kılınır: rota değişince, ilk açılışta ve satır listeye geç girince (bir kez).
                .onChange(of: model.rota) { kaydir(okuyucu) }
                .onChange(of: seciliKimlik) { kaydir(okuyucu) }
                .onChange(of: model.basligiDuzenlenen, initial: true) { _, ad in
                    if let ad, let kayit = bolumler.tumu.first(where: { $0.rota == .isKaydi(ad) }) {
                        okuyucu.scrollTo(KenarKimligi.kayit(KenarListeOgesi.kayit(kayit).id), anchor: .center)
                    }
                }
                .onAppear { kaydir(okuyucu) }
            }
            KenarAlti(uygulama: uygulama, model: model, alan: oynatma)
        }
        .onAppear { kuyruk.okuma.baslat() }
        .onDisappear { kuyruk.okuma.durdur() }
        .onChange(of: model.yetenek("kuyruk")) { kuyruk.okuma.baslat() }
        .onChange(of: model.durum) { kuyruk.okuma.yenile() }
        .onChange(of: kuyruk.hata) { onceki, hata in
            if let hata {
                uygulama.eylemHatasi = hata
            } else if uygulama.eylemHatasi == onceki {
                uygulama.eylemHatasi = nil
            }
        }
    }

    private func paSatiri(_ bolum: PABolumSatiri) -> some View {
        let rota = Rota.bolum(bolum.bolum)
        let secili = model.rota == rota
        let altBaslik = "\(bolum.altBaslik) · \(bolum.kunyeMetni)"
        return Button { gezin(rota) } label: {
            HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                SimgeSutunu { Image(systemName: "music.note").foregroundStyle(Tema.ortaGumus).accessibilityHidden(true) }
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: bolum.baslik).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1)
                    Text(verbatim: altBaslik).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                    if bolum.eski { PAEskiRozeti() }
                }
            }
            .padding(.vertical, Tema.Bosluk.xs)
        }
        .buttonStyle(KenarSatirStili(secili: secili, alan: oynatma))
        .focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: "\(bolum.baslik), \(altBaslik)" + (bolum.eski ? ", Eski bölüm · salt okunur" : "")))
        .accessibilityAddTraits(secili ? .isSelected : [])
        .id(KenarKimligi.sayfa(rota))
    }

    private func animasyonSatiri(_ bolum: AnimasyonBolumOzeti) -> some View {
        let rota = Rota.bolum(bolum.bolum)
        let secili = model.rota == rota
        let ad = bolum.karakter ?? bolum.bolum
        let asama = AnimasyonAsamasi.gosterimAdi(bolum.asama)
        return Button { gezin(rota) } label: {
            HStack(spacing: Tema.Bosluk.s) {
                SimgeSutunu { Image(systemName: "film").foregroundStyle(Tema.ortaGumus).accessibilityHidden(true) }
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1)
                    Text(verbatim: asama)
                        .font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                }
            }
            .padding(.vertical, Tema.Bosluk.xs)
        }
        .buttonStyle(KenarSatirStili(secili: secili, alan: oynatma))
        .focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: "\(ad), \(asama)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
        .id(KenarKimligi.sayfa(rota))
    }

    private func listeOgeleri(suren: [KenarKaydi]) -> [KenarListeOgesi] {
        var gorunen = bolumler
        gorunen.suren = suren
        return gorunen.listeOgeleri
    }

    private var siraliKenarKayitlari: (kayitlar: [KenarKaydi], ogeler: [Rota: KuyrukOgesi]) {
        guard model.yetenek("kuyruk"), let liste = kuyruk.okuma.deger else { return (bolumler.suren, [:]) }
        let bekleyen = bolumler.suren.filter { $0.kayitIsareti == .sirada }
        var ogeler: [Rota: KuyrukOgesi] = [:]
        var sirali: [KenarKaydi] = []
        for oge in liste.bekleyenler {
            guard let rota = kuyrukRotasi(oge), ogeler[rota] == nil,
                  let kayit = bekleyen.first(where: { $0.rota == rota }) else { continue }
            ogeler[rota] = oge
            sirali.append(kayit)
        }
        let canli = bolumler.suren.filter { $0.kayitIsareti != .sirada }
        return (canli + sirali + bekleyen.filter { ogeler[$0.rota] == nil }, ogeler)
    }

    @ViewBuilder
    private func kayitSatiri(_ k: KenarKaydi, kuyrukOgesi: KuyrukOgesi?, gorunenEtiketler: [String]) -> some View {
        if case .isKaydi(let ad) = k.rota, model.basligiDuzenlenen == ad {
            BaslikDuzenlemeSatiri(model: model, ad: ad, mevcut: k.ad)
        } else {
            KayitSatiri(model: model, kayit: k,
                       menu: kenarMenusu(kayit: k, durum: model.durum, yetenek: model.yetenek),
                       kuyruk: kuyruk, kuyrukOgesi: kuyrukOgesi, gorunenEtiketler: gorunenEtiketler,
                       secili: model.rota == k.rota, alan: oynatma) { gezin(k.rota) }
        }
    }

    private func gezin(_ rota: Rota) {
        uygulama.git(rota)
        uygulama.kenarGeciciKapat()
    }

    private func kaydir(_ okuyucu: ScrollViewProxy) {
        let kimlik = seciliKimlik
        if kaydirma.gerekli(rota: model.rota, satirVar: kimlik != nil), let kimlik { okuyucu.scrollTo(kimlik) }
    }

    private func bolum(_ ad: String, adet: Int) -> some View {
        HStack {
            KenarBasligi(metin: ad)
            Spacer(minLength: Tema.Bosluk.xs)
            Text(verbatim: "\(adet)").font(Tema.Yazi.kucuk).monospacedDigit().foregroundStyle(Tema.solukGumus)
        }
        .padding(.horizontal, Tema.Bosluk.s).padding(.top, Tema.Bosluk.l).padding(.bottom, Tema.Bosluk.xs)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(ad), \(adet) kayıt"))
        .accessibilityAddTraits(.isHeader)
    }
}
