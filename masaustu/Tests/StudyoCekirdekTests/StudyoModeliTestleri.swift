import Foundation
import Testing
@testable import StudyoCekirdek

@MainActor
struct StudyoModeliTestleri {
    let api = SahteAPI()
    let saat = SahteSaat()
    let uc = Duration.seconds(3)
    let on = Duration.seconds(10)

    func model() -> StudyoModeli { StudyoModeli(api: api, aralik: uc, zamanAsimi: on, uyu: saat.uyu) }

    /// Döngü bir sonraki 3 sn uykusuna girene dek bekler, sonra onu uyandırır (= bir zaman damgası geçti).
    func tik() async {
        let once = saat.kayitSayisi(uc)
        #expect(await bekle { saat.bekleyen(uc) > 0 })
        saat.birak(uc)
        #expect(await bekle { saat.kayitSayisi(uc) > once })
    }

    @Test func durum_3sn_yoklanir() async {
        for _ in 0..<3 { api.ekle("durum", .tamam(durum: 200, veri: durumYaniti())) }
        let m = model()
        m.baslat()
        #expect(await bekle { m.durum != nil })
        await tik()
        #expect(await bekle { api.biten("durum") == 2 })   // önceki istek bitmeden sıradaki tik yeni istek açmaz
        await tik()
        #expect(await bekle { api.biten("durum") == 3 })
        m.durdur()
        #expect(api.cagri("durum") == 3)
        #expect(saat.kayit.filter { $0 == uc }.count >= 3)
        #expect(Set(saat.kayit.filter { $0 != on }) == [uc])   // aralık hep 3 sn
    }

    @Test func biten_is_sonraki_yoklamada_kenar_isaretini_degistirir() async throws {
        let rota = Rota.isKaydi("is-a")
        let hatali = isOzetiOrnegi(ad: "is-a", durum: .hata)
        let bitti = isOzetiOrnegi(ad: "is-a", durum: .bitti, asama: .bitti)
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi(isler: [hatali])))
        api.ekle("durum", .tamam(durum: 200, veri: durumOrnegi(isler: [bitti])))
        let m = model()
        m.rota = rota
        m.baslat()
        defer { m.durdur() }
        #expect(await bekle { m.durum?.isler.first?.durum == .hata })
        let eski = kenarBolumleri(durum: m.durum, paketler: [])
        let hataSatiri = try #require(eski.tamamlanmayan.first)
        #expect(hataSatiri.kayitIsareti == .hata)
        #expect(eski.listeOgeleri.map(\.id) == [.baslik(.tamamlanmayan), .kayit(rota, .tamamlanmayan, .hata)])

        await tik()

        #expect(await bekle { m.durum?.isler.first?.durum == .bitti })
        let yeni = kenarBolumleri(durum: m.durum, paketler: [])
        let bitenSatir = try #require(yeni.videolar.first)
        #expect(yeni.tamamlanmayan.isEmpty)
        #expect(bitenSatir.rota == hataSatiri.rota)
        #expect(bitenSatir.kayitIsareti == .biten)
        #expect(yeni.listeOgeleri.map(\.id) == [.baslik(.video), .kayit(rota, .video, .biten)])
        #expect(api.cagri("durum") == 2)
    }

    @Test func ikinci_is_oturumu_gecmisle_baslar_ve_son_siradan_surdurur() async {
        let ilkAkis = AsyncThrowingStream<[UInt8], Error> { k in
            k.yield(olayBlogu(1) + olayBlogu(2))
        }
        let kaynak = SahteKaynak([
            .akis(ilkAkis),
            .parcalar([olayBlogu(2) + olayBlogu(3)], hataIle: false),
        ])
        api.kaynak = kaynak
        let m = model()
        do {
            let ilk = m.isOturumu("is-a")
            ilk.baslat()
            #expect(await bekle { ilk.olaylar.last?.sira == 2 })
            ilk.durdur()
        }

        let ikinci = m.isOturumu("is-a")
        #expect(ikinci.uretimOturumu().gunluk.map(\.sira) == [1, 2])
        ikinci.baslat()
        defer { ikinci.durdur() }
        #expect(await bekle { ikinci.olaylar.last?.sira == 3 })
        #expect(Array(kaynak.sonralar.prefix(2)) == [0, 2])
        #expect(ikinci.olaylar.map(\.sira) == [1, 2, 3])
    }

    @Test func silinen_isin_olay_gecmisi_ve_sira_girdisi_temizlenir() {
        let m = model()
        api.kaynak = SahteKaynak([])
        _ = m.isOturumu("is-a")
        _ = m.isOturumu("is-b")
        #expect(m.isOlayGecmisleri["is-a"] != nil)
        #expect(m.isOlayGecmisiSirasi == ["is-a", "is-b"])

        m.silindi(.is(ad: "is-a", baslik: "A"))
        #expect(m.isOlayGecmisleri["is-a"] == nil && m.isOlayGecmisleri["is-b"] != nil)
        #expect(m.isOlayGecmisiSirasi == ["is-b"])
    }

    @Test func dokuzuncu_is_en_eski_olay_gecmisini_dusurur() async {
        let m = model()
        for n in 1...9 {
            api.kaynak = SahteKaynak([.parcalar([olayBlogu(n)], hataIle: false)])
            let oturum = m.isOturumu("is-\(n)")
            oturum.baslat()
            #expect(await bekle { oturum.olaylar.last?.sira == n })
            oturum.durdur()
        }

        for n in 2...9 {
            #expect(m.isOturumu("is-\(n)").olaylar.map(\.sira) == [n])
        }
        let kaynak = SahteKaynak([])
        api.kaynak = kaynak
        let enEski = m.isOturumu("is-1")
        #expect(enEski.olaylar.isEmpty)
        enEski.baslat()
        defer { enEski.durdur() }
        #expect(await bekle { kaynak.sonralar == [0] })
    }

    @Test func yavas_sunucuda_istek_yigilmaz() async {
        let kapi = Kapi()
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: kapi)
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(disk: 1)))
        let m = model()
        m.baslat()
        #expect(await bekle { api.cagri("durum") == 1 })
        await tik(); await tik(); await tik()
        await yarat()
        #expect(api.cagri("durum") == 1)
        kapi.ac()
        #expect(await bekle { m.durum != nil })
        await tik()
        #expect(await bekle { api.cagri("durum") == 2 })
        m.durdur()
    }

    @Test func elle_yenileme_sonra_bir_kez() async {
        let kapi = Kapi()
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: kapi)
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(disk: 1)))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(disk: 1)))
        let m = model()
        m.baslat()
        #expect(await bekle { api.cagri("durum") == 1 })
        m.yenile(); m.yenile(); m.yenile()
        await yarat()
        #expect(api.cagri("durum") == 1)   // sürerken yeni istek yok
        kapi.ac()
        #expect(await bekle { api.biten("durum") == 2 })
        await yarat()
        #expect(api.cagri("durum") == 2)   // üç elle istek tek ek okumaya indi
        #expect(m.diskAz)
        m.durdur()
    }

    @Test func takili_sunucu_zaman_asimi() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: Kapi())   // hiç dönmez
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let m = model()
        m.baslat()
        #expect(await bekle { saat.bekleyen(on) > 0 })
        #expect(m.ulasilamiyor == false)
        saat.birak(on)
        #expect(await bekle { m.ulasilamiyor })
        #expect(m.hata == nil && m.durum == nil)
        // İstek bırakıldı: sonraki yoklama yeniden dener ve düzelir.
        await tik()
        #expect(await bekle { m.durum != nil && !m.ulasilamiyor })
        m.durdur()
    }

    @Test func hata_ve_ulasilamiyor_ayni_anda_yok() async {
        api.ekle("durum", ApiSonuc<DurumYaniti>.hata(durum: 500, ileti: "sunucu hatası"))
        api.ekle("durum", ApiSonuc<DurumYaniti>.hata(durum: 0, ileti: Istemci.ULASILAMIYOR))
        api.ekle("durum", ApiSonuc<DurumYaniti>.hata(durum: 403, ileti: "oturum gerekli"))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        let m = model()
        m.baslat()
        #expect(await bekle { m.hata == "sunucu hatası" })
        #expect(!m.ulasilamiyor)
        await tik()
        #expect(await bekle { m.ulasilamiyor })
        #expect(m.hata == nil)
        await tik()
        #expect(await bekle { m.hata == "oturum gerekli" })
        #expect(!m.ulasilamiyor)
        await tik()
        #expect(await bekle { m.durum != nil })
        #expect(m.hata == nil && !m.ulasilamiyor)
        m.durdur()
    }

    @Test func kilitli_ve_disk_az() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(disk: 1.5, kilitli: true)))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(disk: 2.0)))
        let m = model()
        #expect(!m.kilitli && !m.diskAz)   // durum yokken ikisi de kapalı
        m.baslat()
        #expect(await bekle { m.durum != nil })
        #expect(m.diskAz && m.kilitli)
        await tik()
        #expect(await bekle { m.durum?.diskBosGb == 2.0 })
        #expect(!m.diskAz && !m.kilitli)   // eşik tam 2 GB: az sayılmaz
        m.durdur()
    }

    @Test func tur_adi_katalogdan_yoksa_anahtar() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("turler", .tamam(durum: 200, veri: [TurBilgisi(anahtar: "gizem", ad: "Gizem", aciklama: "a", uretilebilir: true)]))
        let m = model()
        #expect(m.turAdi("gizem") == "gizem")   // katalog gelmeden anahtar
        m.baslat()
        #expect(await bekle { m.turler.count == 1 })
        #expect(m.turAdi("gizem") == "Gizem")
        #expect(m.turAdi("bilinmeyen") == "bilinmeyen")
        await tik()
        #expect(await bekle { api.biten("durum") == 2 })
        await yarat()
        #expect(api.cagri("turler") == 1)   // katalog bir kez okunur
        m.durdur()
    }

    @Test func tur_katalogu_basarisizsa_sonraki_durumda_yeniden_denenir() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("turler", ApiSonuc<[TurBilgisi]>.hata(durum: 500, ileti: "x"))
        api.ekle("turler", .tamam(durum: 200, veri: [TurBilgisi(anahtar: "gizem", ad: "Gizem", aciklama: "a", uretilebilir: true)]))
        let m = model()
        m.baslat()
        #expect(await bekle { api.biten("turler") == 1 })
        #expect(m.turler.isEmpty)
        await tik()
        #expect(await bekle { m.turler.count == 1 })
        m.durdur()
    }

    @Test func cikis_sorulmali_durumdan() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(calisan: "is-x")))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(bekleyenler: ["yaz:x"])))
        let m = model()
        #expect(!m.cikisSorulmali)   // durum hiç okunmadı
        m.baslat()
        #expect(await bekle { m.durum != nil })
        #expect(m.cikisSorulmali)
        await tik()
        #expect(await bekle { m.durum?.sira.calisan == nil })
        #expect(!m.cikisSorulmali)
        m.durdur()
    }

    @Test func varsayilan_rota_ve_taslaklar() {
        let m = model()
        #expect(m.rota == .ana)   // uygulama ana sayfayla açılır
        m.taslaklar.yaz("is", sha: "s", metin: "m")
        #expect(m.taslaklar.al("is")?.metin == "m")
    }

    @Test func durdur_ulasilamiyor_gostermez() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: Kapi())   // iptal edilince ULASILAMIYOR döner
        let m = model()
        m.baslat()
        #expect(await bekle { api.cagri("durum") == 1 })
        m.durdur()
        #expect(await bekle { api.biten("durum") == 1 })
        await yarat()
        #expect(!m.ulasilamiyor && m.hata == nil && m.durum == nil)
    }

    @Test func durdur_sonrasi_sonuc_gelmez() async {
        let kapi = Kapi(iptalDuyarli: false)   // iptali yok sayan API: yanıt durdur'dan sonra gelir
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: kapi, iptaliYoksay: true)
        api.ekle("turler", .tamam(durum: 200, veri: [TurBilgisi(anahtar: "g", ad: "G", aciklama: "a", uretilebilir: true)]))
        let m = model()
        m.baslat()
        #expect(await bekle { api.cagri("durum") == 1 })
        m.durdur()
        kapi.ac()
        #expect(await bekle { api.biten("durum") == 1 })
        await yarat()
        #expect(m.durum == nil && !m.ulasilamiyor)
        #expect(api.cagri("turler") == 0)
    }

    @Test func durdur_sonrasi_zaman_asimi_gelmez() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: Kapi())
        let m = model()
        m.baslat()
        #expect(await bekle { saat.bekleyen(on) > 0 })
        m.durdur()
        await yarat()
        #expect(!m.ulasilamiyor)
        #expect(saat.toplamBekleyen == 0)   // 3 sn ve 10 sn uykuları iptal edildi
    }

    @Test func durdurup_yeniden_baslatilir() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()))
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti(disk: 1)))
        let m = model()
        m.baslat()
        #expect(await bekle { m.durum != nil })
        m.durdur()
        m.durdur()
        m.baslat()
        #expect(await bekle { m.diskAz })
        m.durdur()
    }

    @Test func birakilan_model_dongusu_biter() async {
        api.ekle("durum", .tamam(durum: 200, veri: durumYaniti()), kapi: Kapi())
        weak var zayif: StudyoModeli?
        do {
            let m = model()
            zayif = m
            m.baslat()
            #expect(await bekle { api.cagri("durum") == 1 && saat.bekleyen(on) > 0 && saat.bekleyen(uc) > 0 })
        }
        #expect(await bekle { zayif == nil })
        #expect(await bekle { saat.toplamBekleyen == 0 })   // döngü ve takılı istek iptal edildi
        #expect(await bekle { api.biten("durum") == 1 })
    }

    @Test func yenile_baslamadan_okumaz() async {
        let m = model()
        m.yenile()
        await yarat()
        #expect(api.cagri("durum") == 0)
    }
}
