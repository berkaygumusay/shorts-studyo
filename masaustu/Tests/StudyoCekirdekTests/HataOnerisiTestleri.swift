import Testing
import StudyoCekirdek

struct HataOnerisiTestleri {
    @Test(arguments: ["goruntu", "kontrol", "kontrol-ozet", "kontrol-uyari", "kontrol-raporsuz", "render", "kurgu", "diger", "bilinmiyor"])
    func oneriTablosu(senaryo: String) {
        let rapor = KontrolRaporuV3(varMi: true, video: nil, gecti: false, maddeler: [
            KontrolMaddesi(madde: "Biçim", sonuc: "HAYIR", ayrinti: "720x1280"),
            KontrolMaddesi(madde: "Donma", sonuc: "HAYIR", ayrinti: "2,1 sn"),
            KontrolMaddesi(madde: "Süre", sonuc: "UYARI", ayrinti: "47 sn"),
            KontrolMaddesi(madde: "Künye", sonuc: "EVET", ayrinti: ""),
        ], liste: [], dusen: ["Biçim", "Donma"], uyari: ["Süre"])
        var ozet = rapor
        ozet.maddeler = []
        var uyari = rapor
        uyari.maddeler.removeAll { $0.sonuc == "HAYIR" }
        uyari.dusen = []
        uyari.gecti = true

        typealias Satir = (adim: Adim?, durum: IsDurumu, kontrol: KontrolRaporuV3?, aciklama: String, eylemler: [HataEylemi])
        let genel = "Günlüğe bak; Sürdür aynı adımdan yeniden dener."
        let kurgu = "Sürdür aynı adımdan yeniden dener."
        let kontrol = "Kontrol bazı maddelerde geçmedi."
        let satir: Satir = switch senaryo {
        case "goruntu":
            (.kontrol, .goruntuYetersiz, rapor,
             "Kaynak videolarda yeterli kullanılabilir görüntü yok; farklı bir konu seçmek ya da sürdürmek gerekebilir.", [.surdur])
        case "kontrol":
            (.kontrol, .hata, rapor, kontrol, [.kontrolRaporu, .surdur])
        case "kontrol-ozet":
            (.kontrol, .hata, ozet, kontrol, [.kontrolRaporu, .surdur])
        case "kontrol-uyari": (.kontrol, .hata, uyari, kontrol, [.surdur, .gunlugeBak])
        case "kontrol-raporsuz": (.kontrol, .hata, nil, kontrol, [.surdur, .gunlugeBak])
        case "render": (.kur, .hata, rapor, kurgu, [.surdur, .gunlugeBak])
        case "kurgu": (.kurgu, .hata, nil, kurgu, [.surdur, .gunlugeBak])
        case "diger": (.paket, .hata, rapor, genel, [.surdur, .gunlugeBak])
        default: (nil, .hata, nil, genel, [.surdur, .gunlugeBak])
        }

        for ileti in [nil, "goruntu_yetersiz; kontrol geçmedi; render hatası"] as [String?] {
            let oneri = hataOnerisi(adim: satir.adim, durum: satir.durum, hataIletisi: ileti, kontrol: satir.kontrol)
            #expect(oneri.aciklama == satir.aciklama)
            #expect(oneri.eylemler == satir.eylemler)
        }
    }
}
