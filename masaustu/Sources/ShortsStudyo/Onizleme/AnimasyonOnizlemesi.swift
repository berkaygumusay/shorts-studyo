import SwiftUI
import StudyoCekirdek

struct AnimasyonOnizlemesi: View {
    static let sahneler = ["anim-ana", "anim-kapsam", "anim-seri", "anim-seri-onay", "anim-stil", "anim-metin", "anim-metin-ucretsiz", "anim-paket"]
    let ad: String

    var body: some View {
        icerik.frame(maxWidth: .infinity, maxHeight: .infinity).background(Tema.tuval)
    }

    @ViewBuilder private var icerik: some View {
        let api = AnimasyonOnizlemeAPI(sahne: ad)
        switch ad {
        case "anim-ana", "anim-kapsam":
            AnimasyonAnaEkrani(kanalAdi: "Örnek kanal", oturum: AnimasyonAnaOturumu(api: api, uyu: { _ in }), git: { _ in },
                               onizlemedeOneriler: true, onizlemeKapsami: ad == "anim-kapsam" ? AnimasyonOnizlemeAPI.oneriler.veri?.oneriler.first : nil)
        case "anim-seri", "anim-seri-onay":
            AnimasyonSeriEkrani(oturum: SeriOturumu(api: api, kimlik: "ornek-seri"), kapat: {}, onizlemeCikarilan: 4,
                                onizlemeOnayiAcik: ad == "anim-seri-onay")
        default:
            AnimasyonBolumEkrani(oturum: BolumOturumu(api: api, kimlik: "ornek-bolum", akisAcik: false), onizleme: true)
        }
    }
}

struct AnimasyonOnizlemeAPI: AnimasyonAPI {
    let sahne: String
    init(sahne: String) { self.sahne = sahne }

    private static func coz<Veri: Decodable & Sendable>(_ tur: Veri.Type, _ json: String) -> ApiSonuc<Veri> {
        guard let veri = try? StudyoJSON.coz(tur, Data(json.utf8)) else { return .hata(durum: 0, ileti: "Önizleme örneği okunamadı.") }
        return .tamam(durum: 200, veri: veri)
    }

    static let oneriler = coz(AnimasyonOnerileri.self, """
        {"durum":"hazir","oneriler":[
          {"etkinlik":"Örnek etkinlik","tarih":"2027-02-10","tarih_kesin":true,
           "kaynaklar":[{"url":"https://etkinlik.example/takvim"},{"url":"https://haber.example/duyuru"}],
           "neden":"Açıklanan program, beş bölümlük bir karakter dizisine alan açıyor."},
          {"etkinlik":"Örnek etkinlik 2","tarih":null,"tarih_kesin":false,
           "kaynaklar":[{"url":"https://ajanda.example/etkinlik"}],
           "neden":"Seri için ilgi çekici bir konu; yayın takvimi henüz kesinleşmedi."}
        ]}
        """)

    func animasyonSiniflari() async -> ApiSonuc<AnimasyonSiniflari> {
        Self.coz(AnimasyonSiniflari.self, """
        {"siniflar":[{"kimlik":"ornek","ad":"Örnek sınıf","program_adi":"Örnek program","acik":true},
                     {"kimlik":"ornek-2","ad":"Örnek sınıf 2","program_adi":"Örnek program 2","acik":false}]}
        """)
    }

    func animasyonOner(sinif: String) async -> ApiSonuc<AnimasyonOnerileri> { Self.oneriler }
    func animasyonOnerileri() async -> ApiSonuc<AnimasyonOnerileri> { Self.oneriler }

    func animasyonSeriBaslat(sinif: String, etkinlik: String, kapsam: [String: String]) async -> ApiSonuc<AnimasyonSeriBaslangici> {
        Self.coz(AnimasyonSeriBaslangici.self, #"{"seri":"ornek-seri"}"#)
    }

    func animasyonSeriOku() async -> ApiSonuc<AnimasyonSerisi> {
        if sahne == "anim-kapsam" {
            return Self.coz(AnimasyonSerisi.self, """
            {"seri":"ornek-seri","durum":"soru_bekliyor","sorular":["Hangi karakterlere odaklanalım?","Seri kaç bölüm olsun?"],"plan":null}
            """)
        }
        let satirlar = (1...5).map { sira in
            let uyari = sira == 3 ? #"["Karakterin etkinliğe katılımı"]"# : "[]"
            return #"{"sira":\#(sira),"karakter":"Karakter \#(sira)","onerilen_yayin_tarihi":"2027-02-0\#(sira)","dogrulanamayan":\#(uyari)}"#
        }.joined(separator: ",")
        return Self.coz(AnimasyonSerisi.self, """
        {"seri":"ornek-seri","durum":"hazir","sorular":[],"plan":{"bolumler":[\(satirlar)]}}
        """)
    }

    func animasyonBolumleri() async -> ApiSonuc<AnimasyonBolumListesi> {
        Self.coz(AnimasyonBolumListesi.self, """
        {"bolumler":[{"bolum":"ornek-bolum","seri":"ornek-seri","sinif":"ornek","karakter":"Karakter 1",
                      "asama":"metin_onayi","durum":"bekliyor","guncelleme":"2026-12-02T10:00:00Z"}]}
        """)
    }

    func animasyonBolumOku(bolum: String) async -> ApiSonuc<AnimasyonBolumu> {
        let asama: String
        let durum: String
        let icerik: String
        switch sahne {
        case "anim-stil":
            asama = "stil_onayi"; durum = "bekliyor"
            icerik = """
            "adimlar":{"arastirma":"bitti"},"stil":{"secim":null,"oneriler":[
              {"id":"kesik-kagit","ad":"Kesik kâğıt","aciklama":"Katmanlı siluetler ve yumuşak gölgeler."},
              {"id":"film-seridi","ad":"Film şeridi","aciklama":"İnce taneli yüzey, yanal geçişler."},
              {"id":"cizgi-alani","ad":"Çizgi alanı","aciklama":"Keskin kontur ve geniş boşluklar."}
            ]}
            """
        case "anim-paket":
            asama = "paket"; durum = "bitti"
            let adimlar = AnimasyonAsamasi.allCases.map { "\"\($0.rawValue)\":\"bitti\"" }.joined(separator: ",")
            icerik = """
            "adimlar":{\(adimlar)},"medya":["youtube","instagram","kapak"],
            "paket":{"platformlar":{"youtube":"youtube.mp4","instagram":"instagram.mp4"},"kapak":"cover.jpg",
                      "baslik":"Karakter 1: Bir dönüm noktası","aciklama":"Örnek etkinliğe uzanan ilk bölüm.",
                      "hashtag":["#OrnekEtkinlik","#KarakterDizisi"]}
            """
        default:
            asama = "metin_onayi"; durum = "bekliyor"
            let ucret = sahne == "anim-metin-ucretsiz" ? "null" : #"{"ucretli_karakter":1240,"onbellek_karakter":300,"tahmini_tutar":{"deger":1.24,"para_birimi":"USD"}}"#
            icerik = """
            "adimlar":{"arastirma":"bitti","stil":"bitti","metin":"bitti"},
            "metin":{"narration":"Karakter 1'in hikâyesi, bütün planların bir gecede değiştiği bir kararla başlar.\\n\\nÖnce küçük görünen bu karar, onu dizinin en önemli çatışmasının ortasına yerleştirir. Örnek etkinlik yaklaştıkça bu ilk adımın neden önemli olduğunu hatırlamak iyi bir başlangıç.",
                     "sha":"\(String(repeating: "a", count: 64))","ucret":\(ucret)}
            """
        }
        return Self.coz(AnimasyonBolumu.self, """
        {"bolum":"ornek-bolum","kanal":"ornek-kanal","sinif":"ornek","karakter":"Karakter 1","asama":"\(asama)","durum":"\(durum)",\(icerik)}
        """)
    }
}
