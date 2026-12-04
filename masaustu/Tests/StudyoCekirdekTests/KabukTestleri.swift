import Foundation
import Testing
@testable import StudyoCekirdek

@MainActor
struct KabukTestleri {
    // MARK: ekran ve komut kapıları

    @Test func ekran_secimi_asamadan() {
        let yeniden = AcilisHatasi(tur: .diger, ileti: "x")
        let kilit = AcilisHatasi(tur: .kilit, ileti: KILIT_PERDESI_ILETISI)
        #expect(kabukEkrani(asama: .basliyor) == .aciliyor)
        #expect(kabukEkrani(asama: .hazir) == .ana)
        #expect(kabukEkrani(asama: .acilamadi(yeniden)) == .hata(yeniden, durdu: false, yenidenDene: true))
        #expect(kabukEkrani(asama: .durdu(yeniden)) == .hata(yeniden, durdu: true, yenidenDene: true))
        #expect(kabukEkrani(asama: .acilamadi(kilit)) == .hata(kilit, durdu: false, yenidenDene: false))
        #expect(kabukEkrani(asama: .durdu(kilit)) == .hata(kilit, durdu: true, yenidenDene: false))
        // kapanış: hata ekranı ve yeniden deneme yok
        #expect(kabukEkrani(asama: .kapandi) == .kapaniyor)
    }

    @Test func komutlar_yalniz_hazir_ve_kilitsizken_acik() {
        let h = AcilisHatasi(tur: .diger, ileti: "x")
        let acik = kabukKomutDurumu(asama: .hazir, kilitli: false, modalAcik: false)
        #expect(acik.yeniKesifEtkin && acik.paletEtkin && acik.gezinmeEtkin)
        let kilitli = kabukKomutDurumu(asama: .hazir, kilitli: true, modalAcik: false)
        #expect(!kilitli.yeniKesifEtkin && !kilitli.paletEtkin && !kilitli.gezinmeEtkin)
        for a in [AcilisAkisi.Asama.basliyor, .acilamadi(h), .durdu(h), .kapandi] {
            let d = kabukKomutDurumu(asama: a, kilitli: false, modalAcik: false)
            #expect(!d.yeniKesifEtkin && !d.paletEtkin && !d.gezinmeEtkin)
        }
    }

    @Test func modal_acikken_komutlar_kapali() {
        let d = kabukKomutDurumu(asama: .hazir, kilitli: false, modalAcik: true)
        #expect(!d.yeniKesifEtkin && !d.paletEtkin && !d.gezinmeEtkin)
    }

    @Test func kenar_gorunumu_sabit_ve_gecici_durumdan_secilir() {
        let durumlar: [(sabit: Bool, gecici: Bool, gorunum: KenarGorunumu)] = [
            (true, false, .sutun),
            (true, true, .sutun),
            (false, true, .ustte),
            (false, false, .gizli),
        ]
        for d in durumlar {
            #expect(kenarGorunumu(sabit: d.sabit, gecici: d.gecici) == d.gorunum)
        }
    }

    @Test func palet_durumun_kendisiyle_kapanir_ve_geri_gelmez() async {
        let s0 = SahteSurec(), s1 = SahteSurec()
        let k = AkisKurulumu(surecler: [s0, s1])
        let a = k.akis()
        let p = PaletModeli(acilis: a)
        p.ac()
        #expect(!p.acik)   // sunucu hazır değilken açılmaz
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count > 0 })
        s0.hazirVer()
        await t.value
        p.ac()
        #expect(p.acik)
        p.degistir()
        #expect(!p.acik)
        p.degistir()
        #expect(p.acik)
        s0.ciktiVer(kod: 1, ["çöktü"])   // sunucu durdu: hiçbir görünüm yok, palet yine de kapanır
        #expect(await bekle { !p.acik })
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { k.komutlar.count == 2 })
        s1.hazirVer()
        await r.value
        #expect(!p.acik)   // yeniden açılınca kendiliğinden geri gelmez
    }

    @Test func palet_kilitle_kapanir() async {
        let k = AkisKurulumu()
        let a = k.akis()
        let p = PaletModeli(acilis: a)
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count > 0 })
        k.surecler[0].hazirVer()
        await t.value
        #expect(await bekle { a.model?.durum != nil })
        p.ac()
        #expect(p.acik)
        // sonraki yoklama kilitli döner
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(kilitli: true)))
        k.saat.birak(.seconds(3))
        #expect(await bekle { a.model?.kilitli == true })
        #expect(await bekle { !p.acik })
        p.ac()
        #expect(!p.acik)
    }

    // MARK: uyarılar

    @Test func uyari_satirlari() {
        var d = durumYaniti(disk: 1.2)
        #expect(kabukUyarilari(durum: d, ulasilamiyor: false, hata: nil).disk == "Disk az: 1,2 GB boş; yeni video ve üretim başlatılamaz")
        d.diskBosGb = 2.0
        #expect(kabukUyarilari(durum: d, ulasilamiyor: false, hata: nil).disk == nil)
        #expect(kabukUyarilari(durum: nil, ulasilamiyor: false, hata: nil) == KabukUyarilari())
        #expect(kabukUyarilari(durum: d, ulasilamiyor: false, hata: "sunucu hatası").baglanti == "sunucu hatası")
        // ulaşılamıyor önceliklidir
        #expect(kabukUyarilari(durum: d, ulasilamiyor: true, hata: "sunucu hatası").baglanti == KabukUyarilari.ULASILAMIYOR)
        #expect(sonSatirlar((1...20).map(String.init)).count == 12)
        #expect(sonSatirlar((1...20).map(String.init)).first == "9")
        #expect(sonSatirlar(["a"]) == ["a"])
    }

    @Test func port_kullanimda_iletisi_sonraki_acilisi_soyler() {
        let h = acilisHatasiSiniflandir(kod: 1, stderr: ["arayuz: 4317 portu kullanımda"])
        #expect(h.tur == .portKullanimda)
        #expect(h.ileti.contains("kapatıp aç") && !h.ileti.contains("yeniden başlat"))
    }

    // MARK: çıkış sırası

    @Test func cikis_sirasi_ilk_suruyor_bitti() {
        var k = KapanisDurumu()
        #expect(!k.basladi)
        #expect(k.basla() == .ilk)
        #expect(k.basladi)
        #expect(k.basla() == .suruyor)   // ikinci çıkış isteği: yanıt yok
        #expect(k.basla() == .suruyor)
        k.bitir()
        #expect(k.basla() == .bitti)
    }

    // MARK: konum

    @Test func konum_basligi_ve_serit_ozetten() throws {
        let d = try StudyoJSON.coz(DurumYaniti.self, ornek("durum.json"))
        #expect(konumBasligi(rota: .yeni(oyun: nil), durum: d) == "Yeni video")
        #expect(konumBasligi(rota: .ana, durum: d) == "Ana sayfa")
        #expect(konumBasligi(rota: .galeri, durum: d) == "Galeri")
        #expect(seritKonumuOzetten(rota: .galeri, durum: d) == 0)
        #expect(konumBasligi(rota: .kitaplik, durum: d) == "Kitaplık")
        #expect(seritKonumuOzetten(rota: .kitaplik, durum: d) == 0)
        #expect(konumBasligi(rota: .yapilacaklar, durum: d) == "Yapılacaklar")
        #expect(seritKonumuOzetten(rota: .yapilacaklar, durum: d) == 0)
        #expect(konumBasligi(rota: .kesif("kesif-20261123-a1"), durum: d) == "RDR2 · konu seçimi")
        #expect(konumBasligi(rota: .isKaydi("is-rdr2-gizem"), durum: d) == "RDR2 gizemi")
        #expect(konumBasligi(rota: .isKaydi("yok"), durum: d) == "yok")
        #expect(konumBasligi(rota: .kesif("yok"), durum: nil) == "Keşif")
        #expect(seritKonumuOzetten(rota: .yeni(oyun: nil), durum: d) == 0)
        #expect(seritKonumuOzetten(rota: .kesif("kesif-20261123-a1"), durum: d) == 2)
        #expect(seritKonumuOzetten(rota: .isKaydi("is-rdr2-gizem"), durum: d) == 4)
        #expect(seritKonumuOzetten(rota: .isKaydi("yok"), durum: nil) == 4)
        // Başarısız keşif "Oyun"a geri atlamaz: oyun tanınmışsa en az "Tür".
        func hata(_ oyun: Oyun?) -> DurumYaniti {
            durumOrnegi(kesifler: [KesifOzeti(kimlik: "k", girdi: "x", durum: .hata, oyun: oyun, olusturma: "t")])
        }
        #expect(seritKonumuOzetten(rota: .kesif("k"), durum: hata(ornekOyun)) == 1)
        #expect(seritKonumuOzetten(rota: .kesif("k"), durum: hata(nil)) == 0)
        #expect(SERIT_ADIMLARI.count == 6)
    }

    // MARK: ayarlar

    @Test func kenar_sabitleme_ayari_varsayilan_ve_kalicilik() {
        geciciAlan { d in
            #expect(StudyoAyarlari.oku(d).kenarSabit)
            d.set("bozuk", forKey: "studyo.kenarSabit")
            #expect(StudyoAyarlari.oku(d).kenarSabit)

            StudyoAyarlari(port: 5000, kenarSabit: false).yaz(d)
            #expect(StudyoAyarlari.oku(d) == StudyoAyarlari(port: 5000, kenarSabit: false))

            let ayarlar = AyarlarModeli(ortam: [:], defaults: d)
            #expect(!ayarlar.kenarSabit)
            ayarlar.port = "geçersiz"
            ayarlar.kenarSabit = true
            #expect(StudyoAyarlari.oku(d) == StudyoAyarlari(port: 5000, kenarSabit: true))
        }
    }

    @Test func seciliKanalPortVeKenarAyarininYanindaSaklanir() {
        geciciAlan { d in
            StudyoAyarlari(port: 5000, kenarSabit: false).yaz(d)
            let a = AyarlarModeli(ortam: [:], defaults: d)
            a.seciliKanal = "ornek-b"
            let yeniden = AyarlarModeli(ortam: [:], defaults: d)
            #expect(yeniden.seciliKanal == "ornek-b")
            #expect(yeniden.port == "5000" && !yeniden.kenarSabit)
            yeniden.kenarSabit = true
            #expect(StudyoAyarlari.oku(d).seciliKanal == "ornek-b")
        }
    }

    @Test func ayarlar_varsayilan_ve_kalicilik() {
        geciciAlan { d in
            let a = AyarlarModeli(ortam: [:], defaults: d)
            #expect(a.port == "4317")
            #expect(!a.portAlani.saltOkunur)
            a.port = "5000"
            #expect(StudyoAyarlari.oku(d).port == 5000)
            // yeniden açılışta kalıcı
            let b = AyarlarModeli(ortam: [:], defaults: d)
            #expect(b.port == "5000")
            // varsayılana dönmek kaydı siler
            b.port = ""
            #expect(StudyoAyarlari.oku(d).port == nil)
        }
    }

    @Test func gecici_alan_isi_bitince_kaldirilir_ve_tercihlere_yazmaz() throws {
        let fm = FileManager.default
        let tercihler = fm.homeDirectoryForCurrentUser.appendingPathComponent("Library/Preferences")
        let oncekiAlanlar = Set((try? fm.contentsOfDirectory(atPath: tercihler.path)) ?? [])
        let dizin = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("studyo-test-ayar-\(UUID().uuidString)")
        geciciAlan(dizin: dizin) { d in
            d.set(4000, forKey: "studyo.port")
            d.synchronize()
            #expect(StudyoAyarlari.oku(d).port == 4000)
            #expect(fm.fileExists(atPath: dizin.path), "alan geçici dizindedir")
        }
        #expect(!fm.fileExists(atPath: dizin.path), "bitince geçici dizin silinir")
        struct Hata: Error {}
        let hatali = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("studyo-test-ayar-\(UUID().uuidString)")
        #expect(throws: Hata.self) {
            try geciciAlan(dizin: hatali) { d in
                d.set(1, forKey: "studyo.port")
                throw Hata()
            }
        }
        #expect(!fm.fileExists(atPath: hatali.path), "hata fırlatılsa da geçici dizin silinir")
        // Kullanıcının Preferences klasörüne yeni `studyo.test.*` alanı eklenmez (başka süreçlerin dosyaları sayılmaz).
        let yeniler = Set((try? fm.contentsOfDirectory(atPath: tercihler.path)) ?? []).subtracting(oncekiAlanlar).filter { $0.hasPrefix("studyo.test.") || $0.hasPrefix("studyo-test-ayar") }
        #expect(yeniler.isEmpty, "\(yeniler)")
    }

    /// Sahte kip kaldırıldı: eski sürümlerin yazdığı anahtarlar okunmaz, ayarı etkilemez ve yazımda ezilmez/üretilmez.
    @Test func eski_ajan_kipi_ve_senaryo_anahtarlari_yok_sayilir() {
        geciciAlan { d in
            d.set("sahte", forKey: "studyo.ajanKipi")
            d.set("/eski/senaryo", forKey: "studyo.senaryoDizini")
            d.set(4400, forKey: "studyo.port")
            #expect(StudyoAyarlari.oku(d) == StudyoAyarlari(port: 4400))
            let a = AyarlarModeli(ortam: [:], defaults: d)
            #expect(a.port == "4400")
            let o = cocukOrtami(surec: [:], ayarlar: StudyoAyarlari.oku(d), depo: URL(fileURLWithPath: "/depo"), ev: "/ev", kip: .motor)
            #expect(o["ARAYUZ_AJAN"] == nil && o["ARAYUZ_SENARYO"] == nil)
            #expect(o["ARAYUZ_PORT"] == "4400")
        }
    }

    @Test func ajan_kosulu_hatasi_sunucu_iletisiyle_gosterilir() {
        let ileti = "Claude jetonu Anahtar Zinciri'nde yok (shorts-studyo-claude); arayuz/README.md 'Gerçek ajan'"
        let h = acilisHatasiSiniflandir(kod: 1, stderr: ["uyarı", ileti])
        #expect(h.tur == .ajanKosulu && h.ileti == ileti && h.yenidenDenenebilir)
        #expect(h.satirlar == ["uyarı", ileti])
        for satir in ["test kipinde gerçek ajan başlatılamaz", "gerçek ajan yalnız macOS'ta çalışır (sandbox-exec)", "sandbox-exec bulunamadı",
                      "Claude Code ikilisi bulunamadı; npm --prefix arayuz ci", "ayar.json > ajan gerekli (gerçek ajan)", "ayar.json biçimi geçersiz (ajan)",
                      "sahte ajan kipi kaldırıldı; ARAYUZ_AJAN ortam değişkenini kaldırın"] {
            #expect(acilisHatasiSiniflandir(kod: 1, stderr: [satir]) == AcilisHatasi(tur: .ajanKosulu, ileti: satir, satirlar: [satir]), "\(satir)")
        }
        // kilit ve port sınıfları ajan koşulundan önce gelir; ilgisiz hata genel kalır
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: [ileti, "arayuz kilitli: .arayuz.kilitli"]).tur == .kilit)
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: ["bilinmeyen"]).tur == .diger)
    }

    @Test func claude_sir_araci_hatalari_ve_ayar_dugmesi() {
        let onEk = "Claude jetonu Anahtar Zinciri'nde yok"
        let ornekler = [
            ("\(onEk) (shorts-studyo.sir.claude); Shorts Stüdyo > Sırları taşı", true),
            ("\(onEk): sır aracısı yok; Shorts Stüdyo uygulamasından aç", false),
            ("\(onEk): erişilemedi (erisim_reddedildi)", false),
            ("\(onEk): erişilemedi (araci_zaman_asimi)", false),
        ]
        for (mesaj, tasimaGerekli) in ornekler {
            let satir = "arayuz: \(mesaj)"
            let hata = acilisHatasiSiniflandir(kod: 1, stderr: [satir])
            #expect(hata.tur == .ajanKosulu)
            #expect(hata.ileti == satir)
            #expect(hata.yenidenDenenebilir)
            #expect(hata.sirAyariDugmesiGorunur(durdu: false, ayarAcilebilir: true) == tasimaGerekli)
            #expect(!hata.sirAyariDugmesiGorunur(durdu: true, ayarAcilebilir: true))
            #expect(!hata.sirAyariDugmesiGorunur(durdu: false, ayarAcilebilir: false))
        }
        let diger = AcilisHatasi(tur: .diger, ileti: "Sırları taşı")
        #expect(!diger.sirAyariDugmesiGorunur(durdu: false, ayarAcilebilir: true))
    }

    @Test func ajan_kosulu_satiri_sinirlanir_ve_denetim_karakterleri_atilir() {
        let uzun = "Claude jetonu Anahtar Zinciri'nde yok " + String(repeating: "x", count: 5000)
        let h = acilisHatasiSiniflandir(kod: 1, stderr: [uzun])
        #expect(h.tur == .ajanKosulu && h.ileti.count == 300 && h.ileti.hasPrefix("Claude jetonu Anahtar Zinciri'nde yok "))
        let kirli = "sandbox-exec bulunamadı\u{1B}[31m\u{07}\r\t son"
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: [kirli]).ileti == "sandbox-exec bulunamadı[31m son")
        #expect(acilisHatasiSiniflandir(kod: 1, stderr: [kirli]).satirlar == [kirli], "ham satırlar değişmez")
    }

    /// Sözleşme: Swift'in tanıdığı ön koşul parçaları `arayuz/src/ana.ts`'deki gerçek iletilerle birebir aynı kalmalı;
    /// sunucu iletiyi değiştirirse sınıflandırma sessizce `.diger`'e düşerdi.
    @Test func ajan_kosulu_iletileri_ana_ts_ile_eslesir() throws {
        let depo = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let ana = try String(contentsOf: depo.appendingPathComponent("arayuz/src/ana.ts"), encoding: .utf8)
        func atilanlar(_ metin: String) -> [String] {
            var cikti: [String] = []
            var kalan = Substring(metin)
            while let r = kalan.range(of: "throw new Error(\"") {
                kalan = kalan[r.upperBound...]
                guard let son = kalan.firstIndex(of: "\"") else { break }
                cikti.append(String(kalan[..<son]))
                kalan = kalan[son...]
            }
            return cikti
        }
        // ileri: her parça ana.ts'de atılan bir iletinin başında yer alır
        let tumu = atilanlar(ana)
        for parca in ajanKosuluIletileri {
            #expect(tumu.contains { $0.hasPrefix(parca) }, "ana.ts'de yok: \(parca)")
        }
        // geri: gercekOnKosullari içinde atılan her ileti bir parçayla başlar
        let bas = try #require(ana.range(of: "export function gercekOnKosullari"))
        let govde = String(ana[bas.upperBound...].prefix(upTo: try #require(ana[bas.upperBound...].range(of: "\n}\n")).lowerBound))
        let onKosulIletileri = atilanlar(govde)
        #expect(onKosulIletileri.count >= 5)
        for ileti in onKosulIletileri {
            #expect(ajanKosuluIletileri.contains { ileti.hasPrefix($0) }, "Swift listesinde yok: \(ileti)")
        }
    }

    @Test func gecersiz_port_yazilmaz() {
        geciciAlan { d in
            let a = AyarlarModeli(ortam: [:], defaults: d)
            a.port = "5000"
            a.port = "70000"
            #expect(a.portHatasi != nil)
            #expect(StudyoAyarlari.oku(d).port == 5000)
            a.port = "abc"
            #expect(a.portHatasi != nil && StudyoAyarlari.oku(d).port == 5000)
            a.port = "6000"
            #expect(a.portHatasi == nil && StudyoAyarlari.oku(d).port == 6000)
        }
    }

    @Test func ortamdan_gelen_alan_salt_okunur_ve_yazilmaz() {
        geciciAlan { d in
            StudyoAyarlari(port: 4000).yaz(d)
            let a = AyarlarModeli(ortam: ["ARAYUZ_PORT": "4999"], defaults: d)
            #expect(a.portAlani.saltOkunur && a.portAlani.ortamdan == "4999" && a.port == "4999")
            // salt okunur alan değişse bile kayıtlı ayar ortam değeriyle ezilmez
            a.port = "1234"
            #expect(StudyoAyarlari.oku(d).port == 4000)
        }
    }

    @Test func eski_ajan_ortam_degiskenleri_ayar_alani_yapmaz() {
        // ARAYUZ_AJAN/ARAYUZ_SENARYO artık Ayarlar'da alan değildir; ortamda olsalar da port alanı etkilenmez.
        geciciAlan { d in
            let a = AyarlarModeli(ortam: ["ARAYUZ_AJAN": "sahte", "ARAYUZ_SENARYO": "/x"], defaults: d)
            #expect(!a.portAlani.saltOkunur && a.port == "4317")
        }
    }

    @Test func bos_ortam_degiskeni_ortamdan_sayilmaz() {
        geciciAlan { d in
            let a = AyarlarModeli(ortam: ["ARAYUZ_PORT": ""], defaults: d)
            #expect(!a.portAlani.saltOkunur)
        }
    }

    @Test func ortam_portu_ham_gosterilir() {
        geciciAlan { d in
            let a = AyarlarModeli(ortam: ["ARAYUZ_PORT": "abc"], defaults: d)
            #expect(a.portAlani.saltOkunur && a.port == "abc")
        }
    }

    // MARK: ajan modelleri ömrü

    @Test func ajan_modelleri_bagliyla_dogar_ve_olur() async {
        let s0 = SahteSurec(), s1 = SahteSurec()
        let k = AkisKurulumu(surecler: [s0, s1])
        let a = k.akis()
        #expect(a.ajanModelleri == nil)
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count > 0 })
        s0.hazirVer()
        await t.value
        let ilk = a.ajanModelleri
        #expect(ilk != nil)
        #expect(a.ajanModelleri === ilk)   // aynı bağlantı boyunca tek nesne
        #expect(k.api.cagri("ajanModelleri") == 0)   // çekirdek kendiliğinden yüklemez
        s0.ciktiVer(kod: 1, ["çöktü"])
        #expect(await bekle { a.asama != .hazir })
        #expect(a.ajanModelleri == nil)
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let r = Task { @MainActor in await a.yenidenDene() }
        #expect(await bekle { k.komutlar.count == 2 })
        s1.hazirVer()
        await r.value
        #expect(a.ajanModelleri != nil && a.ajanModelleri !== ilk)   // yeni bağlantıya yeni nesne
        await a.kapat()
        #expect(a.ajanModelleri == nil)
    }

    @Test func palet_acilis_akisi_birakilsa_da_cokmez() async {
        var akis: AcilisAkisi? = AkisKurulumu().akis()
        let p = PaletModeli(acilis: akis!)
        akis = nil
        p.ac()          // sahipsiz referans olsaydı çökerdi; güçlü yakalama akışı canlı tutar
        #expect(!p.acik)   // sunucu hazır değil
        p.esitle()
        #expect(!p.acik)
    }

    @Test func palet_menuden_pencere_onde_degilken_acik_kalir() async {
        let k = AkisKurulumu()
        let a = k.akis()
        let p = PaletModeli(acilis: a)
        k.api.ekle("oturumAc", .tamam(durum: 200, veri: Bos()))
        k.api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let t = Task { @MainActor in await a.baslat() }
        #expect(await bekle { k.komutlar.count > 0 })
        k.surecler[0].hazirVer()
        await t.value
        // Pencere öndeyken ⌘K değiştirir.
        p.menudenDegistir(anaPencereOnde: true)
        #expect(p.acik)
        p.menudenDegistir(anaPencereOnde: true)
        #expect(!p.acik)
        // Ana pencere kapalıyken (ya da Ayarlar öndeyken) ⌘K: palet açıksa açık kalır, kapalıysa açılır.
        p.menudenDegistir(anaPencereOnde: false)
        #expect(p.acik)
        p.menudenDegistir(anaPencereOnde: false)
        #expect(p.acik)
        p.menudenDegistir(anaPencereOnde: true)   // pencere döndükten sonra kapatır
        #expect(!p.acik)
    }

    @Test func palet_menuden_kapaliyken_etkin_degilse_acilmaz() {
        let a = AkisKurulumu().akis()
        let p = PaletModeli(acilis: a)
        p.menudenDegistir(anaPencereOnde: false)
        #expect(!p.acik)
    }
}
