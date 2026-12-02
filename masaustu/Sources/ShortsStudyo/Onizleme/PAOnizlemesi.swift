import SwiftUI

struct PAOnizlemesi: View {
    enum Sahne: String, CaseIterable {
        case ana = "pa-ana", dosyali = "pa-ana-dosyali", vurus = "pa-vurus", gecici = "pa-vurus-gecici"
        case arastirma = "pa-arastirma", stil = "pa-stil", metin = "pa-metin"
        case kontroller = "pa-kontroller", paket = "pa-paket"

        var yukseklik: Int {
            switch self {
            case .metin, .paket: 1100
            default: 860
            }
        }
    }

    private struct AcikBolum {
        let taslak: PABolumTaslagi
        let asama: PAAsama
    }

    @State private var acikBolum: AcikBolum?
    @State private var formSarkisi: PASarkiTaslagi?
    @State private var formSesi: PASesDosyasi?

    init(sahne: Sahne) {
        _acikBolum = State(initialValue: Self.baslangic(sahne))
        _formSarkisi = State(initialValue: sahne == .dosyali ? Self.sarki : nil)
        _formSesi = State(initialValue: sahne == .dosyali ? Self.ses : nil)
    }

    var body: some View {
        Group {
            if let acikBolum {
                PABolumEkrani(bolum: acikBolum.taslak, asama: acikBolum.asama, geri: { self.acikBolum = nil })
            } else {
                PAAnaEkrani(kanalAdi: "Örnek müzik kanalı", bolumler: Self.bolumler, ilkSarki: formSarkisi, ilkSes: formSesi,
                            bolumAc: { sarki, ses in
                    formSarkisi = sarki
                    formSesi = ses
                    acikBolum = AcikBolum(taslak: PABolumTaslagi(sarki: sarki, sesDosyasi: ses), asama: .sarki)
                }, bolumuGoster: { ozet in
                    acikBolum = AcikBolum(taslak: Self.hazirBolum(sarki: ozet.sarki, sira: ozet.kunye.sira), asama: ozet.asama)
                })
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Tema.tuval)
    }

    private static let sarki = PASarkiTaslagi(ad: "Örnek Şarkı", sanatci: "Örnek Sanatçı", yil: 1976)
    private static let ses = PASesDosyasi(ad: "ornek-kayit.m4a", sure: 63.4)
    private static let bolumler = (1...3).map { sira in
        PABolumOzeti(kunye: PAYayinKunye(sira: sira),
                     sarki: PASarkiTaslagi(ad: "Örnek Şarkı \(sira)", sanatci: "Örnek Sanatçı", yil: 1977 - sira),
                     asama: .paket, yayinDurumu: "hazır / onay bekliyor")
    }

    private static func baslangic(_ sahne: Sahne) -> AcikBolum? {
        var bolum = PABolumTaslagi(sarki: sarki, sesDosyasi: sahne == .gecici ? nil : ses)
        let asama: PAAsama
        switch sahne {
        case .ana, .dosyali: return nil
        case .vurus, .gecici: asama = .vurus
        case .arastirma: asama = .arastirma
        case .stil: asama = .stil
        case .metin: asama = .ucret
        case .kontroller: asama = .kontroller
        case .paket: return AcikBolum(taslak: hazirBolum(sarki: sarki, sira: 4), asama: .paket)
        }

        bolum.vurus = vurusHaritasi(gecici: sahne == .gecici)
        if asama != .vurus { bolum.olgular = olgular }
        if [.stil, .ucret, .kontroller].contains(asama) {
            bolum.stiller = stiller
            bolum.metin = metin(kisaButce: sahne == .metin || sahne == .kontroller)
            bolum.ucret = ucret(bolum.metin)
        }
        if asama == .kontroller {
            bolum.kontroller = kontroller(hepsiGecti: false)
            bolum.ocr = PAOCRDenetimi(hata: "Bir karede onaysız ekran metni bulundu.",
                                     bulgular: [.init(saniye: 18.4, metin: "Örnek taslak etiketi", ileti: "Onaysız ekran metni")])
        }
        return AcikBolum(taslak: bolum, asama: asama)
    }

    private static func hazirBolum(sarki: PASarkiTaslagi, sira: Int) -> PABolumTaslagi {
        let metin = metin(kisaButce: false)
        return PABolumTaslagi(sarki: sarki, sesDosyasi: ses, vurus: vurusHaritasi(gecici: false), olgular: olgular,
                              stiller: stiller, metin: metin, ucret: ucret(metin), kontroller: kontroller(hepsiGecti: true),
                              ocr: PAOCRDenetimi(hata: nil, bulgular: []),
                              paket: PAPaketTaslagi(kunye: PAYayinKunye(sira: sira), seriKunyeAdi: "PLAK ARKASI",
                                                    aciklama: "\(sarki.ad) · \(sarki.sanatci) (\(sarki.yil))\n\nSade bir giriş, örnek kaydın hikâyesini açıyor."))
    }

    private static func vurusHaritasi(gecici: Bool) -> PAVurusHaritasi {
        let olcuSayisi = 16
        let vurusSayisi = olcuSayisi * 4
        let bpm = 74.0
        let son = gecici ? Double(vurusSayisi) * 60 / bpm : 52.1
        let vuruslar = (0..<vurusSayisi).map { sira in
            let oran = Double(sira) / Double(vurusSayisi)
            let kayma = gecici ? 0 : 0.015 * sin(2 * Double.pi * oran)
            return PAVurusHaritasi.Vurus(saniye: son * (oran + kayma), olcuBaslangici: sira.isMultiple(of: 4))
        }
        return PAVurusHaritasi(tempo: gecici ? .sabit(bpm) : .degisken, olcuSayisi: olcuSayisi,
                              vokalGirisi: gecici ? nil : son, segment: 0...son,
                              segmentAdi: gecici ? "tahmini giriş" : "sözsüz giriş", vuruslar: vuruslar, gecici: gecici)
    }

    private static let olgular: [PAOlgu] = [
        .init(id: 1, metin: "Örnek kayıt 1976’da yayımlandı.", tur: .tarihce,
              alanAdlari: ["arsiv.example", "kunye.example"], bagimsizKaynakSayisi: 2, dogrulama: .gecti),
        .init(id: 2, metin: "Sözsüz girişte ikinci bir çalgı ilk temaya katılır.", tur: .sarkiIcerigi,
              alanAdlari: ["kayit.example", "inceleme.example"], bagimsizKaynakSayisi: 2, dogrulama: .gecti),
        .init(id: 3, metin: "Girişin bekleyiş hissi uyandırdığı ileri sürülüyor.", tur: .yorum,
              alanAdlari: ["dergi.example"], bagimsizKaynakSayisi: 1,
              dogrulama: .ifadeOnerisi("Niyet atfetmeden girişin yavaşça genişlediğini anlat.")),
    ]

    private static let stiller: [PAStilOnerisi] = [
        .init(id: 1, ad: "Plak olukları", gerekce: "İç içe çizgiler, girişteki ritmin katman katman gelişini gösterir.",
              palet: ["#111112", "#BFBFC4", "#646469"], cizim: .plak),
        .init(id: 2, ad: "Katmanlı baskı", gerekce: "Üst üste gelen baskı yüzeyleri, yeni çalgının temaya katılışını görünür kılar.",
              palet: ["#181819", "#D4D4D8", "#77777C"], cizim: .baski),
        .init(id: 3, ad: "Ses izi", gerekce: "Aralıklı çizgiler, sakin girişten dolgun tınıya geçişi taşır.",
              palet: ["#0C0C0D", "#F0F0F2", "#929298"], cizim: .iz),
    ]

    private static func metin(kisaButce: Bool) -> [PAMetinBolumu] {
        func bolum(_ baslik: PAMetinBolumu.Baslik, _ ilk: String, _ ikinci: String, ikinciSure: Double = 6.4) -> PAMetinBolumu {
            PAMetinBolumu(id: baslik, ekranlar: [
                PAMetinEkraniTaslagi(birinci: .init(metin: ilk, ayrilanSure: 6.4),
                                     ikinci: .init(metin: ikinci, ayrilanSure: ikinciSure))
            ])
        }
        return [
            bolum(.baslik, "Örnek Şarkı tek bir çalgıyla açılır.", "İkinci çalgı gelince aynı tema yeni bir renk kazanır."),
            bolum(.tarihce, "Örnek Sanatçı bu kaydı 1976’da yayımladı.", "Kayıt künyesi, bu tarihi albümün ilk basımına bağlar."),
            bolum(.anlam, "Girişte tema yavaşça genişler.", "Çalgıların birbirine eklenmesi anlatıya bir bekleyiş duygusu verir.",
                   ikinciSure: kisaButce ? 4.2 : 7.2),
            bolum(.kapanis, "Dönüp ilk ölçüyü yeniden dinle.", "Belki o küçük değişimi bu kez daha erken duyarsın."),
        ]
    }

    private static func ucret(_ metin: [PAMetinBolumu]) -> PAUcretTaslagi {
        let cumleler = metin.flatMap(\.ekranlar).flatMap(\.cumleler)
        return PAUcretTaslagi(karakterSayisi: cumleler.reduce(0) { $0 + $1.metin.count }, tahminiTutarMetni: nil)
    }

    private static func kontroller(hepsiGecti: Bool) -> [PAKontrol] {
        [
            .init(id: "textcheck", ad: "Ekran metni ve güvenli alan", gecti: true),
            .init(id: "beatcheck", ad: "Vuruş hizası", gecti: true),
            .init(id: "factlint", ad: "Olgu kaynakları", gecti: true),
            .init(id: "motioncheck", ad: "Sahne hareketi", gecti: true),
            .init(id: "readcheck", ad: "Okuma süresi", gecti: hepsiGecti),
            .init(id: "voicecheck", ad: "Ses izi", gecti: true),
        ]
    }
}
