import AppKit
import CoreGraphics
import Combine
import SwiftUI
import UniformTypeIdentifiers
import StudyoCekirdek

enum KitaplikSekmesi: CaseIterable, Sendable {
    case stiller, marka, muzik

    var baslik: String {
        switch self {
        case .stiller: "Stiller"
        case .marka: "Marka seti"
        case .muzik: "Müzik"
        }
    }

    var yetenek: String {
        switch self {
        case .stiller: "stil_hazir"
        case .marka: "marka_seti"
        case .muzik: "muzik_kitapligi"
        }
    }
}

struct KitaplikOnizlemeBaslangici: Sendable {
    let sekme: KitaplikSekmesi
    var gelenFormuAc = false
    var stilKaresi: CGImage? = nil
    var dalgalar: [String: [Float]] = [:]
    var calanParca: String? = nil
    var birakmaKatmani = false
}

private struct KitaplikOnizlemeAnahtari: EnvironmentKey {
    static let defaultValue: KitaplikOnizlemeBaslangici? = nil
}

extension EnvironmentValues {
    var kitaplikOnizlemeBaslangici: KitaplikOnizlemeBaslangici? {
        get { self[KitaplikOnizlemeAnahtari.self] }
        set { self[KitaplikOnizlemeAnahtari.self] = newValue }
    }
}

struct KitaplikEkrani: View {
    let model: StudyoModeli

    @Environment(\.kitaplikOnizlemeBaslangici) private var onizleme
    @State private var secim: KitaplikSekmesi?
    @State private var stiller: YetenekliOkuma<StilListesi>
    @State private var marka: MarkaOturumu
    @State private var muzik: MuzikKitapligiOturumu
    @State private var markaEfektleri: YetenekliOkuma<MuzikKitapligi>

    init(model: StudyoModeli) {
        self.model = model
        _stiller = State(initialValue: model.stilOkuma())
        _marka = State(initialValue: model.markaOturumu())
        _muzik = State(initialValue: model.muzikKitapligiOturumu())
        _markaEfektleri = State(initialValue: model.muzikOkuma())
    }

    var body: some View {
        let sekmeler = KitaplikSekmesi.allCases.filter { model.yetenek($0.yetenek) && (model.kesitAkisi || $0 == .muzik) }
        let istenen = secim ?? onizleme?.sekme
        let secili = sekmeler.first { $0 == istenen } ?? sekmeler.first

        Group {
            if secili == .muzik {
                MuzikSekmesi(model: model, oturum: muzik) {
                    baslik(sekmeler, secili: .muzik)
                }
            } else {
                KaydirmaAlani {
                    SayfaDuzeni {
                        VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                            baslik(sekmeler, secili: secili)
                            if let secili {
                                icerik(secili)
                            } else {
                                BosDurum(simge: "books.vertical", baslik: "Kitaplık kullanılamıyor",
                                         aciklama: "Sunucu bu özellikleri henüz sunmuyor.")
                            }
                        }
                        .padding(.vertical, Tema.Bosluk.xl)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Tema.tuval)
        .onChange(of: secili, initial: true) { _, yeni in
            secim = yeni
        }
    }

    @ViewBuilder private func baslik(_ sekmeler: [KitaplikSekmesi], secili: KitaplikSekmesi?) -> some View {
        Text("Kitaplık").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
            .accessibilityAddTraits(.isHeader)
        if let secili {
            Segment(secenekler: sekmeler.map { (deger: $0, baslik: $0.baslik) },
                    secim: Binding(get: { secili }, set: { secim = $0 }), etiket: "Kitaplık sekmeleri")
        }
    }

    @ViewBuilder private func icerik(_ sekme: KitaplikSekmesi) -> some View {
        switch sekme {
        case .stiller:
            KitaplikOkuma(okuma: stiller) { liste in
                if liste.ogeler.isEmpty {
                    BosDurum(simge: "books.vertical", baslik: "Kitaplıkta stil yok")
                } else {
                    StilIzgarasi(model: model, stiller: liste.ogeler)
                }
            }
        case .marka:
            let sfxVar = model.yetenek("sfx_otomatik") && model.yetenek("muzik_kitapligi")
            KitaplikOkuma(okuma: marka.okuma) { deger in
                let secenekler = model.yetenek("stil_hazir") ? (stiller.deger?.ogeler ?? []) : nil
                let efektler = sfxVar ? (markaEfektleri.deger?.ogeler.filter { $0.tur == "sfx" } ?? []) : nil
                MarkaFormu(oturum: marka, marka: deger, stiller: secenekler, efektler: efektler)
                    .frame(maxWidth: Tema.Boy.ayarlarEn, alignment: .leading)
            }
            .task(id: sfxVar) {
                guard !Task.isCancelled else { return }
                if sfxVar { markaEfektleri.baslat() } else { markaEfektleri.durdur() }
            }
            .onDisappear { markaEfektleri.durdur() }
        case .muzik:
            EmptyView()
        }
    }
}

private struct KitaplikOkuma<Veri: Sendable & Equatable, Icerik: View>: View {
    let okuma: YetenekliOkuma<Veri>
    @ViewBuilder let icerik: (Veri) -> Icerik

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            switch okuma.durum {
            case .gizli:
                EmptyView()
            case .yukleniyor:
                YukleniyorDurumu()
            case .hata(let hata):
                HataKutusu(ileti: hata)
                Button("Yeniden oku") { okuma.yenile() }.dugme(.ikincil, .kucuk)
            case .hazir(let veri):
                icerik(veri)
            }
        }
        .onAppear { okuma.baslat() }
        .onDisappear { okuma.durdur() }
    }
}

private struct StilIzgarasi: View {
    @Environment(\.kanalMedyaOkuyucu) private var kanalMedyaOkuyucu
    let model: StudyoModeli
    let stiller: [StilHazirAyari]

    @Environment(\.gorselYukle) private var gorselYukle
    @Environment(\.kitaplikOnizlemeBaslangici) private var onizleme
    @State private var en: CGFloat = 0
    @State private var yuklenen: (istek: CekimKaresiYukleyici.VideoIstegi, kare: CGImage)?

    private var istek: CekimKaresiYukleyici.VideoIstegi? {
        guard gorselYukle, let isOzeti = model.durum?.isler
            .filter({ $0.asama == .bitti })
            .max(by: { (isoTarih($0.guncelleme) ?? .distantPast) < (isoTarih($1.guncelleme) ?? .distantPast) })
        else { return nil }
        return .init(url: model.videoURL(.isKaydi(isOzeti.ad)), guncelleme: isOzeti.guncelleme)
    }

    var body: some View {
        let istek = self.istek
        let kare = onizleme?.stilKaresi ?? (yuklenen?.istek == istek ? yuklenen?.kare : nil)
        let siganSutun = Int((en + Tema.Boy.oluk) / (Tema.Boy.kitaplikStilEn + Tema.Boy.oluk))
        let adet = max(Tema.Boy.kitaplikSutunEnAz, min(stiller.count, siganSutun))
        let sutun = GridItem(.flexible(minimum: 0), spacing: Tema.Boy.oluk, alignment: .top)
        LazyVGrid(columns: Array(repeating: sutun, count: adet), spacing: Tema.Bosluk.xl) {
            ForEach(stiller, id: \.kimlik) { StilKarti(stil: $0, kare: kare) }
        }
        .frame(maxWidth: .infinity)
        .background {
            GeometryReader { geometri in
                Color.clear.onChange(of: geometri.size.width, initial: true) { _, yeni in en = yeni }
            }
        }
        .task(id: istek) {
            yuklenen = nil
            guard let istek, let kare = await CekimKaresiYukleyici.videoKaresi(
                istek, oran: Tema.Oran.kitaplikVideoKaresi, cerez: model.medyaCerezi(), okuyucu: kanalMedyaOkuyucu
            ),
                  !Task.isCancelled else { return }
            yuklenen = (istek, kare)
        }
    }
}

private struct StilKarti: View {
    let stil: StilHazirAyari
    let kare: CGImage?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            StilOnizlemesi(stil: stil, kare: kare)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Text(verbatim: stil.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                Text(verbatim: stil.aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1)
                if stil.varsayilan { Rozet(metin: "Varsayılan", tur: .parlak) }
                if !stil.renkler.isEmpty {
                    HStack(spacing: Tema.Bosluk.s) {
                        ForEach(stil.renkler.keys.sorted(), id: \.self) { anahtar in
                            if let renk = Tema.hexRenk(stil.renkler[anahtar]) {
                                Circle().fill(renk)
                                    .overlay { Circle().strokeBorder(Tema.cizgiBelirgin, lineWidth: Tema.Boy.alanCerceve) }
                                    .frame(width: Tema.Boy.kitaplikPaletRengi, height: Tema.Boy.kitaplikPaletRengi)
                                    .help(Text(verbatim: anahtar))
                            }
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(Tema.Bosluk.m)
        }
        .yukseltiKabi()
        .help(Text(verbatim: stil.hazir ? "Hazır" : ""))
        .accessibilityElement(children: .combine)
    }
}

struct StilOnizlemesi: View {
    let stil: StilHazirAyari
    var kare: CGImage? = nil

    private var agirlik: Font.Weight {
        switch stil.altyazi.agirlik {
        case "Black": .black
        case "ExtraBold": .heavy
        case "SemiBold": .semibold
        case "Bold": .bold
        default: .bold
        }
    }

    var body: some View {
        let zemin = Tema.hexRenk(stil.renkler["panel_zemin"]) ?? Tema.yuzey3
        Rectangle().fill(zemin)
            .aspectRatio(Tema.Boy.afisOrani, contentMode: .fit)
            .overlay {
                GeometryReader { geometri in
                    let boyut = geometri.size
                    if let kare {
                        Image(decorative: kare, scale: 1)
                            .resizable().scaledToFill()
                            .frame(width: boyut.width, height: boyut.height)
                            .blur(radius: Tema.Boy.kitaplikKareBulanikligi, opaque: true)
                        LinearGradient(colors: [.clear, .black.opacity(Tema.Oran.kitaplikKareKarartma)],
                                       startPoint: .center, endPoint: .bottom)
                    }
                    altyazi(en: boyut.width)
                        .shadow(color: Tema.hexRenk(stil.renkler["siyah"]) ?? .clear, radius: Tema.Boy.kitaplikAltyaziGolgesi)
                        .frame(width: boyut.width)
                        .position(x: boyut.width / 2, y: boyut.height * Tema.Oran.kitaplikAltyaziKonumu)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kare))
    }

    private func altyazi(en: CGFloat) -> some View {
        let beyaz = Tema.hexRenk(stil.renkler["beyaz"]) ?? Tema.stilAltyaziBeyaz
        let etkinRenk = stil.altyazi.etkinRenk.flatMap { stil.renkler[$0] }
        let vurgu = Tema.hexRenk(etkinRenk ?? stil.vurgu) ?? beyaz
        let once = Text(verbatim: harfler("bu ses ")).foregroundColor(beyaz)
        let etkin = Text(verbatim: harfler("nereden")).foregroundColor(vurgu)
        let sonra = Text(verbatim: harfler(" geliyor")).foregroundColor(beyaz)
        return Text("\(once)\(etkin)\(sonra)")
            .font(Tema.Yazi.stilAltyazi(boyut: stil.altyazi.boyut, onizlemeEni: en, agirlik: agirlik))
            .multilineTextAlignment(.center)
            .padding(.horizontal, Tema.Bosluk.s)
    }

    private func harfler(_ metin: String) -> String {
        stil.altyazi.buyukHarf == true ? metin.uppercased(with: Locale(identifier: "tr_TR")) : metin
    }
}

private struct MarkaFormu: View {
    let oturum: MarkaOturumu
    let marka: MarkaSeti
    let stiller: [StilHazirAyari]?
    let efektler: [MuzikParcasi]?

    @State private var taslak: MarkaSeti

    init(oturum: MarkaOturumu, marka: MarkaSeti, stiller: [StilHazirAyari]?, efektler: [MuzikParcasi]?) {
        self.oturum = oturum
        self.marka = marka
        self.stiller = stiller
        self.efektler = efektler
        _taslak = State(initialValue: marka)
    }

    private var gecerli: Bool { taslak.vurgu == marka.vurgu || renkGecerli(taslak.vurgu) }
    private var kaydedilecekSfx: MarkaSfx? {
        guard efektler != nil, let sfx = taslak.sfx, sfx != (marka.sfx ?? .varsayilan) else { return nil }
        return sfx
    }
    private var degisti: Bool {
        taslak.stil != marka.stil || taslak.vurgu != marka.vurgu || taslak.acilis != marka.acilis
            || taslak.not != marka.not || kaydedilecekSfx != nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                if let stiller { stilSecimi(stiller) }
                vurguAlani
                acilisSecimi
                notAlani
                if let efektler { sfxBolumu(efektler) }
            }
            .disabled(oturum.kayit.bekliyor)

            if let hata = oturum.hata { HataKutusu(ileti: hata) }

            HStack {
                Spacer()
                Button("Kaydet") { kaydet() }
                    .dugme(.birincil, .orta)
                    .disabled(!degisti || oturum.kayit.bekliyor || !gecerli)
            }
        }
        .padding(Tema.Bosluk.l)
        .yukseltiKabi()
        .onChange(of: marka) { _, yeni in
            taslak = yeni
        }
        .onChange(of: oturum.kayit.bekliyor) { _, bekliyor in
            if !bekliyor, oturum.hata == nil, let yanit = oturum.okuma.deger {
                taslak = yanit
            }
        }
    }

    private func stilSecimi(_ stiller: [StilHazirAyari]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            KitaplikAlanBasligi(metin: "Varsayılan stil")
            Picker("Varsayılan stil", selection: $taslak.stil) {
                if !stiller.contains(where: { $0.kimlik == marka.stil }) {
                    Text(verbatim: marka.stil ?? "Seçilmedi").tag(marka.stil)
                }
                ForEach(stiller, id: \.kimlik) { stil in
                    Text(verbatim: stil.ad).tag(Optional(stil.kimlik))
                }
            }
            .labelsHidden()
        }
    }

    private var vurguAlani: some View {
        let metin = Binding(
            get: { taslak.vurgu ?? "" },
            set: { taslak.vurgu = $0.isEmpty ? nil : $0 }
        )
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            KitaplikAlanBasligi(metin: "Vurgu rengi")
            HStack(spacing: Tema.Bosluk.m) {
                TextField("", text: metin)
                    .alan(yerTutucu: "örn. #FFD400", bos: metin.wrappedValue.isEmpty)
                    .accessibilityLabel(Text(verbatim: "Vurgu rengi"))
                if let renk = Tema.hexRenk(taslak.vurgu) {
                    RoundedRectangle(cornerRadius: Tema.Kose.tus).fill(renk)
                        .overlay {
                            RoundedRectangle(cornerRadius: Tema.Kose.tus)
                                .strokeBorder(Tema.cizgiBelirgin, lineWidth: Tema.Boy.alanCerceve)
                        }
                        .frame(width: Tema.Boy.kitaplikVurguOrnegi, height: Tema.Boy.kitaplikVurguOrnegi)
                        .accessibilityHidden(true)
                }
            }
            if !gecerli || (taslak.vurgu != nil && !renkGecerli(taslak.vurgu)) {
                Text("Renk #RRGGBB biçiminde olmalı").font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin)
            }
        }
    }

    private var acilisSecimi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            KitaplikAlanBasligi(metin: "Açılış kalıbı")
            Picker("Açılış kalıbı", selection: $taslak.acilis) {
                Text("Sunucu seçsin").tag(nil as String?)
                if let acilis = marka.acilis, !ACILIS_KALIPLARI.contains(where: { $0.kimlik == acilis }) {
                    Text(verbatim: acilis).tag(Optional(acilis))
                }
                ForEach(ACILIS_KALIPLARI, id: \.kimlik) { kalip in
                    Text(verbatim: kalip.ad).tag(Optional(kalip.kimlik))
                }
            }
            .labelsHidden()
        }
    }

    private var notAlani: some View {
        let metin = Binding(get: { taslak.not }, set: { taslak.not = String($0.prefix(500)) })
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            KitaplikAlanBasligi(metin: "Not")
            TextEditor(text: metin).scrollContentBackground(.hidden)
                .frame(height: Tema.Boy.kitaplikNotYuk)
                .alan()
                .accessibilityLabel(Text("Not"))
            Text(verbatim: "\(taslak.not.count) / 500")
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.ikincil).monospacedDigit()
                .frame(maxWidth: .infinity, alignment: .trailing)
        }
    }

    private func sfxBolumu(_ efektler: [MuzikParcasi]) -> some View {
        let sfx = Binding<MarkaSfx>(get: { taslak.sfx ?? .varsayilan }, set: { taslak.sfx = $0 })
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            KitaplikAlanBasligi(metin: "Otomatik ses efekti")
            Picker("Otomatik ses efekti", selection: sfx.kimlik) {
                Text("Yok").tag(nil as String?)
                ForEach(efektler, id: \.kimlik) { parca in
                    Text(verbatim: parca.ad).tag(Optional(parca.kimlik))
                }
                if let kimlik = sfx.wrappedValue.kimlik, !efektler.contains(where: { $0.kimlik == kimlik }) {
                    Text(verbatim: kimlik).tag(Optional(kimlik)).disabled(true)
                }
            }
            .labelsHidden()
            HStack(spacing: Tema.Bosluk.s) {
                Slider(value: sfx.db, in: MarkaSfx.dbAraligi, step: 1) { Text("Seviye") }
                Text("\(Int(sfx.wrappedValue.db)) dB").monospacedDigit().fixedSize()
            }
            .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
            Text("Her kesimde (ilk çekim hariç) kısa bir efekt eklenir.")
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
        }
    }

    private func kaydet() {
        let acilis: AlanDegeri<String> = taslak.acilis == marka.acilis
            ? .dokunma : (taslak.acilis.map { .deger($0) } ?? .bos)
        oturum.kaydet(stil: taslak.stil == marka.stil ? nil : taslak.stil,
                      vurgu: taslak.vurgu == marka.vurgu ? nil : taslak.vurgu,
                      acilis: acilis, not: taslak.not == marka.not ? nil : taslak.not, sfx: kaydedilecekSfx)
    }
}

private struct KitaplikAlanBasligi: View {
    let metin: String

    var body: some View {
        Text(verbatim: metin).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
            .accessibilityHidden(true)
    }
}

private struct MuzikSekmesi<Baslik: View>: View {
    let model: StudyoModeli
    let oturum: MuzikKitapligiOturumu
    @ViewBuilder let baslik: Baslik

    @Environment(\.gorselYukle) private var medyaYukle
    @Environment(\.kitaplikOnizlemeBaslangici) private var onizleme
    @Environment(\.accessibilityReduceMotion) private var hareketAzalt
    @State private var calar: MuzikCalar?
    @State private var acikForm: String?
    @State private var silinecek: String?
    @State private var onizlemeFormuKuruldu = false
    @State private var dosyaSeciliyor = false
    @State private var birakmaHedefi = false
    @State private var kopyalananlar: [String] = []
    @State private var kopyaHatalari: [String] = []

    private var bekliyor: Bool { oturum.alma.bekliyor || oturum.silme.bekliyor }
    private var kopyalanabilir: Bool { !model.kilitli && !bekliyor && oturum.okuma.deger != nil }

    var body: some View {
        ScrollViewReader { kaydirici in
            KaydirmaAlani {
                SayfaDuzeni {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                        baslik
                        KitaplikOkuma(okuma: oturum.okuma) { kitaplik in
                            kitaplikIcerigi(kitaplik)
                        }
                    }
                    .padding(.vertical, Tema.Bosluk.xl)
                }
            }
            .onChange(of: acikForm) { _, yeni in
                if let yeni, onizleme == nil { kaydirici.scrollTo(yeni, anchor: .center) }
            }
            .onChange(of: kopyaHatalari) { _, hatalar in
                if !hatalar.isEmpty { kaydirici.scrollTo("muzik-kopya-hatalari", anchor: .top) }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
        .dropDestination(for: URL.self, action: { adresler, _ in
            dosyalariKopyala(adresler.filter(\.isFileURL))
        }, isTargeted: { hedef in
            birakmaHedefi = hedef
        })
        .overlay {
            if (birakmaHedefi && kopyalanabilir) || onizleme?.birakmaKatmani == true {
                birakmaKatmani
            }
        }
        .fileImporter(isPresented: $dosyaSeciliyor, allowedContentTypes: [.audio], allowsMultipleSelection: true) { sonuc in
            switch sonuc {
            case .success(let dosyalar): _ = dosyalariKopyala(dosyalar.filter(\.isFileURL))
            case .failure(let hata): kopyaHatalari = ["Bu dosya eklenemez: \(hata.localizedDescription)"]
            }
        }
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            if medyaYukle, !model.kilitli, !bekliyor { oturum.okuma.yenile() }
        }
        .onChange(of: model.kilitli) { _, kilitli in
            if kilitli, let calar { calar.durdur() }
        }
        .onDisappear {
            if let calar { calar.durdur() }
        }
        .transaction { islem in
            if hareketAzalt {
                islem.animation = nil
                islem.disablesAnimations = true
            }
        }
    }

    private func kitaplikIcerigi(_ kitaplik: MuzikKitapligi) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
            if kitaplik.ogeler.isEmpty {
                bosKitaplik(kitaplik.gelenDizin)
            } else {
                dosyaAraclari(kitaplik.gelenDizin)
            }
            if !kopyaHatalari.isEmpty {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    ForEach(kopyaHatalari.indices, id: \.self) { sira in
                        HataKutusu(ileti: kopyaHatalari[sira])
                    }
                }
                .id("muzik-kopya-hatalari")
            }
            if let hata = oturum.hata { HataKutusu(ileti: hata) }
            if !kitaplik.gelen.isEmpty { gelenDosyalar(kitaplik.gelen) }
            parcalar("Parçalar", liste: kitaplik.ogeler.filter { $0.tur != "sfx" })
            parcalar("Ses efektleri", liste: kitaplik.ogeler.filter { $0.tur == "sfx" }, sfx: true)
        }
        .onChange(of: kitaplik.gelen.map(\.dosya), initial: true) { _, dosyalar in
            if let acikForm, !dosyalar.contains(acikForm) { self.acikForm = nil }
            if onizleme?.gelenFormuAc == true, !onizlemeFormuKuruldu, let ilk = dosyalar.first {
                acikForm = ilk
                onizlemeFormuKuruldu = true
            }
            siradakiFormuAc(dosyalar)
        }
        .onChange(of: kitaplik.ogeler.map(\.kimlik), initial: true) { _, kimlikler in
            if let silinecek, !kimlikler.contains(silinecek) { self.silinecek = nil }
            if let calar, let calan = calar.calan, !kimlikler.contains(calan) { calar.durdur() }
        }
    }

    private func bosKitaplik(_ dizin: String) -> some View {
        VStack(spacing: Tema.Bosluk.m) {
            Image(systemName: "waveform")
                .font(Tema.Yazi.turSimgesi).foregroundStyle(Tema.ortaGumus).accessibilityHidden(true)
            Text("Müzik dosyasını buraya sürükle")
                .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
            HStack(spacing: Tema.Bosluk.s) {
                Text("ya da").font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                dosyaSecDugmesi
            }
            Text("Lisans bilgisi istenir").font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
        }
        .padding(Tema.Bosluk.xl)
        .frame(maxWidth: .infinity)
        .containerRelativeFrame(.vertical) { boy, _ in
            max(Tema.Boy.muzikBirakmaBoy, boy * Tema.Oran.muzikBosAlanYuksekligi)
        }
        .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
        .overlay {
            RoundedRectangle(cornerRadius: Tema.Kose.kart)
                .strokeBorder(Tema.cizgiBelirgin, style: birakmaCizgisi)
                .allowsHitTesting(false)
        }
        .overlay(alignment: .bottomTrailing) {
            finderDugmesi(dizin).padding(Tema.Bosluk.m)
        }
    }

    private var birakmaCizgisi: StrokeStyle {
        StrokeStyle(lineWidth: Tema.Boy.alanCerceve, dash: Tema.Boy.guvenliAlanKesik)
    }

    private var birakmaKatmani: some View {
        ZStack {
            RoundedRectangle(cornerRadius: Tema.Kose.kart)
                .fill(Tema.tuval.opacity(Tema.Oran.muzikBirakmaKarartma))
                .overlay {
                    RoundedRectangle(cornerRadius: Tema.Kose.kart)
                        .strokeBorder(Tema.parlak, style: birakmaCizgisi)
                }
            Text("Bırak: kitaplığa ekle")
                .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                .padding(Tema.Bosluk.l)
                .background(Tema.yuzey3, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
        }
        .padding(Tema.Bosluk.s)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }

    private func dosyaAraclari(_ dizin: String) -> some View {
        HStack(spacing: Tema.Bosluk.m) {
            dosyaSecDugmesi
            Spacer()
            finderDugmesi(dizin)
        }
    }

    private var dosyaSecDugmesi: some View {
        Button("Dosya seç…") { dosyaSeciliyor = true }
            .dugme(.ikincil, .orta).disabled(!kopyalanabilir)
    }

    private func finderDugmesi(_ dizin: String) -> some View {
        Button("Klasörü Finder'da göster") {
            NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: dizin, isDirectory: true)])
        }
        .dugme(.sessiz, .kucuk)
        .disabled(dizin.isEmpty || (medyaYukle && !FileManager.default.fileExists(atPath: dizin)))
    }

    private func dosyalariKopyala(_ dosyalar: [URL]) -> Bool {
        guard kopyalanabilir, let dizin = oturum.okuma.deger?.gelenDizin, !dosyalar.isEmpty else { return false }
        var eklenenler: [String] = []
        var hatalar: [String] = []
        for dosya in dosyalar {
            do {
                eklenenler.append(try gelenMuzikDosyasiniKopyala(dosya, dizin: dizin))
            } catch {
                hatalar.append("Bu dosya eklenemez: \(dosya.lastPathComponent). \(error.localizedDescription)")
            }
        }
        kopyaHatalari = hatalar
        if !eklenenler.isEmpty {
            kopyalananlar.append(contentsOf: eklenenler)
            oturum.okuma.yenile()
        }
        return !eklenenler.isEmpty
    }

    private func siradakiFormuAc(_ dosyalar: [String]) {
        guard acikForm == nil, let sira = kopyalananlar.firstIndex(where: dosyalar.contains) else { return }
        acikForm = kopyalananlar.remove(at: sira)
    }

    private func gelenDosyalar(_ dosyalar: [GelenDosya]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text("Gelen dosyalar").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            ForEach(dosyalar, id: \.dosya) { dosya in
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    HStack(spacing: Tema.Bosluk.m) {
                        Text(verbatim: dosya.dosya).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                        Text(verbatim: boyutBicimi(dosya.boyut)).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                        Spacer()
                        if acikForm != dosya.dosya {
                            Button("Kitaplığa al") {
                                kopyalananlar.removeAll { $0 == dosya.dosya }
                                acikForm = dosya.dosya
                            }
                            .dugme(.ikincil, .kucuk).disabled(bekliyor || model.kilitli)
                        }
                    }
                    if acikForm == dosya.dosya {
                        MuzikAlFormu(dosya: dosya.dosya, oturum: oturum, kilitli: model.kilitli) {
                            acikForm = nil
                            siradakiFormuAc(dosyalar.map(\.dosya))
                        }
                    }
                }
                .padding(Tema.Bosluk.m)
                .yukseltiKabi()
                .id(dosya.dosya)
            }
        }
    }

    @ViewBuilder private func parcalar(_ baslik: String, liste: [MuzikParcasi], sfx: Bool = false) -> some View {
        if !liste.isEmpty {
            LazyVStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Text(verbatim: baslik)
                    .font(sfx ? Tema.Yazi.govdeKalin : Tema.Yazi.baslik2)
                    .foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                ForEach(liste, id: \.kimlik) { parca in
                    MuzikParcaSatiri(model: model, parca: parca, calar: calar,
                                    bekliyor: bekliyor, silOnayi: silinecek == parca.kimlik,
                                    calmayaBas: { calmayiDegistir(parca) },
                                    silmeyiSor: { silinecek = parca.kimlik },
                                    silmeyiKapat: { silinecek = nil },
                                    sil: { oturum.sil(kimlik: parca.kimlik) })
                }
            }
        }
    }

    private func calmayiDegistir(_ parca: MuzikParcasi) {
        guard medyaYukle, !model.kilitli else { return }
        let calar = self.calar ?? MuzikCalar(model: model)
        self.calar = calar
        calar.degistir(parca)
    }
}

private struct MuzikAlFormu: View {
    let dosya: String
    let oturum: MuzikKitapligiOturumu
    let kilitli: Bool
    let vazgec: () -> Void

    @State private var ad: String
    @State private var sanatci = ""
    @State private var lisansTur = ""
    @State private var lisansKaynak = ""
    @State private var lisansNot = ""

    init(dosya: String, oturum: MuzikKitapligiOturumu, kilitli: Bool, vazgec: @escaping () -> Void) {
        self.dosya = dosya
        self.oturum = oturum
        self.kilitli = kilitli
        self.vazgec = vazgec
        _ad = State(initialValue: (dosya as NSString).deletingPathExtension)
    }

    var body: some View {
        let bekliyor = oturum.alma.bekliyor || oturum.silme.bekliyor
        let gecerli = muzikAlGecerli(dosya: dosya, ad: ad, lisansTur: lisansTur, lisansKaynak: lisansKaynak)
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                HStack(spacing: Tema.Bosluk.m) {
                    alan("Ad", metin: $ad)
                    alan("Sanatçı", metin: $sanatci)
                }
                HStack(spacing: Tema.Bosluk.m) {
                    alan("Lisans türü", metin: $lisansTur, ornek: "örn. CC BY 4.0", zorunlu: true)
                    alan("Lisans kaynağı", metin: $lisansKaynak, ornek: "örn. https://… ya da açıklama", zorunlu: true)
                }
                alan("Not", metin: $lisansNot)
            }
            .disabled(bekliyor || kilitli)
            HStack(spacing: Tema.Bosluk.s) {
                Spacer()
                Button("Vazgeç", action: vazgec).dugme(.sessiz, .orta).disabled(bekliyor)
                Button("Kitaplığa ekle") {
                    oturum.al(dosya: dosya, ad: ad, sanatci: sanatci, lisansTur: lisansTur,
                              lisansKaynak: lisansKaynak, lisansNot: lisansNot)
                }
                .dugme(.birincil, .orta)
                .disabled(!gecerli || bekliyor || kilitli)
            }
        }
    }

    private func alan(_ baslik: String, metin: Binding<String>, ornek: String? = nil, zorunlu: Bool = false) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            KitaplikAlanBasligi(metin: baslik)
            TextField("", text: metin)
                .alan(yerTutucu: ornek ?? "", bos: metin.wrappedValue.isEmpty)
                .accessibilityLabel(Text(verbatim: baslik))
            if zorunlu, metin.wrappedValue.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Text(verbatim: "\(baslik) gerekli.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
            }
        }
    }
}
