import Foundation
import SwiftUI
import StudyoCekirdek

private struct IsKitaplikModeliAnahtari: EnvironmentKey {
    static let defaultValue: StudyoModeli? = nil
}

private struct IsKitaplikOnizlemeMuzigiAnahtari: EnvironmentKey {
    static let defaultValue: String? = nil
}

extension EnvironmentValues {
    var isKitaplikOnizlemeModeli: StudyoModeli? {
        get { self[IsKitaplikModeliAnahtari.self] }
        set { self[IsKitaplikModeliAnahtari.self] = newValue }
    }

    var isKitaplikOnizlemeMuzigi: String? {
        get { self[IsKitaplikOnizlemeMuzigiAnahtari.self] }
        set { self[IsKitaplikOnizlemeMuzigiAnahtari.self] = newValue }
    }
}

private extension IsKitaplikSecimi {
    var bekliyor: Bool { stilKaydi.bekliyor || muzikKaydi.bekliyor }
}

struct IsKitaplikKarti: View {
    private enum SfxTercihi: Hashable {
        case marka, yok, parca(String)

        init(_ secim: IsSfxSecimi?) {
            if let secim {
                self = secim.kimlik.map(Self.parca) ?? .yok
            } else {
                self = .marka
            }
        }

        var isSecimi: IsSfxSecimi? {
            switch self {
            case .marka: nil
            case .yok: IsSfxSecimi(kimlik: nil)
            case .parca(let kimlik): IsSfxSecimi(kimlik: kimlik)
            }
        }
    }

    let model: StudyoModeli
    let yanit: IsYaniti
    let odaklanabilir: Bool

    @Environment(\.isKitaplikOnizlemeMuzigi) private var onizlemeMuzigi
    @State private var secim: IsKitaplikSecimi
    @State private var stiller: YetenekliOkuma<StilListesi>
    @State private var muzikler: YetenekliOkuma<MuzikKitapligi>
    @State private var seciliStil: String?
    @State private var seciliSfx: SfxTercihi
    @State private var seciliMuzik: String?
    @State private var db: Double?
    @State private var ofset: Double?
    @State private var onayBekliyor = false
    @State private var kayitBildirimi: UUID?

    init(isOturumu: IsOturumu, model: StudyoModeli, yanit: IsYaniti, odaklanabilir: Bool = true) {
        self.model = model
        self.yanit = yanit
        self.odaklanabilir = odaklanabilir
        _secim = State(initialValue: isOturumu.kitaplikSecimi())
        _stiller = State(initialValue: model.stilOkuma())
        _muzikler = State(initialValue: model.muzikOkuma())
        _seciliStil = State(initialValue: yanit.stil)
        _seciliSfx = State(initialValue: SfxTercihi(yanit.sfxSecim))
        _seciliMuzik = State(initialValue: yanit.muzik?.kimlik)
    }

    private var stilVar: Bool { model.yetenek("stil_hazir") }
    private var muzikVar: Bool { model.yetenek("muzik_kitapligi") }
    private var sfxVar: Bool { model.yetenek("sfx_otomatik") }
    private var stilAcik: Bool { stilDegistirilebilir(yanit.kayit) }
    private var muzikAcik: Bool { muzikDegistirilebilir(yanit.kayit) }
    private var stilSecenekleri: [StilHazirAyari] { stiller.deger?.ogeler ?? [] }
    private var muzikSecenekleri: [MuzikParcasi] { muzikler.deger?.ogeler.filter(\.isteSecilebilir) ?? [] }
    private var sfxSecenekleri: [MuzikParcasi] { muzikler.deger?.ogeler.filter { $0.tur == "sfx" } ?? [] }
    private var seciliStilAyari: StilHazirAyari? { stilSecenekleri.first { $0.kimlik == seciliStil } }
    private var seciliParca: MuzikParcasi? { muzikSecenekleri.first { $0.kimlik == seciliMuzik } }

    private var stilDegisti: Bool {
        stilVar && stilAcik && seciliStil != yanit.stil && (seciliStil == nil || seciliStilAyari != nil)
    }

    private var sfxDegisti: Bool {
        guard sfxVar, stilAcik, seciliSfx != SfxTercihi(yanit.sfxSecim) else { return false }
        switch seciliSfx {
        case .marka: return false
        case .yok: return true
        case .parca(let kimlik): return sfxSecenekleri.contains { $0.kimlik == kimlik }
        }
    }

    private var muzikDegisti: Bool {
        muzikVar && muzikAcik && (seciliMuzik == nil || seciliParca != nil)
            && (seciliMuzik != yanit.muzik?.kimlik || db != nil || ofset != nil)
    }

    var body: some View {
        if stilVar || muzikVar || sfxVar {
            kart
                .onAppear {
                    stiller.baslat()
                    muzikler.baslat()
                    seciliStil = yanit.stil
                    seciliSfx = SfxTercihi(yanit.sfxSecim)
                    seciliMuzik = yanit.muzik?.kimlik
                    db = nil
                    ofset = nil
                    onayBekliyor = false
                    if let onizlemeMuzigi, muzikAcik, yanit.kayit.adimlar[.muzik] == .bitti {
                        seciliMuzik = onizlemeMuzigi
                        onayBekliyor = true
                    }
                }
                .onDisappear {
                    stiller.durdur()
                    muzikler.durdur()
                }
                .onChange(of: stilVar) { _, varMi in
                    if varMi { stiller.baslat() } else { stiller.durdur() }
                }
                .onChange(of: muzikVar) { _, varMi in
                    if varMi {
                        muzikler.baslat()
                    } else {
                        muzikler.durdur()
                        onayBekliyor = false
                    }
                }
                .onChange(of: yanit) { onceki, yeni in
                    // Diğer satırın kaydı yenilenirken henüz uygulanmamış seçimi koru.
                    if onceki.stil != yeni.stil || !stilAcik { seciliStil = yeni.stil }
                    if onceki.sfxSecim != yeni.sfxSecim || !stilAcik { seciliSfx = SfxTercihi(yeni.sfxSecim) }
                    if onceki.muzik?.kimlik != yeni.muzik?.kimlik || !muzikAcik {
                        seciliMuzik = yeni.muzik?.kimlik
                        db = nil
                        ofset = nil
                        onayBekliyor = false
                    }
                }
                .onChange(of: secim.muzikKaydi.bekliyor) { onceki, yeni in
                    if onceki && !yeni && secim.muzikKaydi.hata == nil {
                        db = nil
                        ofset = nil
                        kayitBildirimi = UUID()
                    }
                }
                .onChange(of: secim.stilKaydi.bekliyor) { onceki, yeni in
                    if onceki && !yeni && secim.stilKaydi.hata == nil { kayitBildirimi = UUID() }
                }
                .task(id: kayitBildirimi) {
                    guard kayitBildirimi != nil else { return }
                    try? await Task.sleep(for: .seconds(3))
                    if !Task.isCancelled { kayitBildirimi = nil }
                }
        }
    }

    private var kart: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text("Görünüm ve müzik").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                .accessibilityAddTraits(.isHeader)
            if stilVar { stilSatiri }
            if sfxVar { sfxSatiri }
            if muzikVar { muzikSatiri }
            Button("Uygula") {
                kayitBildirimi = nil
                if stilDegisti || sfxDegisti {
                    secim.stilSec(stilDegisti ? seciliStil : yanit.stil, sfx: sfxDegisti ? seciliSfx.isSecimi : nil)
                }
                if muzikDegisti {
                    if yanit.kayit.adimlar[.muzik] == .bitti {
                        onayBekliyor = true
                    } else {
                        secim.muzikSec(seciliMuzik, db: db, ofset: ofset)
                    }
                }
            }
            .dugme(.ikincil, .orta)
            .disabled(secim.bekliyor || onayBekliyor || !(stilDegisti || sfxDegisti || muzikDegisti))
            .focusable(odaklanabilir)
            if let hata = secim.hata { HataKutusu(ileti: hata) }
            if kayitBildirimi != nil {
                bilgi("Seçim kaydedildi; sonraki adımlarda kullanılacak.")
            }
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .leading)
        .yukseltiKabi()
    }

    private var stilSatiri: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.s) {
                Picker("Altyazı stili", selection: $seciliStil) {
                    Text("Varsayılan (marka)").tag(nil as String?)
                    ForEach(stilSecenekleri, id: \.kimlik) { stil in
                        Text(verbatim: stil.ad).tag(Optional(stil.kimlik))
                    }
                    if let seciliStil, seciliStilAyari == nil {
                        Text(verbatim: seciliStil).tag(Optional(seciliStil)).disabled(true)
                    }
                }
                .disabled(!stilAcik || secim.bekliyor || onayBekliyor)
                .focusable(odaklanabilir)
                if let stil = seciliStilAyari {
                    let en = Tema.Boy.kitaplikStilEn
                    StilOnizlemesi(stil: stil)
                        .frame(width: en, height: en / Tema.Boy.afisOrani)
                        .scaleEffect(36 / en)
                        .frame(width: 36, height: 64)
                        .accessibilityHidden(true)
                }
            }
            if !stilAcik { bilgi("Kurgu tamamlandı; stil artık değiştirilemez.") }
        }
        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
    }

    private var sfxSatiri: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Picker("Ses efekti", selection: $seciliSfx) {
                Text("Marka ayarı").tag(SfxTercihi.marka).disabled(yanit.sfxSecim != nil)
                Text("Yok").tag(SfxTercihi.yok)
                ForEach(sfxSecenekleri, id: \.kimlik) { parca in
                    Text(verbatim: parca.ad).tag(SfxTercihi.parca(parca.kimlik))
                }
                if case .parca(let kimlik) = seciliSfx, !sfxSecenekleri.contains(where: { $0.kimlik == kimlik }) {
                    Text(verbatim: kimlik).tag(SfxTercihi.parca(kimlik)).disabled(true)
                }
            }
            .disabled(!stilAcik || secim.bekliyor || onayBekliyor)
            .focusable(odaklanabilir)
            if stilAcik, yanit.sfxSecim != nil {
                bilgi("Bu sunucu sürümünde kaydedilmiş iş seçimi marka ayarına döndürülemiyor.")
            }
        }
        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
    }

    private var muzikSatiri: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Picker("Müzik", selection: $seciliMuzik) {
                    Text("Geçici müzik").tag(nil as String?)
                    ForEach(muzikSecenekleri, id: \.kimlik) { parca in
                        Text(verbatim: "\(parca.ad), \(parca.sanatci)").tag(Optional(parca.kimlik))
                    }
                    if let seciliMuzik, seciliParca == nil {
                        if let ad = yanit.muzik?.ad {
                            Text(verbatim: ad).tag(Optional(seciliMuzik)).disabled(true)
                        } else {
                            Text(verbatim: "bilinmiyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                                .tag(Optional(seciliMuzik)).disabled(true)
                        }
                    }
                }
                .onChange(of: seciliMuzik) { _, _ in
                    db = nil
                    ofset = nil
                }
                .focusable(odaklanabilir)
                DisclosureGroup("Seviye ve başlangıç") { muzikAyarlari }
                    .disclosureGroupStyle(TemaAcilirStili(odaklanabilir: odaklanabilir))
            }
            .disabled(!muzikAcik || secim.bekliyor || onayBekliyor)
            if !muzikAcik {
                bilgi("Render başladı; müzik artık değiştirilemez.")
            } else if onayBekliyor {
                muzikOnayi
            }
        }
        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
    }

    private var ofsetAraligi: ClosedRange<Double> {
        let alt = MUZIK_OFSET_ARALIGI.lowerBound
        let ust = MUZIK_OFSET_ARALIGI.upperBound
        return alt ... max(alt, min(ust, seciliParca?.sureSn ?? ust))
    }

    private var dbBinding: Binding<Double> {
        let orta = (MUZIK_DB_ARALIGI.lowerBound + MUZIK_DB_ARALIGI.upperBound) / 2
        return Binding(get: { db ?? orta }, set: { db = $0 })
    }

    private var ofsetBinding: Binding<Double> {
        Binding(get: { min(ofset ?? ofsetAraligi.lowerBound, ofsetAraligi.upperBound) }, set: { ofset = $0 })
    }

    private var muzikAyarlari: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.s) {
                Slider(value: dbBinding, in: MUZIK_DB_ARALIGI, step: 1, label: { Text("Seviye") })
                    .focusable(odaklanabilir)
                bilgi(db.map { "\(Int($0)) dB" } ?? "varsayılan").fixedSize()
            }
            HStack(spacing: Tema.Bosluk.s) {
                if ofsetAraligi.lowerBound < ofsetAraligi.upperBound {
                    Slider(value: ofsetBinding, in: ofsetAraligi, step: 1, label: { Text("Başlangıç") })
                        .focusable(odaklanabilir)
                } else {
                    Text("Başlangıç")
                }
                bilgi(ofset.map { "\(Int($0)) sn" } ?? "varsayılan").fixedSize()
            }
        }
    }

    private var muzikOnayi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            bilgi("Müzik adımı yeniden çalışacak. Render henüz başlamadı; video etkilenmez.")
            HStack(spacing: Tema.Bosluk.s) {
                Button("Müziği değiştir") {
                    onayBekliyor = false
                    kayitBildirimi = nil
                    secim.muzikSec(seciliMuzik, db: db, ofset: ofset)
                }
                .dugme(.ikincil, .kucuk)
                .disabled(secim.bekliyor || !muzikDegisti)
                .focusable(odaklanabilir)
                Button("Vazgeç") {
                    onayBekliyor = false
                }
                .dugme(.sessiz, .kucuk)
                .focusable(odaklanabilir)
            }
        }
    }

    private func bilgi(_ metin: String) -> some View {
        Text(verbatim: metin).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            .fixedSize(horizontal: false, vertical: true)
    }
}
