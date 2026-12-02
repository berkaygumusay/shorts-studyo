import SwiftUI

struct PABolumEkrani: View {
    private enum Onay {
        case stil(PAStilOnerisi)
        case metin
    }

    let bolum: PABolumTaslagi
    let geri: () -> Void
    @State private var ilerleme: PAAsama
    @State private var gorunen: PAAsama
    @State private var onay: Onay?
    @State private var secilenStil: String?
    @State private var sesOnaylandi = false

    init(bolum: PABolumTaslagi, asama: PAAsama, geri: @escaping () -> Void) {
        self.bolum = bolum
        self.geri = geri
        _ilerleme = State(initialValue: asama)
        _gorunen = State(initialValue: asama)
    }

    var body: some View {
        ZStack {
            AnimasyonSayfa {
                Button(action: geri) {
                    Label { Text(verbatim: "Bölümler") } icon: { Image(systemName: "chevron.left") }
                }.dugme(.sessiz, .kucuk)
                AnimasyonBaslik(ad: bolum.sarki.ad, aciklama: "\(bolum.sarki.sanatci) · \(bolum.sarki.yil)")
                asamaSeridi
                icerik
            }
            .disabled(onay != nil).accessibilityHidden(onay != nil)
            onaySayfasi
        }
    }

    private var asamaSeridi: some View {
        let asamalar = PAAsama.allCases
        let guncel = asamalar.firstIndex(of: ilerleme) ?? 0
        let isaretler = asamalar.enumerated().map { sira, asama in
            let durum: AsamaSeridi.Durum
            if asama == .ocr && bolum.ocr?.hata != nil { durum = .hata }
            else if sira < guncel || (asama == .paket && bolum.paket != nil) { durum = .tamam }
            else if sira == guncel { durum = .etkin }
            else { durum = .bekliyor }
            return AsamaSeridi.Asama(ad: asama.rawValue, simge: asama.simge, durum: durum)
        }
        let serit = AsamaSeridi(asamalar: isaretler, etiket: "Bölüm aşamaları", aralik: Tema.Bosluk.s,
                               adlarBelirgin: true, secili: asamalar.firstIndex(of: gorunen),
                               sec: { gorunen = asamalar[$0] })
            .frame(minWidth: CGFloat(asamalar.count) * 67)
        return ViewThatFits(in: .horizontal) {
            serit
            ScrollView(.horizontal) { serit }
        }
    }

    @ViewBuilder private var icerik: some View {
        switch gorunen {
        case .sarki:
            AnimasyonPanel {
                SayfaBolumu(metin: "Şarkı kaydı")
                if let ses = bolum.sesDosyasi {
                    Text(verbatim: "\(ses.ad) · \(PASureBicimi.saniye(ses.sure))")
                        .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                } else {
                    Text(verbatim: "Ses dosyası seçilmedi.").font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
                }
                BilgiKutusu(metin: PAAnaEkrani.sesDosyasiBilgisi)
            }
        case .vurus, .zamanlama:
            if let harita = bolum.vurus { PAVurusBolumu(harita: harita) }
            else { bosAsama("Vuruş haritası henüz yok.") }
        case .arastirma, .dogrulama:
            if bolum.olgular.isEmpty { bosAsama("Araştırma ve doğrulama henüz hazır değil.") }
            else { PAArastirmaBolumu(olgular: bolum.olgular) }
        case .stil:
            if bolum.stiller.isEmpty { bosAsama("Stil önerileri henüz hazır değil.") }
            else { stiller }
        case .metin, .ucret:
            if bolum.metin.isEmpty { bosAsama("Seslendirme metni henüz hazır değil.") }
            else { metinVeUcret }
        case .ses:
            bosAsama(sesOnaylandi ? "Metin ve Cartesia ücreti önizlemede onaylandı." : "Cartesia seslendirmesi metin ve ücret onayından sonra başlar.")
        case .yapim, .kontroller, .ocr:
            if bolum.kontroller.isEmpty { bosAsama("Yapım kontrolleri henüz hazır değil.") }
            else { PAKontrolBolumu(kontroller: bolum.kontroller, ocr: bolum.ocr) }
        case .paket:
            if let paket = bolum.paket { PAPaketEkrani(sarki: bolum.sarki, paket: paket) }
            else { bosAsama("Instagram paketi henüz hazır değil.") }
        }
    }

    private func bosAsama(_ bilgi: String) -> some View {
        AnimasyonPanel {
            SayfaBolumu(metin: gorunen.rawValue)
            BilgiKutusu(metin: bilgi)
        }
    }

    private var stiller: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Stil önerileri")
            if let secilenStil { Rozet(metin: "Seçilen stil · \(secilenStil)", simge: "checkmark") }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 184, maximum: 250), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(bolum.stiller) { stil in
                    AnimasyonStilKarti(ad: stil.ad, gerekce: stil.gerekce, palet: stil.palet,
                                      secilebilir: ilerleme == .stil, sec: { onay = .stil(stil) }) {
                        PAOrnekKare(cizim: stil.cizim, palet: stil.palet)
                    }
                }
            }.frame(maxWidth: 744, alignment: .leading)
        }
    }

    private var metinVeUcret: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            PAMetinBolumuGorunumu(bolumler: bolum.metin)
            SayfaBolumu(metin: "Cartesia ücreti")
            ucretKutusu
            // Okuma kuralı gevşetilmez (kılavuz §4): sığmayan ya da 16 kelimeyi aşan cümle varken onay yok.
            let metinUygun = bolum.metin.allSatisfy { $0.ekranlar.allSatisfy { $0.cumleler.allSatisfy(\.onaylanabilir) } }
            if !metinUygun {
                BilgiKutusu(metin: "Okuma bütçesine sığmayan ya da 16 kelimeyi aşan cümle var; düzeltilmeden onaylanamaz.")
            }
            Button { onay = .metin } label: { Text(verbatim: "Metni ve ücretli seslendirmeyi onayla") }
                .dugme(.birincil, .orta)
                .disabled(bolum.ucret == nil || !metinUygun || ![.metin, .ucret].contains(ilerleme))
        }
    }

    @ViewBuilder private var ucretKutusu: some View {
        if let ucret = bolum.ucret {
            AnimasyonUcretKutusu(karakterSayisi: ucret.karakterSayisi, tahminiTutarMetni: ucret.tahminiTutarMetni)
        } else {
            AnimasyonUcretKutusu(ucret: nil)
        }
    }

    @ViewBuilder private var onaySayfasi: some View {
        switch onay {
        case .stil(let stil):
            AnimasyonOnaySayfasi(baslik: "Stil seçimini onayla", birincil: "Stili onayla", etkin: true, bekliyor: false,
                                 hata: nil, kapat: { onay = nil }, onayla: {
                secilenStil = stil.ad
                ilerle(.metin)
            }, baslikYazisi: Tema.Yazi.goruntu) {
                Text(verbatim: stil.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                BilgiKutusu(metin: "Metin seçtiğin stile göre hazırlanır.")
            }
        case .metin:
            AnimasyonOnaySayfasi(baslik: "Metin ve ücret onayı", birincil: "Onayla ve seslendir", etkin: bolum.metinOnaylanabilir,
                                 bekliyor: false, hata: nil, kapat: { onay = nil }, onayla: {
                sesOnaylandi = true
                ilerle(.ses)
            }, baslikYazisi: Tema.Yazi.goruntu) {
                ucretKutusu
                if bolum.metinOnaylanabilir {
                    BilgiKutusu(metin: "Bu onay önizlemeyi ses aşamasına geçirir.")
                } else {
                    BilgiKutusu(metin: "Onay için tüm cümlelerin kelime sınırına ve okuma bütçesine sığması gerekir.")
                }
            }
        case nil:
            EmptyView()
        }
    }

    private func ilerle(_ asama: PAAsama) {
        onay = nil
        ilerleme = asama
        gorunen = asama
    }
}
