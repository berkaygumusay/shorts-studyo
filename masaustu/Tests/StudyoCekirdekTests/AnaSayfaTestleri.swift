import Foundation
import Testing
@testable import StudyoCekirdek

// MARK: Sınıflayıcı: her kayıt tek bölümde

struct KenarBolumTestleri {
    static let tumKesifDurumlari: [KesifDurumu] = [.calisiyor, .oyunBekliyor, .turBekliyor, .taraniyor, .konuBekliyor, .hata]
    static let tumIsDurumlari: [IsDurumu] = [.sirada, .calisiyor, .bekliyor, .bitti, .hata, .goruntuYetersiz, .durduruldu, .yarida]
    static let tumAsamalar: [Asama] = [.hazirlik, .metinOnayi, .uretim, .bitti]

    @Test func kesifDurumlari_bolumlere() {
        let beklenen: [KesifDurumu: KenarBolumu] = [
            .calisiyor: .suren, .taraniyor: .suren,
            .oyunBekliyor: .bekleyen, .turBekliyor: .bekleyen, .konuBekliyor: .bekleyen,
            .hata: .tamamlanmayan,
        ]
        #expect(beklenen.count == Self.tumKesifDurumlari.count)
        for d in Self.tumKesifDurumlari { #expect(kesifBolumu(d) == beklenen[d], "\(d)") }
        // İşi başlamış keşif yalnız konu seçilmişse (konu_bekliyor) geçmişe düşer; diğer durumlar kendi bölümünde kalır.
        for d in Self.tumKesifDurumlari { #expect(kesifBolumu(d, isiVar: true) == (d == .konuBekliyor ? .gecmis : beklenen[d]), "\(d)") }
    }

    @Test func isDurumlari_bolumlere_ve_tuhaf_birlesim() {
        for a in Self.tumAsamalar {
            for d in [IsDurumu.sirada, .calisiyor] { #expect(isBolumu(durum: d, asama: a) == .suren) }
            for d in [IsDurumu.hata, .goruntuYetersiz, .durduruldu, .yarida] { #expect(isBolumu(durum: d, asama: a) == .tamamlanmayan) }
            #expect(isBolumu(durum: .bitti, asama: a) == .video)
        }
        // İnsan yalnız metin onayında beklenir; başka aşamada `bekliyor` sürüyor sayılır.
        #expect(isBolumu(durum: .bekliyor, asama: .metinOnayi) == .bekleyen)
        for a in [Asama.hazirlik, .uretim, .bitti] { #expect(isBolumu(durum: .bekliyor, asama: a) == .suren) }
    }

    @Test func her_kayit_tek_bolumde_hicbiri_kaybolmaz() {
        var kesifler: [KesifOzeti] = []
        for (n, d) in Self.tumKesifDurumlari.enumerated() {
            kesifler.append(KesifOzeti(kimlik: "k\(n)", girdi: "x", durum: d, oyun: ornekOyun, olusturma: "2026-11-23T10:0\(n):00.000Z"))
        }
        var isler: [IsOzeti] = []
        for d in Self.tumIsDurumlari { for a in Self.tumAsamalar { isler.append(isOzetiOrnegi(ad: "is-\(d.rawValue)-\(a.rawValue)", durum: d, asama: a)) } }
        let paketler = [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")]
        let d = durumOrnegi(kesifler: kesifler, isler: isler)
        let b = kenarBolumleri(durum: d, paketler: paketler)
        let toplam = kesifler.count + isler.count + paketler.count
        #expect(b.tumu.count == toplam)
        #expect(Set(b.tumu.map(\.rota)).count == toplam)   // tekrar yok
        for b1 in KenarBolumu.allCases { #expect(b.kayitlar(b1).allSatisfy { $0.bolum == b1 }) }
        // Her kaydın bölümü sınıflayıcıyla aynı.
        for k in b.tumu {
            switch k.rota {
            case .kesif(let id): #expect(k.bolum == kesifBolumu(kesifler.first { $0.kimlik == id }!.durum, isiVar: isler.contains { $0.kesif == id }))
            case .isKaydi(let ad): let i = isler.first { $0.ad == ad }!; #expect(k.bolum == isBolumu(durum: i.durum, asama: i.asama))
            case .paket: #expect(k.bolum == .video)
            case .ana, .yeni, .galeri: Issue.record("kayıt rotası ana/yeni/galeri olamaz")
            case .karsilastir: Issue.record("kayıt rotası karşılaştırma olamaz")
            case .kitaplik: Issue.record("kayıt rotası kitaplık olamaz")
            case .yapilacaklar: Issue.record("kayıt rotası yapılacaklar olamaz")
            case .seri, .bolum: Issue.record("kesit kaydı animasyon rotasında olamaz")
            }
        }
    }

    @Test func isi_baslamis_kesif_gecmise_gider_bekleyende_kalmaz() {
        func k(_ id: String) -> KesifOzeti { KesifOzeti(kimlik: id, girdi: "x", durum: .konuBekliyor, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z") }
        let isYok = kenarBolumleri(durum: durumOrnegi(kesifler: [k("k1")]), paketler: [])
        #expect(isYok.bekleyen.map(\.rota) == [.kesif("k1")] && isYok.gecmis.isEmpty)
        let isVar = kenarBolumleri(durum: durumOrnegi(kesifler: [k("k1")], isler: [isOzetiOrnegi(ad: "is-a", kesif: "k1")]), paketler: [])
        #expect(isVar.bekleyen.isEmpty && isVar.gecmis.map(\.rota) == [.kesif("k1")])
        let iki = kenarBolumleri(durum: durumOrnegi(kesifler: [k("k1"), k("k2")],
                                                    isler: [isOzetiOrnegi(ad: "is-a", kesif: "k1"), isOzetiOrnegi(ad: "is-b", kesif: "k1")]), paketler: [])
        #expect(iki.gecmis.map(\.rota) == [.kesif("k1")] && iki.bekleyen.map(\.rota) == [.kesif("k2")])   // iki iş tek satır
        // Geçmiş en altta, ana sayfada yok, palette aranır.
        #expect(KenarBolumu.allCases.last == .gecmis && KenarBolumu.gecmis.baslik == "Geçmiş keşifler")
        let d = durumOrnegi(kesifler: [k("k1")], isler: [isOzetiOrnegi(ad: "is-a", kesif: "k1")])
        let a = anaSayfa(durum: d, paketler: [])
        #expect(a.bekleyenler.isEmpty && !a.bos == true)
        #expect(!(a.bekleyenler + a.surenler + a.tamamlanmayanlar + a.sonVideolar).contains { $0.rota == .kesif("k1") })
        #expect(paletKayitlari(durum: d, isPaketi: nil).contains { $0.eylem == .git(.kesif("k1")) && $0.grup == .gecmis })   // ayrı "Geçmiş keşifler" grubu
    }

    @Test func isi_olan_tur_bekleyen_kesif_bekleyende_kalir_gecmis_etiketi_konu_secildi() {
        func k(_ id: String, _ d: KesifDurumu) -> KesifOzeti { KesifOzeti(kimlik: id, girdi: "x", durum: d, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z") }
        let d = durumOrnegi(kesifler: [k("t", .turBekliyor), k("o", .oyunBekliyor), k("e", .hata), k("g", .konuBekliyor)],
                            isler: ["t", "o", "e", "g"].map { isOzetiOrnegi(ad: "is-\($0)", kesif: $0) })
        let b = kenarBolumleri(durum: d, paketler: [])
        #expect(Set(b.bekleyen.map(\.rota)) == [.kesif("t"), .kesif("o")])
        #expect(b.tamamlanmayan.contains { $0.rota == .kesif("e") })
        #expect(b.gecmis.map(\.rota) == [.kesif("g")] && b.gecmis[0].durum == "konu seçildi")
        // Palet: aynı durum yazısı, ayrı "Geçmiş keşifler" grubu.
        let p = paletKayitlari(durum: d, isPaketi: nil)
        let g = p.first { $0.eylem == .git(.kesif("g")) }
        #expect(g?.grup == .gecmis && g?.sag == "konu seçildi" && PaletGrubu.gecmis.baslik == "Geçmiş keşifler")
        #expect(p.first { $0.eylem == .git(.kesif("t")) }?.grup == .bekleyen)
        #expect(paletGruplari(p).map(\.grup).contains(.gecmis))
    }

    @Test func palet_durum_yazisi_kenarla_ayni_kaynaktan_sira_dahil() {
        let d = durumOrnegi(isler: [isOzetiOrnegi(ad: "is-a", durum: .calisiyor), isOzetiOrnegi(ad: "is-b", durum: .sirada), isOzetiOrnegi(ad: "is-c", durum: .sirada)],
                            calisan: "is:is-a", bekleyenler: ["yaz:x", "is:is-b", "is:is-c"])
        let kenar = kenarBolumleri(durum: d, paketler: []).tumu
        let palet = paletKayitlari(durum: d, isPaketi: nil)
        for k in kenar { #expect(palet.first { $0.eylem == k.eylem }?.sag == k.durum, "\(k.rota)") }
        #expect(palet.first { $0.eylem == .git(.isKaydi("is-c")) }?.sag == siraYazisi(2) && siraYazisi(2) == "sırada · 2")
        #expect(kenar.first { $0.rota == .isKaydi("is-c") }?.kayitIsareti == .sirada)
    }

    @Test func yinelenen_kesif_ve_palet_kayitlari_tek_satir() {
        let e = KesifOzeti(kimlik: "k1", girdi: "x", durum: .turBekliyor, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z")
        let d = durumOrnegi(kesifler: [e, e], isler: [isOzetiOrnegi(ad: "is-a"), isOzetiOrnegi(ad: "is-a")])
        #expect(kenarBolumleri(durum: d, paketler: []).tumu.count == 2)
        let p = PaketOzeti(kimlik: "2026-11-21-b", ad: "b", tarih: "2026-11-21")
        let k = paletKayitlari(durum: d, isPaketi: nil, paketler: [p, p])
        #expect(k.filter { $0.eylem == .git(.kesif("k1")) }.count == 1 && k.filter { $0.eylem == .git(.isKaydi("is-a")) }.count == 1)
        #expect(k.filter { $0.eylem == .git(.paket("2026-11-21-b")) }.count == 1)
    }

    @Test func paket_gunu_yerel_baslangic_gecersiz_tarih_nil() {
        let g = paketTarihiZamani("2026-11-21")
        #expect(g == Calendar.current.date(from: DateComponents(year: 2026, month: 11, day: 21)))
        #expect(paketTarihiZamani("2026-13-45") == nil && paketTarihiZamani("2026-02-30") == nil && paketTarihiZamani("bozuk") == nil)
    }

    @Test func bos_bolum_gizli_hic_kayit_yok() {
        let b = kenarBolumleri(durum: nil, paketler: [])
        #expect(b.bos && b.dolular.isEmpty)
        let d = durumOrnegi(isler: [isOzetiOrnegi(ad: "is-a", durum: .bitti, asama: .bitti)])
        let c = kenarBolumleri(durum: d, paketler: [])
        #expect(c.dolular.map(\.bolum) == [.video])
        #expect(c.bekleyen.isEmpty && c.suren.isEmpty && c.tamamlanmayan.isEmpty)
    }

    @Test func suren_calisan_once_sonra_sira_sonra_digerleri() {
        let d = durumOrnegi(
            kesifler: [KesifOzeti(kimlik: "k1", girdi: "x", durum: .taraniyor, oyun: ornekOyun, olusturma: "2026-11-23T08:00:00.000Z")],
            isler: [
                isOzetiOrnegi(ad: "is-yeni", kesif: "kx", guncelleme: "2026-11-23T12:00:00.000Z", durum: .calisiyor),
                isOzetiOrnegi(ad: "is-sira2", kesif: "kx", guncelleme: "2026-11-23T09:00:00.000Z", durum: .sirada),
                isOzetiOrnegi(ad: "is-calisan", kesif: "kx", guncelleme: "2026-11-23T07:00:00.000Z", durum: .calisiyor),
                isOzetiOrnegi(ad: "is-sira1", kesif: "kx", guncelleme: "2026-11-23T06:00:00.000Z", durum: .sirada),
            ],
            calisan: "is:is-calisan", bekleyenler: ["yaz:is-x", "is:is-sira1", "is:is-sira2"])
        let b = kenarBolumleri(durum: d, paketler: [])
        #expect(b.suren.map(\.rota) == [.isKaydi("is-calisan"), .isKaydi("is-sira1"), .isKaydi("is-sira2"), .isKaydi("is-yeni"), .kesif("k1")])
        // `yaz:` satırı sıra numarasını kaydırmaz.
        #expect(b.suren[1].durum == "sırada · 1" && b.suren[2].durum == "sırada · 2")
        #expect(b.suren[0].durum == "üretimde")
    }

    @Test func yeniden_en_yeni_once_ve_paket_tarihleri() {
        let d = durumOrnegi(isler: [
            isOzetiOrnegi(ad: "is-eski", guncelleme: "2026-11-20T10:00:00.000Z", durum: .bitti, asama: .bitti),
            isOzetiOrnegi(ad: "is-yeni", guncelleme: "2026-11-23T10:00:00.000Z", durum: .bitti, asama: .bitti),
        ])
        let paketler = [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21"),
                        PaketOzeti(kimlik: "2026-11-14-ufo-ornek", ad: "ufo-ornek", tarih: "2026-11-14")]
        let b = kenarBolumleri(durum: d, paketler: paketler)
        #expect(b.videolar.map(\.rota) == [.isKaydi("is-yeni"), .paket("2026-11-21-bigfoot"), .isKaydi("is-eski"), .paket("2026-11-14-ufo-ornek")])
        // Kare kaynağı: iş medyası ya da paket medyası.
        #expect(b.videolar[0].kare == .isKaydi("is-yeni") && b.videolar[1].kare == .paket("2026-11-21-bigfoot"))
        // Bitmemiş kaydın karesi yok.
        let s = kenarBolumleri(durum: durumOrnegi(isler: [isOzetiOrnegi(ad: "is-s", durum: .calisiyor)]), paketler: [])
        #expect(s.suren[0].kare == nil)
    }

    @Test func ayni_video_iki_kez_gorunmez() {
        let p = PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")
        let b = kenarBolumleri(durum: durumOrnegi(isler: [isOzetiOrnegi(ad: "is-a", durum: .bitti, asama: .bitti), isOzetiOrnegi(ad: "is-a", durum: .bitti, asama: .bitti)]),
                               paketler: [p, p])
        #expect(b.videolar.count == 2)   // bir iş + bir paket
        #expect(Set(b.videolar.map(\.rota)).count == 2)
    }

    @Test func bozuk_zamanli_kayit_kaybolmaz_sona_gider() {
        let d = durumOrnegi(isler: [isOzetiOrnegi(ad: "is-bozuk", guncelleme: "bozuk", durum: .hata), isOzetiOrnegi(ad: "is-iyi", guncelleme: "2026-11-23T10:00:00.000Z", durum: .hata)])
        let b = kenarBolumleri(durum: d, paketler: [])
        #expect(b.tamamlanmayan.map(\.rota) == [.isKaydi("is-iyi"), .isKaydi("is-bozuk")])
    }
}

// MARK: Ana sayfa türetimleri

struct AnaSayfaTuretimTestleri {
    private func oyun(_ ad: String, _ kisa: String) -> Oyun { Oyun(ad: ad, kisaAd: kisa, takmaAdlar: [], yayinci: nil) }

    @Test func sonOyunlar_en_yeni_yinelenmez_en_cok_alti() {
        var kesifler: [KesifOzeti] = []
        for n in 1...8 {
            kesifler.append(KesifOzeti(kimlik: "k\(n)", girdi: "g", durum: .konuBekliyor, oyun: oyun("Oyun \(n)", "O\(n)"),
                                       olusturma: "2026-11-\(String(format: "%02d", n))T10:00:00.000Z"))
        }
        kesifler.append(KesifOzeti(kimlik: "kx", girdi: "gta", durum: .oyunBekliyor, oyun: nil, olusturma: "2026-11-30T10:00:00.000Z"))   // tanınmamış: girmez
        var isler = [isOzetiOrnegi(ad: "is-1", guncelleme: "2026-11-25T10:00:00.000Z")]
        isler[0].oyun = oyun("oyun 1", "O1")   // büyük/küçük harf farkı: aynı oyun
        let l = sonOyunlar(durum: durumOrnegi(kesifler: kesifler, isler: isler))
        #expect(l.count == 6)
        #expect(l.map(\.kisaAd) == ["O1", "O8", "O7", "O6", "O5", "O4"])   // O1 işin tarihiyle en yeni
        #expect(Set(l.map { $0.ad.lowercased() }).count == 6)
        #expect(l[0].rota == .yeni(oyun: "oyun 1"))
        #expect(sonOyunlar(durum: nil).isEmpty)
    }

    @Test func bekleyenlerin_eylemi_yalniz_git() {
        let d = durumOrnegi(
            kesifler: [KesifOzeti(kimlik: "k1", girdi: "x", durum: .konuBekliyor, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z"),
                       KesifOzeti(kimlik: "k2", girdi: "x", durum: .turBekliyor, oyun: ornekOyun, olusturma: "2026-11-23T11:00:00.000Z")],
            isler: [isOzetiOrnegi(ad: "is-m", kesif: "kx", durum: .bekliyor, asama: .metinOnayi)])
        let a = anaSayfa(durum: d, paketler: [])
        #expect(a.bekleyenler.count == 3)
        for k in a.bekleyenler { #expect(k.eylem == .git(k.rota)) }
        // Konu kapısı da metin kapısı da bir eylem değil: türün tek eylemi gezinmedir.
        for k in a.bekleyenler + a.surenler + a.tamamlanmayanlar + a.sonVideolar {
            switch k.eylem {
            case .git: break
            case .yeniKesif, .finderdaGoster, .ayarlar: Issue.record("gezinme dışı eylem: \(k)")
            }
        }
        #expect(a.bekleyenler.map(\.rota) == [.kesif("k2"), .isKaydi("is-m"), .kesif("k1")])   // en yeni önce, eşitlikte ada göre
    }

    @Test func sonVideolar_sinirli() {
        let paketler = (1...20).map { PaketOzeti(kimlik: "2026-11-\(String(format: "%02d", $0))-v\($0)", ad: "v\($0)", tarih: "2026-11-\(String(format: "%02d", $0))") }
        let a = anaSayfa(durum: durumOrnegi(), paketler: paketler)
        #expect(a.sonVideolar.count == SON_VIDEO_EN_COK)
        #expect(a.sonVideolar.first?.ad == "v20")
        #expect(!a.bos)
        #expect(anaSayfa(durum: nil, paketler: []).bos)
    }

    @Test func durumTablosu() {
        let d = durumOrnegi()
        let dolu = durumOrnegi(isler: [isOzetiOrnegi(ad: "is-a")])
        let p = [PaketOzeti(kimlik: "2026-11-21-b", ad: "b", tarih: "2026-11-21")]
        #expect(anaSayfaDurumu(durum: nil, ulasilamiyor: false, hata: nil, paketlerYuklendi: false, paketler: []) == .yukleniyor)
        #expect(anaSayfaDurumu(durum: nil, ulasilamiyor: false, hata: "sunucu hatası", paketlerYuklendi: false, paketler: []) == .hata("sunucu hatası"))
        #expect(anaSayfaDurumu(durum: nil, ulasilamiyor: true, hata: nil, paketlerYuklendi: false, paketler: []) == .hata(KabukUyarilari.ULASILAMIYOR))
        #expect(anaSayfaDurumu(durum: d, ulasilamiyor: false, hata: nil, paketlerYuklendi: false, paketler: []) == .yukleniyor)   // paketler gelmeden boş denmez
        #expect(anaSayfaDurumu(durum: d, ulasilamiyor: false, hata: nil, paketlerYuklendi: true, paketler: []) == .bos)
        #expect(anaSayfaDurumu(durum: d, ulasilamiyor: false, hata: nil, paketlerYuklendi: true, paketler: p) == .dolu)
        #expect(anaSayfaDurumu(durum: dolu, ulasilamiyor: false, hata: nil, paketlerYuklendi: false, paketler: []) == .dolu)
        // Durum varken bağlantı kesilse de içerik kalır (uyarıyı kabuk verir).
        #expect(anaSayfaDurumu(durum: dolu, ulasilamiyor: true, hata: nil, paketlerYuklendi: true, paketler: []) == .dolu)
    }

    @Test func yalniz_tamamlanmayanlar_ve_gecmis_kesifler_ana_sayfayi_doldurmaz() {
        let hataliIs = isOzetiOrnegi(ad: "is-hata", kesif: "k1", durum: .hata)
        let yalnizHata = durumOrnegi(isler: [hataliIs])
        #expect(anaSayfaDurumu(durum: yalnizHata, ulasilamiyor: false, hata: nil, paketlerYuklendi: true, paketler: []) == .bos)

        let kesif = KesifOzeti(kimlik: "k1", girdi: "x", durum: .konuBekliyor, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z")
        let gecmisle = durumOrnegi(kesifler: [kesif], isler: [hataliIs])
        #expect(anaSayfaDurumu(durum: gecmisle, ulasilamiyor: false, hata: nil, paketlerYuklendi: true, paketler: []) == .bos)

        let video = isOzetiOrnegi(ad: "is-video", durum: .bitti, asama: .bitti)
        let videoyla = durumOrnegi(kesifler: [kesif], isler: [hataliIs, video])
        #expect(anaSayfaDurumu(durum: videoyla, ulasilamiyor: false, hata: nil, paketlerYuklendi: true, paketler: []) == .dolu)
    }

    @Test func rotaAna_ekran_serit_baslik() {
        #expect(ekranSec(rota: .ana, kesif: nil, is: nil) == .ana)
        #expect(!adimSeridiGorunur(rota: .ana))
        #expect(adimSeridiKonumu(rota: .ana, kesif: nil, is: nil) == 0)
        #expect(seritKonumuOzetten(rota: .ana, durum: nil) == 0)
        #expect(konumBasligi(rota: .ana, durum: nil) == "Ana sayfa")
    }
}

// MARK: Palet

struct PaletKayitTestleri {
    private func ornek() -> (DurumYaniti, [PaketOzeti]) {
        (durumOrnegi(
            kesifler: [KesifOzeti(kimlik: "k1", girdi: "rdr2", durum: .konuBekliyor, oyun: ornekOyun, olusturma: "2026-11-23T10:00:00.000Z")],
            isler: [isOzetiOrnegi(ad: "is-a", kesif: "kx", durum: .calisiyor), isOzetiOrnegi(ad: "is-b", kesif: "kx", durum: .bitti, asama: .bitti), isOzetiOrnegi(ad: "is-c", kesif: "kx", durum: .hata)]),
         [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")])
    }

    @Test func gruplar_sabit_sirada_ve_bos_grup_yok() {
        let (d, p) = ornek()
        let k = paletKayitlari(durum: d, isPaketi: (ad: "is-b", paket: "/p/kanallar/easter-egg-lab/inceleme/is-b"), paketler: p)
        let g = paletGruplari(k)
        #expect(g.map(\.grup) == [.git, .bekleyen, .isler, .videolar, .komutlar])
        #expect(g.map { $0.grup.baslik } == ["Git", "Senden bekleyen", "İşler", "Videolar", "Komutlar"])
        #expect(g[0].kayitlar.map(\.baslik) == ["Ana sayfa", "Yeni video"])
        #expect(g[2].kayitlar.count == 2)   // sürüyor + tamamlanmayan iş
        #expect(g[4].kayitlar.map(\.baslik) == ["Finder'da göster", "Galeri", "Ayarlar"])
        // Yalın: yalnız Git ve Komutlar.
        #expect(paletGruplari(paletKayitlari(durum: nil, isPaketi: nil)).map(\.grup) == [.git, .komutlar])
        // Her kayıt tek gruba girer.
        #expect(g.flatMap(\.kayitlar).count == k.count)
    }

    @Test func suzme_turkce_ve_aksan_duyarsiz() {
        let (d, p) = ornek()
        let k = paletKayitlari(durum: d, isPaketi: nil, paketler: p)
        #expect(paletSuz(k, sorgu: "").count == k.count)
        #expect(paletSuz(k, sorgu: "  ").count == k.count)
        #expect(paletSuz(k, sorgu: "rdr").map(\.baslik) == ["RDR2"])
        #expect(paletSuz(k, sorgu: "konu secimi").count == 1)       // ç/ş aksan duyarsız
        #expect(paletSuz(k, sorgu: "ANA SAYFA").map(\.baslik) == ["Ana sayfa"])
        #expect(paletSuz(k, sorgu: "konu seçımı").count == 1)        // ı/i
        #expect(paletSuz(k, sorgu: "zzzz").isEmpty)
    }

    @Test func palet_kayitlari_gezinme_ayarlar_finder_disinda_eylem_yok() {
        let (d, p) = ornek()
        for k in paletKayitlari(durum: d, isPaketi: (ad: "is-b", paket: "x"), paketler: p, paketDizini: "/a") {
            switch k.eylem {
            case .git, .yeniKesif, .finderdaGoster, .ayarlar: break
            }
        }
        #expect(paletKayitlari(durum: nil, isPaketi: nil).first?.sag == "⌘0")
    }
}

// MARK: Sunucu sözleşmesi: iş satırı ve yetenekler

struct SozlesmeTestleri {
    private func isJSON(_ ek: String) -> Data {
        Data("""
        {"ad":"is-a","aday":"a","baslik":"B","tur":"gizem","oyun":{"ad":"R","kisa_ad":"R","takma_adlar":[],"yayinci":null},
         "kesif":"k","asama":"uretim","durum":"calisiyor","guncelleme":"2026-11-23T10:00:00.000Z"\(ek)}
        """.utf8)
    }

    @Test func adim_ve_paketli_istege_bagli_ve_hosgorulu() throws {
        let yok = try StudyoJSON.coz(IsOzeti.self, isJSON(""))
        #expect(yok.adim == nil && yok.paketli == nil)
        let tam = try StudyoJSON.coz(IsOzeti.self, isJSON(#","adim":"kur","paketli":true"#))
        #expect(tam.adim == .kur && tam.paketli == true)
        let bos = try StudyoJSON.coz(IsOzeti.self, isJSON(#","adim":null,"paketli":null"#))
        #expect(bos.adim == nil && bos.paketli == nil)
        // Bilinmeyen adım ya da yanlış tür tüm okumayı düşürmez.
        let bilinmeyen = try StudyoJSON.coz(IsOzeti.self, isJSON(#","adim":"yeni_adim","paketli":false"#))
        #expect(bilinmeyen.adim == nil && bilinmeyen.paketli == false)
        let yanlis = try StudyoJSON.coz(IsOzeti.self, isJSON(#","adim":7,"paketli":"evet""#))
        #expect(yanlis.adim == nil && yanlis.paketli == nil)
        #expect(yanlis.ad == "is-a" && yanlis.durum == .calisiyor)
    }

    @Test func durum_yaniti_bilinmeyen_adimla_cozulur() throws {
        let j = Data("""
        {"kesifler":[],"isler":[{"ad":"is-a","aday":"a","baslik":"B","tur":"gizem","oyun":{"ad":"R","kisa_ad":"R","takma_adlar":[],"yayinci":null},
          "kesif":"k","asama":"uretim","durum":"calisiyor","guncelleme":"t","adim":"gelecek","paketli":true}],
         "sira":{"calisan":null,"bekleyenler":[]},"disk_bos_gb":10,"kilitli":false,"kilit_nedeni":null}
        """.utf8)
        let d = try StudyoJSON.coz(DurumYaniti.self, j)
        #expect(d.isler.count == 1 && d.isler[0].adim == nil && d.isler[0].paketli == true)
    }

    @Test func yetenekler_cozulur_eksik_alanlar_hosgorulu() throws {
        let y = try StudyoJSON.coz(Yetenekler.self, Data(#"{"surum":3,"ozellikler":["galeri","kuyruk","","galeri"],"yeni_alan":1}"#.utf8))
        #expect(y.surum == 3 && y.ozellikler == ["galeri", "kuyruk"])
        #expect(y.iceriyor("galeri") && !y.iceriyor("varyantlar"))
        let bos = try StudyoJSON.coz(Yetenekler.self, Data("{}".utf8))
        #expect(bos == Yetenekler.bos)
        let yanlis = try StudyoJSON.coz(Yetenekler.self, Data(#"{"surum":"x","ozellikler":5}"#.utf8))
        #expect(yanlis == Yetenekler.bos)
        // Öğe öğe: bozuk bir öğe diğerlerini düşürmez.
        let karisik = try StudyoJSON.coz(Yetenekler.self, Data(#"{"surum":3,"ozellikler":["galeri",7,null,{"a":1},"kuyruk"]}"#.utf8))
        #expect(karisik.ozellikler == ["galeri", "kuyruk"])
    }
}

// MARK: Yetenek okuma (StudyoModeli)

@MainActor
struct YetenekOkumaTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let uc = Duration.seconds(3)

    func model() -> StudyoModeli { StudyoModeli(api: api, aralik: uc, zamanAsimi: .seconds(10), uyu: saat.uyu) }
    func tik(_ m: StudyoModeli) async {
        #expect(await bekle { !m.okumaSurerken })
        let once = saat.kayitSayisi(uc)
        #expect(await bekle { saat.bekleyen(uc) > 0 })
        saat.birak(uc)
        #expect(await bekle { saat.kayitSayisi(uc) > once })
    }

    @Test func varsayilan_rota_ana_ve_yetenek_yok() {
        let m = model()
        #expect(m.rota == .ana)
        #expect(m.yetenekler == .bos && !m.yetenek("galeri"))
    }

    @Test func sunucu_hazir_olunca_bir_kez_okunur() async {
        for _ in 0..<3 { api.ekle("durum", .tamam(durum: 200, veri: durumYaniti())) }
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["galeri"])))
        let m = model()
        m.baslat()
        #expect(await bekle { m.yetenek("galeri") })
        await tik(m)
        #expect(await bekle { api.biten("durum") == 2 })
        await tik(m)
        #expect(await bekle { api.biten("durum") == 3 })
        await yarat()
        #expect(api.cagri("yetenekler") == 1)   // başarıdan sonra yeniden okunmaz
        #expect(!m.yetenek("kuyruk"))
        m.durdur()
    }

    @Test func hata_sonraki_basarili_durumda_yeniden_denenir() async {
        for _ in 0..<3 { api.ekle("durum", .tamam(durum: 200, veri: durumYaniti())) }
        api.ekle("yetenekler", ApiSonuc<Yetenekler>.hata(durum: 500, ileti: "sunucu hatası"))
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["kuyruk"])))
        let m = model()
        m.baslat()
        #expect(await bekle { api.biten("yetenekler") == 1 })
        #expect(!m.yetenek("kuyruk"))
        await tik(m)
        #expect(await bekle { m.yetenek("kuyruk") })
        #expect(api.cagri("yetenekler") == 2)
        m.durdur()
    }

    @Test func kalici_hatada_aralik_artar() async {
        for _ in 0..<6 { api.ekle("durum", .tamam(durum: 200, veri: durumYaniti())) }
        for _ in 0..<6 { api.ekle("yetenekler", ApiSonuc<Yetenekler>.hata(durum: 500, ileti: "sunucu hatası")) }
        let m = model()
        m.baslat()
        #expect(await bekle { api.biten("yetenekler") == 1 })       // 1. okuma
        for n in 2...5 {
            await tik(m)
            #expect(await bekle { api.biten("durum") == n })
        }
        await yarat()
        // Durum okumaları 1..5: yetenek okumaları 1. ve 2. durumda (3 sn sonra), sonra 4 durum atlanarak: toplam 3'ü geçmez.
        #expect(api.cagri("yetenekler") <= 3)
        m.durdur()
    }

    @Test func yetenek_atlama_ussu_sinirli_64_ustu_hatada_cokmez() {
        #expect(StudyoModeli.yetenekAtlama(hata: 0) == 0)
        #expect((1...5).map { StudyoModeli.yetenekAtlama(hata: $0) } == [0, 1, 3, 7, 9])
        for n in [6, 63, 64, 65, 100, 1_000, Int.max] {
            let a = StudyoModeli.yetenekAtlama(hata: n)
            #expect((0...9).contains(a))
        }
    }

    @Test func notFound_kesin_bos_yeniden_denenmez() async {
        for _ in 0..<3 { api.ekle("durum", .tamam(durum: 200, veri: durumYaniti())) }
        api.ekle("yetenekler", ApiSonuc<Yetenekler>.hata(durum: 404, ileti: "yok"))
        let m = model()
        m.baslat()
        #expect(await bekle { api.biten("yetenekler") == 1 })
        await tik(m)
        #expect(await bekle { api.biten("durum") == 2 })
        await tik(m)
        #expect(await bekle { api.biten("durum") == 3 })
        await yarat()
        #expect(api.cagri("yetenekler") == 1)
        #expect(m.yetenekler == .bos)
        m.durdur()
    }

    @Test func durdurulunca_gec_yanit_uygulanmaz() async {
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("yetenekler", .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["galeri"])), kapi: kapi, iptaliYoksay: true)
        let m = model()
        m.baslat()
        #expect(await bekle { api.cagri("yetenekler") == 1 })
        m.durdur()
        kapi.ac()
        await yarat()
        #expect(!m.yetenek("galeri"))
    }
}

// MARK: Ana sayfa canlı verisi: yalnız çalışan işin ilerlemesi

@MainActor
struct AnaSayfaModeliTestleri {
    let api = SahteAPI()

    func durum(calisan: String? = "is:is-a", guncelleme: String = "2026-11-23T10:00:00.000Z", adim: Adim? = nil) -> DurumYaniti {
        var i = isOzetiOrnegi(ad: "is-a", guncelleme: guncelleme, durum: .calisiyor)
        i.adim = adim
        return durumOrnegi(isler: [i], calisan: calisan)
    }

    func yanit(_ adimlar: [Adim: AdimDurumu], durum: IsDurumu = .calisiyor) -> ApiSonuc<IsYaniti> {
        .tamam(durum: 200, veri: IsYaniti(kayit: isOrnegi(durum: durum, adimlar: adimlarOrnegi(.bekliyor, adimlar))))
    }

    @Test func calisan_isin_ilerlemesi_okunur() async {
        api.ekle("isOku", yanit([.onay: .bitti, .topla: .bitti, .metin: .bitti, .seslendir: .suruyor]))
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum())
        #expect(await bekle { m.ilerleme != nil })
        #expect(m.ilerleme?.ad == "is-a" && m.ilerleme?.sira == 4 && m.ilerleme?.toplam == 12 && m.ilerleme?.adim == .seslendir)
        #expect(m.ilerleme?.yazi == "adım 4 / 12 · Seslendirme")
        m.durdur()
    }

    @Test func paralel_isler_kendi_ilerlemesini_gosterir() async throws {
        api.ekle("isOku", yanit([.onay: .bitti]))
        api.ekle("isOku", yanit([.onay: .bitti, .topla: .bitti]))
        let m = AnaSayfaModeli(api: api)
        defer { m.durdur() }
        var durum = durum()
        durum.isler.append(isOzetiOrnegi(ad: "is-b", durum: .calisiyor))
        durum.sira.calisanlar = [.init(etiket: "is:is-a", serit: "ajan")]
        m.baslat()
        m.durumDegisti(durum)
        try #require(await bekle { m.ilerleme?.sira == 2 })
        durum.sira.calisanlar?.append(.init(etiket: "is:is-b", serit: "motor"))
        let kayitlar = kenarBolumleri(durum: durum, paketler: []).suren
        let a = try #require(kayitlar.first { $0.rota == .isKaydi("is-a") })
        let b = try #require(kayitlar.first { $0.rota == .isKaydi("is-b") })
        m.durumDegisti(durum)
        #expect(await bekle { m.ilerleme(kayit: a)?.sira == 2 && m.ilerleme(kayit: b)?.sira == 3 })
        durum.sira.calisanlar?.removeLast()
        m.durumDegisti(durum)
        #expect(m.ilerleme(kayit: a)?.sira == 2)
        #expect(m.ilerleme(kayit: b) == nil)
    }

    @Test func imza_degismeden_yeniden_okunmaz_degisince_okunur() async {
        api.ekle("isOku", yanit([.onay: .bitti]))
        api.ekle("isOku", yanit([.onay: .bitti, .topla: .bitti, .metin: .suruyor]))
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum())
        #expect(await bekle { m.ilerleme?.sira == 2 })
        for _ in 0..<5 { m.durumDegisti(durum()) }   // aynı imza
        await yarat()
        #expect(api.cagri("isOku") == 1)
        m.durumDegisti(durum(guncelleme: "2026-11-23T10:05:00.000Z"))
        #expect(await bekle { m.ilerleme?.sira == 3 })
        #expect(api.cagri("isOku") == 2)
        m.durdur()
    }

    @Test func yalniz_is_oneki_okur_kesif_ve_yaz_okumaz() async {
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum(calisan: "kesif:k1"))
        m.durumDegisti(durum(calisan: "yaz:is-a"))
        m.durumDegisti(durum(calisan: "is-a"))        // öneksiz: tanınmaz
        m.durumDegisti(durum(calisan: "is:yok"))      // durumda satırı olmayan iş
        m.durumDegisti(durum(calisan: nil))
        m.durumDegisti(nil)
        await yarat()
        #expect(api.cagri("isOku") == 0 && m.ilerleme == nil)
        m.durdur()
    }

    @Test func okuma_hatasi_ilerlemeyi_gizler_uydurmaz() async {
        api.ekle("isOku", yanit([.onay: .bitti]))
        api.ekle("isOku", ApiSonuc<IsYaniti>.hata(durum: 500, ileti: "sunucu hatası"))
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum())
        #expect(await bekle { m.ilerleme != nil })
        m.durumDegisti(durum(guncelleme: "2026-11-23T10:05:00.000Z"))
        #expect(await bekle { api.biten("isOku") == 2 })
        #expect(await bekle { m.ilerleme == nil })
        m.durdur()
    }

    @Test func hata_sonrasi_sonraki_durumda_toparlanir() async {
        api.ekle("isOku", ApiSonuc<IsYaniti>.hata(durum: 500, ileti: "sunucu hatası"))
        api.ekle("isOku", yanit([.onay: .bitti, .topla: .suruyor]))
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum())
        #expect(await bekle { api.biten("isOku") == 1 })
        await yarat()   // hata işlendi (imza silindi)
        #expect(m.ilerleme == nil)
        m.durumDegisti(durum())   // aynı imza: hata imzayı sildiği için yeniden okunur
        #expect(await bekle { m.ilerleme?.sira == 2 })
        #expect(api.cagri("isOku") == 2)
        m.durdur()
    }

    @Test func is_artik_calismiyorsa_ilerleme_yok() async {
        api.ekle("isOku", yanit([.onay: .bitti], durum: .hata))
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum())
        #expect(await bekle { api.biten("isOku") == 1 })
        await yarat()
        #expect(m.ilerleme == nil)
        m.durdur()
    }

    @Test func gec_yanit_yenisini_ezmez_ve_calisan_gidince_temizlenir() async {
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("isOku", yanit([.onay: .bitti]), kapi: kapi, iptaliYoksay: true)        // eski imza: geç döner
        api.ekle("isOku", yanit([.onay: .bitti, .topla: .bitti, .metin: .suruyor]))        // yeni imza
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum())
        #expect(await bekle { api.cagri("isOku") == 1 })
        m.durumDegisti(durum(guncelleme: "2026-11-23T10:05:00.000Z"))
        #expect(await bekle { m.ilerleme?.sira == 3 })
        kapi.ac()
        await yarat()
        #expect(m.ilerleme?.sira == 3)   // eski yanıt yenisini ezmedi
        m.durumDegisti(durum(calisan: nil))
        #expect(m.ilerleme == nil)
        m.durdur()
    }

    @Test func durdurulunca_gec_yanit_uygulanmaz() async {
        let kapi = Kapi(iptalDuyarli: false)
        api.ekle("isOku", yanit([.onay: .bitti]), kapi: kapi, iptaliYoksay: true)
        let m = AnaSayfaModeli(api: api)
        m.baslat()
        m.durumDegisti(durum())
        #expect(await bekle { api.cagri("isOku") == 1 })
        m.durdur()
        kapi.ac()
        await yarat()
        #expect(m.ilerleme == nil)
        m.durumDegisti(durum())   // durdurulmuşken hiçbir şey okunmaz
        await yarat()
        #expect(api.cagri("isOku") == 1)
    }

    @Test func ana_sayfa_disindayken_ilerleme_okunmaz_donunce_okunur() async {
        let saat = SahteSaat()
        let m = StudyoModeli(api: api, aralik: .seconds(3), zamanAsimi: .seconds(10), uyu: saat.uyu)
        m.rota = .isKaydi("is-a")
        api.ekle("durum", .tamam(durum: 200, veri: durum()))
        api.ekle("isOku", yanit([.onay: .bitti]))
        m.baslat()
        #expect(await bekle { m.durum != nil })
        await yarat()
        #expect(api.cagri("isOku") == 0 && m.anaSayfa.ilerleme == nil)   // başka ekranda: okuma yok
        m.rota = .ana
        #expect(await bekle { m.anaSayfa.ilerleme != nil })
        #expect(api.cagri("isOku") == 1)
        m.rota = .paket("2026-11-21-bigfoot")
        #expect(m.anaSayfa.ilerleme == nil)                                // ayrılınca gizlenir
        m.durdur()
    }

    @Test func kenar_gorunurken_ilerleme_baska_ekranda_da_okunur() async {
        let saat = SahteSaat()
        let m = StudyoModeli(api: api, aralik: .seconds(3), zamanAsimi: .seconds(10), uyu: saat.uyu)
        defer { m.durdur() }
        m.rota = .galeri
        api.ekle("durum", .tamam(durum: 200, veri: durum()))
        api.ekle("isOku", yanit([.onay: .bitti]))
        m.baslat()
        #expect(await bekle { m.durum != nil })
        m.kenarIlerlemesiGorunur(true)
        #expect(await bekle { m.anaSayfa.ilerleme?.ad == "is-a" })
        m.kenarIlerlemesiGorunur(false)
        #expect(m.anaSayfa.ilerleme == nil)
    }

    @Test func kare_yukleyiciler_sinirli_en_eski_birakilir() async {
        for _ in 0..<5 { api.ekle("medya", ApiSonuc<Data>.tamam(durum: 200, veri: Data([0x89, 0x50, 0x4E, 0x47, 0x0D]))) }
        let m = AnaSayfaModeli(api: api, kareSiniri: 3)
        let kaynaklar = (1...5).map { MedyaKaynagi.isKaydi("is-\($0)") }
        let y1 = m.kareIste(kaynaklar[0])
        #expect(m.kareIste(kaynaklar[0]) === y1)   // aynı kaynak aynı yükleyici
        for k in kaynaklar.dropFirst() { _ = m.kareIste(k) }
        #expect(m.yuklu == 3)
        #expect(await bekle { api.biten("medya") >= 1 })
        // Yeniden istenen eski kaynak yeni bir yükleyici alır; sınır yine 3.
        let yeni = m.kareIste(kaynaklar[0])
        #expect(yeni !== y1 && m.yuklu == 3)
        m.durdur()
        #expect(m.yuklu == 0)
    }

    @Test func atilan_kare_birakilinca_yeni_yukleyici_durmaz() {
        let m = AnaSayfaModeli(api: api, kareSiniri: 3)
        defer { m.durdur() }
        let ilk = MedyaKaynagi.isKaydi("is-0")
        let eski = m.kareIste(ilk)
        for sira in 1...m.kareSiniri { _ = m.kareIste(.isKaydi("is-\(sira)")) }

        let yeni = m.kareIste(ilk)
        #expect(eski !== yeni)
        m.kareBirak(ilk, yukleyici: eski)
        #expect(yeni.durum == .yukleniyor)

        m.kareBirak(ilk, yukleyici: yeni)
        #expect(yeni.durum == .bos)
    }

    @Test func ayni_kareyi_isteyen_biri_kaybolunca_oburleri_yuklemeye_devam_eder() async {
        let kapi = Kapi()
        api.ekle("medya", ApiSonuc<Data>.tamam(durum: 200, veri: Data([0x89, 0x50, 0x4E, 0x47, 0x0D])), kapi: kapi)
        let m = AnaSayfaModeli(api: api)
        let k = MedyaKaynagi.paket("2026-11-21-bigfoot")
        let y = m.kareIste(k), y2 = m.kareIste(k)
        #expect(y === y2 && y.durum == .yukleniyor)
        m.kareBirak(k, yukleyici: y)          // biri kayboldu, öbürü hâlâ istiyor
        #expect(y.durum == .yukleniyor)
        m.kareBirak(k, yukleyici: y2)         // sonuncusu da kayboldu
        #expect(y.durum == .bos)
        let y3 = m.kareIste(k)               // yeniden istenince yeniden yüklenir
        #expect(y3.durum == .yukleniyor)
        kapi.ac()
        m.durdur()
    }

    @Test func kare_birakilinca_suren_yukleme_durur() async {
        let kapi = Kapi()
        api.ekle("medya", ApiSonuc<Data>.tamam(durum: 200, veri: Data([0x89, 0x50, 0x4E, 0x47, 0x0D])), kapi: kapi)
        let m = AnaSayfaModeli(api: api)
        let y = m.kareIste(.paket("2026-11-21-bigfoot"))
        #expect(y.durum == .yukleniyor)
        m.kareBirak(.paket("2026-11-21-bigfoot"), yukleyici: y)
        #expect(y.durum == .bos)
        kapi.ac()
        m.durdur()
    }
}

// MARK: Yalnız gezinme: kaynak taraması

struct AnaSayfaKaynakTestleri {
    /// Ana sayfanın bütün görünüm dosyaları: gezinme dışında çağrı yok (çağrı desenleri).
    static let ekranDosyalari = ["AnaSayfaEkrani.swift", "AnaSayfaSatirlari.swift", "AnaSayfaAdimlari.swift", "AnaSayfaYardimcilari.swift", "OyunKahramani.swift"]
    static let yasakCagrilar = ["TekIstek", "konuSec(", "metinOnayla(", "metinDuzelt(", "kesifBaslat(", "oyunSec(", "turSec(", "kesifIptal(", ".durdur(ad", ".surdur(", "isOku(",
                                "ajanModelleriKaydet(", "onayla(", "devamEt(", "taramayiBaslat(", "konuIsaretle(", "yeniKesif(", "POST", "URLSession", "UserDefaults"]

    @Test func ana_sayfa_cekirdegi_kapi_ya_da_yazma_cagrisi_icermez() throws {
        let d = try KaynakTestleri.dosyalar()
        let f = try #require(d.first { $0.ad == "AnaSayfa.swift" })
        let kod = KaynakTestleri.kod(f.metin)
        for ad in Self.ekranDosyalari {
            let ekran = try #require(d.first { $0.ad == ad }, "\(ad) yok")
            let ekranKodu = KaynakTestleri.kod(ekran.metin)
            for yasak in Self.yasakCagrilar { #expect(!ekranKodu.contains(yasak), "\(ad): \(yasak)") }
            // Arama çağrısı yalnız kahramanda (çip, satır, kart ya da sayfa aramayı başlatamaz).
            if ad != "OyunKahramani.swift" { #expect(!ekranKodu.contains(".ara("), "\(ad): .ara(") }
        }
        for yasak in ["TekIstek", "konuSec", "metinOnayla", "metinDuzelt", "kesifBaslat", "oyunSec", "turSec", "kesifIptal", ".durdur(ad", ".surdur(",
                      "ajanModelleriKaydet", "onayla", "POST", "URLSession", "UserDefaults"] {
            #expect(!kod.contains(yasak), "AnaSayfa.swift: \(yasak)")
        }
        // Okuma çağrısı yalnız çalışan işin `isOku`'su ve kare medyası.
        #expect(kod.components(separatedBy: "isOku(").count == 2)
    }

    @Test func arama_cagrisi_tek_yerde_ve_kahraman_ana_sayfada_switch_disinda() throws {
        let d = try KaynakTestleri.dosyalar()
        let kahraman = KaynakTestleri.kod(try #require(d.first { $0.ad == "OyunKahramani.swift" }).metin)
        #expect(kahraman.components(separatedBy: "g.ara(").count == 2)
        // Başlatıcı her çizimde değil, ilk kullanımda bir kez (kutuda) kurulur: `init`te kesifBaslatici yok.
        let kutu = try #require(kahraman.range(of: "final class KahramanKutusu"))
        #expect(kahraman.components(separatedBy: "kesifBaslatici(ekran: ekran)").count == 2)
        #expect(kahraman.range(of: "kesifBaslatici(ekran: ekran)")!.lowerBound > kutu.lowerBound)
        let sayfa = KaynakTestleri.kod(try #require(d.first { $0.ad == "AnaSayfaEkrani.swift" }).metin)
        #expect(sayfa.components(separatedBy: "OyunKahramani(").count == 2)   // tek kimlik
        let govde = try #require(sayfa.range(of: "switch durum {"))
        let kahramanYeri = try #require(sayfa.range(of: "OyunKahramani("))
        #expect(kahramanYeri.lowerBound < govde.lowerBound)   // switch'ten önce
    }
}

struct AnaSayfaKareTestleri {
    private let gta = Oyun(ad: "Grand Theft Auto VI", kisaAd: "GTA 6", takmaAdlar: [], yayinci: nil)
    private let zelda = Oyun(ad: "The Legend of Zelda", kisaAd: "TotK", takmaAdlar: [], yayinci: nil)

    private func is_(_ ad: String, _ oyun: Oyun, _ durum: IsDurumu, _ asama: Asama, _ zaman: String) -> IsOzeti {
        IsOzeti(ad: ad, aday: "a", baslik: ad, tur: "t", oyun: oyun, kesif: "kx", asama: asama, durum: durum, guncelleme: zaman)
    }

    @Test func oyun_karesi_en_yeni_bitmis_isten_gelir_ve_yoksa_nil() {
        let d = DurumYaniti(
            kesifler: [KesifOzeti(kimlik: "k1", girdi: "gta", durum: .turBekliyor, oyun: gta, olusturma: "2026-11-25T09:00:00.000Z"),
                       KesifOzeti(kimlik: "k2", girdi: "zelda", durum: .turBekliyor, oyun: zelda, olusturma: "2026-11-25T08:00:00.000Z")],
            isler: [is_("eski", gta, .bitti, .bitti, "2026-11-20T10:00:00.000Z"),
                    is_("yeni", Oyun(ad: " grand theft auto vi ", kisaAd: "GTA 6", takmaAdlar: [], yayinci: nil), .bitti, .bitti, "2026-11-24T10:00:00.000Z"),
                    is_("suren", gta, .calisiyor, .uretim, "2026-11-25T10:00:00.000Z"),
                    is_("hatali", zelda, .hata, .uretim, "2026-11-25T11:00:00.000Z")],
            sira: Sira(calisan: "is:suren", bekleyenler: []), diskBosGb: 40, kilitli: false)
        let b = kenarBolumleri(durum: d, paketler: [])
        let k1 = b.bekleyen.first { $0.rota == .kesif("k1") }
        #expect(k1?.oyunKaresi == .isKaydi("yeni"))        // en yeni bitmiş iş, ad büyük/küçük harf ve boşluk duyarsız
        #expect(k1?.oyunTamAd == "Grand Theft Auto VI")
        #expect(b.bekleyen.first { $0.rota == .kesif("k2") }?.oyunKaresi == nil)   // zelda'nın bitmiş işi yok: kare uydurulmaz
        #expect(b.suren.first?.oyunKaresi == .isKaydi("yeni"))
        #expect(b.videolar.allSatisfy { $0.oyunKaresi == nil })
    }

    @Test func son_video_toplami_kirpilmamis_sayidir() {
        let paketler = (1...15).map { PaketOzeti(kimlik: "2026-10-\(String(format: "%02d", $0))-v\($0)", ad: "v\($0)", tarih: "2026-10-\(String(format: "%02d", $0))") }
        let s = anaSayfa(durum: nil, paketler: paketler)
        #expect(s.sonVideolar.count == SON_VIDEO_EN_COK && s.sonVideoToplam == 15)
    }
}
