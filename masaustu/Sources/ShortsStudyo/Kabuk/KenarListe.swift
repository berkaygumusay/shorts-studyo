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
    let secili: Bool
    let alan: Namespace.ID
    let eylem: () -> Void
    @Environment(\.zorlaHal) private var zorla
    @State private var uzerinde = false
    @FocusState private var odak: Odak?

    private enum Odak: Hashable { case satir, eylemler }

    private var menuGorunur: Bool {
        menu != nil && (uzerinde || odak != nil || zorla == .hover || zorla == .odak)
    }

    var body: some View {
        if let menu {
            gezinme
                .contextMenu { kenarMenuOgeleri(menu, model: model, adlandir: model.baslikDuzenlemeyiAc(ad:)) }
                .accessibilityActions {
                    if menu.yenidenAdlandir, case .is(let ad, _) = menu.hedef {
                        yenidenAdlandirDugmesi(ad, adlandir: model.baslikDuzenlemeyiAc(ad:))
                    }
                    if menu.sil == .uygun {
                        silmeDugmesi(menu, model: model, baslik: "Sil")
                    }
                }
                .overlay(alignment: .trailing) { menuDugmesi(menu) }
                .onHover { uzerinde = $0 }
        } else {
            gezinme
        }
    }

    private var gezinme: some View {
        Button(action: eylem) {
            HStack(spacing: Tema.Bosluk.s) {
                SimgeSutunu { KayitIsaretiGorunumu(isaret: kayit.kayitIsareti) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: kayit.ad).font(Tema.Yazi.ikincil).foregroundStyle(secili ? Tema.parlak : Tema.acik)
                        .lineLimit(1).truncationMode(.tail)
                    Text(verbatim: kayit.durum).font(Tema.Yazi.kucuk).monospacedDigit()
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
        .accessibilityLabel(Text(verbatim: "\(kayit.ad), \(kayit.durum)"))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }

    private func menuDugmesi(_ menu: KenarMenusu) -> some View {
        let etiket = "\(kayit.ad) için eylemler"
        let ipucu = menu.silmeNedeni.map { "\(etiket)\n\($0)" } ?? etiket
        return Menu {
            kenarMenuOgeleri(menu, model: model, adlandir: model.baslikDuzenlemeyiAc(ad:))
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
    @Namespace private var oynatma
    @State private var kaydirma = KenarKaydirma()
    @State private var todolar: YetenekliOkuma<TodoListesi>
    @State private var kuyruk: YetenekliOkuma<KuyrukDurumu>

    init(uygulama: UygulamaModeli, model: StudyoModeli, bolumler: KenarBolumleri) {
        self.uygulama = uygulama
        self.model = model
        self.bolumler = bolumler
        _todolar = State(initialValue: model.todoOkuma())
        _kuyruk = State(initialValue: model.kuyrukOkuma())
    }

    private var anaSecili: Bool { model.rota == .ana }
    private var yeniSecili: Bool { if case .yeni = model.rota { return true } else { return false } }

    private var sabitlemeDugmesi: some View {
        let sabit = uygulama.kenarSabit
        let etiket = sabit ? "Kenar çubuğunu gizle" : "Kenar çubuğunu sabitle"
        return Button { uygulama.kenarSabitliginiDegistir() } label: {
            Image(systemName: sabit ? "sidebar.left" : "pin").font(Tema.Yazi.simge13)
        }
        .dugme(.simge, .kucuk, ozelYukseklik: Tema.Boy.kenarDugmesi)
        .help(Text(verbatim: "\(etiket) (⌃⌘S)"))
        .accessibilityLabel(Text(verbatim: etiket))
        .padding(.trailing, Tema.Bosluk.s)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .frame(height: Tema.Boy.trafikPayi)
    }

    private var acikSayisi: Int? {
        guard let liste = todolar.deger else { return nil }
        return liste.ogeler.filter { !$0.bitti }.count + liste.oneriler.count
    }

    private var seciliKimlik: KenarKimligi? {
        if anaSecili { return .ana }
        if yeniSecili { return .yeni }
        if model.rota == .yapilacaklar { return model.yetenek("todolar") ? .sayfa(.yapilacaklar) : nil }
        if model.rota == .kuyruk { return model.yetenek("kuyruk") ? .sayfa(.kuyruk) : nil }
        guard let kayit = bolumler.tumu.first(where: { $0.rota == model.rota }) else { return nil }
        return .kayit(KenarListeOgesi.kayit(kayit).id)
    }

    var body: some View {
        let paketler = model.paketListesi
        VStack(spacing: 0) {
            sabitlemeDugmesi
            ScrollViewReader { okuyucu in
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 2) {
                        GezinmeSatiri(simge: "house", ad: "Ana sayfa", kisayol: "⌘0", secili: anaSecili, alan: oynatma) { gezin(.ana) }.id(KenarKimligi.ana)
                        GezinmeSatiri(simge: "plus", ad: "Yeni video", kisayol: "⌘N", secili: yeniSecili, alan: oynatma) {
                            uygulama.yeniKesif()
                            uygulama.kenarGeciciKapat()
                        }
                        .id(KenarKimligi.yeni)
                        GezinmeSatiri(simge: "square.grid.2x2", ad: "Galeri", kisayol: "", secili: model.rota == .galeri, alan: oynatma) { gezin(.galeri) }
                            .accessibilityHint(Text(verbatim: ""))
                        if model.yetenek("stil_hazir") || model.yetenek("marka_seti") || model.yetenek("muzik_kitapligi") {
                            GezinmeSatiri(simge: "books.vertical", ad: "Kitaplık", kisayol: "", secili: model.rota == .kitaplik, alan: oynatma) { gezin(.kitaplik) }
                        }
                        if model.yetenek("todolar") {
                            GezinmeSatiri(simge: "checklist", ad: "Yapılacaklar", kisayol: "", secili: model.rota == .yapilacaklar,
                                          alan: oynatma, sayac: acikSayisi, sayacAciklamasi: "açık") { gezin(.yapilacaklar) }
                                .id(KenarKimligi.sayfa(.yapilacaklar))
                        }
                        if model.yetenek("kuyruk") {
                            GezinmeSatiri(simge: "list.number", ad: "Kuyruk", kisayol: "", secili: model.rota == .kuyruk,
                                          alan: oynatma, sayac: kuyruk.deger?.bekleyenler.count) { gezin(.kuyruk) }
                                .id(KenarKimligi.sayfa(.kuyruk))
                        }

                        if bolumler.bos && model.durum != nil && paketler.yuklendi && paketler.hata == nil {
                            Text(verbatim: "Başlamak için Yeni video").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                                .padding(.horizontal, Tema.Bosluk.s).padding(.top, Tema.Bosluk.l)
                        }
                        ForEach(bolumler.listeOgeleri) { oge in
                            switch oge {
                            case .baslik(let b, let adet):
                                bolum(b.baslik, adet: adet)
                            case .kayit(let k):
                                kayitSatiri(k)
                                    .id(KenarKimligi.kayit(oge.id))
                            }
                        }
                        if let h = paketler.hata {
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
        .onAppear {
            todolar.baslat()
            kuyruk.baslat()
        }
        .onChange(of: model.yetenek("todolar")) { todolar.baslat() }
        .onChange(of: model.yetenek("kuyruk")) { kuyruk.baslat() }
        .onChange(of: model.durum) {
            todolar.yenile()
            kuyruk.yenile()
        }
    }

    @ViewBuilder
    private func kayitSatiri(_ k: KenarKaydi) -> some View {
        if case .isKaydi(let ad) = k.rota, model.basligiDuzenlenen == ad {
            BaslikDuzenlemeSatiri(model: model, ad: ad, mevcut: k.ad)
        } else {
            KayitSatiri(model: model, kayit: k,
                       menu: kenarMenusu(kayit: k, durum: model.durum, yetenek: model.yetenek),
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
