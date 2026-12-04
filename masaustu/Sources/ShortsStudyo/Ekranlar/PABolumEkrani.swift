import AVFoundation
import SwiftUI
import StudyoCekirdek

struct PABolumEkrani: View {
    @State private var oturum: PABolumOturumu
    @State private var gorunen: PAAsamasi?
    @State private var dosyaSeciliyor = false
    @State private var dosyaHatasi: String?
    @State private var duzeltmeAcik = false
    @State private var duzeltme = ""
    @State private var gunlukAcik = false

    let model: StudyoModeli?
    let depo: URL?
    let onizleme: Bool
    let onizlemeSorunluCumleleri: Set<String>
    let geri: () -> Void

    init(oturum: PABolumOturumu, model: StudyoModeli? = nil, depo: URL? = nil, onizleme: Bool = false,
         onizlemeSorunluCumleleri: Set<String> = [],
         geri: @escaping () -> Void) {
        _oturum = State(initialValue: oturum)
        self.model = model
        self.depo = depo
        self.onizleme = onizleme
        self.onizlemeSorunluCumleleri = onizlemeSorunluCumleleri
        self.geri = geri
    }

    private var onayAcik: Bool {
        oturum.stilOnayi != nil || oturum.metinOnayi != nil || oturum.sesTekrarOnayi != nil
    }

    var body: some View {
        ZStack {
            AnimasyonSayfa {
                Button(action: geri) {
                    Label { Text(verbatim: "Bölümler") } icon: { Image(systemName: "chevron.left") }
                }.dugme(.sessiz, .kucuk)
                if let hata = dosyaHatasi ?? oturum.hata { HataKutusu(ileti: hata) }
                if let bolum = oturum.bolum {
                    AnimasyonBaslik(ad: bolum.baslik, aciklama: "\(bolum.altBaslik) · \(PAKunyesi.numara(bolum.kunye.yayinNo))")
                    if bolum.eski {
                        PAEskiRozeti()
                        sarkiPaneli(bolum)
                        paket(bolum)
                    } else {
                        let asama = gorunen ?? (oturum.sorunluCumleler.isEmpty ? PAAsamasi(rawValue: bolum.asama) : .metin)
                        asamaSeridi(bolum, gorunen: asama)
                        durumSatiri(bolum)
                        if let uyari = bolum.gorunenPaket?.eskiUyarisi { HataKutusu(ileti: uyari) }
                        icerik(bolum, asama: asama)
                        surdurme(bolum)
                        if asama != .sahne { gunluk }
                    }
                } else if oturum.hata == nil || oturum.okuyor {
                    IlerlemeCizgisi(deger: nil, etiket: "Bölüm okunuyor")
                }
                if oturum.bolum?.eski != true && (oturum.hata != nil || (!onizleme && oturum.bolum != nil && !oturum.bagli)) {
                    Button { Task { await oturum.yenile() } } label: { Text(verbatim: "Bölümü yeniden oku") }
                        .dugme(.ikincil, .kucuk).disabled(oturum.okuyor || oturum.bekliyor)
                }
                if oturum.bekliyor { IlerlemeCizgisi(deger: nil, etiket: "Bölüm güncelleniyor") }
            }
            .disabled(onayAcik).accessibilityHidden(onayAcik)
            PABolumOnaylari(oturum: oturum)
        }
        .hareket(Tema.Hareket.kesifGecisi, deger: onayAcik, azaltincaDurgun: true)
        .fileImporter(isPresented: $dosyaSeciliyor, allowedContentTypes: PAAnaEkrani.sesTurleri) { sonuc in
            switch sonuc {
            case .success(let url):
                dosyaHatasi = nil
                Task { await oturum.sarkiEkle(url) }
            case .failure:
                dosyaHatasi = "Şarkı dosyası seçilemedi."
            }
        }
        .task { await oturum.baslat() }
        .onDisappear { oturum.durdur() }
        .onChange(of: model?.paBolumleri.first { $0.bolum == oturum.kimlik }) {
            Task { await oturum.listeDegisti() }
        }
        .onChange(of: oturum.bolum?.asama) { gorunen = nil }
        .onChange(of: oturum.sorunluCumleler) { if !oturum.sorunluCumleler.isEmpty { gorunen = .metin } }
        .onChange(of: oturum.bolum?.metin) { duzeltmeAcik = false; duzeltme = "" }
        .onChange(of: oturum.kilitli) { if oturum.kilitli { oturum.onaylariKapat() } }
    }

    private func asamaSeridi(_ bolum: PABolumu, gorunen: PAAsamasi?) -> some View {
        let adimlar = bolum.seritAdimlari
        let asamalar = adimlar.map { $0.asama }
        let isaretler = adimlar.map { adim in
            let asama = adim.asama
            let etkin = asama.rawValue == bolum.asama
            let durum: AsamaSeridi.Durum
            if adim.durum == "hata" || (etkin && bolum.durum == "hata") { durum = .hata }
            else if etkin && bolum.durum != "bitti" { durum = .etkin }
            else if adim.durum == "bitti" || (asama == .paket && bolum.paketHazir) { durum = .tamam }
            else if adim.durum == "calisiyor" { durum = .etkin }
            else { durum = .bekliyor }
            return AsamaSeridi.Asama(ad: asama.ad, simge: asama.simge, durum: durum)
        }
        let secili = asamalar.firstIndex { $0 == gorunen }
        let satirAraliklari = AsamaSeridi.satirAraliklari(adimSayisi: asamalar.count)
        func satir(_ siraAraligi: Range<Int>? = nil) -> some View {
            AsamaSeridi(asamalar: isaretler, etiket: nil, aralik: Tema.Bosluk.s,
                       adlarBelirgin: true, secili: secili, sec: { self.gorunen = asamalar[$0] },
                       siraAraligi: siraAraligi)
                .fixedSize(horizontal: true, vertical: false)
                .padding(Tema.Bosluk.xs)
        }
        func seciliyiGoster(_ vekil: ScrollViewProxy) {
            if let secili { vekil.scrollTo(secili, anchor: .center) }
        }

        return ViewThatFits(in: .horizontal) {
            satir()
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                ForEach(satirAraliklari, id: \.lowerBound) { satir($0) }
            }
            ScrollViewReader { vekil in
                ScrollView(.horizontal) {
                    satir().padding(.trailing, Tema.Bosluk.m)
                }
                .scrollIndicators(.visible)
                .onAppear { seciliyiGoster(vekil) }
                .onChange(of: secili) { seciliyiGoster(vekil) }
                .onChange(of: bolum.asama) { seciliyiGoster(vekil) }
                .mask {
                    HStack(spacing: 0) {
                        Rectangle().fill(.white)
                        LinearGradient(colors: [.white, .clear], startPoint: .leading, endPoint: .trailing)
                            .frame(width: Tema.Bosluk.m)
                    }
                }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: "Bölüm aşamaları"))
    }

    private func durumSatiri(_ bolum: PABolumu) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Rozet(metin: "\(PAAsamasi(rawValue: bolum.asama)?.ad ?? "bilinmiyor") · \(PADurumMetni.bolum(bolum.durum))",
                  tur: bolum.durum == "hata" ? .hata : .notr)
            if bolum.durum == "calisiyor" {
                IlerlemeCizgisi(deger: oturum.ilerlemeYuzdesi.map { $0 / 100 }, etiket: "Bölüm ilerlemesi")
            }
            if bolum.asama == PAAsamasi.ucret.rawValue && bolum.metinOnayli {
                BilgiKutusu(metin: "Metin onaylandı. Sesli yapım sunucuda başlar.")
            }
        }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func icerik(_ bolum: PABolumu, asama: PAAsamasi?) -> some View {
        switch asama {
        case .sarki: sarkiPaneli(bolum)
        case .vurus: vurusPaneli(bolum)
        case .arastirma:
            PAArastirmaBolumu(bolum: bolum)
            Button { Task { await oturum.arastir() } } label: { Text(verbatim: "Araştırmayı yeniden koş") }
                .dugme(.ikincil, .orta).disabled(!oturum.yazilabilir)
        case .stil: stiller(bolum)
        case .metin, .dogrulama:
            if asama == .dogrulama { PAArastirmaBolumu(bolum: bolum) }
            metinPaneli(bolum)
        case .ucret:
            if !bolum.metinOnayli { metinPaneli(bolum) }
        case .sahne:
            sahne(bolum)
            AnimasyonPanel {
                SayfaBolumu(metin: "Günlük")
                gunlukIcerigi
            }
        case .ses:
            BilgiKutusu(metin: bolum.metinOnayli ? "Ses adımı · \(PADurumMetni.bolum(bolum.adimDurumu("ses") ?? bolum.durum))"
                       : "Cartesia seslendirmesi metin ve ücret onayından sonra başlar.")
        case .zamanlama:
            if let harita = bolum.vurus { PAVurusBolumu(harita: harita) }
            else { BilgiKutusu(metin: "Vuruş haritası henüz yok.") }
        case .kunye: PAKunyeBolumu(bolum: bolum, oturum: oturum)
        case .yapim, .kontroller, .seslendir: PAKontrolBolumu(kontroller: bolum.kontroller)
        case .paket: paket(bolum)
        case nil: BilgiKutusu(metin: "Bölüm aşaması bilinmiyor.")
        }
    }

    private func sarkiPaneli(_ bolum: PABolumu) -> some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Şarkı kaydı")
            Text(verbatim: PAKunyesi.numara(bolum.kunye.yayinNo))
                .font(Tema.Yazi.govdeKalin.monospacedDigit()).foregroundStyle(Tema.acik)
            if let ses = bolum.sarki?.dosya {
                Text(verbatim: "\(ses.ad) · \(ses.tur) · \(PASureBicimi.saniye(ses.sureSn))")
                    .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                Text(verbatim: "\(ses.orneklemeHz) Hz · \(ses.kanalSayisi) kanal · \(ses.boyutBayt.formatted(.byteCount(style: .file)))")
                    .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            } else {
                Text(verbatim: bolum.eski ? "Ses dosyası bilinmiyor." : "Ses dosyası seçilmedi.")
                    .font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
            }
            if !bolum.eski {
                BilgiKutusu(metin: PAAnaEkrani.sesDosyasiBilgisi)
                if !bolum.metinOnayli {
                    Button {
                        dosyaHatasi = nil
                        dosyaSeciliyor = true
                    } label: { Text(verbatim: "Şarkı dosyası seç") }
                    .dugme(.ikincil, .orta).disabled(!oturum.sesDosyasiDegisebilir)
                }
            }
        }
    }

    @ViewBuilder private func vurusPaneli(_ bolum: PABolumu) -> some View {
        if let harita = bolum.vurus { PAVurusBolumu(harita: harita) }
        else { BilgiKutusu(metin: "Vuruş haritası henüz yok.") }
        if bolum.medyaVar("vurus-tik"), bolum.yerelMi("vurus-tik") {
            PAVurusDinleme(oturum: oturum, onizleme: onizleme)
        }
        if !bolum.metinOnayli {
            if bolum.sarki?.dosya == nil {
                PAGeciciVurusFormu(oturum: oturum)
            } else {
                Button { Task { await oturum.vurusYenile() } } label: { Text(verbatim: "Vuruş haritasını yeniden üret") }
                    .dugme(.ikincil, .orta).disabled(!oturum.sesDosyasiDegisebilir)
            }
        }
    }

    private func stiller(_ bolum: PABolumu) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Stil önerileri")
            if let secim = bolum.stil.secim {
                let etiket = "Seçilen stil · \(secim.ad)" + (secim.yaziTipi.map { " · Yazı tipi · \($0)" } ?? "")
                Rozet(metin: etiket, simge: "checkmark")
            }
            if bolum.stil.oneriler.isEmpty { BilgiKutusu(metin: "Stil önerileri henüz hazır değil.") }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 184, maximum: 250), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(Array(bolum.stil.oneriler.enumerated()), id: \.element.id) { oge in
                    let stil = oge.element
                    let anahtar = "stil-\(stil.id)"
                    AnimasyonStilKarti(ad: stil.ad, gerekce: stil.gerekce,
                                      palet: [stil.palet.zemin, stil.palet.murekkep, stil.palet.vurgu],
                                      yaziTipi: stil.yaziTipi,
                                      secilebilir: oturum.stilSecilebilir && bolumMedyaAnahtariGecerli(anahtar),
                                      sec: { oturum.stilOnayiniAc(stil) }) {
                        if let ornekAnahtari = bolum.stilOrnekAnahtari(stil) {
                            if onizleme {
                                let cizimler: [PAOrnekKare.Cizim] = [.plak, .baski, .iz]
                                PAOrnekKare(cizim: cizimler[oge.offset % cizimler.count],
                                            palet: [stil.palet.zemin, stil.palet.murekkep, stil.palet.vurgu])
                            } else {
                                AnimasyonMedyaGorseli(anahtar: ornekAnahtari, onizleme: false, medya: oturum.medya)
                            }
                        } else {
                            Text(verbatim: "Örnek kare yok").font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
                        }
                    }
                }
            }.frame(maxWidth: 744, alignment: .leading)
        }
    }

    private func sahne(_ bolum: PABolumu) -> some View {
        let asama = PAAsamasi.sahne.rawValue
        let durum = bolum.adimDurumu(asama) ?? (bolum.asama == asama ? bolum.durum : "bilinmiyor")
        return AnimasyonPanel {
            SayfaBolumu(metin: "Sahne")
            Rozet(metin: PADurumMetni.bolum(durum), tur: durum == "hata" ? .hata : .notr)
        }
    }

    private func metinPaneli(_ bolum: PABolumu) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            if let ekranlar = bolum.metin?.ekranlar, !ekranlar.isEmpty {
                PAMetinBolumuGorunumu(ekranlar: ekranlar, yazilabilir: oturum.metinDuzeltilebilir,
                                       sorunluCumleler: onizleme ? onizlemeSorunluCumleleri : oturum.sorunluCumleler) { cumle in
                    Task { await oturum.oneriUygula(cumle) }
                }
                HStack {
                    Button { Task { await oturum.dogrula() } } label: { Text(verbatim: "Doğrulamayı yeniden koş") }
                        .dugme(.ikincil, .orta).disabled(!oturum.yazilabilir)
                    Button { duzeltmeAcik = true } label: { Text(verbatim: "Düzeltme iste") }
                        .dugme(.ikincil, .orta).disabled(!oturum.metinDuzeltilebilir || duzeltmeAcik)
                }
                if duzeltmeAcik { duzeltmeFormu }
            } else { BilgiKutusu(metin: "Seslendirme metni henüz hazır değil.") }
            if !bolum.metinOnayli {
                SayfaBolumu(metin: "Cartesia ücreti")
                AnimasyonUcretKutusu(ucret: bolum.metin?.ucret)
                ForEach(bolum.metinOnayEngelleri, id: \.self) { engel in BilgiKutusu(metin: engel) }
                Button { oturum.metinOnayiniAc() } label: { Text(verbatim: "Metni ve ücretli seslendirmeyi onayla") }
                    .dugme(.birincil, .orta).disabled(!oturum.metinSecilebilir || duzeltmeAcik)
            }
        }
    }

    private var duzeltmeFormu: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Düzeltme notu")
            TextField("", text: $duzeltme, axis: .vertical).alan(yerTutucu: "Neyin değişmesini istiyorsun?", bos: duzeltme.isEmpty)
                .accessibilityLabel(Text(verbatim: "Düzeltme notu")).disabled(!oturum.metinDuzeltilebilir)
            HStack {
                Button { duzeltmeAcik = false } label: { Text(verbatim: "Vazgeç") }
                    .dugme(.sessiz, .kucuk).disabled(oturum.bekliyor)
                Button {
                    let not = duzeltme
                    Task { await oturum.metinDuzelt(not: not) }
                } label: { Text(verbatim: "Düzeltmeyi gönder") }
                .dugme(.ikincil, .orta)
                .disabled(!oturum.metinDuzeltilebilir || !(1...500).contains(duzeltme.trimmingCharacters(in: .whitespacesAndNewlines).utf16.count))
            }
        }
    }

    private func paket(_ bolum: PABolumu) -> some View {
        PAPaketEkrani(bolum: bolum, oturum: oturum, model: model, depo: depo,
                      okuyucu: model?.kanalMedyaOkuyucu(), onizleme: onizleme)
    }

    @ViewBuilder private func surdurme(_ bolum: PABolumu) -> some View {
        switch oturum.surdurmeDugmesi {
        case .surdur:
            Button { Task { await oturum.ucretsizSurdur() } } label: { Text(verbatim: "Sürdür") }
                .dugme(.birincil, .orta)
        case .paketiYenidenYap:
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Button { Task { await oturum.ucretsizSurdur() } } label: { Text(verbatim: "Paketi yeniden yap") }
                    .dugme(.birincil, .orta)
                if bolum.asama == "kunye" {
                    BilgiKutusu(metin: "Yayın no değişti; ses önbellekten gelir, yeniden ücret alınmaz.")
                } else if bolum.asama == "paket", bolum.paket?.eski == true {
                    BilgiKutusu(metin: "Doğrulama sonucu değişti; açıklama ve paket yeniden kurulur, ücret alınmaz.")
                }
            }
        case .ucretli:
            Button { oturum.sesTekrarOnayiniAc() } label: { Text(verbatim: "Ücret tahminini incele ve sürdür") }
                .dugme(.ikincil, .orta).disabled(!oturum.sesTekrarOnaylanabilir)
        case nil: EmptyView()
        }
    }

    private var gunluk: some View {
        AnimasyonPanel {
            DisclosureGroup(isExpanded: $gunlukAcik) {
                gunlukIcerigi
            } label: { SayfaBolumu(metin: "Günlük") }
                .hareket(Tema.Hareket.kesifGecisi, deger: gunlukAcik)
        }
    }

    @ViewBuilder private var gunlukIcerigi: some View {
        if oturum.olaylar.isEmpty { Text(verbatim: "Henüz olay yok.").foregroundStyle(Tema.ortaGumus) }
        else {
            KaydirmaAlani {
                LazyVStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    ForEach(oturum.olaylar.reversed(), id: \.sira) { olay in
                        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.m) {
                            Text(verbatim: olay.zaman).font(Tema.gunlukKucuk).foregroundStyle(Tema.ortaGumus)
                            Text(verbatim: olay.ileti).font(Tema.Yazi.ikincil)
                                .foregroundStyle(olay.tur == .hata ? Tema.hataMetin : Tema.acik)
                        }
                    }
                }.frame(maxWidth: .infinity, alignment: .leading).textSelection(.enabled)
            }.frame(height: min(240, CGFloat(oturum.olaylar.count) * 33))
        }
    }
}

private struct PAKunyeBolumu: View {
    let bolum: PABolumu
    let oturum: PABolumOturumu
    @State private var numara = ""
    @State private var duzenle = false

    private var gecerliNo: Int? {
        guard let sayi = Int(numara), (1...999).contains(sayi), sayi != bolum.kunye.yayinNo else { return nil }
        return sayi
    }

    var body: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Künye")
            Text(verbatim: PAKunyesi.numara(bolum.kunye.yayinNo))
                .font(Tema.Yazi.baslik2.monospacedDigit()).foregroundStyle(Tema.acik)
            if duzenle || bolum.kunye.yayinNo == nil {
                if bolum.kunye.yayinNo == nil {
                    Text(verbatim: "Önerilen: \(PAKunyesi.numara(bolum.kunye.onerilen))")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
                if bolum.paketHazir { BilgiKutusu(metin: "Paket eskir, yeniden yapım gerekir.") }
                TextField("", text: $numara).alan(yerTutucu: "1–999", bos: numara.isEmpty)
                    .accessibilityLabel(Text(verbatim: "Yayın numarası")).disabled(!oturum.yazilabilir)
                Button {
                    if let gecerliNo { Task { await oturum.kunyeKaydet(gecerliNo) } }
                } label: { Text(verbatim: "Yayın numarasını kaydet") }
                    .dugme(.birincil, .orta).onKeyPress(.return) { .handled }
                    .disabled(gecerliNo == nil || !oturum.yazilabilir)
            } else {
                Button { duzenle = true } label: { Text(verbatim: "Yayın numarasını değiştir") }
                    .dugme(.ikincil, .orta).disabled(!oturum.yazilabilir)
            }
        }
        .onAppear { numarayiDoldur() }
        .onChange(of: bolum.kunye.yayinNo) { duzenle = false; numarayiDoldur() }
    }

    private func numarayiDoldur() {
        let aday = bolum.kunye.yayinNo ?? bolum.kunye.onerilen
        numara = (1...999).contains(aday) ? String(aday) : ""
    }
}

private struct PAGeciciVurusFormu: View {
    let oturum: PABolumOturumu
    @State private var bpmMetni = ""
    @State private var olcuMetni = ""

    private var bpm: Double? { Double(bpmMetni.replacingOccurrences(of: ",", with: ".")) }
    private var olcu: Int? { Int(olcuMetni) }
    private var gecerli: Bool { bpm.map { (40...220).contains($0) } == true && olcu.map { (8...32).contains($0) } == true }

    var body: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Geçici vuruş haritası")
            HStack {
                TextField("", text: $bpmMetni).alan(yerTutucu: "BPM (40–220)", bos: bpmMetni.isEmpty)
                    .accessibilityLabel(Text(verbatim: "Geçici tempo"))
                TextField("", text: $olcuMetni).alan(yerTutucu: "Ölçü (8–32)", bos: olcuMetni.isEmpty)
                    .accessibilityLabel(Text(verbatim: "Ölçü sayısı"))
            }.disabled(!oturum.sesDosyasiDegisebilir)
            Button {
                if let bpm, let olcu { Task { await oturum.geciciVurus(bpm: bpm, olcu: olcu) } }
            } label: { Text(verbatim: "Geçici harita oluştur") }
                .dugme(.ikincil, .orta).disabled(!gecerli || !oturum.sesDosyasiDegisebilir)
        }
        .onAppear {
            if let harita = oturum.bolum?.vurus, harita.gecici {
                bpmMetni = harita.bpm.map(PASureBicimi.sayi) ?? ""
                olcuMetni = String(harita.olcuSayisi)
            }
        }
    }
}

private struct PAVurusDinleme: View {
    let oturum: PABolumOturumu
    let onizleme: Bool
    @State private var oynatici: AVAudioPlayer?
    @State private var yukleme: Task<Void, Never>?
    @State private var hata: String?

    var body: some View {
        AnimasyonPanel {
            Button { dinle() } label: { Text(verbatim: "Vuruşları dinle · yalnız bu bilgisayarda") }
                .dugme(.ikincil, .orta).disabled(yukleme != nil || onizleme)
            if let oynatici {
                Button { oynatici.stop(); self.oynatici = nil } label: { Text(verbatim: "Durdur") }
                    .dugme(.sessiz, .kucuk)
            }
            if let hata { HataKutusu(ileti: hata) }
        }
        .onDisappear { yukleme?.cancel(); yukleme = nil; oynatici?.stop(); oynatici = nil }
    }

    private func dinle() {
        oynatici?.stop()
        hata = nil
        yukleme = Task {
            guard let veri = await oturum.medya("vurus-tik"), !Task.isCancelled,
                  let ses = try? AVAudioPlayer(data: veri), ses.play() else {
                if !Task.isCancelled { hata = "Vuruş sesi oynatılamadı."; yukleme = nil }
                return
            }
            oynatici = ses; yukleme = nil
        }
    }
}

private extension PAAsamasi {
    var simge: String {
        switch self {
        case .sarki: "music.note"
        case .vurus: "metronome"
        case .arastirma: "magnifyingglass"
        case .stil: "paintpalette"
        case .metin: "text.alignleft"
        case .dogrulama: "checkmark.seal"
        case .sahne: "square.on.square"
        case .ucret: "number"
        case .ses: "waveform"
        case .zamanlama: "timer"
        case .kunye: "number.square"
        case .yapim: "film"
        case .kontroller: "checklist"
        case .seslendir: "speaker.wave.2"
        case .paket: "shippingbox"
        }
    }
}
