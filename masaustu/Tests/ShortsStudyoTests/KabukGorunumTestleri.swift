import Foundation
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

@Suite("Kabuk görünümü")
struct KabukGorunumTestleri {
    private let durum = OnizlemeVerileri.anaDurum(senaryo: "ana")
    private var ham: [PaletKaydi] {
        paletKayitlari(durum: durum, isPaketi: nil, paketler: [PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")])
    }

    // MARK: Palet sırası

    @Test func paletDuzSirasiGrupSirasinaGore() {
        // Ham listeyi ters çevirerek grup sırasını bozarız: çizilen sıra yine Git, Senden bekleyen, İşler, Videolar, Komutlar.
        let karisik = Array(ham.reversed())
        #expect(karisik.first?.grup != .git)
        let s = PaletSirasi(karisik)
        let siralar = s.duz.map { PaletGrubu.allCases.firstIndex(of: $0.grup)! }
        #expect(siralar == siralar.sorted())
        #expect(s.duz.count == karisik.count && s.komut(s.duz.count) == nil && s.komut(-1) == nil)
        #expect(s.komut(0)?.grup == .git)
        for g in s.gruplar { #expect(Array(s.duz[g.ilk..<(g.ilk + g.kayitlar.count)]) == g.kayitlar) }
    }

    @Test func paletSecimiEylemKimligiyleTutulur() {
        let s = PaletSirasi(ham)
        let hedef = s.duz[4].eylem
        #expect(s.indeks(secim: hedef, sonIndeks: 0) == 4)
        // Liste süzülüp yeniden dizilince aynı eylem seçili kalır (indeks değişse de).
        let dar = PaletSirasi(paletSuz(ham, sorgu: s.duz[4].baslik))
        #expect(dar.indeks(secim: hedef, sonIndeks: 4) == dar.duz.firstIndex { $0.eylem == hedef })
        // Seçili kayıt yok olursa en yakın geçerli satır; boş listede 0; seçim hiç yoksa son bilinen yere sıkıştırılır.
        let yok = PaletSirasi(ham.filter { $0.eylem != hedef })
        #expect(yok.indeks(secim: hedef, sonIndeks: 4) == 4)
        #expect(yok.indeks(secim: hedef, sonIndeks: 999) == yok.duz.count - 1)
        #expect(yok.indeks(secim: nil, sonIndeks: -3) == 0)
        #expect(PaletSirasi([]).indeks(secim: hedef, sonIndeks: 7) == 0)
    }

    @Test func paletAyniEylemiBirKezCizer() {
        let ikili = ham + ham
        #expect(PaletSirasi(ikili).duz.count == ham.count)
        #expect(Set(PaletSirasi(ham).duz.map(\.eylem)).count == PaletSirasi(ham).duz.count)
    }

    @Test func paletSecimiUclardaSarar() {
        #expect(PaletSirasi.ilerle(0, -1, adet: 5) == 4)
        #expect(PaletSirasi.ilerle(4, 1, adet: 5) == 0)
        #expect(PaletSirasi.ilerle(2, 1, adet: 5) == 3)
        #expect(PaletSirasi.ilerle(3, 1, adet: 0) == 0)
    }

    @Test func paletListeYuksekligiYetimBaslikBirakmaz() {
        let uzun = PaletSirasi(paletKayitlari(durum: OnizlemeVerileri.anaDurum(senaryo: "kenar-uzun"), isPaketi: nil,
                                              paketler: OnizlemeVerileri.anaPaketler(senaryo: "kenar-uzun")?.paketler ?? []))
        #expect(uzun.duz.count > 20)
        #expect(PaletSirasi([]).listeYuksekligi() == 2 * Tema.Bosluk.s)
        let az = PaletSirasi(ham.filter { $0.grup == .git })
        #expect(az.listeYuksekligi() == 2 * Tema.Boy.paletSatir + Tema.Boy.paletBaslik + 2 * Tema.Bosluk.s)
        let pay = Tema.Bosluk.s
        for en in stride(from: CGFloat(120), through: 520, by: 7) {
            let h = uzun.listeYuksekligi(en: en)
            #expect(h <= max(en, 3 * pay + Tema.Boy.paletBaslik + Tema.Boy.paletSatir), "en \(en)")
            // Düzen: başlık, satırlar... ; hiçbir grup başlığı görünüp ilk satırı görünmez kalamaz.
            var y = pay
            for g in uzun.gruplar {
                let baslikBasi = y
                y += Tema.Boy.paletBaslik
                // Başlık yazısı 34 pt'lik çerçevenin altındaki ~16 pt'tedir; görünür kesimde yazı varsa ilk satır da görünür olmalı.
                if h > baslikBasi + Tema.Boy.paletBaslik - 16 { #expect(y < h, "yetim başlık: en \(en), h \(h), grup \(g.grup)") }
                y += CGFloat(g.kayitlar.count) * Tema.Boy.paletSatir
            }
        }
    }

    @Test func paletGercekVeriyleHerKayitTekSatirdir() {
        let d = OnizlemeVerileri.anaDurum(senaryo: "ana")
        let p = PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")
        let ham = paletKayitlari(durum: d, isPaketi: nil, paketler: [p])
        let s = PaletSirasi(ham)
        #expect(s.duz.count == ham.count)
        #expect(s.gruplar.map(\.grup) == PaletGrubu.allCases.filter { g in ham.contains { $0.grup == g } })
    }

    // MARK: Adım şeridi

    @Test func seritKonumuSikistirilirVeBolumlerEsittir() {
        #expect(SeritGeometrisi.konum(-3, adet: 6) == 0)
        #expect(SeritGeometrisi.konum(9, adet: 6) == 5)
        #expect(SeritGeometrisi.konum(2, adet: 6) == 2)
        #expect(SeritGeometrisi.konum(1, adet: 0) == 0)
        #expect(SeritGeometrisi.bolumGenisligi(600, adet: 6) == 100)
        #expect(SeritGeometrisi.x(3, toplam: 600, adet: 6) == 300)
        #expect(SeritGeometrisi.x(0, toplam: 600, adet: 6) == 0)
        #expect(SERIT_ADIMLARI.count == 6)
    }

    @Test func tamamlanmisIsteCetvelYuzdeYuzVePlayheadSagUcta() {
        #expect(SeritGeometrisi.bitenGenislik(5, tamam: true, toplam: 600, adet: 6) == 600)
        #expect(SeritGeometrisi.bitenGenislik(5, tamam: false, toplam: 600, adet: 6) == 500)
        #expect(SeritGeometrisi.playheadX(5, tamam: true, toplam: 600, adet: 6, kalinlik: 2) == 598)
        #expect(SeritGeometrisi.playheadX(2, tamam: false, toplam: 600, adet: 6, kalinlik: 2) == 200)
        let d = OnizlemeVerileri.anaDurum(senaryo: "ana")
        let biten = d?.isler.first { $0.durum == .bitti }
        let suren = d?.isler.first { $0.durum == .calisiyor }
        #expect(biten != nil && suren != nil)
        #expect(seritTamam(rota: .isKaydi(biten!.ad), durum: d))
        #expect(!seritTamam(rota: .isKaydi(suren!.ad), durum: d) && !seritTamam(rota: .ana, durum: d) && !seritTamam(rota: .kesif("x"), durum: d))
    }

    @Test func seritEtiketiAdimVeToplamiSoyler() {
        #expect(SeritGeometrisi.etiket(2, tamam: false, adimlar: SERIT_ADIMLARI) == "Adım 3 / 6, Konu")
        #expect(SeritGeometrisi.etiket(5, tamam: true, adimlar: SERIT_ADIMLARI) == "Adım 6 / 6, Video, tamamlandı")
        #expect(SeritGeometrisi.etiket(9, tamam: false, adimlar: SERIT_ADIMLARI) == "Adım 6 / 6, Video")
        #expect(SeritGeometrisi.etiket(0, tamam: false, adimlar: []) == "")
    }

    @Test func sayfaPayiTekKaynak() {
        #expect(sayfaPayi(genislik: 768) == 24 && sayfaPayi(genislik: 1047) == 24)
        #expect(sayfaPayi(genislik: 1100) == 32 && sayfaPayi(genislik: 1344) == 32)
        #expect(sayfaPayi(genislik: 1496) == CGFloat(108))      // geniş pencerede içerik 1280'de ortalı kalır
        #expect(sayfaPayi(genislik: 2000) == CGFloat(360))
    }

    // MARK: Konum, disk

    @Test func konumKayitlaKenarSatiriylaAyniAdVeDurumdur() {
        let d = OnizlemeVerileri.anaDurum(senaryo: "ana")
        let p = PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")
        let tum = kenarBolumleri(durum: d, paketler: [p]).tumu
        #expect(!tum.isEmpty)
        for kayit in tum {
            let c = konumParcalari(rota: kayit.rota, durum: d, bolumler: kenarBolumleri(durum: d, paketler: [p]))
            #expect(c.ad == kayit.ad && c.durum == kayit.durum, "\(kayit.rota)")
        }
        #expect(konumParcalari(rota: .ana, durum: d, bolumler: kenarBolumleri(durum: d, paketler: [])) == ("Ana sayfa", nil))
        #expect(konumParcalari(rota: .yeni(oyun: nil), durum: d, bolumler: kenarBolumleri(durum: d, paketler: [])) == ("Yeni video", nil))
        // Listede olmayan kayıt çekirdeğin yedek başlığına düşer, durum uydurulmaz.
        #expect(konumParcalari(rota: .kesif("yok"), durum: d, bolumler: kenarBolumleri(durum: d, paketler: [])) == ("Keşif", nil))
    }

    @Test func diskBicimiHerYerdeTek() {
        #expect(diskBicimi(42.5) == "42,5 GB" && diskBicimi(1.2) == "1,2 GB")
        let d = OnizlemeVerileri.anaDurum(senaryo: "ana")
        var az = d!; az.diskBosGb = 1.2
        #expect(kabukUyarilari(durum: az, ulasilamiyor: false, hata: nil).disk?.contains("1,2 GB boş") == true)
    }

    // MARK: T2c: kenar kaydırma, palet duyuru ve solma, kaydırma çubuğu

    @MainActor @Test func kenariSabitlemekGeciciAcikligiKapatir() {
        let akis = AcilisAkisi(depo: nil, ortam: [:], ayarlar: StudyoAyarlari(),
                               surecUret: { SunucuSureci(komut: $0) }, istemciUret: { Istemci(taban: $0) })
        let uygulama = UygulamaModeli(acilis: akis, ayarlar: AyarlarModeli(ortam: [:]))
        #expect(uygulama.kenarSabit && !uygulama.kenarGecici)
        uygulama.kenarGeciciAc()
        #expect(!uygulama.kenarGecici)
        uygulama.kenarSabitliginiDegistir()
        uygulama.kenarGeciciAc()
        #expect(!uygulama.kenarSabit && uygulama.kenarGecici)
        uygulama.kenarSabitliginiDegistir()
        #expect(uygulama.kenarSabit && !uygulama.kenarGecici)
    }

    @Test func kenarKaydirmaSatirGecGirinceBirKezKaydirir() {
        var k = KenarKaydirma()
        let r = Rota.kesif("k9")
        let birinci = k.gerekli(rota: r, satirVar: false)      // satır henüz listede yok: kaydırılmaz
        let ikinci = k.gerekli(rota: r, satirVar: true)        // listeye girdi: bir kez
        let ucuncu = k.gerekli(rota: r, satirVar: true)        // yeniden kaydırılmaz (kullanıcının kaydırmasına karışmaz)
        let dorduncu = k.gerekli(rota: .ana, satirVar: true)   // rota değişti: yeni kayıt
        let besinci = k.gerekli(rota: r, satirVar: true)       // geri dönüş: yeniden
        #expect(!birinci && ikinci && !ucuncu && dorduncu && besinci)
    }

    @Test func kenarKaydirmaYokSatiraGidipDonunceYenidenKaydirir() {
        var k = KenarKaydirma()
        let p = Rota.kesif("p"), x = Rota.kesif("x")
        let birinci = k.gerekli(rota: p, satirVar: true)
        let ikinci = k.gerekli(rota: x, satirVar: false)
        let ucuncu = k.gerekli(rota: p, satirVar: true)
        let dorduncu = k.gerekli(rota: p, satirVar: true)
        #expect(birinci)
        #expect(!ikinci)
        #expect(ucuncu)
        #expect(!dorduncu)
    }

    @Test func kaydirmaAlaniAppKitMudahalesiYok() throws {
        let kaynak = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Tasarim/KaydirmaAlani.swift")
        let kod = try String(contentsOf: kaynak, encoding: .utf8)
        #expect(!kod.contains("scrollerStyle"))
        #expect(!kod.contains("NSViewRepresentable"))
    }

    @Test func kenarDipSenaryosuSeciliKayitEnAltta() {
        let b = kenarBolumleri(durum: OnizlemeVerileri.anaDurum(senaryo: "kenar-uzun"), paketler: OnizlemeVerileri.anaPaketler(senaryo: "kenar-uzun")?.paketler ?? [])
        #expect(b.tumu.last?.rota == .kesif("kesif-0"))
        #expect(Onizleme.ekranlar.contains("kenar-dip"))
    }

    @Test func paletDuyurusuKayitDurumVeSira() {
        let s = PaletSirasi(ham)
        for i in s.duz.indices { #expect(s.duyuru(i) == "\(s.duz[i].baslik), \(s.duz[i].sag), \(i + 1) / \(s.duz.count)") }
        #expect(PaletSirasi([]).duyuru(0) == "Sonuç yok")
        // Aynı indekste farklı kayıt farklı duyuru üretir (kimlik değişimi duyurulur).
        let a = PaletSirasi(ham), b = PaletSirasi(Array(ham.dropFirst()))
        #expect(a.duyuru(0) != b.duyuru(0))
    }

    @Test func paletSolmasiGercekKaydirmayaBagli() {
        #expect(PaletSirasi.altaDevamVar(icerikAlt: 700, gorunurYukseklik: 380))      // üstte: devam var
        #expect(PaletSirasi.altaDevamVar(icerikAlt: 400, gorunurYukseklik: 380))      // az kaldı
        #expect(!PaletSirasi.altaDevamVar(icerikAlt: 380, gorunurYukseklik: 380))     // son satır görünür
        #expect(!PaletSirasi.altaDevamVar(icerikAlt: 380.5, gorunurYukseklik: 380))   // yuvarlama payı
        #expect(!PaletSirasi.altaDevamVar(icerikAlt: 200, gorunurYukseklik: 380))     // sığıyor
    }

    @Test func ekranlardaCiplakScrollViewYokKaydirmaOtomatik() throws {
        let kok = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo")
        for alt in ["Ekranlar", "Kabuk/SunucuAcilamadi.swift"] {
            let url = kok.appendingPathComponent(alt)
            let dosyalar = alt.hasSuffix(".swift") ? [url] : try FileManager.default.contentsOfDirectory(at: url, includingPropertiesForKeys: nil).filter { $0.pathExtension == "swift" }
            for d in dosyalar where d.lastPathComponent != "DuzMetinAlani.swift" {
                let metin = try String(contentsOf: d, encoding: .utf8)
                #expect(!metin.contains("ScrollView {"), "\(d.lastPathComponent): dikey kaydırma KaydirmaAlani ile")
            }
        }
        let tanim = try String(contentsOf: kok.appendingPathComponent("Tasarim/KaydirmaAlani.swift"), encoding: .utf8)
        #expect(tanim.contains(".scrollIndicators(.automatic)"))
    }

    // MARK: Kaynak taraması

    @Test func kabukDosyalarindaHamRenkYok() throws {
        let kok = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Sources/ShortsStudyo/Kabuk")
        let dosyalar = try FileManager.default.contentsOfDirectory(at: kok, includingPropertiesForKeys: nil).filter { $0.pathExtension == "swift" }
        #expect(dosyalar.count >= 6)
        let yasak = ["Color(hex", "Color(red", "Color(white", "NSColor(", ".foregroundStyle(.white", ".foregroundStyle(.red", ".foregroundColor(", "Color.white", "Color.black", "Color.red"]
        for d in dosyalar {
            let metin = try String(contentsOf: d, encoding: .utf8)
            for y in yasak { #expect(!metin.contains(y), "\(d.lastPathComponent): \(y)") }
            // Ham yazı boyutu da yalnız Tema'da (Ortak.swift dahil).
            #expect(!metin.contains(".font(.system(size:"), "\(d.lastPathComponent): ham yazı boyutu")
        }
    }

    @Test func aciliyorSenaryosuKayitli() {
        #expect(Onizleme.ekranlar.contains("aciliyor"))
    }
}
