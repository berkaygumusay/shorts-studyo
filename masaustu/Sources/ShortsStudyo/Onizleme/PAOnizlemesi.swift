import SwiftUI
import StudyoCekirdek

struct PAOnizlemesi: View {
    enum Sahne: String, CaseIterable {
        case ana = "pa-ana", dosyali = "pa-ana-dosyali", vurus = "pa-vurus", gecici = "pa-vurus-gecici"
        case arastirma = "pa-arastirma", stil = "pa-stil", metin = "pa-metin"
        case onayli = "pa-onayli", sesSigmiyor = "pa-ses-sigmiyor"
        case kontroller = "pa-kontroller", paket = "pa-paket"
        case paketEski = "pa-paket-eski", kunyeDegisti = "pa-kunye-degisti"
        case eski = "pa-eski", kunye = "pa-kunye", oneri = "pa-oneri", geciciVurus = "pa-gecici-vurus"

        var yukseklik: Int {
            switch self {
            case .metin, .paket, .paketEski, .oneri, .arastirma, .sesSigmiyor: 1100
            default: 860
            }
        }

        var ilkBolum: String? {
            switch self {
            case .ana, .dosyali: nil
            case .eski: "s002"
            default: "s005-ornek"
            }
        }

        var asama: PAAsamasi {
            switch self {
            case .ana, .dosyali: .sarki
            case .vurus, .gecici, .geciciVurus: .vurus
            case .arastirma: .arastirma
            case .stil: .stil
            case .metin, .onayli: .ucret
            case .sesSigmiyor: .metin
            case .oneri: .dogrulama
            case .kontroller: .kontroller
            case .kunye, .kunyeDegisti: .kunye
            case .paket, .eski, .paketEski: .paket
            }
        }

        var sorunluCumleler: Set<String> {
            self == .sesSigmiyor ? ["c1-1", "c1-2"] : []
        }

        var durum: String {
            switch self {
            case .paket, .eski: "bitti"
            case .metin, .oneri: "hazir"
            case .onayli: "onayli"
            case .sesSigmiyor, .kontroller, .paketEski, .kunyeDegisti: "hata"
            default: "bekliyor"
            }
        }
    }

    let sahne: Sahne
    let model: StudyoModeli
    @State private var bolum: String?

    init(sahne: Sahne, model: StudyoModeli) {
        self.sahne = sahne
        self.model = model
        _bolum = State(initialValue: sahne.ilkBolum)
    }

    var body: some View {
        Group {
            if let bolum {
                PABolumEkrani(oturum: model.paBolumOturumu(bolum), model: model, onizleme: true,
                              onizlemeSorunluCumleleri: sahne.sorunluCumleler,
                              geri: { self.bolum = nil }).id(bolum)
            } else if let kanal = model.seciliKanal {
                PAAnaEkrani(kanalAdi: kanal.ad, oturum: model.paAnaOturumu(), bolumler: model.paBolumleri,
                            ilkSarki: sahne == .dosyali ? model.paBolumleri.first?.sarki : nil,
                            ilkDosya: sahne == .dosyali ? URL(fileURLWithPath: "/ornek-kayit.m4a") : nil,
                            bolumAcildi: { bolum = $0.kimlik }, bolumuGoster: { bolum = $0.bolum })
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Tema.tuval)
    }
}

enum PAOnizlemeFiksturu {
    static let kanal = Kanal(kimlik: "ornek-pa", ad: "Örnek müzik kanalı", kullaniciAdi: nil, platformlar: ["instagram-reels"],
                             dil: "tr", diller: ["tr"], uretimTuru: "animasyon", logo: nil, renkler: [:], akis: "pa")
    static let yeniBolum = "s006-yeni"
    private static let sha = String(repeating: "a", count: 64)

    private static func sarki(ad: String = "Örnek Şarkı", sanatci: String = "Örnek Sanatçı", yil: Int = 1976) -> [String: Any] {
        ["ad": ad, "sanatci": sanatci, "yil": yil]
    }

    private static func coz<T: Decodable & Sendable>(_ nesne: [String: Any], durum: Int = 200) -> ApiSonuc<T> {
        do {
            let veri = try JSONSerialization.data(withJSONObject: nesne)
            return .tamam(durum: durum, veri: try StudyoJSON.coz(T.self, veri))
        } catch { return .hata(durum: 500, ileti: "Bölüm önizleme fikstürü okunamadı.") }
    }

    static func acildi() -> ApiSonuc<PABolumAcmaYaniti> { coz(["bolum": yeniBolum], durum: 201) }

    static func liste(sahne: PAOnizlemesi.Sahne) -> ApiSonuc<PABolumListesi> {
        func satir(_ bolum: String, eski: Bool, asama: PAAsamasi, durum: String = "bitti", yayinNo: Any) -> [String: Any] {
            ["bolum": bolum, "eski": eski, "asama": asama.rawValue,
             "durum": durum, "guncelleme": "2026-12-04T12:00:00Z",
             "sarki": sarki(ad: eski ? "Örnek Şarkı 2" : "Örnek Şarkı"), "yayin_no": yayinNo]
        }
        let ilkSahne = sahne.ilkBolum == "s005-ornek" ? sahne : nil
        return coz(["bolumler": [
            satir("s005-ornek", eski: false, asama: ilkSahne?.asama ?? .paket, durum: ilkSahne?.durum ?? "bitti",
                  yayinNo: sahne == .kunye ? NSNull() as Any : (sahne == .kunyeDegisti ? 5 : 4)),
            satir("s004-ornek", eski: false, asama: .paket, yayinNo: 3),
            satir("s002", eski: true, asama: .paket, yayinNo: 2),
        ]])
    }

    static func bolum(_ kimlik: String, sahne: PAOnizlemesi.Sahne) -> ApiSonuc<PABolumu> {
        let eski = kimlik == "s002"
        let yeni = kimlik == yeniBolum
        let etkinSahne = kimlik == sahne.ilkBolum ? sahne : nil
        let asama: PAAsamasi = yeni ? .sarki : etkinSahne?.asama ?? .paket
        let gecici = sahne == .gecici || sahne == .geciciVurus
        let durum = etkinSahne?.durum ?? (asama == .paket ? "bitti" : "bekliyor")
        let tamam = asama == .paket && durum == "bitti"
        let paketEski = etkinSahne == .paketEski || etkinSahne == .kunyeDegisti
        let akistakiYeri = PAAsamasi.allCases.firstIndex(of: asama) ?? 0
        let gorunenAdimlar = PAAsamasi.allCases.prefix(akistakiYeri + 1)
        let adimlar = eski ? [] : PAAsamasi.allCases.enumerated().map { sira, adim in
            ["asama": adim.rawValue, "durum": sira < akistakiYeri || tamam ? "bitti" : sira == akistakiYeri ? durum : "bekliyor"]
        }
        let dosya: [String: Any] = ["ad": "ornek-kayit.m4a", "tur": "m4a", "boyut_bayt": 921_600, "sure_sn": 63.4,
                                     "ornekleme_hz": 48_000, "kanal_sayisi": 2]
        var sarki = sarki(ad: eski ? "Örnek Şarkı 2" : "Örnek Şarkı")
        sarki["dosya"] = gecici || eski || yeni ? NSNull() as Any : dosya
        let stiller = !eski && gorunenAdimlar.contains(.stil) ? stilOnerileri(bolum: kimlik) : []
        let stilSecimi = asama != .stil ? stiller.first.map { stil -> [String: Any] in
            var secim = stil
            secim["secen"] = "kullanici"; secim["tarih"] = "2026-12-04T12:00:00Z"
            secim.removeValue(forKey: "ornek")
            secim.removeValue(forKey: "gerekce")
            return secim
        } : nil
        var anahtarlar = tamam ? ["final", "kapak", "contact"] : []
        let yerel = eski || yeni ? [] : (tamam ? ["onizleme", "vurus-tik"] : ["vurus-tik"])
        anahtarlar += stiller.filter { $0["ornek"] is String }.compactMap { ($0["id"] as? String).map { "stil-\($0)" } }
        anahtarlar += yerel
        // Araştırma görünümü, mevcut metne sahip bir bölümde iki olgu grubunu da gösterir.
        let metinVar = !eski && (gorunenAdimlar.contains(.metin) || etkinSahne == .arastirma)
        let sorunluCumleler = etkinSahne?.sorunluCumleler ?? []
        let paketYayinNo = kimlik == "s004-ornek" ? 3 : 4
        let yayinNo: Int? = eski ? 2 : etkinSahne == .kunyeDegisti ? 5 : (tamam || paketEski ? paketYayinNo : nil)
        let paket: [String: Any] = [
            "caption": """
            Bir tema, iki farklı tını.

            Biliyor muydunuz? Kayıt oturumu bir günde tamamlandı.

            Kaynaklar
            https://arsiv.example/ornek
            https://kunye.example/ornek

            #ÖrnekKayıt
            """,
            "alt_text": "Koyu zeminde iç içe plak çizgileri ve açık renkli şarkı başlığı.",
            "yayin_no": paketYayinNo, "eski": paketEski,
        ]
        return coz([
            "bolum": kimlik, "kanal": kanal.kimlik, "akis": "pa", "eski": eski, "asama": asama.rawValue, "durum": durum,
            "adimlar": adimlar, "sarki": sarki,
            "kunye": ["yayin_no": yayinNo.map { $0 as Any } ?? NSNull(), "onerilen": etkinSahne == .kunyeDegisti ? 6 : 5],
            "vurus": eski || yeni ? NSNull() as Any : vurus(gecici: gecici),
            "olgular": !eski && gorunenAdimlar.contains(.arastirma)
                ? olgular(ekranDisiOrnekler: etkinSahne == .arastirma || tamam || paketEski) : [],
            "kontroller": eski || !(tamam || paketEski || asama == .kontroller) ? [] : kontroller(tamam: tamam || paketEski),
            "stil": ["oneriler": stiller, "secim": stilSecimi.map { $0 as Any } ?? NSNull()],
            "metin": metinVar ? metin(kisaButce: etkinSahne == .metin, oneriVar: etkinSahne == .oneri,
                                      sesli: gorunenAdimlar.contains(.ses) || !sorunluCumleler.isEmpty,
                                      sorunluCumleler: sorunluCumleler) : NSNull() as Any,
            "medya": Dictionary(uniqueKeysWithValues: anahtarlar.map { ($0, "/api/bolum/\(kimlik)/medya/\($0)") }),
            "yerel_medya": yerel, "paket": (tamam || paketEski) && !eski ? paket : NSNull() as Any,
        ])
    }

    private static func vurus(gecici: Bool) -> [String: Any] {
        let son = gecici ? 64.0 * 60 / 74 : 52.1
        let vuruslar: [[String: Any]] = (0..<64).map { sira in
            let oran = Double(sira) / 64
            let kayma = gecici ? 0 : 0.015 * sin(2 * Double.pi * oran)
            return ["t": son * (oran + kayma), "olcu_basi": sira.isMultiple(of: 4)]
        }
        return ["gecici": gecici, "bpm": gecici ? 74 as Any : NSNull(), "tempo": gecici ? "sabit" : "degisken",
                "olcu_sayisi": 16, "vokal_giris_sn": gecici ? NSNull() as Any : son,
                "segment": ["bas_sn": 0, "son_sn": son, "ad": gecici ? "tahmini giriş" : "sözsüz giriş"], "vuruslar": vuruslar]
    }

    private static func olgular(ekranDisiOrnekler: Bool) -> [[String: Any]] {
        func olgu(_ id: String, _ metin: String, _ tur: String, _ alanlar: [String], _ dogrulama: [String: String]) -> [String: Any] {
            ["id": id, "metin": metin, "tur": tur, "kaynaklar": alanlar.map { ["alan": $0, "url": "https://\($0)/ornek"] },
             "bagimsiz_kaynak": alanlar.count, "dogrulama": dogrulama]
        }
        var olgular = [
            olgu("yil", "Örnek kayıt 1976’da yayımlandı.", "tarihce", ["arsiv.example", "kunye.example"], ["durum": "gecti"]),
            olgu("giris", "Sözsüz girişte ikinci bir çalgı ilk temaya katılır.", "sarki_icerigi", ["kayit.example"], ["durum": "gecti"]),
            olgu("yorum", "Girişin bekleyiş hissi uyandırdığı ileri sürülüyor.", "yorum", ["dergi.example"],
                 ["durum": "oneri", "oneri": "Girişte temanın yavaşça genişlediğini anlat."]),
        ]
        if ekranDisiOrnekler {
            olgular.insert(olgu("kulup", "İlk icranın bir müzik kulübünde yapıldığı ileri sürülüyor.", "tarihce",
                                ["dergi.example"], ["durum": "ret"]), at: 0)
            olgular.insert(olgu("oturum", "Kayıt oturumu bir günde tamamlandı.", "tarihce",
                                ["arsiv.example", "kunye.example"], ["durum": "gecti"]), at: 3)
        }
        return olgular
    }

    private static func stilOnerileri(bolum: String) -> [[String: Any]] {
        func stil(_ id: String, _ ad: String, _ gerekce: String, _ zemin: String, _ murekkep: String, _ vurgu: String,
                  yaziTipi: String, ornekVar: Bool = true) -> [String: Any] {
            ["id": id, "ad": ad, "gerekce": gerekce, "palet": ["zemin": zemin, "murekkep": murekkep, "vurgu": vurgu],
             "lemo_stil": id, "yazi_tipi": yaziTipi, "ornek": ornekVar ? "/api/bolum/\(bolum)/medya/stil-\(id)" : NSNull() as Any]
        }
        return [
            stil("plak", "Plak olukları", "İç içe çizgiler ritmin katmanlarını gösterir.", "#111112", "#BFBFC4", "#646469",
                 yaziTipi: "Archivo"),
            stil("baski", "Katmanlı baskı", "Baskı yüzeyleri yeni çalgının temaya katılışını gösterir.", "#181819", "#D4D4D8", "#77777C",
                 yaziTipi: "Cinzel"),
            stil("ses-izi", "Ses izi", "Aralıklı çizgiler, sakin girişten dolgun tınıya geçişi taşır.", "#0C0C0D", "#F0F0F2", "#929298",
                 yaziTipi: "IM Fell English", ornekVar: false),
        ]
    }

    private static func metin(kisaButce: Bool, oneriVar: Bool, sesli: Bool, sorunluCumleler: Set<String>) -> [String: Any] {
        let gruplar: [(String, [(String, String)])] = [
            ("baslik", [("Örnek Şarkı tek bir çalgıyla açılır.", "giris"), ("İkinci çalgıyla aynı tema yeni bir renk kazanır.", "giris")]),
            ("tarihce", [("Örnek Sanatçı bu kaydı 1976’da yayımladı.", "yil"), ("İlk basımın künyesinde 1976 yazıyor.", "yil")]),
            ("anlam", [("Girişte tema yavaşça genişler.", "giris"), ("Çalgılar birbirine eklenince anlatıda bekleyiş duygusu oluşur.", oneriVar ? "yorum" : "giris")]),
            ("kapanis", [("Dönüp ilk ölçüyü yeniden dinle.", "giris")]),
        ]
        var satirlar: [[String: Any]] = []
        var ekranlar: [[String: Any]] = []
        var karakter = 0
        for (sira, grup) in gruplar.enumerated() {
            var cumleler: [[String: Any]] = []
            for (indis, (metin, olgu)) in grup.1.enumerated() {
                let id = "c\(sira + 1)-\(indis + 1)"
                let sure = kisaButce && sira == 2 && indis == 1 ? 4.2 : Double(7)
                let ses = sorunluCumleler.contains(id) ? 7.2 + Double(indis) * 0.4 : 3.2
                let okumaSuresi = Double(metin.count) / 12 + 1
                let gereken = sesli ? max(okumaSuresi, ses + 0.3) : okumaSuresi
                let dogrulama = olgu == "yorum" ? ["durum": "oneri", "oneri": "Çalgılar birbirine eklenince giriş yavaşça genişler.",
                                                    "oneri_sha256": sha] : ["durum": "gecti"]
                satirlar.append(["id": id, "text": metin, "facts": [olgu]])
                var cumle: [String: Any] = ["id": id, "metin": metin, "kelime": metin.split(separator: " ").count, "sure_sn": sure,
                                            "gereken_sn": gereken, "sigiyor": sure >= gereken, "olgular": [olgu], "dogrulama": dogrulama]
                if sesli { cumle["ses_sn"] = ses }
                cumleler.append(cumle)
                karakter += metin.count
            }
            ekranlar.append(["bolum": grup.0, "ekran": 1, "olcu_bas": sira * 3 + 1, "olcu_sayisi": 3, "cumleler": cumleler])
        }
        return ["narration": ["baslik": "Örnek Şarkı", "lines": satirlar], "okunus": NSNull(), "sha": sha,
                "sha_girdileri": ["script/narration.json"], "ekranlar": ekranlar,
                "ucret": ["ucretli_karakter": karakter, "onbellek_karakter": 0, "tahmini_tutar": NSNull()]]
    }

    private static func kontroller(tamam: Bool) -> [[String: String]] {
        let temel = [
            ["ad": "check", "durum": "gecti", "ileti": "Ekran metni ve güvenli alan uygun."],
            ["ad": "beatcheck", "durum": tamam ? "gecti" : "kaldi", "ileti": tamam ? "Vuruş hizası uygun." : "Anlatım ölçü başına denk gelmedi."],
            ["ad": "factlint", "durum": "gecti", "ileti": "Olgu kaynakları doğrulandı."],
            ["ad": "motioncheck", "durum": tamam ? "gecti" : "uyari", "ileti": tamam ? "Sahne hareketi uygun." : "Bir geçiş elle incelenebilir."],
            ["ad": "voicecheck", "durum": tamam ? "gecti" : "kosmadi", "ileti": tamam ? "Anlatım izi uygun." : "Ses denetimi bekliyor."],
            ["ad": "teslimcheck", "durum": tamam ? "gecti" : "kosmadi", "ileti": tamam ? "Teslim dosyaları hazır." : "Teslim dosyaları bekleniyor."],
        ]
        return tamam ? temel : temel + [["ad": "ek-denetim", "durum": "gecti", "ileti": "Ek denetim geçti."]]
    }
}
