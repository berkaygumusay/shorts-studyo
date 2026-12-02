import Foundation

// Sunucu (arayuz/src/tipler.ts, semalar.ts, sunucu.ts) JSON sözleşmesinin Swift karşılığı.
// Alan adları camelCase; JSON adları açık CodingKeys ile (anahtar stratejisi varsayılan).

public struct Oyun: Codable, Equatable, Sendable {
    public var ad: String
    public var kisaAd: String
    public var takmaAdlar: [String]
    public var yayinci: String?
    private var kucukResimAlani: String??
    public var kucukResim: String? {
        get { kucukResimAlani ?? nil }
        set { kucukResimAlani = .some(newValue) }
    }
    var kucukResimBelirtilmis: Bool { kucukResimAlani != nil }

    public init(ad: String, kisaAd: String, takmaAdlar: [String], yayinci: String?, kucukResim: String? = nil) {
        self.ad = ad; self.kisaAd = kisaAd; self.takmaAdlar = takmaAdlar; self.yayinci = yayinci
        self.kucukResimAlani = kucukResim.map(Optional.some)
    }

    enum CodingKeys: String, CodingKey {
        case ad, kisaAd = "kisa_ad", takmaAdlar = "takma_adlar", yayinci, kucukResim = "kucuk_resim"
    }

    public init(from decoder: Decoder) throws {
        let alanlar = try decoder.container(keyedBy: CodingKeys.self)
        ad = try alanlar.decode(String.self, forKey: .ad)
        kisaAd = try alanlar.decode(String.self, forKey: .kisaAd)
        takmaAdlar = try alanlar.decode([String].self, forKey: .takmaAdlar)
        yayinci = try alanlar.decodeIfPresent(String.self, forKey: .yayinci)
        kucukResimAlani = alanlar.contains(.kucukResim) ? .some(try? alanlar.decode(String.self, forKey: .kucukResim)) : nil
    }

    public func encode(to encoder: Encoder) throws {
        var alanlar = encoder.container(keyedBy: CodingKeys.self)
        try alanlar.encode(ad, forKey: .ad)
        try alanlar.encode(kisaAd, forKey: .kisaAd)
        try alanlar.encode(takmaAdlar, forKey: .takmaAdlar)
        try alanlar.encodeIfPresent(yayinci, forKey: .yayinci)
        if let kucukResimAlani { try alanlar.encode(kucukResimAlani, forKey: .kucukResim) }
    }
}

public struct Video: Codable, Equatable, Sendable {
    public var id: String
    public var url: String
    public var baslik: String
    public var kanal: String
    public var kanalKimligi: String?
    public var sure: Double?
    public init(id: String, url: String, baslik: String, kanal: String, kanalKimligi: String? = nil, sure: Double? = nil) {
        self.id = id; self.url = url; self.baslik = baslik; self.kanal = kanal; self.kanalKimligi = kanalKimligi; self.sure = sure
    }
    enum CodingKeys: String, CodingKey { case id, url, baslik, kanal, kanalKimligi = "kanal_kimligi", sure }
}

public enum KesifDurumu: String, Codable, Equatable, Sendable {
    case calisiyor
    case oyunBekliyor = "oyun_bekliyor"
    case turBekliyor = "tur_bekliyor"
    case taraniyor
    case konuBekliyor = "konu_bekliyor"
    case hata
}

public struct Konu: Codable, Equatable, Sendable {
    public var aday: String
    public var baslik: String
    public var aciklama: String
    public var videolar: [Video]
    public var ekKaynaklar: [String]
    public var videoKaynak: Int
    public var tiklanabilir: Bool
    public var nedenTiklanamaz: String?
    public var surprizbozan: Bool
    public var onerilen: Bool
    public init(aday: String, baslik: String, aciklama: String, videolar: [Video], ekKaynaklar: [String], videoKaynak: Int,
                tiklanabilir: Bool, nedenTiklanamaz: String?, surprizbozan: Bool, onerilen: Bool) {
        self.aday = aday; self.baslik = baslik; self.aciklama = aciklama; self.videolar = videolar; self.ekKaynaklar = ekKaynaklar
        self.videoKaynak = videoKaynak; self.tiklanabilir = tiklanabilir; self.nedenTiklanamaz = nedenTiklanamaz
        self.surprizbozan = surprizbozan; self.onerilen = onerilen
    }
    enum CodingKeys: String, CodingKey {
        case aday, baslik, aciklama, videolar
        case ekKaynaklar = "ek_kaynaklar", videoKaynak = "video_kaynak", tiklanabilir
        case nedenTiklanamaz = "neden_tiklanamaz", surprizbozan, onerilen
    }
}

public struct Belirsiz: Codable, Equatable, Sendable {
    public var ad: String
    public var aciklama: String
    public init(ad: String, aciklama: String) { self.ad = ad; self.aciklama = aciklama }
}

public struct KesifTuru: Codable, Equatable, Sendable {
    public var anahtar: String
    public var ad: String
    public var aciklama: String
    public var kilitli: Bool
    public init(anahtar: String, ad: String, aciklama: String, kilitli: Bool) {
        self.anahtar = anahtar; self.ad = ad; self.aciklama = aciklama; self.kilitli = kilitli
    }
}

public struct Reddedilen: Codable, Equatable, Sendable {
    public var baslik: String
    public var neden: String
    public init(baslik: String, neden: String) { self.baslik = baslik; self.neden = neden }
}

public struct Kesif: Codable, Equatable, Sendable {
    public var kimlik: String
    public var girdi: String
    public var durum: KesifDurumu
    public var oyun: Oyun?
    public var belirsiz: [Belirsiz]
    public var turler: [KesifTuru]
    public var secilenTur: String?
    public var konular: [Konu]
    public var reddedilen: [Reddedilen]
    public var oturum: String?
    public var hata: String?
    public var olusturma: String
    public var kesifAsamasi: String?
    public var taramaBaslangici: String?
    public var hataAsamasi: String?
    public var kalanSureTahminiMs: Double?
    public init(kimlik: String, girdi: String, durum: KesifDurumu, oyun: Oyun? = nil, belirsiz: [Belirsiz] = [], turler: [KesifTuru] = [],
                secilenTur: String? = nil, konular: [Konu] = [], reddedilen: [Reddedilen] = [], oturum: String? = nil,
                hata: String? = nil, olusturma: String, kesifAsamasi: String? = nil, taramaBaslangici: String? = nil,
                hataAsamasi: String? = nil, kalanSureTahminiMs: Double? = nil) {
        self.kimlik = kimlik; self.girdi = girdi; self.durum = durum; self.oyun = oyun; self.belirsiz = belirsiz; self.turler = turler
        self.secilenTur = secilenTur; self.konular = konular; self.reddedilen = reddedilen; self.oturum = oturum
        self.hata = hata; self.olusturma = olusturma
        self.kesifAsamasi = kesifAsamasi; self.taramaBaslangici = taramaBaslangici
        self.hataAsamasi = hataAsamasi; self.kalanSureTahminiMs = kalanSureTahminiMs
    }
    enum CodingKeys: String, CodingKey {
        case kimlik, girdi, durum, oyun, belirsiz, turler, secilenTur = "secilen_tur", konular, reddedilen, oturum, hata, olusturma
        case kesifAsamasi = "kesif_asamasi", taramaBaslangici = "tarama_baslangici", hataAsamasi = "hata_asamasi"
        case kalanSureTahminiMs = "kalan_sure_tahmini_ms"
    }
}

public enum Asama: String, Codable, Equatable, Sendable {
    case hazirlik
    case metinOnayi = "metin_onayi"
    case uretim
    case bitti
}

public enum IsDurumu: String, Codable, Equatable, Sendable {
    case sirada, calisiyor, bekliyor, bitti, hata
    case goruntuYetersiz = "goruntu_yetersiz"
    case durduruldu, yarida
}

/// `ADIMLAR` sırası (arayuz/src/tipler.ts).
public enum Adim: String, Codable, Equatable, Sendable, CaseIterable, CodingKeyRepresentable {
    case onay, topla, metin, seslendir, sik, zaman, muzik, kurgu, kur, kontrol, paket, temizlik
}

public enum AdimDurumu: String, Codable, Equatable, Sendable {
    case bekliyor, suruyor, bitti, hata
}

public struct MetinUyarisi: Codable, Equatable, Sendable {
    public var cumle: String
    public var neden: String
    public init(cumle: String, neden: String) { self.cumle = cumle; self.neden = neden }
}

public struct KareUyarisi: Codable, Equatable, Sendable {
    public var zaman: Double
    public var neden: String
    public init(zaman: Double, neden: String) { self.zaman = zaman; self.neden = neden }
}

public struct IsHatasi: Codable, Equatable, Sendable {
    public var adim: Adim?
    public var ileti: String
    public init(adim: Adim?, ileti: String) { self.adim = adim; self.ileti = ileti }
}

public struct IsKaydi: Codable, Equatable, Sendable {
    public var ad: String?
    public var kardes: KardesIs?
    public var aday: String
    public var oyun: Oyun
    public var tur: String
    public var baslik: String
    public var kartVideolari: [String]?
    public var kesif: String
    public var asama: Asama
    public var durum: IsDurumu
    public var adimlar: [Adim: AdimDurumu]
    public var onayliMetinSha: String?
    public var cekimlerSha: String?
    public var metinUyarilari: [MetinUyarisi]
    public var geriDonusNedeni: String?
    public var kareUyarilari: [KareUyarisi]
    public var oturum: String?
    public var kontrolTuru: Int
    public var tukendi: Bool?
    public var sonRed: String?
    public var hata: IsHatasi?
    public var olusturma: String
    public var guncelleme: String
    public var paket: String?
    public var kurcalandi: Bool?
    public var sfxSecim: IsSfxSecimi?
    public init(aday: String, oyun: Oyun, tur: String, baslik: String, kartVideolari: [String]? = nil, kesif: String, asama: Asama,
                durum: IsDurumu, adimlar: [Adim: AdimDurumu], onayliMetinSha: String? = nil, cekimlerSha: String? = nil,
                metinUyarilari: [MetinUyarisi] = [], geriDonusNedeni: String? = nil, kareUyarilari: [KareUyarisi] = [],
                oturum: String? = nil, kontrolTuru: Int = 0, tukendi: Bool? = nil, sonRed: String? = nil, hata: IsHatasi? = nil,
                olusturma: String, guncelleme: String, paket: String? = nil, kurcalandi: Bool? = nil,
                sfxSecim: IsSfxSecimi? = nil, ad: String? = nil, kardes: KardesIs? = nil) {
        self.ad = ad; self.kardes = kardes
        self.aday = aday; self.oyun = oyun; self.tur = tur; self.baslik = baslik; self.kartVideolari = kartVideolari
        self.kesif = kesif; self.asama = asama; self.durum = durum; self.adimlar = adimlar; self.onayliMetinSha = onayliMetinSha
        self.cekimlerSha = cekimlerSha; self.metinUyarilari = metinUyarilari; self.geriDonusNedeni = geriDonusNedeni
        self.kareUyarilari = kareUyarilari; self.oturum = oturum; self.kontrolTuru = kontrolTuru; self.tukendi = tukendi
        self.sonRed = sonRed; self.hata = hata; self.olusturma = olusturma; self.guncelleme = guncelleme
        self.paket = paket; self.kurcalandi = kurcalandi
        self.sfxSecim = sfxSecim
    }
    enum CodingKeys: String, CodingKey {
        case ad, kardes, aday, oyun, tur, baslik, kartVideolari = "kart_videolari", kesif, asama, durum, adimlar
        case onayliMetinSha = "onayli_metin_sha", cekimlerSha = "cekimler_sha", metinUyarilari = "metin_uyarilari"
        case geriDonusNedeni = "geri_donus_nedeni", kareUyarilari = "kare_uyarilari", oturum, kontrolTuru = "kontrol_turu"
        case tukendi, sonRed = "son_red", hata, olusturma, guncelleme, paket, kurcalandi, sfxSecim = "sfx_secim"
    }
}

public enum IddiaDurumu: String, Codable, Equatable, Sendable {
    case kanit
    case bilinmiyor
}

public struct Iddia: Codable, Equatable, Sendable {
    public var iddia: String
    public var kaynak: String?
    public var zaman: Double?
    public var durum: IddiaDurumu
    public init(iddia: String, kaynak: String?, zaman: Double?, durum: IddiaDurumu) {
        self.iddia = iddia; self.kaynak = kaynak; self.zaman = zaman; self.durum = durum
    }
}

public struct Neden: Codable, Equatable, Sendable {
    public var neden: String
    public init(neden: String) { self.neden = neden }
}

public struct MetinCiktisi: Codable, Equatable, Sendable {
    public var goruntuYetersiz: Neden?
    public var metin: String
    public var iddialar: [Iddia]
    public var kancaVaryantlari: [String]
    public init(goruntuYetersiz: Neden? = nil, metin: String, iddialar: [Iddia], kancaVaryantlari: [String]) {
        self.goruntuYetersiz = goruntuYetersiz; self.metin = metin; self.iddialar = iddialar; self.kancaVaryantlari = kancaVaryantlari
    }
    enum CodingKeys: String, CodingKey {
        case goruntuYetersiz = "goruntu_yetersiz", metin, iddialar, kancaVaryantlari = "kanca_varyantlari"
    }
}

public struct Taslak: Codable, Equatable, Sendable {
    public var cikti: MetinCiktisi
    public var sha: String
    public init(cikti: MetinCiktisi, sha: String) { self.cikti = cikti; self.sha = sha }
}

public struct Yayin: Codable, Equatable, Sendable {
    public var basliklar: [String]
    public var aciklama: String
    public var sabitYorum: String
    public init(basliklar: [String], aciklama: String, sabitYorum: String) {
        self.basliklar = basliklar; self.aciklama = aciklama; self.sabitYorum = sabitYorum
    }
    enum CodingKeys: String, CodingKey { case basliklar, aciklama, sabitYorum = "sabit_yorum" }
}

public struct IsYaniti: Codable, Equatable, Sendable {
    public var kayit: IsKaydi
    public var taslak: Taslak?
    public var taslakOkunamadi: Bool?
    public var onayliMetin: String?
    public var kontrolRaporu: String?
    public var ekranYazilari: [String]
    public var yayin: Yayin?
    public var stil: String?
    public var muzik: IsMuzigi?
    public var sfxSecim: IsSfxSecimi?
    public var yukleme: YuklemeKaydi?
    public init(kayit: IsKaydi, taslak: Taslak? = nil, taslakOkunamadi: Bool? = nil, onayliMetin: String? = nil,
                kontrolRaporu: String? = nil, ekranYazilari: [String] = [], yayin: Yayin? = nil,
                stil: String? = nil, muzik: IsMuzigi? = nil, sfxSecim: IsSfxSecimi? = nil, yukleme: YuklemeKaydi? = nil) {
        self.kayit = kayit; self.taslak = taslak; self.taslakOkunamadi = taslakOkunamadi; self.onayliMetin = onayliMetin
        self.kontrolRaporu = kontrolRaporu; self.ekranYazilari = ekranYazilari; self.yayin = yayin
        self.stil = stil; self.muzik = muzik
        self.sfxSecim = sfxSecim ?? kayit.sfxSecim
        self.yukleme = yukleme
    }
    enum CodingKeys: String, CodingKey {
        case kayit, taslak, taslakOkunamadi = "taslak_okunamadi", onayliMetin = "onayli_metin"
        case kontrolRaporu = "kontrol_raporu", ekranYazilari = "ekran_yazilari", yayin, stil, muzik, sfxSecim = "sfx_secim", yukleme
    }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        kayit = try kutu.decode(IsKaydi.self, forKey: .kayit)
        taslak = try kutu.decodeIfPresent(Taslak.self, forKey: .taslak)
        taslakOkunamadi = try kutu.decodeIfPresent(Bool.self, forKey: .taslakOkunamadi)
        onayliMetin = try kutu.decodeIfPresent(String.self, forKey: .onayliMetin)
        kontrolRaporu = try kutu.decodeIfPresent(String.self, forKey: .kontrolRaporu)
        ekranYazilari = try kutu.decode([String].self, forKey: .ekranYazilari)
        yayin = try kutu.decodeIfPresent(Yayin.self, forKey: .yayin)
        stil = try? kutu.decodeIfPresent(String.self, forKey: .stil)
        muzik = try? kutu.decodeIfPresent(IsMuzigi.self, forKey: .muzik)
        sfxSecim = (try? kutu.decodeIfPresent(IsSfxSecimi.self, forKey: .sfxSecim)) ?? kayit.sfxSecim
        yukleme = try? kutu.decode(YuklemeKaydi.self, forKey: .yukleme)
    }
}

public struct KesifOzeti: Codable, Equatable, Sendable {
    public var kimlik: String
    public var girdi: String
    public var durum: KesifDurumu
    public var oyun: Oyun?
    public var olusturma: String
    public init(kimlik: String, girdi: String, durum: KesifDurumu, oyun: Oyun?, olusturma: String) {
        self.kimlik = kimlik; self.girdi = girdi; self.durum = durum; self.oyun = oyun; self.olusturma = olusturma
    }
}

public struct IsOzeti: Codable, Equatable, Sendable {
    public var ad: String
    public var aday: String
    public var baslik: String
    public var tur: String
    public var oyun: Oyun
    public var kesif: String
    public var asama: Asama
    public var durum: IsDurumu
    public var guncelleme: String
    /// API v3 (isteğe bağlı): işin bulunduğu adım. Eksik, `null` ya da bilinmeyen değer `nil` olur (durum okuması bozulmaz).
    public var adim: Adim?
    /// API v3 (isteğe bağlı): iş paketlendi mi. Eksik ya da `null` `nil`.
    public var paketli: Bool?
    public var kardes: KardesIs?
    public var yukleme: YuklemeKaydi?
    public init(ad: String, aday: String, baslik: String, tur: String, oyun: Oyun, kesif: String, asama: Asama, durum: IsDurumu, guncelleme: String,
                adim: Adim? = nil, paketli: Bool? = nil, kardes: KardesIs? = nil, yukleme: YuklemeKaydi? = nil) {
        self.kardes = kardes; self.yukleme = yukleme
        self.ad = ad; self.aday = aday; self.baslik = baslik; self.tur = tur; self.oyun = oyun; self.kesif = kesif
        self.asama = asama; self.durum = durum; self.guncelleme = guncelleme; self.adim = adim; self.paketli = paketli
    }
    enum CodingKeys: String, CodingKey { case ad, aday, baslik, tur, oyun, kesif, asama, durum, guncelleme, adim, paketli, kardes, yukleme }
    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        ad = try c.decode(String.self, forKey: .ad)
        aday = try c.decode(String.self, forKey: .aday)
        baslik = try c.decode(String.self, forKey: .baslik)
        tur = try c.decode(String.self, forKey: .tur)
        oyun = try c.decode(Oyun.self, forKey: .oyun)
        kesif = try c.decode(String.self, forKey: .kesif)
        asama = try c.decode(Asama.self, forKey: .asama)
        durum = try c.decode(IsDurumu.self, forKey: .durum)
        guncelleme = try c.decode(String.self, forKey: .guncelleme)
        // Hoşgörülü: yanlış türde ya da bilinmeyen değer tüm `/api/durum` okumasını düşürmez.
        adim = ((try? c.decodeIfPresent(String.self, forKey: .adim)) ?? nil).flatMap { Adim(rawValue: $0) }
        paketli = try? c.decodeIfPresent(Bool.self, forKey: .paketli)
        kardes = try? c.decodeIfPresent(KardesIs.self, forKey: .kardes)
        yukleme = try? c.decodeIfPresent(YuklemeKaydi.self, forKey: .yukleme)
    }
}

public struct Sira: Codable, Equatable, Sendable {
    public var calisan: String?
    public var bekleyenler: [String]
    public var calisanlar: [SiraCalisani]?

    public init(calisan: String?, bekleyenler: [String], calisanlar: [SiraCalisani]? = nil) {
        self.calisan = calisan
        self.bekleyenler = bekleyenler
        self.calisanlar = calisanlar
    }

    public var calisanEtiketleri: [String] {
        calisanlar?.map(\.etiket) ?? calisan.map { [$0] } ?? []
    }
}

public struct SiraCalisani: Codable, Equatable, Sendable {
    public let etiket: String
    public let serit: String

    public init(etiket: String, serit: String) {
        self.etiket = etiket
        self.serit = serit
    }
}

public struct DurumYaniti: Codable, Equatable, Sendable {
    public var kesifler: [KesifOzeti]
    public var isler: [IsOzeti]
    public var sira: Sira
    public var diskBosGb: Double
    public var kilitli: Bool
    public var kilitNedeni: String?
    public var kanal: String?
    public var bolumler: [AnimasyonBolumOzeti]?
    public init(kesifler: [KesifOzeti], isler: [IsOzeti], sira: Sira, diskBosGb: Double, kilitli: Bool, kilitNedeni: String? = nil, kanal: String? = nil,
                bolumler: [AnimasyonBolumOzeti]? = nil) {
        self.kesifler = kesifler; self.isler = isler; self.sira = sira; self.diskBosGb = diskBosGb
        self.kilitli = kilitli; self.kilitNedeni = kilitNedeni; self.kanal = kanal
        self.bolumler = bolumler
    }
    enum CodingKeys: String, CodingKey {
        case kesifler, isler, sira, diskBosGb = "disk_bos_gb", kilitli, kilitNedeni = "kilit_nedeni", kanal, bolumler
    }
}

public enum OlayTuru: String, Codable, Equatable, Sendable {
    case adim, ajan, motor, durum, kapi, hata
}

public struct Olay: Codable, Equatable, Sendable {
    static let animasyonAkisi = CodingUserInfoKey(rawValue: "animasyonAkisi")!
    public var sira: Int
    public var zaman: String
    public var tur: OlayTuru
    public var adim: Adim?
    public var ileti: String
    public var sureMs: Int?
    public var ilerleme: OlayIlerlemesi?
    public var ek: OlayEki?

    public init(sira: Int, zaman: String, tur: OlayTuru, adim: Adim? = nil, ileti: String, sureMs: Int? = nil,
                ilerleme: OlayIlerlemesi? = nil, ek: OlayEki? = nil) {
        self.sira = sira; self.zaman = zaman; self.tur = tur; self.adim = adim; self.ileti = ileti
        self.sureMs = sureMs; self.ilerleme = ilerleme; self.ek = ek
    }

    enum CodingKeys: String, CodingKey { case sira, zaman, tur, adim, ileti, sureMs = "sure_ms", ilerleme, ek }

    public init(from decoder: Decoder) throws {
        let alanlar = try decoder.container(keyedBy: CodingKeys.self)
        sira = try alanlar.decode(Int.self, forKey: .sira)
        zaman = try alanlar.decode(String.self, forKey: .zaman)
        tur = try alanlar.decode(OlayTuru.self, forKey: .tur)
        if decoder.userInfo[Self.animasyonAkisi] as? Bool == true {
            adim = try? alanlar.decode(Adim.self, forKey: .adim)
        } else {
            adim = try alanlar.decodeIfPresent(Adim.self, forKey: .adim)
        }
        ileti = try alanlar.decode(String.self, forKey: .ileti)
        sureMs = try alanlar.decodeIfPresent(Int.self, forKey: .sureMs)
        ilerleme = try? alanlar.decode(OlayIlerlemesi.self, forKey: .ilerleme)
        ek = try? alanlar.decode(OlayEki.self, forKey: .ek)
    }
}

public struct TurBilgisi: Codable, Equatable, Sendable {
    public var anahtar: String
    public var ad: String
    public var aciklama: String
    public var uretilebilir: Bool
    public var oyun: Oyun?
    public init(anahtar: String, ad: String, aciklama: String, uretilebilir: Bool, oyun: Oyun? = nil) {
        self.anahtar = anahtar; self.ad = ad; self.aciklama = aciklama; self.uretilebilir = uretilebilir
        self.oyun = oyun
    }
}

public struct HataGovdesi: Codable, Equatable, Sendable {
    public var hata: String
    public init(hata: String) { self.hata = hata }
}

public struct ModelSecenegi: Codable, Equatable, Sendable {
    public var kimlik: String
    public var ad: String
    public init(kimlik: String, ad: String) { self.kimlik = kimlik; self.ad = ad }
}

public struct AjanModelleri: Codable, Equatable, Sendable {
    public var modeller: [ModelSecenegi]
    public var genel: String
    /// aşama -> model kimliği; `nil` değer = genel modeli kullan (JSON `null`).
    public var asamalar: [String: String?]
    /// aşama -> görünen ad.
    public var asamaAdlari: [String: String]
    /// aşama -> geçerli model kimliği; çözülemezse `nil` (hoşgörülü).
    public var gecerli: [String: String]?
    public init(modeller: [ModelSecenegi], genel: String, asamalar: [String: String?], asamaAdlari: [String: String], gecerli: [String: String]? = nil) {
        self.modeller = modeller; self.genel = genel; self.asamalar = asamalar; self.asamaAdlari = asamaAdlari; self.gecerli = gecerli
    }
    enum CodingKeys: String, CodingKey { case modeller, genel, asamalar, asamaAdlari = "asama_adlari", gecerli }
    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        modeller = try c.decode([ModelSecenegi].self, forKey: .modeller)
        genel = try c.decode(String.self, forKey: .genel)
        asamalar = try c.decode([String: String?].self, forKey: .asamalar)
        asamaAdlari = try c.decode([String: String].self, forKey: .asamaAdlari)
        gecerli = (try? c.decodeIfPresent([String: String].self, forKey: .gecerli)) ?? nil
    }
}

public enum StudyoJSON {
    public static func coz<T: Decodable>(_ tur: T.Type, _ veri: Data) throws -> T {
        try JSONDecoder().decode(tur, from: veri)
    }
    public static func kodla<T: Encodable>(_ deger: T) throws -> Data {
        let k = JSONEncoder()
        k.outputFormatting = [.sortedKeys]
        return try k.encode(deger)
    }
}

// MARK: Önceki videolar (inceleme paketleri; salt okunur)

/// Uygulamanın üretmediği bir `inceleme/<tarih>-<ad>/` paketi (`GET /api/paketler` satırı).
public struct PaketOzeti: Codable, Equatable, Hashable, Sendable {
    public var kimlik: String
    public var ad: String
    public var tarih: String
    public init(kimlik: String, ad: String, tarih: String) { self.kimlik = kimlik; self.ad = ad; self.tarih = tarih }
}

public struct PaketListesi: Codable, Equatable, Sendable {
    public var paketler: [PaketOzeti]
    public init(paketler: [PaketOzeti]) { self.paketler = paketler }
}

/// Paketteki görsel/video dosyaları var mı (sunucu düz, tek bağlı dosya olarak doğrular).
public struct PaketMedya: Codable, Equatable, Sendable {
    public var video: Bool
    public var paylas: Bool
    public var kareler: Bool
    public var kanca: Bool
    public init(video: Bool, paylas: Bool, kareler: Bool, kanca: Bool) { self.video = video; self.paylas = paylas; self.kareler = kareler; self.kanca = kanca }
}

public struct YuklemeKaydi: Codable, Equatable, Sendable {
    public var videoID: String?
    public var url: String?
    public var gorunurluk: String
    public var kanal: String?
    public var zaman: String

    enum CodingKeys: String, CodingKey { case videoID = "video_id", url, gorunurluk, kanal, zaman }
}

/// `GET /api/paket/:kimlik`: yayın metni ve rapor eksikse nil (uydurma yok); metinler güvenilmez ajan çıktısıdır.
public struct PaketAyrintisi: Codable, Equatable, Sendable {
    public var kimlik: String
    public var ad: String
    public var tarih: String
    public var dizin: String
    public var yayin: Yayin?
    public var kontrolRaporu: String?
    public var medya: PaketMedya
    public var yukleme: YuklemeKaydi?
    public init(kimlik: String, ad: String, tarih: String, dizin: String, yayin: Yayin?, kontrolRaporu: String?,
                medya: PaketMedya, yukleme: YuklemeKaydi? = nil) {
        self.kimlik = kimlik; self.ad = ad; self.tarih = tarih; self.dizin = dizin; self.yayin = yayin; self.kontrolRaporu = kontrolRaporu; self.medya = medya
        self.yukleme = yukleme
    }
    enum CodingKeys: String, CodingKey { case kimlik, ad, tarih, dizin, yayin, kontrolRaporu = "kontrol_raporu", medya, yukleme }

    public init(from decoder: Decoder) throws {
        let kutu = try decoder.container(keyedBy: CodingKeys.self)
        kimlik = try kutu.decode(String.self, forKey: .kimlik)
        ad = try kutu.decode(String.self, forKey: .ad)
        tarih = try kutu.decode(String.self, forKey: .tarih)
        dizin = try kutu.decode(String.self, forKey: .dizin)
        yayin = try kutu.decodeIfPresent(Yayin.self, forKey: .yayin)
        kontrolRaporu = try kutu.decodeIfPresent(String.self, forKey: .kontrolRaporu)
        medya = try kutu.decode(PaketMedya.self, forKey: .medya)
        yukleme = try? kutu.decode(YuklemeKaydi.self, forKey: .yukleme)
    }
}

// MARK: API v3 yetenekleri

/// `GET /api/yetenekler`: sunucunun o an gerçekten çalışan özellik anahtarları. Anahtar yoksa özellik gizlenir.
public struct Yetenekler: Equatable, Sendable, Decodable {
    public var surum: Int
    public var ozellikler: Set<String>
    public static let bos = Yetenekler(surum: 0, ozellikler: [])

    public init(surum: Int, ozellikler: Set<String>) { self.surum = surum; self.ozellikler = ozellikler }

    enum CodingKeys: String, CodingKey { case surum, ozellikler }
    public init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        surum = (try? c.decodeIfPresent(Int.self, forKey: .surum)) ?? 0
        // Öğe öğe: bir öğenin yanlış türü diğerlerini düşürmez.
        let liste = (try? c.decodeIfPresent([Oge].self, forKey: .ozellikler)) ?? []
        ozellikler = Set(liste.compactMap(\.deger).filter { !$0.isEmpty })
    }

    private struct Oge: Decodable {
        let deger: String?
        init(from d: Decoder) throws { deger = try? d.singleValueContainer().decode(String.self) }
    }

    public func iceriyor(_ anahtar: String) -> Bool { ozellikler.contains(anahtar) }
}
