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

    @Test func paletDuzSirasiGrupSirasinaGoreVeCizilenSiradir() {
        // Ham listeyi ters çevirerek grup sırasını bozarız: çizilen sıra yine Git, Senden bekleyen, İşler, Videolar, Komutlar.
        let karisik = Array(ham.reversed())
        #expect(karisik.map(\.grup) != karisik.map(\.grup).sorted { PaletGrubu.allCases.firstIndex(of: $0)! < PaletGrubu.allCases.firstIndex(of: $1)! })
        let s = PaletSirasi(karisik)
        let siralar = s.duz.map { PaletGrubu.allCases.firstIndex(of: $0.grup)! }
        #expect(siralar == siralar.sorted())
        #expect(s.duz.count == karisik.count)
        // Return, vurgulanan (çizilen) satırı çalıştırır: ham listedeki aynı sıradakini değil.
        for i in s.duz.indices { #expect(s.komut(i) == s.duz[i]) }
        #expect(s.komut(s.duz.count) == nil && s.komut(-1) == nil)
        #expect(s.komut(0)?.grup == .git)
        // Grup başlangıçları düz sırayla uyumlu.
        for g in s.gruplar { #expect(Array(s.duz[g.ilk..<(g.ilk + g.kayitlar.count)]) == g.kayitlar) }
    }

    @Test func paletSecimiUclardaSarar() {
        #expect(PaletSirasi.ilerle(0, -1, adet: 5) == 4)
        #expect(PaletSirasi.ilerle(4, 1, adet: 5) == 0)
        #expect(PaletSirasi.ilerle(2, 1, adet: 5) == 3)
        #expect(PaletSirasi.ilerle(3, 1, adet: 0) == 0)
    }

    @Test func paletListeYuksekligiSinirli() {
        #expect(PaletSirasi([]).listeYuksekligi == 2 * Tema.Bosluk.s)
        #expect(PaletSirasi(ham).duz.count > 8)
        #expect(PaletSirasi(ham).listeYuksekligi == Tema.Boy.paletEnCokListe)
        let az = PaletSirasi(ham.filter { $0.grup == .git })
        #expect(az.duz.count == 2)
        #expect(az.listeYuksekligi == 2 * Tema.Boy.paletSatir + Tema.Boy.paletBaslik + 2 * Tema.Bosluk.s)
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

    // MARK: Konum, disk

    @Test func konumKayitlaKenarSatiriylaAyniAdVeDurumdur() {
        let d = OnizlemeVerileri.anaDurum(senaryo: "ana")
        let p = PaketOzeti(kimlik: "2026-11-21-bigfoot", ad: "bigfoot", tarih: "2026-11-21")
        let tum = kenarBolumleri(durum: d, paketler: [p]).tumu
        #expect(!tum.isEmpty)
        for kayit in tum {
            let c = konumParcalari(rota: kayit.rota, durum: d, paketler: [p])
            #expect(c.ad == kayit.ad && c.durum == kayit.durum, "\(kayit.rota)")
        }
        #expect(konumParcalari(rota: .ana, durum: d, paketler: []) == ("Ana sayfa", nil))
        #expect(konumParcalari(rota: .yeni(oyun: nil), durum: d, paketler: []) == ("Yeni video", nil))
        // Listede olmayan kayıt çekirdeğin yedek başlığına düşer, durum uydurulmaz.
        #expect(konumParcalari(rota: .kesif("yok"), durum: d, paketler: []) == ("Keşif", nil))
    }

    @Test func diskMetniTurkceVirgulluDur() {
        #expect(diskMetni(42.5) == "42,5 GB boş")
        #expect(diskMetni(1.24) == "1,2 GB boş")
        #expect(diskMetni(120) == "120,0 GB boş")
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
        }
    }

    @Test func aciliyorSenaryosuKayitli() {
        #expect(Onizleme.ekranlar.contains("aciliyor"))
    }
}
