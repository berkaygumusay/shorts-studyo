import AppKit
import AVFoundation
import Combine
import SwiftUI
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
        let sekmeler = KitaplikSekmesi.allCases.filter { model.yetenek($0.yetenek) }
        let istenen = secim ?? onizleme?.sekme
        let secili = sekmeler.first { $0 == istenen } ?? sekmeler.first

        KaydirmaAlani {
            SayfaDuzeni {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                    Text("Kitaplık").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                        .accessibilityAddTraits(.isHeader)
                    if let secili {
                        Segment(secenekler: sekmeler.map { (deger: $0, baslik: $0.baslik) },
                                secim: Binding(get: { secili }, set: { secim = $0 }), etiket: "Kitaplık sekmeleri")
                        icerik(secili)
                    } else {
                        BosDurum(simge: "books.vertical", baslik: "Kitaplık kullanılamıyor",
                                 aciklama: "Sunucu bu özellikleri henüz sunmuyor.")
                    }
                }
                .padding(.vertical, Tema.Bosluk.xl)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Tema.tuval)
        .onChange(of: secili, initial: true) { _, yeni in
            secim = yeni
        }
    }

    @ViewBuilder private func icerik(_ sekme: KitaplikSekmesi) -> some View {
        switch sekme {
        case .stiller:
            KitaplikOkuma(okuma: stiller) { liste in
                if liste.ogeler.isEmpty {
                    BosDurum(simge: "books.vertical", baslik: "Kitaplıkta stil yok")
                } else {
                    LazyVGrid(
                        columns: [GridItem(.adaptive(minimum: Tema.Boy.kitaplikStilEn), spacing: Tema.Boy.oluk, alignment: .top)],
                        alignment: .leading, spacing: Tema.Bosluk.xl
                    ) {
                        ForEach(liste.ogeler, id: \.kimlik) { StilKarti(stil: $0) }
                    }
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
            MuzikSekmesi(model: model, oturum: muzik)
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

private struct StilKarti: View {
    let stil: StilHazirAyari

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            StilOnizlemesi(stil: stil)
                .frame(maxWidth: .infinity)
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Text(verbatim: stil.ad).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                Text(verbatim: stil.aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ikincil)
                    .fixedSize(horizontal: false, vertical: true)
                if stil.varsayilan || stil.hazir {
                    HStack(spacing: Tema.Bosluk.s) {
                        if stil.varsayilan { Rozet(metin: "Varsayılan", tur: .parlak) }
                        if stil.hazir { Rozet(metin: "Hazır", tur: .notr) }
                    }
                }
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
        .padding(.top, Tema.Bosluk.m)
        .yukseltiKabi()
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "\(stil.ad). \(stil.aciklama)"))
    }
}

struct StilOnizlemesi: View {
    let stil: StilHazirAyari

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
        RoundedRectangle(cornerRadius: Tema.Kose.kare).fill(zemin)
            .aspectRatio(Tema.Boy.afisOrani, contentMode: .fit)
            .frame(width: Tema.Boy.kitaplikStilEn)
            .overlay {
                if let golge = Tema.hexRenk(stil.renkler["siyah"]) {
                    altyazi.shadow(color: golge, radius: Tema.Boy.kitaplikAltyaziGolgesi)
                } else {
                    altyazi
                }
            }
    }

    private var altyazi: some View {
        let beyaz = Tema.hexRenk(stil.renkler["beyaz"]) ?? Tema.stilAltyaziBeyaz
        let etkinRenk = stil.altyazi.etkinRenk.flatMap { stil.renkler[$0] }
        let vurgu = Tema.hexRenk(etkinRenk ?? stil.vurgu) ?? beyaz
        let once = Text(verbatim: harfler("bu ses ")).foregroundColor(beyaz)
        let etkin = Text(verbatim: harfler("nereden")).foregroundColor(vurgu)
        let sonra = Text(verbatim: harfler(" geliyor")).foregroundColor(beyaz)
        return Text("\(once)\(etkin)\(sonra)")
            .font(Tema.Yazi.stilAltyazi(boyut: stil.altyazi.boyut, onizlemeEni: Tema.Boy.kitaplikStilEn, agirlik: agirlik))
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

private struct MuzikSekmesi: View {
    let model: StudyoModeli
    let oturum: MuzikKitapligiOturumu

    @Environment(\.gorselYukle) private var medyaYukle
    @Environment(\.kitaplikOnizlemeBaslangici) private var onizleme
    @State private var calar: MuzikCalar?
    @State private var acikForm: String?
    @State private var silinecek: String?
    @State private var onizlemeFormuKuruldu = false

    private var bekliyor: Bool { oturum.alma.bekliyor || oturum.silme.bekliyor }

    var body: some View {
        KitaplikOkuma(okuma: oturum.okuma) { kitaplik in
            VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                klasorKarti(kitaplik.gelenDizin)
                if !kitaplik.gelen.isEmpty { gelenDosyalar(kitaplik.gelen) }
                if let hata = oturum.hata { HataKutusu(ileti: hata) }
                parcalar(kitaplik.ogeler)
            }
            .onChange(of: kitaplik.gelen.map(\.dosya), initial: true) { _, dosyalar in
                if let acikForm, !dosyalar.contains(acikForm) { self.acikForm = nil }
                if onizleme?.gelenFormuAc == true, !onizlemeFormuKuruldu, let ilk = dosyalar.first {
                    acikForm = ilk
                    onizlemeFormuKuruldu = true
                }
            }
            .onChange(of: kitaplik.ogeler.map(\.kimlik)) { _, kimlikler in
                if let silinecek, !kimlikler.contains(silinecek) { self.silinecek = nil }
                if let calar, let calan = calar.calan, !kimlikler.contains(calan) { calar.durdur() }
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
    }

    private func klasorKarti(_ dizin: String) -> some View {
        var klasor = ObjCBool(false)
        let varMi = !dizin.isEmpty && FileManager.default.fileExists(atPath: dizin, isDirectory: &klasor) && klasor.boolValue

        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text("Müzik dosyalarını bu klasöre koy; sonra aşağıdan kitaplığa al.")
                .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
            Text(verbatim: dizin).font(Tema.Yazi.kucuk.monospaced()).foregroundStyle(Tema.ikincil)
                .textSelection(.enabled)
            if varMi {
                Button("Klasörü Finder'da göster") {
                    NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: dizin)])
                }
                .dugme(.ikincil, .kucuk)
            } else {
                Text("Klasör henüz oluşturulmamış").font(Tema.Yazi.kucuk).foregroundStyle(Tema.ikincil)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Tema.Bosluk.m)
        .yukseltiKabi()
    }

    private func gelenDosyalar(_ dosyalar: [GelenDosya]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text("Gelen dosyalar").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            ForEach(dosyalar, id: \.dosya) { dosya in
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    HStack(spacing: Tema.Bosluk.m) {
                        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                            Text(verbatim: dosya.dosya).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                            Text(verbatim: boyutBicimi(dosya.boyut)).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ikincil)
                        }
                        Spacer()
                        if acikForm != dosya.dosya {
                            Button("Kitaplığa al") { acikForm = dosya.dosya }
                                .dugme(.ikincil, .kucuk).disabled(bekliyor)
                        }
                    }
                    if acikForm == dosya.dosya {
                        MuzikAlFormu(dosya: dosya.dosya, oturum: oturum) { acikForm = nil }
                    }
                }
                .padding(Tema.Bosluk.m)
                .yukseltiKabi()
            }
        }
    }

    @ViewBuilder private func parcalar(_ liste: [MuzikParcasi]) -> some View {
        if liste.isEmpty {
            BosDurum(simge: "music.note.list", baslik: "Kitaplıkta müzik yok",
                     aciklama: "Lisanslı müzik dosyalarını gelen klasörüne koy ve kitaplığa al.")
        } else {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Text("Parçalar").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
                ForEach(liste, id: \.kimlik) { parca in
                    parcaKarti(parca)
                }
            }
        }
    }

    private func parcaKarti(_ parca: MuzikParcasi) -> some View {
        let caliyor = calar?.calan == parca.kimlik
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                Button { calmayiDegistir(parca) } label: {
                    Image(systemName: caliyor ? "pause.fill" : "play.fill")
                }
                .dugme(.simge, .orta)
                .accessibilityLabel(Text(verbatim: caliyor ? "Durdur" : "Dinle: \(parca.ad)"))

                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: parca.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                    Text(verbatim: parca.sanatci).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ikincil)
                    parcaBilgileri(parca)
                    if parca.kullanim > 0 {
                        Text(verbatim: "\(parca.kullanim) işte kullanılıyor")
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.ikincil)
                    }
                }
                Spacer(minLength: Tema.Bosluk.s)
                if silinecek != parca.kimlik { silDugmesi(parca) }
            }
            if silinecek == parca.kimlik {
                HStack(spacing: Tema.Bosluk.s) {
                    Text("Bu parça kitaplıktan ve diskten silinir.")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                    Spacer()
                    Button("Vazgeç") { silinecek = nil }
                        .dugme(.sessiz, .kucuk).disabled(bekliyor)
                    Button("Sil") { oturum.sil(kimlik: parca.kimlik) }
                        .dugme(.tehlike, .kucuk).disabled(bekliyor || parca.kullanim > 0)
                }
            }
        }
        .padding(Tema.Bosluk.m)
        .yukseltiKabi()
    }

    private func parcaBilgileri(_ parca: MuzikParcasi) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Tema.Bosluk.s) {
                parcaRozetleri(parca)
                lisansKaynagi(parca.lisans.kaynak)
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                HStack(spacing: Tema.Bosluk.s) { parcaRozetleri(parca) }
                lisansKaynagi(parca.lisans.kaynak)
            }
        }
        .font(Tema.Yazi.kucuk).foregroundStyle(Tema.ikincil)
    }

    @ViewBuilder private func parcaRozetleri(_ parca: MuzikParcasi) -> some View {
        if parca.tur == "sfx" { Rozet(metin: "Ses efekti", tur: .notr) }
        if let sure = parca.sureSn, let saniye = Int(exactly: sure.rounded(.down)), saniye >= 0 {
            Text(verbatim: "\(saniye / 60):\(String(format: "%02d", saniye % 60))").monospacedDigit()
        }
        if let bpm = parca.bpm, let tamsayi = Int(exactly: bpm.rounded(.towardZero)) {
            Text(verbatim: "\(tamsayi) BPM").monospacedDigit()
        } else if parca.isteSecilebilir {
            Text(verbatim: "BPM: bilinmiyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
        }
        if !parca.lisans.tur.isEmpty { Rozet(metin: parca.lisans.tur) }
    }

    @ViewBuilder private func lisansKaynagi(_ kaynak: String) -> some View {
        if let url = guvenliBaglanti(kaynak) {
            Link(destination: url) { Text(verbatim: kaynak).lineLimit(1).truncationMode(.middle) }
        } else if !kaynak.isEmpty {
            Text(verbatim: kaynak)
        }
    }

    @ViewBuilder private func silDugmesi(_ parca: MuzikParcasi) -> some View {
        let dugme = Button("Sil") { silinecek = parca.kimlik }
            .dugme(.tehlike, .kucuk).disabled(bekliyor || parca.kullanim > 0)
        if parca.kullanim > 0 {
            dugme.help("Kullanılan parça silinemez")
        } else {
            dugme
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
    let vazgec: () -> Void

    @State private var ad: String
    @State private var sanatci = ""
    @State private var lisansTur = ""
    @State private var lisansKaynak = ""
    @State private var lisansNot = ""

    init(dosya: String, oturum: MuzikKitapligiOturumu, vazgec: @escaping () -> Void) {
        self.dosya = dosya
        self.oturum = oturum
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
                    alan("Lisans türü", metin: $lisansTur, ornek: "örn. CC BY 4.0")
                    alan("Lisans kaynağı", metin: $lisansKaynak, ornek: "örn. https://… ya da açıklama")
                }
                alan("Not", metin: $lisansNot)
            }
            .disabled(bekliyor)
            HStack(spacing: Tema.Bosluk.s) {
                Spacer()
                Button("Vazgeç", action: vazgec).dugme(.sessiz, .orta).disabled(bekliyor)
                Button("Al") {
                    oturum.al(dosya: dosya, ad: ad, sanatci: sanatci, lisansTur: lisansTur,
                              lisansKaynak: lisansKaynak, lisansNot: lisansNot)
                }
                .dugme(.birincil, .orta)
                .disabled(!gecerli || bekliyor)
            }
        }
    }

    private func alan(_ baslik: String, metin: Binding<String>, ornek: String? = nil) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            KitaplikAlanBasligi(metin: baslik)
            TextField("", text: metin)
                .alan(yerTutucu: ornek ?? "", bos: metin.wrappedValue.isEmpty)
                .accessibilityLabel(Text(verbatim: baslik))
        }
    }
}

@MainActor @Observable
private final class MuzikCalar {
    private(set) var calan: String?

    private let model: StudyoModeli
    private let oynatici = AVPlayer()
    @ObservationIgnored private var bitisBildirimi: NSObjectProtocol?
    @ObservationIgnored private var durumGozlemi: NSKeyValueObservation?

    init(model: StudyoModeli) {
        self.model = model
        oynatici.allowsExternalPlayback = false
    }

    func degistir(_ parca: MuzikParcasi) {
        let onceki = calan
        durdur()
        guard onceki != parca.kimlik else { return }

        let secenekler: [String: Any]? = model.medyaCerezi().map { [AVURLAssetHTTPCookiesKey: [$0]] }
        let varlik = AVURLAsset(url: model.muzikMedyaURL(parca.kimlik), options: secenekler)
        let oge = AVPlayerItem(asset: varlik)
        bitisBildirimi = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime, object: oge, queue: .main
        ) { [weak self, weak oge] _ in
            Task { @MainActor in
                if let oge { self?.ogeDurdu(oge) }
            }
        }
        durumGozlemi = oge.observe(\.status, options: [.new]) { [weak self] oge, _ in
            if oge.status == .failed {
                Task { @MainActor in self?.ogeDurdu(oge) }
            }
        }
        oynatici.replaceCurrentItem(with: oge)
        calan = parca.kimlik
        oynatici.play()
    }

    private func ogeDurdu(_ oge: AVPlayerItem) {
        if oynatici.currentItem === oge { durdur() }
    }

    func durdur() {
        if let bitisBildirimi { NotificationCenter.default.removeObserver(bitisBildirimi) }
        bitisBildirimi = nil
        durumGozlemi?.invalidate()
        durumGozlemi = nil
        oynatici.pause()
        oynatici.replaceCurrentItem(with: nil)
        calan = nil
    }
}
