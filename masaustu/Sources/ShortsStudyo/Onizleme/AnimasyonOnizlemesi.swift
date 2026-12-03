import SwiftUI
import StudyoCekirdek

struct AnimasyonOnizlemesi: View {
    static let sahneler = ["anim-ana", "anim-kapsam", "anim-seri", "anim-seri-onay", "anim-stil", "anim-metin",
                          "anim-metin-ucretsiz", "anim-paket", "anim-ocr", "anim-ocr-katman", "anim-ocr-uyari",
                          "anim-yukle", "anim-surdur-ucretli"]
    let ad: String
    var model: StudyoModeli?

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
            let kimlik = AnimasyonOnizlemeAPI.bolumKimligi
            let oturum = model?.bolumOturumu(kimlik) ?? BolumOturumu(api: api, kimlik: kimlik, akisAcik: false)
            AnimasyonBolumEkrani(oturum: oturum, model: model, onizleme: true,
                                  onizlemePaketi: AnimasyonOnizlemeAPI.paket.veri,
                                  onizlemeSesTekrarOnayiAcik: ad == "anim-surdur-ucretli")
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
        Self.coz(AnimasyonSeriBaslangici.self, #"{"seri":"ornek-seri","durum":"sirada","sorular":[],"plan":null}"#)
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

    static let bolumKimligi = "ornek-bolum"

    static let paket = coz(AnimasyonPaketi.self, """
    {"platformlar":{"youtube":"publish/youtube.mp4","instagram":"publish/instagram.mp4"},"kapak":"publish/cover.jpg",
     "baslik":"Karakter 1: Bir dönüm noktası","aciklama":"Örnek etkinliğe uzanan ilk bölüm.",
     "hashtag":["#OrnekEtkinlik","#KarakterDizisi"]}
    """)

    private var paketli: Bool { ["anim-paket", "anim-yukle", "anim-ocr-uyari"].contains(sahne) }

    func animasyonBolumleri() async -> ApiSonuc<AnimasyonBolumListesi> {
        Self.coz(AnimasyonBolumListesi.self, """
        {"bolumler":[{"bolum":"\(Self.bolumKimligi)","seri":"ornek-seri","sinif":"ornek","karakter":"Karakter 1",
                      "asama":"\(paketli ? "paket" : "ucret")","durum":"\(paketli ? "bitti" : "hazir")",
                      "guncelleme":"2026-12-02T10:00:00Z"}]}
        """)
    }

    func animasyonBolumOku(bolum: String) async -> ApiSonuc<AnimasyonBolumu> {
        let asama: AnimasyonAsamasi
        let durum: String
        switch sahne {
        case "anim-stil": asama = .stil; durum = "bekliyor"
        case "anim-ocr", "anim-ocr-katman": asama = .ocr; durum = "hata"
        case "anim-surdur-ucretli": asama = .ses; durum = "hata"
        case "anim-paket", "anim-yukle", "anim-ocr-uyari": asama = .paket; durum = "bitti"
        default: asama = .ucret; durum = "hazir"
        }

        let palet = ##"{"zemin":"#161b21","murekkep":"#f4eee0","vurgu":"#ab8544"}"##
        let stiller = [
            ("kesik-kagit", "Kesik kâğıt", "Katmanlı siluetler ve yumuşak gölgeler."),
            ("film-seridi", "Film şeridi", "İnce taneli yüzey, yanal geçişler."),
            ("cizgi-alani", "Çizgi alanı", "Keskin kontur ve geniş boşluklar."),
        ]
        let oneriler = stiller.map { id, ad, gerekce in
            #"{"id":"\#(id)","ad":"\#(ad)","lemo_stil":"ink-wash","gerekce":"\#(gerekce)","palet":\#(palet),"ornek_kare_t":2}"#
        }.joined(separator: ",")
        let secim = asama == .stil ? "null" :
            #"{"id":"kesik-kagit","ad":"Kesik kâğıt","lemo_stil":"ink-wash","palet":\#(palet),"secen":"kullanici","tarih":"2026-12-02T10:00:00Z"}"#
        let tamamlananlar = AnimasyonAsamasi.allCases.prefix { $0 != asama }
        let adimlar = (Array(tamamlananlar) + [asama])
            .map { adim in
                let adimDurumu = adim == asama && durum == "hata" ? "hata" : "bitti"
                return #"{"asama":"\#(adim.rawValue)","durum":"\#(adimDurumu)"}"#
            }.joined(separator: ",")
        var anahtarlar = stiller.map { "stil-\($0.0)" }
        if asama != .stil { anahtarlar += ["kare-1", "kare-5", "kare-10"] }
        if paketli { anahtarlar += ["youtube", "instagram", "kapak", "final", "contact"] }
        let medya = anahtarlar.map { anahtar in
            #""\#(anahtar)":"/api/bolum/\#(bolum)/medya/\#(anahtar)""#
        }.joined(separator: ",")

        let anlatim = asama == .stil ? #"{"narration":null,"sha":null,"ucret":null}"# : metin
        return Self.coz(AnimasyonBolumu.self, """
        {"bolum":"\(bolum)","kanal":"\(OnizlemeKanallari.animasyon)","sinif":"ornek","asama":"\(asama.rawValue)",
         "durum":"\(durum)","adimlar":[\(adimlar)],"stil":{"oneriler":[\(oneriler)],"secim":\(secim)},
         "metin":\(anlatim),"ocr":\(ocr(bolum: bolum)),"medya":{\(medya)}}
        """)
    }

    private var metin: String {
        let tutar = ["anim-metin", "anim-surdur-ucretli"].contains(sahne) ? #"{"deger":1.24,"para_birimi":"USD"}"# : "null"
        return """
        {"narration":{"baslik":"Bir dönüm noktası","lines":[
          {"id":"hook","text":"Her şey nasıl başladı?","facts":[]},
          {"id":"origin","text":"İlk bölümde verdiği karar bütün planları değiştirdi.",
           "say":"Planları değiştiren kararı ilk bölümde verdi.","facts":["origin"]},
          {"id":"end","text":"Peki sırada ne var?","facts":[]}]},
         "sha":"\(String(repeating: "a", count: 64))",
         "ucret":{"ucretli_karakter":1240,"onbellek_karakter":300,"tahmini_tutar":\(tutar)}}
        """
    }

    private func ocr(bolum: String) -> String {
        let kare = "/api/bolum/\(bolum)/medya/ocr-ret-1"
        let uyarilar = #"[{"tur":"bindirme_ocr","id":"prog","eksik":"Program adı"}]"#
        return switch sahne {
        case "anim-ocr":
            """
            {"durum":"ret","zaman":"2026-12-03T12:00:00Z","kare_sayisi":11,"bulgular":[
              {"t":1.25,"metin":"REKLAM","tur":"onaysiz","ileti":"Onaylanmamış ekran yazısı bulundu."},
              {"t":3,"metin":"ÖRNEK","tur":"guvenli_alan","ileti":"Ekran yazısı güvenli alanın dışında."}
            ]}
            """
        case "anim-ocr-katman":
            """
            {"durum":"ret","zaman":"2026-12-03T12:00:00Z","kare_sayisi":11,"kip":"katman","uyarilar":\(uyarilar),"bulgular":[
              {"t":1.25,"metin":"REKLAM","tur":"onaysiz","ileti":"Onaylanmamış ekran yazısı bulundu.","kare":"\(kare)"},
              {"t":1.25,"metin":"ÖRNEK","tur":"guvenli_alan","ileti":"Ekran yazısı güvenli alanın dışında.","kare":"\(kare)"},
              {"t":null,"metin":"","tur":"kunye","ileti":"Kapakta künye bulunamadı.","kare":null}
            ]}
            """
        case "anim-ocr-uyari":
            #"{"durum":"gecti","zaman":"2026-12-03T12:00:00Z","kare_sayisi":11,"kip":"katman","uyarilar":\#(uyarilar),"bulgular":[]}"#
        case "anim-paket", "anim-yukle":
            #"{"durum":"gecti","zaman":"2026-12-03T12:00:00Z","kare_sayisi":11,"bulgular":[]}"#
        default:
            "null"
        }
    }
}
