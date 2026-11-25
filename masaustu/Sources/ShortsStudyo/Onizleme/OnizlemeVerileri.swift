import Foundation
import StudyoCekirdek

/// Yeni önizleme senaryolarının fikstürleri (kodla kurulur; `Ornekler/*.json` değişmez).
/// Video kimlikleri geçerli 11 karakterlik YouTube kimlikleridir; sentetik kare anahtarı da budur.
enum OnizlemeVerileri {
    static let kimlik = "kesif-20261123-a1"
    static let olusturma = "2026-11-23T10:00:00.000Z"

    static let rdr2 = Oyun(ad: "Red Dead Redemption 2", kisaAd: "RDR2", takmaAdlar: ["Red Dead 2"], yayinci: "Rockstar Games")

    private static func video(_ id: String, _ baslik: String, _ kanal: String, sure: Double?) -> Video {
        Video(id: id, url: "https://www.youtube.com/watch?v=\(id)", baslik: baslik, kanal: kanal, kanalKimligi: nil, sure: sure)
    }

    static func konuCok() -> Kesif {
        let konular = [
            Konu(aday: "aday-1", baslik: "Gizemli dağ sesi",
                 aciklama: "Dağın tepesinde duyulan tuhaf ses yıllardır çözülemedi; oyuncular farklı saatlerde farklı tonlar duyduğunu söylüyor.",
                 videolar: [video("kQ3vN8xTz1A", "Mountain sound explained", "Kanal A", sure: 312.5),
                            video("w7Hd2LpR_9c", "The humming peak", "Kanal B", sure: 188),
                            video("Bn4yE6sUo0M", "Ghost sound compilation", "Kanal C", sure: 241)],
                 ekKaynaklar: ["https://example.com/makale", "https://example.com/forum"], videoKaynak: 3, tiklanabilir: true,
                 nedenTiklanamaz: nil, surprizbozan: false, onerilen: true),
            Konu(aday: "aday-2", baslik: "Frozen Pass'in ötesindeki terk edilmiş kabinde bulunan notların, haritadaki gizli işaretlerle ve eski görev günlükleriyle bağlantısı",
                 aciklama: "Kabinin içindeki notlar yan görevlerde hiç anılmayan bir hikâyeyi anlatıyor olabilir. Notlardaki tarihler, oyunun ilk sürümünde kaldırılmış bir görev zincirinin tarihleriyle örtüşüyor ve harita üzerindeki kırmızı işaretler aynı bölgeyi gösteriyor; topluluk bunun bilinçli bir gönderme mi yoksa yarım kalmış bir içerik mi olduğunu hâlâ tartışıyor.",
                 videolar: [video("Fp2gJ5tYq8D", "Cabin notes and the map", "Kanal D", sure: 402),
                            video("Zc9aV1mKx3R", "Cut quest evidence", "Kanal E", sure: 275.5)],
                 ekKaynaklar: [], videoKaynak: 2, tiklanabilir: true, nedenTiklanamaz: nil, surprizbozan: false, onerilen: false),
            Konu(aday: "aday-3", baslik: "Final sahnesindeki saklı karakter",
                 aciklama: "Son görevin kapanışında arka planda duran figür, hikâyenin sonunu baştan açık ediyor.",
                 videolar: [video("hT6uS0bWe4N", "Final scene background", "Kanal F", sure: 154),
                            video("Dr8kP3nLj7X", "Who is standing there", "Kanal G", sure: 96)],
                 ekKaynaklar: ["https://example.com/analiz"], videoKaynak: 2, tiklanabilir: true, nedenTiklanamaz: nil, surprizbozan: true, onerilen: false),
            Konu(aday: "aday-4", baslik: "Gece yarısı değişen radyo yayını",
                 aciklama: "Bazı bölgelerde radyo gece yarısından sonra başka bir kanala kayıyor; süre bilgisi kaynaklarda verilmemiş.",
                 videolar: [video("Ym1eC5vGa2Q", "Radio switches at midnight", "Kanal H", sure: nil),
                            video("Ut3oI9fHs6Z", "Strange radio signal", "Kanal I", sure: nil)],
                 ekKaynaklar: [], videoKaynak: 2, tiklanabilir: true, nedenTiklanamaz: nil, surprizbozan: false, onerilen: false),
            Konu(aday: "aday-5", baslik: "Nehir kıyısındaki ayak izleri",
                 aciklama: "Yalnız tek bir videoda gösterilen izlerin gerçek olup olmadığı doğrulanamadı.",
                 videolar: [video("Lv0xB4dNk8W", "Footprints by the river", "Kanal J", sure: 63)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "yalnız bir kaynak var", surprizbozan: false, onerilen: false),
            Konu(aday: "aday-6", baslik: "Madenin içindeki ses kaydı",
                 aciklama: "Kaynaklar sesin nerede başladığı konusunda birbiriyle çelişiyor.",
                 videolar: [video("Gj5nR2wXc9E", "Mine audio log", "Kanal K", sure: 121),
                            video("Pa7sT1yMh3V", "Audio log location", "Kanal K", sure: 87)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "kaynaklar çelişiyor", surprizbozan: false, onerilen: false),
            Konu(aday: "aday-7", baslik: "Silinmiş görev diyalogları",
                 aciklama: "Oyun dosyalarında kalan diyalogların hangi göreve ait olduğu bilinmiyor.",
                 videolar: [video("Ef4lQ8oZb6U", "Deleted dialogue files", "Kanal L", sure: nil)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "yalnız bir kaynak var", surprizbozan: false, onerilen: false),
        ]
        return kesif(durum: .konuBekliyor, konular: konular,
                     reddedilen: [Reddedilen(baslik: "Eski konu", neden: "zaten işlendi"), Reddedilen(baslik: "Kayıp kamp", neden: "kaynaklar güvenilir değil")])
    }

    static func konuBos() -> Kesif {
        let konular = [
            Konu(aday: "aday-1", baslik: "Köprü altındaki işaret",
                 aciklama: "Tek videoda geçen işaretin ne anlama geldiği bilinmiyor.",
                 videolar: [video("Rd2hY7kNs5T", "Sign under the bridge", "Kanal A", sure: 74)],
                 ekKaynaklar: [], videoKaynak: 1, tiklanabilir: false, nedenTiklanamaz: "yalnız bir kaynak var", surprizbozan: false, onerilen: false),
            Konu(aday: "aday-2", baslik: "Harita kenarındaki görünmez duvar",
                 aciklama: "Birkaç oyuncu aynı noktada engellendiğini söylüyor ama kayıt yok.",
                 videolar: [], ekKaynaklar: ["https://example.com/forum"], videoKaynak: 0, tiklanabilir: false,
                 nedenTiklanamaz: "video kaynağı yok", surprizbozan: false, onerilen: false),
        ]
        return kesif(durum: .konuBekliyor, konular: konular,
                     reddedilen: [Reddedilen(baslik: "Eski konu", neden: "zaten işlendi")])
    }

    static func oyunSecimi() -> Kesif {
        Kesif(kimlik: kimlik, girdi: "gta", durum: .oyunBekliyor, oyun: nil,
              belirsiz: [Belirsiz(ad: "Grand Theft Auto V", aciklama: "2013, Rockstar North"),
                         Belirsiz(ad: "Grand Theft Auto VI", aciklama: "çıkış bekleniyor, Rockstar Games"),
                         Belirsiz(ad: "Grand Theft Auto: San Andreas", aciklama: "2004, Rockstar North")],
              olusturma: olusturma)
    }

    static func turUzun() -> Kesif {
        let oyun = Oyun(ad: "The Legend of Zelda: Tears of the Kingdom", kisaAd: "TotK", takmaAdlar: [], yayinci: "Nintendo")
        let turler = [
            KesifTuru(anahtar: "easter-egg", ad: "Easter egg", aciklama: "Gizli göndermeler ve saklı ayrıntılar", kilitli: false),
            KesifTuru(anahtar: "gizem", ad: "Gizem ve çözülmemiş sırlar", aciklama: "Topluluğun yıllardır çözemediği, oyun içinde kanıtı olan ama açıklaması bulunmayan olaylar ve yerler", kilitli: false),
            KesifTuru(anahtar: "hata", ad: "Hata ve glitch", aciklama: "Oyunun beklenmedik davrandığı anlar", kilitli: true),
            KesifTuru(anahtar: "kesilen", ad: "Kesilmiş içerik", aciklama: "Dosyalarda kalan ama oyuna girmeyen görevler, sesler ve modeller", kilitli: true),
            KesifTuru(anahtar: "hizli", ad: "Hız koşusu ve kestirmeler", aciklama: "Oyunu olması gerekenden çok daha kısa sürede bitiren yöntemler", kilitli: true),
            KesifTuru(anahtar: "kurgu", ad: "Hikâye kuramları", aciklama: "Oyuncuların hikâye hakkındaki kanıta dayalı yorumları", kilitli: true),
        ]
        return Kesif(kimlik: kimlik, girdi: "zelda totk", durum: .turBekliyor, oyun: oyun, turler: turler, olusturma: olusturma)
    }

    private static func kesif(durum: KesifDurumu, konular: [Konu], reddedilen: [Reddedilen]) -> Kesif {
        Kesif(kimlik: kimlik, girdi: "rdr2", durum: durum, oyun: rdr2,
              turler: [KesifTuru(anahtar: "gizem", ad: "Gizem", aciklama: "Çözülmemiş gizemler", kilitli: false)],
              secilenTur: "gizem", konular: konular, reddedilen: reddedilen, oturum: "oturum-1", olusturma: olusturma)
    }
}
