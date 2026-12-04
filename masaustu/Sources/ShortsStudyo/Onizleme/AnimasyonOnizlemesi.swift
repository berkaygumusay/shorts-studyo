import SwiftUI
import StudyoCekirdek

struct AnimasyonOnizlemesi: View {
    static let sahneler = ["anim-ana", "anim-kapsam", "anim-seri", "anim-seri-onay", "anim-stil", "anim-metin",
                          "animasyon-oner-suruyor", "animasyon-oner-hazir", "animasyon-oner-arka",
                          "anim-metin-ucretsiz"] + AnimasyonOnizlemeAPI.paketSahneleri + ["anim-surdur-ucretli"]
    let ad: String
    var model: StudyoModeli?

    var body: some View {
        icerik.frame(maxWidth: .infinity, maxHeight: .infinity).background(Tema.tuval)
    }

    @ViewBuilder private var icerik: some View {
        let api = AnimasyonOnizlemeAPI(sahne: ad)
        switch ad {
        case "anim-ana", "anim-kapsam", "animasyon-oner-suruyor", "animasyon-oner-hazir", "animasyon-oner-arka":
            let oturum = AnimasyonAnaOturumu(api: api, uyu: { sure in
                if api.oneriSuruyor { try? await Task.sleep(for: sure) }
            })
            AnimasyonAnaEkrani(kanalAdi: "Örnek kanal", oturum: oturum, git: { _ in },
                               onizlemedeTakibiBirak: ad == "animasyon-oner-arka",
                               onizlemeKapsami: ad == "anim-kapsam" ? AnimasyonOnizlemeAPI.oneriler.veri?.oneriler.first : nil)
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
    private let oneriBaslatildiMs = Int64((Date().timeIntervalSince1970 - 65) * 1_000)
    init(sahne: String) { self.sahne = sahne }

    private static func coz<Veri: Decodable & Sendable>(_ tur: Veri.Type, _ json: String) -> ApiSonuc<Veri> {
        guard let veri = try? StudyoJSON.coz(tur, Data(json.utf8)) else { return .hata(durum: 0, ileti: "Önizleme örneği okunamadı.") }
        return .tamam(durum: 200, veri: veri)
    }

    static let oneriler = coz(AnimasyonOnerileri.self, """
        {"sinif":"ornek","durum":"hazir","oneriler":[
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

    fileprivate var oneriSuruyor: Bool { ["animasyon-oner-suruyor", "animasyon-oner-arka"].contains(sahne) }

    func animasyonOner(sinif: String) async -> AnimasyonOneriBaslatmaSonucu {
        .sonuc(await animasyonOnerileri())
    }

    func animasyonOnerileri() async -> ApiSonuc<AnimasyonOnerileri> {
        guard oneriSuruyor else { return Self.oneriler }
        return Self.coz(AnimasyonOnerileri.self, """
        {"sinif":"ornek","durum":"calisiyor","oneriler":[],"baslatildi_ms":\(oneriBaslatildiMs)}
        """)
    }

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
    static let eskiSunucuSahnesi = "anim-eski-ocr"
    static let paketSahneleri = ["anim-paket", "anim-yukle", eskiSunucuSahnesi]

    static let paket = coz(AnimasyonPaketi.self, """
    {"platformlar":{"youtube":"publish/youtube.mp4","instagram":"publish/instagram.mp4"},"kapak":"publish/cover.jpg",
     "baslik":"Karakter 1: Bir dönüm noktası","aciklama":"Örnek etkinliğe uzanan ilk bölüm.",
     "hashtag":["#OrnekEtkinlik","#KarakterDizisi"]}
    """)

    private var paketli: Bool { Self.paketSahneleri.contains(sahne) }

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
        case "anim-surdur-ucretli": asama = .ses; durum = "hata"
        case _ where paketli: asama = .paket; durum = "bitti"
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
        let eskiSunucu = sahne == Self.eskiSunucuSahnesi
        let tamamlananlar = AnimasyonAsamasi.allCases.prefix { $0 != asama }
        let adimlar = (Array(tamamlananlar) + [asama])
            .map { adim in
                let adimDurumu = adim == asama && durum == "hata" ? "hata" : "bitti"
                let kayit = #"{"asama":"\#(adim.rawValue)","durum":"\#(adimDurumu)"}"#
                if eskiSunucu && adim == .karistir {
                    return #"{"asama":"ocr","durum":"hata"},"# + kayit
                }
                return kayit
            }.joined(separator: ",")
        var anahtarlar = stiller.map { "stil-\($0.0)" }
        if asama != .stil { anahtarlar += ["kare-1", "kare-5", "kare-10"] }
        if paketli { anahtarlar += ["youtube", "instagram", "kapak", "final", "contact"] }
        let medya = anahtarlar.map { anahtar in
            #""\#(anahtar)":"/api/bolum/\#(bolum)/medya/\#(anahtar)""#
        }.joined(separator: ",")

        let anlatim = asama == .stil ? #"{"narration":null,"sha":null,"ucret":null}"# : metin
        let eskiDenetimAlani = eskiSunucu ? """
        "ocr":{"durum":"ret","zaman":null,"kare_sayisi":1,"bulgular":[
          {"t":1.25,"metin":"ÖRNEK","tur":"onaysiz","ileti":"Onaylanmamış ekran yazısı bulundu."}
        ]},
        """ : ""
        return Self.coz(AnimasyonBolumu.self, """
        {"bolum":"\(bolum)","kanal":"\(OnizlemeKanallari.animasyon)","sinif":"ornek","asama":"\(asama.rawValue)",
         "durum":"\(durum)","adimlar":[\(adimlar)],"stil":{"oneriler":[\(oneriler)],"secim":\(secim)},
         "metin":\(anlatim),\(eskiDenetimAlani)"medya":{\(medya)}}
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
}
