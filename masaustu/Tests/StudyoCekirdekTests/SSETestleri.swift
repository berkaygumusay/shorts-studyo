import Foundation
import Testing
@testable import StudyoCekirdek

struct SSETestleri {
    func hepsi(_ parcalar: [[UInt8]]) -> [SSEOlayi] {
        var a = SSEAyristirici()
        return parcalar.flatMap { a.besle($0) }
    }
    func hepsi(_ metin: String) -> [SSEOlayi] { hepsi([Array(metin.utf8)]) }

    @Test func ornek_tek_parca_ve_birer_bayt() {
        let b = Array(ornek("olaylar.sse"))
        let tek = hepsi([b])
        let birer = hepsi(b.map { [$0] })
        #expect(tek.count == 3)
        #expect(tek == birer)
        #expect(tek.map(\.id) == ["1", "2", "3"])
        #expect(tek.allSatisfy { $0.olay == "olay" })
        #expect(tek[0].veri.hasPrefix(#"{"sira":1,"#))
    }

    @Test func crlf_parca_siniri() {
        let o = hepsi([Array("data: a\r".utf8), Array("\n\r\n".utf8)])
        #expect(o == [SSEOlayi(id: nil, olay: "message", veri: "a")])
    }

    @Test func satir_sonu_turleri() {
        #expect(hepsi("data: a\r\rdata: b\r\n\r\ndata: c\n\n").map(\.veri) == ["a", "b", "c"])
        // CR ile biten parça, ardından başka bir satır: LF yutulmaz.
        #expect(hepsi([Array("data: a\r".utf8), Array("\rdata: b\n\n".utf8)]).map(\.veri) == ["a", "b"])
    }

    @Test func yorum_ve_bos_veri_olay_degil() {
        #expect(hepsi(": kalp atışı\n\n").isEmpty)
        #expect(hepsi("event: x\n\n").isEmpty)
        #expect(hepsi("data:\n\n").isEmpty)
        #expect(hepsi("id: 5\n\n").isEmpty)
        #expect(hepsi(": yorum\ndata: a\n\n").map(\.veri) == ["a"])
    }

    @Test func cok_satirli_data() {
        #expect(hepsi("data: a\ndata: b\n\n").map(\.veri) == ["a\nb"])
        #expect(hepsi("data: a\ndata:\ndata: c\n\n").map(\.veri) == ["a\n\nc"])
    }

    @Test func alan_bicimi() {
        let o = hepsi("id: 7\nevent: olay\ndata:  iki boşluk\n\ndata:boşluksuz\n\nbilinmeyen: x\ndata: y\n\n")
        #expect(o[0] == SSEOlayi(id: "7", olay: "olay", veri: " iki boşluk"))
        #expect(o[1] == SSEOlayi(id: nil, olay: "message", veri: "boşluksuz"))
        #expect(o[2].veri == "y")
        // Bir olayın id/event alanı sonrakine sızmaz.
        #expect(o[1].id == nil)
    }

    @Test func utf8_bolunmus() {
        let b = Array("data: ğ\n\n".utf8)
        let g = b.firstIndex(of: 0xC4)!
        let o = hepsi([Array(b[...g]), Array(b[(g + 1)...])])
        #expect(o == [SSEOlayi(id: nil, olay: "message", veri: "ğ")])
    }

    @Test func tamamlanmamis_olay_bekler() {
        var a = SSEAyristirici()
        #expect(a.besle(Array("data: a\n".utf8)).isEmpty)
        #expect(a.besle(Array("\n".utf8)).count == 1)
    }
}
