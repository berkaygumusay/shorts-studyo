import Foundation
import Testing
@testable import StudyoCekirdek

struct OyunKucukResmiTestleri {
    private let yol = "/api/oyun/ozel/kucuk-resim"

    @Test func oyunAlaniCozulurVeKodlanirkenYoklukKorunur() throws {
        let kodlayici = JSONEncoder()
        for (alan, beklenen) in [("", nil), (",\"kucuk_resim\":null", nil), (",\"kucuk_resim\":\"\(yol)\"", yol)] as [(String, String?)] {
            let oyun = try oyunCoz(alan: alan)
            #expect(oyun.kucukResim == beklenen)
            let kopya = try JSONDecoder().decode(Oyun.self, from: kodlayici.encode(oyun))
            let sonuc = oyunKucukResimYolu(oyun: kopya, kisaAd: kopya.kisaAd, yetenek: true)
            #expect(sonuc == (alan.isEmpty ? "/api/oyun/RDR2/kucuk-resim" : beklenen))
        }
        let bozuk = try oyunCoz(alan: ",\"kucuk_resim\":123")
        #expect(bozuk.kucukResim == nil)
        #expect(oyunKucukResimYolu(oyun: bozuk, kisaAd: "RDR2", yetenek: true) == nil)
    }

    @Test func yolTablosu() throws {
        let sunucuYolu = try oyunCoz(alan: ",\"kucuk_resim\":\"\(yol)\"")
        let bosAlan = try oyunCoz(alan: ",\"kucuk_resim\":null")
        let yabanci = try oyunCoz(alan: ",\"kucuk_resim\":\"https://example.invalid/kucuk-resim\"")
        let bosYol = try oyunCoz(alan: ",\"kucuk_resim\":\"\"")
        let tablo: [(Oyun?, String, Bool, String?)] = [
            (sunucuYolu, "RDR2", false, nil), (sunucuYolu, "RDR2", true, yol),
            (bosAlan, "RDR2", true, nil), (yabanci, "RDR2", true, nil), (bosYol, "RDR2", true, nil),
            (nil, "GTA 6", true, "/api/oyun/GTA%206/kucuk-resim"),
            (nil, "A/B ?#%", true, "/api/oyun/A%2FB%20%3F%23%25/kucuk-resim"),
            (nil, "Çığ", true, "/api/oyun/%C3%87%C4%B1%C4%9F/kucuk-resim"),
            (nil, "", true, nil), (nil, "  ", true, nil),
        ]
        for (oyun, kisaAd, yetenek, beklenen) in tablo {
            #expect(oyunKucukResimYolu(oyun: oyun, kisaAd: kisaAd, yetenek: yetenek) == beklenen, "\(kisaAd)")
        }
    }

    @Test func turVeKesifOyunNesnesiAyniAlaniOkur() throws {
        let turler = Data(#"[{"anahtar":"gizem","ad":"Gizem","aciklama":"","uretilebilir":true},{"anahtar":"oyun","ad":"Oyun","aciklama":"","uretilebilir":true,"oyun":{"ad":"Red Dead Redemption 2","kisa_ad":"RDR2","takma_adlar":[],"kucuk_resim":"/api/oyun/ozel/kucuk-resim"}}]"#.utf8)
        let tur = try JSONDecoder().decode([TurBilgisi].self, from: turler)
        #expect(tur.first?.oyun == nil)
        #expect(tur.last?.oyun?.kucukResim == yol)

        var kesif = try #require(JSONSerialization.jsonObject(with: ornek("kesif-tur-bekliyor.json")) as? [String: Any])
        var oyun = try #require(kesif["oyun"] as? [String: Any])
        oyun["kucuk_resim"] = yol
        kesif["oyun"] = oyun
        let kayit = try JSONDecoder().decode(Kesif.self, from: JSONSerialization.data(withJSONObject: kesif))
        #expect(kayit.oyun?.kucukResim == yol)
    }

    @MainActor @Test func yokVeCozulemeyenGorselOturumdaYenidenIstenmez() async {
        let api = SahteAPI()
        api.ekle("oyunKucukResmi", ApiSonuc<Data>.hata(durum: 404, ileti: "yok"))
        api.ekle("oyunKucukResmi", ApiSonuc<Data>.tamam(durum: 200, veri: Data("JPEG değil".utf8)))
        let yukleyici = OyunKucukResmiYukleyici(api: api)
        let bozukYol = "/api/oyun/bozuk/kucuk-resim"
        for istenen in [yol, yol, bozukYol, bozukYol] {
            let resim = await yukleyici.resim(yol: istenen, yetenek: true)
            #expect(resim == nil)
        }
        #expect(api.cagri("oyunKucukResmi") == 2)
    }

    @MainActor @Test func yetenekVeyaYolYoksaCagriYok() async {
        let api = SahteAPI()
        let yukleyici = OyunKucukResmiYukleyici(api: api)
        let kapali = await yukleyici.resim(yol: yol, yetenek: false)
        let eksik = await yukleyici.resim(yol: nil, yetenek: true)
        #expect(kapali == nil && eksik == nil)
        #expect(api.cagri("oyunKucukResmi") == 0)
    }

    @MainActor @Test func eszamanliIkiIstekBirlesirVeBirininIptaliDigeriniKesmez() async throws {
        let api = SahteAPI()
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("oyunKucukResmi", ApiSonuc<Data>.hata(durum: 404, ileti: "yok"), kapi: kapi)
        let yukleyici = OyunKucukResmiYukleyici(api: api)
        let ilk = Task { await yukleyici.resim(yol: yol, yetenek: true) }
        defer { ilk.cancel() }
        try #require(await bekle { api.cagri("oyunKucukResmi") == 1 })

        var ikinciBasladi = false
        let ikinci = Task { @MainActor in
            ikinciBasladi = true
            return await yukleyici.resim(yol: yol, yetenek: true)
        }
        defer { ikinci.cancel() }
        try #require(await bekle { ikinciBasladi })
        ilk.cancel()
        let iptalSonucu = await ilk.value
        #expect(iptalSonucu == nil)
        #expect(api.biten("oyunKucukResmi") == 0)
        kapi.ac()
        let ikinciSonuc = await ikinci.value
        #expect(ikinciSonuc == nil)
        #expect(api.cagri("oyunKucukResmi") == 1)
    }

    @MainActor @Test func sonBekleyeninIptaliIstekVeOlumsuzOnbellegiBirakir() async throws {
        let api = SahteAPI()
        let kapi = Kapi()
        defer { kapi.ac() }
        api.ekle("oyunKucukResmi", ApiSonuc<Data>.hata(durum: 404, ileti: "yok"), kapi: kapi, iptaliYoksay: true)
        let yukleyici = OyunKucukResmiYukleyici(api: api)
        let gorev = Task { await yukleyici.resim(yol: yol, yetenek: true) }
        defer { gorev.cancel() }
        try #require(await bekle { api.cagri("oyunKucukResmi") == 1 })
        gorev.cancel()
        let sonuc = await gorev.value
        #expect(sonuc == nil)
        try #require(await bekle { api.biten("oyunKucukResmi") == 1 })
        _ = await yukleyici.resim(yol: yol, yetenek: true)
        #expect(api.cagri("oyunKucukResmi") == 2)
    }

    private func oyunCoz(alan: String) throws -> Oyun {
        try JSONDecoder().decode(Oyun.self, from: Data(#"{"ad":"Red Dead Redemption 2","kisa_ad":"RDR2","takma_adlar":[],"gelecek_alan":true\#(alan)}"#.utf8))
    }
}
