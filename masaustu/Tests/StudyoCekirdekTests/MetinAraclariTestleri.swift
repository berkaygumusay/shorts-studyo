import Foundation
import Testing
@testable import StudyoCekirdek

struct MetinAraclariTestleri {
    @Test func ilk_cumle() {
        #expect(ilkCumle("Bu tren. Kimse bilmiyor.") == "Bu tren.")
        #expect(ilkCumle("Ne? Evet.") == "Ne?")
        #expect(ilkCumle("Dur! Git.") == "Dur!")
        #expect(ilkCumle("Belki… Sonra.") == "Belki…")
        #expect(ilkCumle("  Baştaki boşluk. Sonra.") == "Baştaki boşluk.")
        #expect(ilkCumle("Nokta yok burada") == "Nokta yok burada")
        #expect(ilkCumle("3.5 kg ağır. Evet.") == "3.5 kg ağır.")
        #expect(ilkCumle("Tek cümle.") == "Tek cümle.")
    }

    @Test func ilk_cumleyi_degistir_bas_bosluk_korunur() {
        #expect(ilkCumleyiDegistir("Bu tren. Kimse bilmiyor.", "Yeni giriş!") == "Yeni giriş! Kimse bilmiyor.")
        #expect(ilkCumleyiDegistir("Bir.\n\nİki. Üç.", "X.") == "X.\n\nİki. Üç.")
        #expect(ilkCumleyiDegistir("Nokta yok", "Y.") == "Y.")
        #expect(ilkCumleyiDegistir("  Bir. İki.", "X.") == "  X. İki.")
    }

    @Test func vurgula_cakismasiz() {
        let m = "Bir şey oldu. Kimse bilmiyor. Sonra bitti."
        #expect(vurgula(m, ["Kimse bilmiyor.", "Sonra bitti."]) == [
            MetinParcasi(metin: "Bir şey oldu. ", uyari: false),
            MetinParcasi(metin: "Kimse bilmiyor.", uyari: true),
            MetinParcasi(metin: " ", uyari: false),
            MetinParcasi(metin: "Sonra bitti.", uyari: true),
        ])
        #expect(vurgula(m, ["yok böyle cümle"]) == [MetinParcasi(metin: m, uyari: false)])
        #expect(vurgula(m, []) == [MetinParcasi(metin: m, uyari: false)])
        #expect(vurgula("abcdef", ["abcd", "cdef"]).filter(\.uyari).map(\.metin) == ["abcd"])
        #expect(vurgula("abc", [""]) == [MetinParcasi(metin: "abc", uyari: false)])
    }

    @Test func kelime_ve_saniye() {
        let yuz = Array(repeating: "kelime", count: 132).joined(separator: " ")
        #expect(kelimeSayisi(yuz) == 132)
        #expect(tahminiSaniye(yuz) == 47)
        #expect(kelimeSayisi("  ") == 0)
        #expect(kelimeSayisi("a\n b\tc") == 3)
    }

    @Test func crlf_birlesik_isaret_ve_zwj() {
        #expect(ilkCumle("Bir.\r\nİki.") == "Bir.")
        #expect(ilkCumle("\r\n Bir. İki.") == "Bir.")
        #expect(ilkCumleyiDegistir("Bir.\r\nİki.", "X.") == "X.\r\nİki.")
        #expect(kelimeSayisi("a\r\nb\r\n\r\nc") == 3)
        // Birleşik işaret: "e" + U+0301 bir arada kalır; nokta işaretin ardından gelir.
        #expect(ilkCumle("Cafe\u{301}. Sonra.") == "Cafe\u{301}.")
        #expect(ilkCumleyiDegistir("Cafe\u{301}. Sonra.", "Y.") == "Y. Sonra.")
        #expect(vurgula("Cafe\u{301}. Sonra.", ["Sonra."]).map(\.metin) == ["Cafe\u{301}. ", "Sonra."])
        // ZWJ dizisi tek karakter gibi taşınır, ortadan bölünmez.
        let aile = "👨\u{200D}👩\u{200D}👧"
        #expect(ilkCumle("\(aile) geldi. Sonra.") == "\(aile) geldi.")
        #expect(ilkCumleyiDegistir("\(aile) geldi. Sonra.", "Z.") == "Z. Sonra.")
        #expect(vurgula("Ön \(aile) son.", [aile]).map(\.metin) == ["Ön ", aile, " son."])
        #expect(kelimeSayisi("\(aile) \(aile)") == 2)
    }

    @Test func js_kirp() {
        #expect(jsKirp("\u{FEFF}\u{A0} a b \u{3000}\r\n") == "a b")
        #expect(jsKirp("   ") == "")
        #expect(jsKirp("") == "")
        #expect(jsKirp("e\u{301}") == "e\u{301}")
    }
}
