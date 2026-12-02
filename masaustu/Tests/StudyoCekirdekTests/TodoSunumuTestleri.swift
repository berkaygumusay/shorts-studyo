import Testing
@testable import StudyoCekirdek

struct TodoSunumuTestleri {
    @Test(arguments: [
        ("metin_onayi", "Seslendirme ve üretim, metni onaylayınca başlar."),
        ("gecici_muzik", "Geçici müzikle yüklenen video telif uyarısı alabilir; kitaplıktan lisanslı bir parça seç."),
        ("izin_istenmedi", "Kullandığın kaynak videonun kanalından henüz izin istenmedi; yüklemeden önce iste."),
        ("kontrol_uyari", "Kontrol raporunda uyarı var; yüklemeden önce rapora bak."),
        ("kare_uyarisi", "Bazı kareler için uyarı var (zaman ve neden kayıtlı); yüklemeden önce bak."),
        ("yeni_oneri_turu", nil),
    ] as [(String, String?)])
    func oneriAciklamasi(tur: String, beklenen: String?) {
        #expect(todoOneriAciklamasi(tur) == beklenen)
    }

    @Test(arguments: [false, true])
    func genelOnce_IslerYeniyeGore_VeBilinmeyenlerKorunur(ters: Bool) throws {
        let liste = try liste()
        let isler = [isOzeti("eski", gun: "01"), isOzeti("yeni", gun: "02"), isOzeti("bos", gun: "03")]
        let gruplar = todoGruplari(liste: liste, isler: ters ? Array(isler.reversed()) : isler)
        let beklenen: [(isAdi: String?, acik: [String], oneriler: [String], tamamlanan: [String])] = [
            (nil, ["genel"], ["genel-oneri"], []),
            ("yeni", ["ilk", "son"], ["yeni-oneri"], ["biten"]),
            ("eski", [], ["eski-oneri"], []),
            ("kayip", ["bagli"], [], []),
        ]
        #expect(gruplar.map(\.isAdi) == beklenen.map(\.isAdi))
        for (grup, satir) in zip(gruplar, beklenen) {
            #expect(grup.aciklar.map(\.kimlik) == satir.acik)
            #expect(grup.oneriler.map(\.metin) == satir.oneriler)
            #expect(grup.tamamlananlar.map(\.kimlik) == satir.tamamlanan)
        }
        #expect(gruplar.last?.kayit == nil)
        #expect(gruplar.first(where: { $0.isAdi == "yeni" })?.ilkAcikMetin == "ilk")
        #expect(gruplar.first(where: { $0.isAdi == "eski" })?.ilkAcikMetin == "eski-oneri")
    }

    @Test(arguments: [("yeni", 3), ("eski", 1), ("kayip", 1), ("bos", 0)])
    func videoSayaciYalnizOIsinAciklariVeOnerileri(ad: String, beklenen: Int) throws {
        let liste = try liste()
        #expect(videoTodoSayisi(liste: liste, is: ad) == beklenen)
    }

    private func isOzeti(_ ad: String, gun: String) -> IsOzeti {
        IsOzeti(ad: ad, aday: ad, baslik: ad, tur: "gizem", oyun: Oyun(ad: "Oyun", kisaAd: "Oyun", takmaAdlar: [], yayinci: nil),
                kesif: "kesif", asama: .bitti, durum: .bitti, guncelleme: "2026-12-\(gun)T10:00:00Z")
    }

    private func liste() throws -> TodoListesi {
        var liste = try StudyoJSON.coz(TodoListesi.self, ornek("v3/todolar.json"))
        liste.ogeler = [todo("son", is: "yeni", sira: 4), todo("genel", is: nil, sira: 3),
                        todo("biten", is: "yeni", sira: 0, bitti: true), todo("bagli", is: "kayip", sira: 2),
                        todo("ilk", is: "yeni", sira: 1)]
        liste.oneriler = [TodoOnerisi(tur: "metin_onayi", metin: "eski-oneri", is: "eski"),
                          TodoOnerisi(tur: "gecici_muzik", metin: "yeni-oneri", is: "yeni"),
                          TodoOnerisi(tur: "yeni_tur", metin: "genel-oneri", is: nil)]
        return liste
    }

    private func todo(_ kimlik: String, is isAdi: String?, sira: Int, bitti: Bool = false) -> Todo {
        Todo(kimlik: kimlik, metin: kimlik, bitti: bitti, is: isAdi, sira: sira, olusturma: "", guncelleme: "")
    }
}
