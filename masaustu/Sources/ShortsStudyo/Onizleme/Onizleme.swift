import SwiftUI
import AppKit
import StudyoCekirdek

// `ShortsStudyo --onizleme <ad> <png>`: bir ekranı fikstürle ekran dışı pencerede çizip PNG'ye yazar.
// Sahte sunucu ve istemciyle çalışır, ayarlar bellekte kalır. Fikstür `<depo>/masaustu/Ornekler`'den okunur.

/// Önizleme sahte süreci: hemen `.hazir` (ya da verilen çıktıyla `.cikti`) olayı verir.
private final class OnizlemeSureci: SunucuSureciArayuzu, @unchecked Sendable {
    let stderr: [String]?
    init(stderr: [String]? = nil) { self.stderr = stderr }
    func baslat() -> AsyncStream<SunucuOlayi> {
        let (akis, c) = AsyncStream.makeStream(of: SunucuOlayi.self)
        if let stderr {
            c.yield(.cikti(kod: 1, stderrKuyrugu: stderr))
        } else {
            c.yield(.hazir(port: 4317, belirtec: String(repeating: "0", count: 64)))
        }
        return akis
    }
    func durdur() async {}
}

private struct OnizlemeEskiSirDeposu: EskiSirDeposu {
    func eskiOku(servis: String, hesap: String?) throws(SirHatasi) -> Data { throw .yok }
    func eskiYoutubeKanalHesaplari() throws(SirHatasi) -> [String] { [] }
}

/// Metin onayı önizlemesi için gerçekçi (uzun, İngilizce) metin, iddia, kanca ve uyarılar; fikstürün kısa Türkçe metni yerine geçer.
private enum MetinOrnegi {
    static let ad = "is-rdr2-gizem"
    static let sha = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    static let metin = """
    There is a spot in Red Dead Redemption 2 that almost nobody ever finds. High above Lake Isabella, past the frozen pass, a lone cabin sits with its door half open. \
    Players who wait there at exactly midnight hear a low humming that is not part of the soundtrack. The sound grows louder the closer you walk, and it stops completely when you step inside. \
    The floorboards are scratched with the same symbol seen near the Annesburg mine. Dataminers found a hidden audio file that matches the humming, but the game never plays it on its own. \
    Nobody at Rockstar has explained why it exists. So is it a leftover from a cut mission, or something the developers wanted us to hunt for? Watch the full clip and judge for yourself.
    """
    static let uyarilar = [
        MetinUyarisi(cumle: "Players who wait there at exactly midnight hear a low humming that is not part of the soundtrack.", neden: "saat bilgisi kaynakta yok"),
        MetinUyarisi(cumle: "Nobody at Rockstar has explained why it exists.", neden: "tek kaynak; resmi açıklama doğrulanamadı"),
    ]
    static let iddialar = [
        Iddia(iddia: "The cabin sits above Lake Isabella, past the frozen pass", kaynak: "abcdefghijk", zaman: 12.5, durum: .kanit),
        Iddia(iddia: "A low humming is heard near the cabin and stops when you enter", kaynak: "abcdefghijk", zaman: 47, durum: .kanit),
        Iddia(iddia: "The floor carries the same symbol as the Annesburg mine", kaynak: "lmnopqrstuv", zaman: 183.4, durum: .kanit),
        Iddia(iddia: "A hidden audio file matches the humming", kaynak: "lmnopqrstuv", zaman: 305, durum: .kanit),
        Iddia(iddia: "It only happens at exactly midnight", kaynak: nil, zaman: nil, durum: .bilinmiyor),
        Iddia(iddia: "Rockstar has never explained the file", kaynak: nil, zaman: nil, durum: .bilinmiyor),
    ]
    static let kancalar = [
        "There is a spot in Red Dead Redemption 2 that almost nobody ever finds.",
        "A humming cabin Rockstar never explained.",
        "You can hear this cabin before you can see it.",
    ]
    /// Çakışma önizlemesi: kullanıcı ilk cümleyi değiştirmiş ve sona bir satır eklemiş; sunucudaki taslak başka.
    static let duzenlenmis = metin.replacingOccurrences(of: "almost nobody ever finds.", with: "only a handful of players ever find.") + " Like and follow for more."
    static let yeniTaslak = "Most players ride straight past this cabin in Red Dead Redemption 2, and that is exactly why the humming went unnoticed for years. Wait at the door at midnight and listen closely. Then step inside and compare the scratches on the floor with the symbol from the Annesburg mine. Same shape, different place. Is it a clue, or a leftover? Watch the full clip."

    static func yanit(_ k: IsKaydi, uyari: Bool, taslakMetni: String = metin, sha: String = sha) -> IsYaniti {
        var k = k
        k.baslik = "RDR2 gizemi"
        k.asama = .metinOnayi
        k.durum = .bekliyor
        k.geriDonusNedeni = "kurgu ilk cümleyi daha kısa istedi"
        k.metinUyarilari = uyari ? uyarilar : []
        let cikti = MetinCiktisi(metin: taslakMetni, iddialar: iddialar, kancaVaryantlari: kancalar)
        return IsYaniti(kayit: k, taslak: Taslak(cikti: cikti, sha: sha))
    }
}

/// Fikstürden okuyan sahte API; ağ yok. Ek kayıtlar (hatalı iş, ikinci keşif) kodda eklenir ki kenar listesi gerçekçi dolsun.
private final class OnizlemeAPI: StudyoAPI, @unchecked Sendable {
    let klasor: URL
    let kilitli: Bool
    let diskGb: Double
    /// Keşif ekranı senaryosu: "tur", "calisiyor" (taraniyor + olaylar), "hata" (taraniyor → hata).
    let senaryo: String?
    private var bittiSenaryosu: String? {
        OnizlemeVerileri.bittiBaslangiclari[senaryo ?? ""] == nil ? senaryo : "bitti"
    }
    private var kenarSenaryosu: Bool { OnizlemeVerileri.kenarSenaryolari.contains(senaryo ?? "") }
    private let silmeKilidi = NSLock()
    private var silinenIs: String?
    private let kesifHataKilidi = NSLock()
    private var kesifHatali = false
    private let kesifOlusturma = Date.now.addingTimeInterval(-72).ISO8601Format()
    private let uretimOnizlemeBaslangici = Date.now

    func kesifHatasiniGoster() { kesifHataKilidi.withLock { kesifHatali = true } }
    /// "ulasilamiyor": ilk durum okuması geçer, sonrakiler sunucuya ulaşılamıyormuş gibi döner.
    private let kesildi = KesildiBayragi()

    final class KesildiBayragi: @unchecked Sendable { var deger = false }
    func baglantiyiKes() { kesildi.deger = true }

    init(klasor: URL, kilitli: Bool = false, diskGb: Double = 42.5, senaryo: String? = nil) {
        self.klasor = klasor; self.kilitli = kilitli; self.diskGb = diskGb; self.senaryo = senaryo
    }

    private var senaryoDurumu: KesifDurumu {
        switch senaryo {
        case "tur": return .turBekliyor
        case "calisiyor", "kesif-canli": return .taraniyor
        case "kesif-canli-hata": return .hata
        case "hata": return kesifHataKilidi.withLock { kesifHatali ? .hata : .taraniyor }
        case "tur-uzun": return .turBekliyor
        case "sirada": return .taraniyor
        case "oyun-secimi": return .oyunBekliyor
        default: return .konuBekliyor
        }
    }

    private func oku<T: Decodable & Sendable>(_ ad: String, _ t: T.Type) -> ApiSonuc<T> {
        do {
            let v = try Data(contentsOf: klasor.appendingPathComponent(ad))
            return .tamam(durum: 200, veri: try StudyoJSON.coz(t, v))
        } catch { return .hata(durum: 500, ileti: "önizleme fikstürü okunamadı: \(ad)") }
    }

    private static let yok = "önizlemede bu istek yok"

    func oturumAc(belirtec: String) async -> ApiSonuc<Bos> { .tamam(durum: 200, veri: Bos()) }

    /// Ana sayfa ailesi: "yükleniyor" yanıt hiç dönmez (iptale duyarlı); "hata" sunucu hatası verir.
    private func asilKal<T: Sendable>() async -> ApiSonuc<T> {
        try? await Task.sleep(for: .seconds(3600))
        return .hata(durum: 0, ileti: "sunucuya ulaşılamıyor")
    }

    private let kanalKilidi = NSLock()
    private var kayitliKanal: String?
    var seciliKanal: String? {
        get { kanalKilidi.withLock { kayitliKanal } }
        set { kanalKilidi.withLock { kayitliKanal = newValue } }
    }

    private var paSahnesi: PAOnizlemesi.Sahne? { senaryo.flatMap(PAOnizlemesi.Sahne.init(rawValue:)) }

    func paBolumleri() async -> ApiSonuc<PABolumListesi> {
        guard let paSahnesi else { return .hata(durum: 404, ileti: Self.yok) }
        return PAOnizlemeFiksturu.liste(sahne: paSahnesi)
    }

    func paBolumOku(bolum: String) async -> ApiSonuc<PABolumu> {
        guard let paSahnesi else { return .hata(durum: 404, ileti: Self.yok) }
        return PAOnizlemeFiksturu.bolum(bolum, sahne: paSahnesi)
    }

    func paBolumAc(sarkiAdi: String, sanatci: String, yil: Int) async -> ApiSonuc<PABolumAcmaYaniti> {
        guard paSahnesi != nil else { return .hata(durum: 404, ileti: Self.yok) }
        return PAOnizlemeFiksturu.acildi()
    }

    func kanallar() async -> ApiSonuc<KanalListesi> {
        if paSahnesi != nil {
            let kanal = PAOnizlemeFiksturu.kanal
            return .tamam(durum: 200, veri: KanalListesi(varsayilan: kanal.kimlik, kanallar: [kanal]))
        }
        if senaryo == "anim-yukle" {
            return .tamam(durum: 200, veri: KanalListesi(varsayilan: OnizlemeKanallari.animasyon,
                                                        kanallar: OnizlemeKanallari.liste.kanallar))
        }
        guard OnizlemeKanallari.sahneler.contains(senaryo ?? "") else { return .hata(durum: 404, ileti: Self.yok) }
        return .tamam(durum: 200, veri: OnizlemeKanallari.liste)
    }

    func animasyonSiniflari() async -> ApiSonuc<AnimasyonSiniflari> {
        await AnimasyonOnizlemeAPI(sahne: "anim-ana").animasyonSiniflari()
    }

    func animasyonBolumleri() async -> ApiSonuc<AnimasyonBolumListesi> {
        await AnimasyonOnizlemeAPI(sahne: senaryo ?? "anim-ana").animasyonBolumleri()
    }

    func animasyonBolumOku(bolum: String) async -> ApiSonuc<AnimasyonBolumu> {
        await AnimasyonOnizlemeAPI(sahne: senaryo ?? "anim-ana").animasyonBolumOku(bolum: bolum)
    }

    func bolumYuklemeDurumu(bolum: String) async -> ApiSonuc<YuklemeDurumu> {
        guard senaryo == "anim-yukle", bolum == AnimasyonOnizlemeAPI.bolumKimligi else {
            return .hata(durum: 404, ileti: Self.yok)
        }
        return .tamam(durum: 200, veri: YuklemeDurumu(durum: "yok"))
    }

    func durum() async -> ApiSonuc<DurumYaniti> {
        if kesildi.deger { return .hata(durum: 0, ileti: "sunucuya ulaşılamıyor") }
        if senaryo == "ana-yukleniyor" { return await asilKal() }
        if senaryo == "ana-hata" { return .hata(durum: 500, ileti: "sunucu hatası (500)") }
        if OnizlemeKanallari.sahneler.contains(senaryo ?? "") {
            let secim = seciliKanal ?? OnizlemeKanallari.kesit
            if secim == OnizlemeKanallari.animasyon {
                return .hata(durum: 409, ileti: "Bu uç kesit kanalı gerektirir.")
            }
            if var d = OnizlemeVerileri.anaDurum(senaryo: "ana") {
                d.kanal = secim
                d.diskBosGb = diskGb
                return .tamam(durum: 200, veri: d)
            }
        }
        if var d = OnizlemeVerileri.anaDurum(senaryo: senaryo) {
            d.diskBosGb = diskGb
            if let ad = silmeKilidi.withLock({ silinenIs }) { d.isler.removeAll { $0.ad == ad } }
            return .tamam(durum: 200, veri: d)
        }
        guard case .tamam(_, var d) = oku("durum.json", DurumYaniti.self) else { return oku("durum.json", DurumYaniti.self) }
        let rdr2 = Oyun(ad: "Red Dead Redemption 2", kisaAd: "RDR2", takmaAdlar: [], yayinci: nil)
        let gta = Oyun(ad: "Grand Theft Auto VI", kisaAd: "GTA 6", takmaAdlar: [], yayinci: "Rockstar Games")
        d.kesifler.append(KesifOzeti(kimlik: "kesif-20261123-b2", girdi: "gta 6", durum: .turBekliyor, oyun: gta, olusturma: "2026-11-23T09:00:00.000Z"))
        d.isler.append(IsOzeti(ad: "is-gta6-ufo", aday: "aday-2", baslik: "GTA 6 UFO", tur: "ufo", oyun: gta, kesif: "kesif-20261123-b2",
                               asama: .bitti, durum: .bitti, guncelleme: "2026-11-23T09:30:00.000Z"))
        if let s = senaryo, s.hasPrefix("metin"), !d.isler.isEmpty {
            d.isler[0].asama = .metinOnayi
            d.isler[0].durum = .bekliyor
            d.sira = Sira(calisan: nil, bekleyenler: [])
        }
        if let s = bittiSenaryosu, !d.isler.isEmpty {
            switch s {
            case "bitti", "bitti-dar":
                d.isler[0].asama = .bitti
                d.isler[0].durum = .bitti
                d.sira = Sira(calisan: nil, bekleyenler: [])
            case "uretim-hata", "uretim-kontrol-hata", "rapor":
                d.isler[0].durum = .hata
                d.sira = Sira(calisan: nil, bekleyenler: [])
            case "uretim-surdur-ucretli":
                d.isler[0].durum = .yarida
                d.sira = Sira(calisan: nil, bekleyenler: [])
            default: break
            }
        }
        d.isler.append(IsOzeti(ad: "is-rdr2-kanit", aday: "aday-3", baslik: "RDR2 ayak izi", tur: "gizem", oyun: rdr2, kesif: "kesif-20261123-a1",
                               asama: .uretim, durum: .hata, guncelleme: "2026-11-23T10:10:00.000Z"))
        switch senaryo {
        case "tur", "calisiyor", "hata", "sirada", "kesif-canli", "kesif-canli-hata": d.isler.append(OnizlemeVerileri.kesifOyunKaresi)
        default: break
        }
        if !d.kesifler.isEmpty { d.kesifler[0].durum = senaryoDurumu }
        if senaryo == "oyun-secimi", !d.kesifler.isEmpty { d.kesifler[0].oyun = nil; d.kesifler[0].girdi = "gta" }
        if senaryo == "tur-uzun", !d.kesifler.isEmpty { d.kesifler[0].oyun = OnizlemeVerileri.turUzun().oyun; d.kesifler[0].girdi = "zelda totk" }
        if senaryo == "sirada" { d.sira = Sira(calisan: "is:is-rdr2-gizem", bekleyenler: ["kesif:\(OnizlemeVerileri.kimlik)"]) }
        d.diskBosGb = diskGb
        d.kilitli = kilitli
        d.kilitNedeni = kilitli ? "korunan dosyalar değişti: \(EEL_IS_KOKU)/is-rdr2-gizem/metin.json" : nil
        return .tamam(durum: 200, veri: d)
    }

    func turler() async -> ApiSonuc<[TurBilgisi]> { oku("turler.json", [TurBilgisi].self) }
    func kesifBaslat(oyunAdi: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func kesifOku(kimlik: String) async -> ApiSonuc<Kesif> {
        switch senaryo {
        case "tur-uzun": return .tamam(durum: 200, veri: OnizlemeVerileri.turUzun())
        case "konu-cok": return .tamam(durum: 200, veri: OnizlemeVerileri.konuCok())
        case "konu-bos": return .tamam(durum: 200, veri: OnizlemeVerileri.konuBos())
        case "oyun-secimi": return .tamam(durum: 200, veri: OnizlemeVerileri.oyunSecimi())
        case "tur", "calisiyor", "hata", "sirada", "kesif-canli", "kesif-canli-hata":
            guard case .tamam(let d, var k) = oku("kesif-tur-bekliyor.json", Kesif.self) else { return oku("kesif-tur-bekliyor.json", Kesif.self) }
            k.turler.insert(KesifTuru(anahtar: "easter-egg", ad: "Easter egg", aciklama: "Gizli göndermeler ve saklı ayrıntılar", kilitli: false), at: 0)
            k.turler.append(KesifTuru(anahtar: "hata", ad: "Hata / glitch", aciklama: "Oyunun garip davrandığı anlar", kilitli: true))
            if senaryo != "tur" {
                k.secilenTur = "gizem"
                k.durum = senaryoDurumu
                k.olusturma = kesifOlusturma
                if k.durum == .hata { k.hata = "Tarama aşaması başarısız: tarama dosyası okunamadı." }
                if senaryo == "kesif-canli" {
                    k.kesifAsamasi = "tarama"
                    k.taramaBaslangici = kesifOlusturma
                    k.kalanSureTahminiMs = 120_000
                } else if senaryo == "kesif-canli-hata" {
                    k.kesifAsamasi = "dogrulama"
                    k.taramaBaslangici = kesifOlusturma
                    k.hataAsamasi = "dogrulama"
                    k.hata = "Doğrulama yarıda kaldı: kaynak yanıt vermedi."
                }
            }
            return .tamam(durum: d, veri: k)
        default:
            return oku("kesif-konu-bekliyor.json", Kesif.self)
        }
    }
    func oyunSec(kimlik: String, ad: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func turSec(kimlik: String, anahtar: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func kesifKonuSec(kimlik: String, aday: String, ek: Bool?) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func kesifIptal(kimlik: String) async -> ApiSonuc<IptalYaniti> { .hata(durum: 400, ileti: Self.yok) }
    func isOku(ad: String) async -> ApiSonuc<IsYaniti> {
        if let senaryo, OnizlemeVerileri.kardesSenaryolari.contains(senaryo) {
            if ad == OnizlemeVerileri.ikinciKardes {
                let sonuc = oku("is-metin-onayi.json", IsYaniti.self)
                guard case .tamam(let d, let y) = sonuc else { return sonuc }
                var yanit = MetinOrnegi.yanit(y.kayit, uyari: false)
                yanit.kayit.baslik = "RDR2 kabinindeki işaretler"
                yanit.kayit.kardes = .init(grup: OnizlemeVerileri.kardesGrubu, sira: 2)
                return .tamam(durum: d, veri: yanit)
            }
            let sonuc = oku("is-bitti.json", IsYaniti.self)
            guard case .tamam(let d, var y) = sonuc else { return sonuc }
            y.kayit.baslik = "RDR2 kabin sesi"
            y.kayit.kardes = .init(grup: OnizlemeVerileri.kardesGrubu, sira: 1)
            if senaryo == "konu-karsilastir" {
                y.yukleme = oku("v3/yukleme-bitti.json", YuklemeDurumu.self).veri?.yukleme
            }
            return .tamam(durum: d, veri: y)
        }
        if senaryo == "ana-paralel" {
            let sonuc = oku("is-uretim.json", IsYaniti.self)
            guard case .tamam(let d, var y) = sonuc else { return sonuc }
            if ad == OnizlemeVerileri.paralelMotorIsi {
                y.kayit.baslik = "Zelda fener gizemi"
            } else {
                y.kayit.adimlar[.kurgu] = .suruyor
                y.kayit.adimlar[.kur] = .bekliyor
            }
            return .tamam(durum: d, veri: y)
        }
        switch bittiSenaryosu {
        case "bitti":
            let sonuc = oku("is-bitti.json", IsYaniti.self)
            guard case .tamam(let d, var y) = sonuc else { return sonuc }
            y.stil = "klasik"
            y.muzik = IsMuzigi(kimlik: "m-ornek00001", ad: "Örnek parça", gecici: false)
            return .tamam(durum: d, veri: y)
        case "bitti-dar": return oku("is-bitti.json", IsYaniti.self)
        case "uretim-hata", "uretim-kontrol-hata", "rapor":
            guard case .tamam(let d, var y) = oku("is-uretim.json", IsYaniti.self) else { return oku("is-uretim.json", IsYaniti.self) }
            y.kayit.durum = .hata
            if senaryo == "uretim-hata" {
                y.kayit.adimlar[.kur] = .hata
                y.kayit.hata = IsHatasi(adim: .kur, ileti: UretimOrnegi.renderHatasi)
            } else {
                y.kayit.adimlar[.kur] = .bitti
                y.kayit.adimlar[.kontrol] = .hata
                y.kayit.tukendi = true
                y.kayit.kontrolTuru = 3
                y.kayit.hata = IsHatasi(adim: .kontrol, ileti: "kontrol geçmedi (3 tur)")
                let rapor = await kontrolRaporu(kaynak: .isKaydi(ad))
                y.kontrolRaporu = rapor.veri.map(UretimOrnegi.raporMetni)
            }
            return .tamam(durum: d, veri: y)
        case "uretim-surdur-ucretli":
            let sonuc = oku("is-uretim.json", IsYaniti.self)
            guard case .tamam(let durum, var yanit) = sonuc else { return sonuc }
            yanit.kayit.durum = .yarida
            yanit.kayit.adimlar = [.onay: .bitti, .topla: .bitti, .metin: .bitti, .seslendir: .suruyor]
            yanit.kayit.onayliMetinSha = MetinOrnegi.sha
            yanit.kayit.cekimlerSha = nil
            yanit.onayliMetin = MetinOrnegi.metin + "\n"
            return .tamam(durum: durum, veri: yanit)
        case "uretim-canli": return oku("is-uretim.json", IsYaniti.self)
        case "uretim":
            let sonuc = oku("is-uretim.json", IsYaniti.self)
            guard case .tamam(let durum, var yanit) = sonuc else { return sonuc }
            yanit.kayit.adimlar[.kur] = .bitti
            yanit.kayit.adimlar[.kontrol] = .suruyor
            return .tamam(durum: durum, veri: yanit)
        default: break
        }
        guard let s = senaryo, s.hasPrefix("metin") else { return oku("is-uretim.json", IsYaniti.self) }
        guard case .tamam(let d, let y) = oku("is-metin-onayi.json", IsYaniti.self) else { return oku("is-metin-onayi.json", IsYaniti.self) }
        var yanit = MetinOrnegi.yanit(y.kayit, uyari: s == "metin-uyari" || s == "metin-dar",
                                     taslakMetni: s == "metin-cakisma" ? MetinOrnegi.yeniTaslak : MetinOrnegi.metin,
                                     sha: s == "metin-cakisma" ? String(repeating: "ab", count: 32) : MetinOrnegi.sha)
        if OnizlemeVerileri.metinKitaplikSenaryolari.contains(s) {
            yanit.stil = "klasik"
            yanit.muzik = IsMuzigi(kimlik: nil, ad: "Geçici müzik", gecici: true)
        }
        if OnizlemeVerileri.isKitaplikOnizlemeMuzigi(senaryo: s) != nil {
            yanit.kayit.adimlar[.muzik] = .bitti
        }
        return .tamam(durum: d, veri: yanit)
    }
    func isSilmeOnizlemesi(ad: String) async -> ApiSonuc<SilmeOnizlemesi> {
        let sonuc = oku("v3/silme-onizleme.json", SilmeOnizlemesi.self)
        guard case .tamam(let durumKodu, var onizleme) = sonuc, onizleme.kimlik != ad else { return sonuc }
        let eskiAd = onizleme.kimlik
        let isler = await durum().veri?.isler
        onizleme.kimlik = ad
        onizleme.baslik = isler?.first(where: { $0.ad == ad })?.baslik ?? ad
        for i in onizleme.ogeler.indices {
            let yol = onizleme.ogeler[i].yol
            onizleme.ogeler[i].yol = yol.replacingOccurrences(of: eskiAd, with: ad)
        }
        return .tamam(durum: durumKodu, veri: onizleme)
    }
    func isSil(ad: String, onay: String) async -> ApiSonuc<SilmeYaniti> {
        if senaryo == OnizlemeVerileri.KenarBaslangici.silHata.rawValue {
            // Sunucunun sira_mesgul yanıtı istemcide durum kodu ve ileti olarak görünür.
            return .hata(durum: 409, ileti: "Başka bir iş sürüyor; bitince yeniden dene.")
        }
        if senaryo == OnizlemeVerileri.KenarBaslangici.silKismi.rawValue {
            silmeKilidi.withLock { silinenIs = ad }
            return .hata(durum: 500, ileti: "silme hedefi beklenen dizin değil")
        }
        return oku("v3/is-sil.json", SilmeYaniti.self)
    }
    func isBasligiDegistir(ad: String, baslik: String) async -> ApiSonuc<BaslikYaniti> {
        let sonuc = oku("v3/is-ad.json", BaslikYaniti.self)
        guard case .tamam(let durum, var yanit) = sonuc else { return sonuc }
        yanit.ad = ad
        return .tamam(durum: durum, veri: yanit)
    }
    func metinDuzelt(ad: String, not: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func metinOnayla(ad: String, metin: String, taslakSha: String, uyarilariKabul: Bool) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func durdur(ad: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func surdur(ad: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func surdur(ad: String, metinSha: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    @MainActor
    func isMedyasi(ad: String, anahtar: String) async -> ApiSonuc<Data> {
        guard senaryo == "uretim-canli", ad == MetinOrnegi.ad, anahtar == "son-kare",
              let resim = OnizlemeGorselleri.resim(anahtar: "canli-kare", oran: Tema.Boy.afisOrani),
              let tiff = resim.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff),
              let jpeg = bitmap.representation(using: .jpeg, properties: [:]) else {
            return .hata(durum: 404, ileti: Self.yok)
        }
        return .tamam(durum: 200, veri: jpeg)
    }

    func medya(ad: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: Self.yok) }
    func paketler() async -> ApiSonuc<PaketListesi> {
        if seciliKanal == OnizlemeKanallari.animasyon {
            return .tamam(durum: 200, veri: PaketListesi(paketler: []))
        }
        if senaryo == "ana-yukleniyor" { return await asilKal() }
        if senaryo == "ana-hata" { return .hata(durum: 500, ileti: "sunucu hatası (500)") }
        if let l = OnizlemeVerileri.anaPaketler(senaryo: senaryo) { return .tamam(durum: 200, veri: l) }
        return oku("paketler.json", PaketListesi.self)
    }
    func paketOku(kimlik: String) async -> ApiSonuc<PaketAyrintisi> {
        guard case .tamam(let d, var p) = oku("paket.json", PaketAyrintisi.self) else { return oku("paket.json", PaketAyrintisi.self) }
        if senaryo == "paket-eksik" {
            p.yayin = nil; p.kontrolRaporu = nil; p.medya = PaketMedya(video: true, paylas: false, kareler: false, kanca: false)
        }
        return .tamam(durum: d, veri: p)
    }
    func paketMedya(kimlik: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: Self.yok) }
    func paketSilmeOnizlemesi(kimlik: String) async -> ApiSonuc<SilmeOnizlemesi> {
        let sonuc = oku("v3/paket-silme-onizleme.json", SilmeOnizlemesi.self)
        guard case .tamam(let durum, var onizleme) = sonuc, onizleme.kimlik != kimlik else { return sonuc }
        let eskiKimlik = onizleme.kimlik
        let paketler = await self.paketler().veri?.paketler
        onizleme.kimlik = kimlik
        onizleme.baslik = paketler?.first(where: { $0.kimlik == kimlik })?.ad ?? paketAdi(kimlik: kimlik)
        for i in onizleme.ogeler.indices {
            let yol = onizleme.ogeler[i].yol
            onizleme.ogeler[i].yol = yol.replacingOccurrences(of: eskiKimlik, with: kimlik)
        }
        return .tamam(durum: durum, veri: onizleme)
    }
    func paketSil(kimlik: String, onay: String) async -> ApiSonuc<SilmeYaniti> {
        oku("v3/is-sil.json", SilmeYaniti.self)
    }
    func ajanModelleri() async -> ApiSonuc<AjanModelleri> { oku("ajan-modeller.json", AjanModelleri.self) }
    func ajanModelleriKaydet(genel: String?, asamalar: [String: String?]?) async -> ApiSonuc<AjanModelleri> { .hata(durum: 400, ileti: Self.yok) }
    func oncelik() async -> ApiSonuc<OncelikDurumu> { oku("v3/oncelik.json", OncelikDurumu.self) }
    func oncelikAyarla(kip: String) async -> ApiSonuc<OncelikDurumu> { .hata(durum: 404, ileti: Self.yok) }
    func uretimAyari() async -> ApiSonuc<UretimAyari> {
        if let senaryo, OnizlemeVerileri.kardesSenaryolari.contains(senaryo) {
            return .tamam(durum: 200, veri: .init(ayniKonuEnCok: 3, paralel: true))
        }
        return oku("v3/uretim-ayari.json", UretimAyari.self)
    }
    func konuKarsilastir(grup: String) async -> ApiSonuc<KarsilastirmaYaniti> {
        guard grup == OnizlemeVerileri.kardesGrubu else { return .hata(durum: 404, ileti: Self.yok) }
        return oku("v3/konu-karsilastir.json", KarsilastirmaYaniti.self)
    }
    func uretimAyarla(_ degisiklik: UretimAyariDegisikligi) async -> ApiSonuc<UretimAyari> { .hata(durum: 404, ileti: Self.yok) }
    func markaKaydet(_ g: MarkaGovdesi) async -> ApiSonuc<MarkaSeti> { .hata(durum: 400, ileti: Self.yok) }
    func isStiliSec(ad: String, stil: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func isMuzigiSec(ad: String, muzik: String?, db: Double?, ofset: Double?) async -> ApiSonuc<IsKaydi> {
        .hata(durum: 400, ileti: Self.yok)
    }
    func muzikAl(_ g: MuzikAlGovdesi) async -> ApiSonuc<MuzikKitapligi> { .hata(durum: 400, ileti: Self.yok) }
    func muzikSil(kimlik: String) async -> ApiSonuc<MuzikKitapligi> { .hata(durum: 400, ileti: Self.yok) }
    func youtube() async -> ApiSonuc<YoutubeDurumu> {
        let sonuc = oku("v3/youtube.json", YoutubeDurumu.self)
        guard senaryo == "ayarlar-youtube-bos", let dolu = sonuc.veri else { return sonuc }
        return .tamam(durum: 200, veri: .init(istemciVar: false, kanallar: [], kota: dolu.kota))
    }

    func isYuklemeDurumu(ad: String) async -> ApiSonuc<YuklemeDurumu> {
        if senaryo == "bitti-yuklendi" { return oku("v3/yukleme-bitti.json", YuklemeDurumu.self) }
        return .tamam(durum: 200, veri: OnizlemeVerileri.youtubeDurumlari[senaryo ?? ""] ?? .init(durum: "yok"))
    }

    func yetenekler() async -> ApiSonuc<Yetenekler> {
        if paSahnesi != nil {
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["kanallar", "plak_arkasi"]))
        }
        if senaryo == "anim-yukle" {
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["kanallar", "animasyon_hatti", "uygulamadan_yukle"]))
        }
        if OnizlemeKanallari.sahneler.contains(senaryo ?? "") {
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: [
                "kanallar", "todolar", "kuyruk", "stil_hazir", "marka_seti", "muzik_kitapligi",
            ]))
        }
        if let senaryo, OnizlemeVerileri.oyunResmiSenaryolari[senaryo] != nil {
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: [OYUN_KUCUK_RESMI_YETENEGI]))
        }
        let kitaplik: Set<String> = ["stil_hazir", "marka_seti", "muzik_kitapligi"]
        let uretim: Set<String> = ["asama_sureleri", "kontrol_yapisal", "cekimler"]
        let planlama: Set<String> = ["todolar", "kuyruk"]
        let bitti = planlama.union(["yayin_paketi", "varyantlar", "cekim_yeniden", "muzik_degistir"])
        if kenarSenaryosu || OnizlemeVerileri.anaEtkilesimSenaryolari.contains(senaryo ?? "") {
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: planlama.union(OnizlemeVerileri.kenarYetenekleri)))
        }
        switch bittiSenaryosu {
        case "stiller", "muzik", "muzik-bos", "muzik-surukle":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: kitaplik))
        case "marka", "metin", "metin-muzik-onay":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: kitaplik.union(["sfx_otomatik"])))
        case "metin-kanit-bagi":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["kanit_defteri"]))
        case "bitti":
            var ozellikler = uretim.union(kitaplik).union(bitti).union(["sfx_otomatik"])
            if senaryo == "bitti-kardes" { ozellikler.insert("ayni_konu_coklu") }
            if senaryo == "bitti-karar" { ozellikler.insert("yayin_varyasyonlari") }
            if OnizlemeVerileri.youtubeDurumlari[senaryo ?? ""] != nil || senaryo == "bitti-yuklendi" {
                ozellikler.insert("uygulamadan_yukle")
            }
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ozellikler))
        case "bitti-dar":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: uretim.union(bitti)))
        case "kesif-canli", "kesif-canli-hata":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["canli_surec"]))
        case "uretim-canli":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: uretim.union(["canli_surec"])))
        case "uretim", "uretim-hata", "uretim-kontrol-hata", "uretim-surdur-ucretli", "rapor", "paket":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: uretim))
        case "ana-paralel":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: planlama.union(["paralel_uretim"])))
        case "konu-karsilastir":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: ["ayni_konu_coklu"]))
        case "ana", "ana-kuyruk", "ana-kuyruk-surukle", "todolar", "todolar-bos", "todo-panel":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: planlama))
        case "galeri", "galeri-hover", "galeri-bos", "galeri-secim", "karsilastir":
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: OnizlemeVerileri.kenarYetenekleri.union(["asama_sureleri", "kontrol_yapisal"])))
        case let ad? where Onizleme.ayarlarBaslangiclari[ad] != nil:
            let ek: Set<String> = OnizlemeVerileri.youtubeAyarSenaryolari.contains(ad) ? ["uygulamadan_yukle"] : []
            return .tamam(durum: 200, veri: Yetenekler(surum: 3, ozellikler: Onizleme.ayarlarYetenekleri.union(ek)))
        default:
            return .hata(durum: 404, ileti: Self.yok)
        }
    }
    func isSureleri(ad: String) async -> ApiSonuc<AsamaSureleri> {
        let sonuc = oku("v3/is-sureler.json", AsamaSureleri.self)
        guard senaryo == "uretim", case .tamam(let durum, var sureler) = sonuc,
              let suren = sureler.adimlar.last(where: { $0.sonuc == "suruyor" }),
              let baslangic = isoTarih(suren.baslangic) else { return sonuc }
        let fark = uretimOnizlemeBaslangici.timeIntervalSince(baslangic)
        sureler.adimlar = sureler.adimlar.map { kayit in
            var yeni = kayit
            if let zaman = isoTarih(kayit.baslangic) { yeni.baslangic = zaman.addingTimeInterval(fark).ISO8601Format() }
            if let bitis = kayit.bitis, let zaman = isoTarih(bitis) { yeni.bitis = zaman.addingTimeInterval(fark).ISO8601Format() }
            return yeni
        }
        return .tamam(durum: durum, veri: sureler)
    }
    func kontrolRaporu(kaynak: MedyaKaynagi) async -> ApiSonuc<KontrolRaporuV3> {
        if senaryo == "karsilastir", case .paket = kaynak { return .hata(durum: 404, ileti: Self.yok) }
        let sonuc = oku("v3/kontrol.json", KontrolRaporuV3.self)
        if senaryo == "uretim-kontrol-hata" || senaryo == "rapor", case .tamam(let durum, let rapor) = sonuc {
            return .tamam(durum: durum, veri: UretimOrnegi.kontrolHatasi(rapor))
        }
        return sonuc
    }
    func cekimler(ad: String) async -> ApiSonuc<CekimListesi> {
        let sonuc = oku("v3/cekimler.json", CekimListesi.self)
        guard case .cekim? = OnizlemeVerileri.bittiBaslangiclari[senaryo ?? ""],
              case .tamam(let d, var liste) = sonuc else { return sonuc }
        liste.kaynaklarVar = true
        liste.sureSn = 9.5
        liste.kaynaklar.append(CekimKaynagi(harf: "B", kanal: "Örnek Kanal 2", etiket: "@ornek2",
                                           url: "https://www.youtube.com/watch?v=bbbbbbbbbbb"))
        liste.cekimler += [
            Cekim(sira: 1, bas: 2, son: 4, kaynak: "B", kt: 38, hiz: 1.2, altyazi: true,
                  katmanlar: ["panel", "ok"], kadraj: [.init(u: 0, x: 0.5, y: 0.6, z: 1)],
                  oneriler: [.init(tur: "kadraj", aciklama: "hareket merkezine göre öneri")]),
            Cekim(sira: 2, bas: 4, son: 7.5, kaynak: "A", kt: 92, hiz: 1, altyazi: true,
                  katmanlar: ["kart"], kadraj: [], oneriler: []),
            Cekim(sira: 3, bas: 7.5, son: 9.5, kaynak: "B", kt: 45, hiz: 1, altyazi: true,
                  katmanlar: [], kadraj: [], oneriler: []),
        ]
        return .tamam(durum: d, veri: liste)
    }
    func yayinPaketi(ad: String) async -> ApiSonuc<YayinPaketi> {
        let sonuc = oku("v3/yayin.json", YayinPaketi.self)
        guard case .tamam(let d, var paket) = sonuc else { return sonuc }
        paket.kapakAdaylari.append(contentsOf: OnizlemeVerileri.ekKapakAdaylari)
        if senaryo != "bitti-karar" {
            paket.varyasyonlar = nil
            paket.secim = nil
        }
        return .tamam(durum: d, veri: paket)
    }

    func kanitDefteri(ad: String) async -> ApiSonuc<KanitDefteri> {
        guard senaryo == "metin-kanit-bagi", ad == MetinOrnegi.ad else { return .hata(durum: 404, ileti: Self.yok) }
        return oku("v3/kanit.json", KanitDefteri.self)
    }
    func muzikDegisimi(ad: String) async -> ApiSonuc<DegisimDurumu> {
        if senaryo == "bitti-muzik" {
            return .tamam(durum: 200, veri: DegisimDurumu(durum: "yok", eskiyecekVaryant: 1))
        }
        return oku("v3/muzik-degisim.json", DegisimDurumu.self)
    }
    func cekimYenidenDurumu(ad: String) async -> ApiSonuc<DegisimDurumu> {
        oku("v3/cekim-yeniden.json", DegisimDurumu.self)
    }
    func todolar() async -> ApiSonuc<TodoListesi> {
        let sonuc = oku("v3/todolar.json", TodoListesi.self)
        guard case .tamam(let d, var liste) = sonuc else { return sonuc }
        switch seciliKanal == OnizlemeKanallari.animasyon ? "todolar-bos" : senaryo {
        case "todolar-bos":
            liste.ogeler = []
            liste.oneriler = []
        case "bitti-todo", "todo-panel":
            liste = OnizlemeVerileri.bitmisVideoTodolari(liste: liste, ad: MetinOrnegi.ad)
        default:
            liste.ogeler.append(contentsOf: OnizlemeVerileri.ekTodolar)
            liste.oneriler.append(contentsOf: OnizlemeVerileri.ekTodoOnerileri)
            if senaryo == "todolar" { liste.ogeler.append(OnizlemeVerileri.ikinciVideoTodosu) }
        }
        return .tamam(durum: d, veri: liste)
    }
    func kuyruk() async -> ApiSonuc<KuyrukDurumu> {
        if seciliKanal == OnizlemeKanallari.animasyon {
            return .tamam(durum: 200, veri: KuyrukDurumu(calisan: nil, bekleyenler: []))
        }
        let kuyrukSenaryosu = OnizlemeKanallari.sahneler.contains(senaryo ?? "") ? "ana" : senaryo
        if let liste = OnizlemeVerileri.anaKuyrukListesi(senaryo: kuyrukSenaryosu) {
            return .tamam(durum: 200, veri: liste)
        }
        let sonuc = oku("v3/kuyruk.json", KuyrukDurumu.self)
        guard case .tamam(let d, var liste) = sonuc else { return sonuc }
        liste.bekleyenler.append(contentsOf: OnizlemeVerileri.ekKuyrukOgeleri)
        return .tamam(durum: d, veri: liste)
    }
    func varyantlar(ad: String) async -> ApiSonuc<VaryantListesi> {
        let sonuc = oku("v3/varyantlar.json", VaryantListesi.self)
        guard case .tamam(let d, var liste) = sonuc else { return sonuc }
        liste.ogeler.append(OnizlemeVerileri.ekVaryant)
        liste.adaylar.append(contentsOf: OnizlemeVerileri.ekVaryantAdaylari)
        return .tamam(durum: d, veri: liste)
    }
    func todoEkle(metin: String, is isAdi: String?) async -> ApiSonuc<TodoListesi> { .hata(durum: 400, ileti: Self.yok) }
    func todoGuncelle(kimlik: String, metin: String?, bitti: Bool?, sira: Int?) async -> ApiSonuc<TodoListesi> {
        .hata(durum: 400, ileti: Self.yok)
    }
    func todoSil(kimlik: String) async -> ApiSonuc<TodoListesi> { .hata(durum: 400, ileti: Self.yok) }
    func kuyrukSirala(etiketler: [String]) async -> ApiSonuc<KuyrukDurumu> { .hata(durum: 400, ileti: Self.yok) }
    func varyantUret(ad: String, kanca: String) async -> ApiSonuc<VaryantListesi> { .hata(durum: 400, ileti: Self.yok) }
    func cekimYeniden(ad: String, sira: Int, not: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func bakim() async -> ApiSonuc<BakimOzeti> {
        let sonuc = oku("v3/bakim.json", BakimOzeti.self)
        guard case .tamam(let durum, var ozet) = sonuc else { return sonuc }
        if let kaynak = ozet.kalemler.firstIndex(where: { $0.anahtar == "kaynaklar" }) {
            ozet.kalemler[kaynak].silinebilir = true
            ozet.kalemler[kaynak].aciklama = "İşler için indirilen kaynak videolar"
        }
        if !ozet.isler.isEmpty { ozet.isler[0].durum = "bitti" }
        return .tamam(durum: durum, veri: ozet)
    }
    func stiller() async -> ApiSonuc<StilListesi> {
        let sonuc = oku("v3/stiller.json", StilListesi.self)
        guard case .tamam(let d, var liste) = sonuc else { return sonuc }
        liste.ogeler.append(contentsOf: OnizlemeVerileri.ekStiller)
        return .tamam(durum: d, veri: liste)
    }
    func marka() async -> ApiSonuc<MarkaSeti> { oku("v3/marka.json", MarkaSeti.self) }
    func muzikKitapligi() async -> ApiSonuc<MuzikKitapligi> {
        let sonuc = oku("v3/muzik.json", MuzikKitapligi.self)
        guard case .tamam(let d, var kitaplik) = sonuc else { return sonuc }
        if senaryo == "muzik-bos" || senaryo == "muzik-surukle" {
            kitaplik.ogeler = []
            kitaplik.gelen = []
            return .tamam(durum: d, veri: kitaplik)
        }
        kitaplik.ogeler.append(contentsOf: OnizlemeVerileri.ekMuzikParcalari)
        return .tamam(durum: d, veri: kitaplik)
    }
    func olayIstegi(yol: OlayYolu, sonra: Int) -> URLRequest { URLRequest(url: URL(string: "http://127.0.0.1:1/")!) }
    func medyaURL(ad: String, anahtar: MedyaAnahtari) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func paketMedyaURL(kimlik: String, anahtar: MedyaAnahtari) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func medyaCerezi() -> HTTPCookie? { nil }
    func olayKaynagi(yol: OlayYolu) -> OlayKaynagi? {
        switch (senaryo, yol) {
        case ("calisiyor", .kesif): return OnizlemeOlayKaynagi()
        case ("kesif-canli", .kesif):
            return OnizlemeOlayKaynagi(canli: CanliSurecOrnegi.kesif(zaman: Date.now.ISO8601Format()))
        case ("uretim-canli", .isKaydi):
            let zaman = uretimOnizlemeBaslangici.ISO8601Format()
            return OnizlemeOlayKaynagi(ilet: ["Render başladı"], canli: CanliSurecOrnegi.uretim(zaman: zaman))
        case ("uretim", .isKaydi): return OnizlemeOlayKaynagi(ilet: UretimOrnegi.olaylar)
        case ("uretim-hata", .isKaydi): return OnizlemeOlayKaynagi(ilet: UretimOrnegi.renderHataOlaylari)
        case ("uretim-kontrol-hata", .isKaydi), ("rapor", .isKaydi):
            return OnizlemeOlayKaynagi(ilet: UretimOrnegi.kontrolHataOlaylari)
        default: return nil
        }
    }
}

/// Üretim önizlemesinin motor günlüğü ve yapılandırılmış örnekten türetilen hata raporu.
private enum UretimOrnegi {
    static let olaylar = [
        "sahne 4/7 · panel katmanı",
        "sahne 5/7 · sayaç",
        "ses karıştırılıyor −14 LUFS",
        "Kontrol başladı",
    ]
    static let renderHatasi = "ffmpeg renderı tamamlayamadı.\nÇıkış dosyası yazılırken G/Ç hatası oluştu."
    static let renderHataOlaylari = [
        "Render başladı",
        "sahne 5/7 · sayaç",
        "ffmpeg: çıkış dosyası yazılırken G/Ç hatası oluştu",
    ]
    static let kontrolHataOlaylari = [
        "Kontrol turu 3 başladı",
        "Biçim: 720x1280 30/1",
        "Görüntüde donma: 12.1 sn",
        "Kontrol geçmedi (3 tur)",
    ]

    static func kontrolHatasi(_ ornek: KontrolRaporuV3) -> KontrolRaporuV3 {
        var rapor = ornek
        rapor.gecti = false
        if let bicim = rapor.maddeler.firstIndex(where: { $0.madde == "Biçim 1080x1920 30 fps" }) {
            rapor.maddeler[bicim].sonuc = "HAYIR"
            rapor.maddeler[bicim].ayrinti = "720x1280 30/1, 47.00 sn, 41.6 MB"
        }
        rapor.maddeler.insert(KontrolMaddesi(madde: "Görüntü donması yok (0,6 sn; analiz kartları hariç)",
                                            sonuc: "HAYIR", ayrinti: "donma: [12.1]"), at: min(1, rapor.maddeler.count))
        rapor.dusen = rapor.maddeler.filter { $0.tur == .hayir }.map(\.madde)
        return rapor
    }

    static func raporMetni(_ rapor: KontrolRaporuV3) -> String {
        var bolumler = ["Kontrol turu 3 / 3"]
        bolumler += rapor.maddeler.map { "\($0.sonuc) · \($0.madde)\n\($0.ayrinti)" }
        bolumler += rapor.liste.map { "\($0.soru)\n\($0.cevap)" }
        return bolumler.joined(separator: "\n\n")
    }
}

private enum CanliSurecOrnegi {
    static func kesif(zaman: String) -> [Olay] {
        let kartlar = [
            ("Donmuş gölün altındaki iz", "Frontier Archive"),
            ("Lake Isabella'daki kulübe", "The Wild West Files"),
            ("Gece duyulan garip ses", "RDR2 Field Notes"),
            ("Dağ geçidinde gizli işaretler", "Campfire Stories"),
            ("Karlı patikadaki ayak izleri", "Outlaw Atlas"),
            ("Kuzeyde unutulmuş bir kamp", "Westward"),
        ]
        return kartlar.enumerated().map { sira, kart in
            let id = "kaynak0000\(sira)"
            let video = BulunanVideo(id: id, baslik: kart.0, kanal: kart.1,
                                     url: "https://www.youtube.com/watch?v=\(id)",
                                     kucukResimUrl: "https://i.ytimg.com/vi/\(id)/mqdefault.jpg")
            return Olay(sira: 0, zaman: zaman, tur: .motor, ileti: "Tarama videosu bulundu", ek: .bulunanVideo(video))
        }
    }

    static func uretim(zaman: String) -> [Olay] {
        let tepeler = (0..<120).map { sira -> Float in
            let x = Double(sira)
            let vurgu = abs(sin(x * 0.19))
            let ayrinti = 0.38 + 0.62 * abs(sin(x * 1.73))
            return Float(0.06 + 0.9 * vurgu * ayrinti)
        }
        return [
            Olay(sira: 0, zaman: zaman, tur: .motor, adim: .seslendir, ileti: "Anlatım ses zarfı",
                 ek: .sesZarfi(aralikMs: 320, tepeler: tepeler)),
            Olay(sira: 0, zaman: zaman, tur: .motor, adim: .kur, ileti: "Son render karesi",
                 ilerleme: OlayIlerlemesi(yuzde: 40, kalanSureTahminiMs: 40_000),
                 ek: .sonKare(anahtar: "son-kare", zaman: zaman)),
        ]
    }
}

/// Taranırken akan olaylar (yalnız önizleme): bir kez akar, sonra biter.
struct OnizlemeOlayKaynagi: OlayKaynagi {
    var ilet = Self.tarama
    var tur = "motor"
    var adim: String?
    var canli: [Olay] = []
    static let tarama = [
        "Tür önerisi için ajan başladı",
        "Tür önerisi hazır",
        "Tür seçimi bekleniyor",
        "YouTube kaynakları taranıyor",
    ]
    func ac(sonra: Int) async throws -> AsyncThrowingStream<[UInt8], Error> {
        AsyncThrowingStream { k in
            for (i, m) in ilet.enumerated() where i + 1 > sonra {
                let a = adim.map { #","adim":"\#($0)""# } ?? ""
                let json = #"{"sira":\#(i + 1),"zaman":"2026-11-23T10:00:0\#(i).000Z","tur":"\#(tur)"\#(a),"ileti":"\#(m)"}"#
                k.yield(Array("id: \(i + 1)\nevent: olay\ndata: \(json)\n\n".utf8))
            }
            if sonra == 0, !canli.isEmpty {
                let olaylar = canli.compactMap { olay -> String? in
                    guard let veri = try? JSONEncoder().encode(olay) else { return nil }
                    return "event: olay\ndata: \(String(decoding: veri, as: UTF8.self))\n\n"
                }
                k.yield(Array(olaylar.joined().utf8))
            }
            k.finish()
        }
    }
}

enum Onizleme {
    static let ayarlarBaslangiclari: [String: AyarlarOnizlemeBaslangici] = [
        "ayarlar": .init(sekme: .genel),
        "ayarlar-gelismis": .init(sekme: .genel, gelismisAcik: true),
        "ayarlar-ajan": .init(sekme: .ajan),
        "ayarlar-bakim": .init(sekme: .bakim),
        "ayarlar-temizle": .init(sekme: .bakim, bakimSecimi: "kaynaklar"),
        "ayarlar-youtube": .init(sekme: .youtube),
        "ayarlar-youtube-bos": .init(sekme: .youtube, youtubeKurulumuAcik: true),
        "ayarlar-sirlar": .init(sekme: .sirlar),
    ]
    static let ayarlarYetenekleri: Set<String> = ["oncelik", "ayni_konu_coklu", "paralel_uretim", "bakim", "bakim_temizle"]

    private static let acilisHatasiSatirlari: [String: [String]] = [
        "acilamadi": [
            "> shorts-arayuz@0.1.0 duman:sunucu",
            "Error: listen EADDRINUSE: address already in use 127.0.0.1:4317",
            "    at Server.setupListenHandle [as _listen2] (node:net:1908:16)",
            "arayuz: 4317 portu kullanımda",
        ],
        "acilis-eel-eski": ["EEL verisi eski konumda; önce python3 bin/eel_tasi.py --kuru, sonra --uygula"],
        "acilis-eel-iki": ["EEL verisi iki konumda; eski ve yeni kökü elle karşılaştır, sonra bin/eel_tasi.py --kuru"],
        "acilis-eel-yarim": [
            "EEL taşıması yarım kaldı; python3 bin/eel_tasi.py --geri",
            "Denetlenen depo (MOTOR_DEPO): /depo/ornek-depo",
        ],
        "acilis-sir-yok": ["Claude jetonu Anahtar Zinciri'nde yok (shorts-studyo.sir.claude); Shorts Stüdyo > Sırları taşı"],
    ]

    static let ekranlar: [String] = ["kilit", "uyari", "palet", "yeni-kesif", "yeni-kesif-oyun-resmi", "tur", "konu", "konu-secilemez-acik", "kesif-calisiyor", "kesif-hata", "kesif-canli", "kesif-canli-hata",
                            "metin", "metin-muzik-onay", "metin-cakisma", "metin-uyari", "metin-dar", "metin-kanit-bagi", "metin-not",
                            "uretim", "uretim-canli", "uretim-hata", "uretim-kontrol-hata", "uretim-surdur-ucretli", "rapor", "bitti", "bitti-dar", "bitti-yukle-onay", "ek-video-onay", "konu-karsilastir", "paket", "paket-eksik", "todo-panel",
                            "tur-uzun", "konu-cok", "konu-bos", "oyun-secimi", "sirada", "ulasilamiyor", "aciliyor", "konum-uzun", "gorsel-galeri", "bilesenler", "kenar-dip"] +
        acilisHatasiSatirlari.keys.sorted() + ["kanal-menu"] + OnizlemeKanallari.sahneler + AnimasyonOnizlemesi.sahneler + ayarlarBaslangiclari.keys.sorted() + OnizlemeVerileri.anaSenaryolari +
        OnizlemeVerileri.galeriSenaryolari + OnizlemeVerileri.kitaplikSenaryolari +
        OnizlemeVerileri.planlamaRotalari.keys.sorted() + OnizlemeVerileri.bittiBaslangiclari.keys.sorted() +
        PAOnizlemesi.Sahne.allCases.map(\.rawValue)

    static let varsayilanBoyut = CGSize(width: 1200, height: 800)

    /// `--onizleme` sonrası argümanlar: `<ad> <png> [--genislik N] [--yukseklik N] [--hal hover|basili|odak]`. Geçersizse nil.
    struct Secenekler: Equatable {
        var ad: String
        var cikti: String
        var genislik: Int?
        var yukseklik: Int?
        var hal: ZorlananHal?
    }

    static let boyutAraligi = 200...5120

    static func ayristir(_ a: [String]) -> Secenekler? {
        guard a.count >= 2, !a[0].hasPrefix("--"), !a[1].hasPrefix("--") else { return nil }
        var s = Secenekler(ad: a[0], cikti: a[1])
        var i = 2
        while i < a.count {
            guard i + 1 < a.count else { return nil }
            let deger = a[i + 1]
            switch a[i] {
            case "--genislik", "--yukseklik":
                guard let n = Int(deger), boyutAraligi.contains(n) else { return nil }
                if a[i] == "--genislik" { s.genislik = n } else { s.yukseklik = n }
            case "--hal":
                guard let h = ZorlananHal(rawValue: deger) else { return nil }
                s.hal = h
            default: return nil
            }
            i += 2
        }
        return s
    }

    static var kullanim: String {
        "kullanım: ShortsStudyo --onizleme <\(ekranlar.joined(separator: "|"))> <cikti.png> [--genislik N] [--yukseklik N] [--hal \(ZorlananHal.allCases.map(\.rawValue).joined(separator: "|"))]  (N: \(boyutAraligi.lowerBound)-\(boyutAraligi.upperBound))\n"
    }

    /// Dönmez: PNG yazılınca 0, hatada 1 ile çıkar.
    static func calistir(_ s: Secenekler) -> Never {
        guard ekranlar.contains(s.ad) else {
            FileHandle.standardError.write(Data("bilinmeyen ekran: \(s.ad)\n\(kullanim)".utf8))
            exit(2)
        }
        _ = NSApplication.shared
        NSApp.setActivationPolicy(.prohibited)
        Task { @MainActor in
            do {
                try await uret(s)
                exit(0)
            } catch {
                FileHandle.standardError.write(Data("önizleme başarısız: \(error)\n".utf8))
                exit(1)
            }
        }
        RunLoop.main.run()
        exit(1)
    }

    struct Hata: Error, CustomStringConvertible { let description: String }

    /// Fikstür klasörü: `STUDYO_DEPO` ya da çalışma dizini + `masaustu/Ornekler`.
    static func fikstur() throws -> URL {
        let kok = ProcessInfo.processInfo.environment["STUDYO_DEPO"].flatMap { $0.isEmpty ? nil : $0 } ?? FileManager.default.currentDirectoryPath
        let k = URL(fileURLWithPath: kok).appendingPathComponent("masaustu/Ornekler")
        guard FileManager.default.fileExists(atPath: k.appendingPathComponent("durum.json").path) else {
            throw Hata(description: "fikstür bulunamadı: \(k.path) (STUDYO_DEPO ya da depo kökünde çalıştır)")
        }
        return k
    }

    @MainActor
    static func uret(_ s: Secenekler) async throws {
        let ad = s.ad, cikti = s.cikti
        if let sahne = PAOnizlemesi.Sahne(rawValue: ad) {
            let model = StudyoModeli(api: OnizlemeAPI(klasor: try fikstur(), senaryo: ad))
            model.baslat()
            defer { model.durdur() }
            try await bekle("bölüm listesi") { model.paAkisi && !model.paBolumleri.isEmpty }
            let ekran = PAOnizlemesi(sahne: sahne, model: model)
                .environment(\.gorselYukle, false).environment(\.zorlaHal, s.hal)
            try await yaz(AnyView(ekran), boyut: CGSize(width: s.genislik ?? 1120, height: s.yukseklik ?? sahne.yukseklik), cikti: cikti)
            return
        }
        if AnimasyonOnizlemesi.sahneler.contains(ad) {
            let model = ad == "anim-yukle" ? StudyoModeli(api: OnizlemeAPI(klasor: try fikstur(), senaryo: ad)) : nil
            defer { model?.durdur() }
            if let model {
                model.baslat()
                try await bekle("animasyon ve YouTube yükleme yetenekleri") { model.animasyonAkisi }
            }
            let ekran = AnimasyonOnizlemesi(ad: ad, model: model).environment(\.gorselYukle, false).environment(\.zorlaHal, s.hal)
            let boy = AnimasyonOnizlemeAPI.paketSahneleri.contains(ad) ? 1200 : 860
            try await yaz(AnyView(ekran), boyut: CGSize(width: s.genislik ?? 1120, height: s.yukseklik ?? boy), cikti: cikti)
            return
        }
        if ad == "gorsel-galeri" {
            try await yaz(AnyView(GorselGalerisi()), boyut: CGSize(width: s.genislik ?? 1500, height: s.yukseklik ?? 1000), cikti: cikti)
            return
        }
        if ad == "bilesenler" {
            let tam = AnyView(BilesenKatalogu().environment(\.onizlemeGorseli, { OnizlemeGorselleri.resim(anahtar: $0, oran: $1) }).environment(\.zorlaHal, s.hal))
            try await yaz(tam, boyut: CGSize(width: s.genislik ?? 1280, height: s.yukseklik ?? 1800), cikti: cikti)
            return
        }
        if ad == "kanal-menu" {
            let menu = KanalMenusu(kanallar: OnizlemeKanallari.liste.kanallar, secili: OnizlemeKanallari.kesit) { _ in }
                .environment(\.onizlemeGorseli, { anahtar, _ in OnizlemeKanallari.logo(anahtar) })
                .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kart))
                .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(Tema.cizgiBelirgin) }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Tema.tuval)
            try await yaz(AnyView(menu), boyut: CGSize(width: s.genislik ?? 520, height: s.yukseklik ?? 220), cikti: cikti)
            return
        }
        let klasor = try fikstur()
        let galeriSenaryosu = OnizlemeVerileri.galeriSenaryolari.contains(ad)
        let metinKitaplikSenaryosu = OnizlemeVerileri.metinKitaplikSenaryolari.contains(ad)
        let kitaplikBaslangici = OnizlemeVerileri.kitaplikBaslangici(senaryo: ad)
        let planlamaRotasi = OnizlemeVerileri.planlamaRotalari[ad]
        let bittiBaslangici = OnizlemeVerileri.bittiBaslangiclari[ad]
        let kenarBaslangici = OnizlemeVerileri.KenarBaslangici(rawValue: ad)
        let kanalSenaryosu = OnizlemeKanallari.sahneler.contains(ad)
        let anaSayfaSenaryosu = kanalSenaryosu || OnizlemeVerileri.anaSenaryolari.contains(ad)
        let oyunResmiSenaryosu = OnizlemeVerileri.oyunResmiSenaryolari[ad] != nil
        let yeniKesifSenaryosu = ["yeni-kesif", "yeni-kesif-oyun-resmi"].contains(ad)
        let ayarlarBaslangici = ayarlarBaslangiclari[ad]
        let senaryo: String? = ["yeni-kesif": "yeni-kesif", "tur": "tur", "kesif-calisiyor": "calisiyor", "kesif-hata": "hata",
                                "kesif-canli": "kesif-canli", "kesif-canli-hata": "kesif-canli-hata",
                                "metin-cakisma": "metin-cakisma", "metin-uyari": "metin-uyari", "metin-dar": "metin-dar",
                                "metin-kanit-bagi": "metin-kanit-bagi", "metin-not": "metin-not",
                                "uretim": "uretim", "uretim-canli": "uretim-canli", "uretim-hata": "uretim-hata", "uretim-kontrol-hata": "uretim-kontrol-hata",
                                "uretim-surdur-ucretli": "uretim-surdur-ucretli",
                                "rapor": "rapor", "bitti": "bitti", "bitti-dar": "bitti-dar",
                                "paket": "paket", "paket-eksik": "paket-eksik", "tur-uzun": "tur-uzun", "konu-cok": "konu-cok", "konu-bos": "konu-bos",
                                "oyun-secimi": "oyun-secimi", "sirada": "sirada", "ulasilamiyor": "ulasilamiyor", "konum-uzun": "ana-uzun", "uyari": "ana", "kenar-dip": "kenar-uzun",
                                "todo-panel": "todo-panel", "konu-karsilastir": "konu-karsilastir"][ad]
            ?? (anaSayfaSenaryosu || oyunResmiSenaryosu || galeriSenaryosu || metinKitaplikSenaryosu
                || kitaplikBaslangici != nil || planlamaRotasi != nil || bittiBaslangici != nil || ayarlarBaslangici != nil ? ad : nil)
        let api = OnizlemeAPI(klasor: klasor, kilitli: ad == "kilit", diskGb: ad == "uyari" ? 1.2 : 42.5, senaryo: senaryo)
        let acilisSatirlari = acilisHatasiSatirlari[ad]
        let surec = OnizlemeSureci(stderr: acilisSatirlari)
        let ortam = ayarlarBaslangici?.gelismisAcik == true ? ["ARAYUZ_PORT": "4317"] : [:]
        let ayarlar = AyarlarModeli(ortam: ortam)
        if ad == "ana-animasyon" { ayarlar.seciliKanal = OnizlemeKanallari.animasyon }
        let akis = AcilisAkisi(depo: klasor.deletingLastPathComponent().deletingLastPathComponent(), ortam: [:], ayarlar: StudyoAyarlari(),
                               surecUret: { _ in surec }, istemciUret: { _ in api },
                               modelUret: { StudyoModeli(api: $0, taslaklar: $1, ayarlar: ayarlar) })
        let sirGecisi = ad == "acilis-sir-yok"
            ? SirGecisiOturumu(gecis: SirGecisi(eski: OnizlemeEskiSirDeposu(), yeni: BellekSirDeposu()), ayarDosyasi: nil)
            : nil
        let uyg = UygulamaModeli(acilis: akis, ayarlar: ayarlar, sirGecisi: sirGecisi)
        if let kenar = OnizlemeKanallari.kenarGorunumleri[ad] ?? OnizlemeVerileri.kenarGorunumleri[ad] {
            uyg.kenarSabit = kenar == .sutun
            uyg.kenarGecici = kenar == .ustte
        }
        if ad != "aciliyor" { await akis.baslat() }   // açılıyor: sunucu hiç hazır olmaz, ilk aşamada kalır

        let boyut: CGSize
        let govde: AnyView
        switch ad {
        case "ek-video-onay":
            boyut = CGSize(width: s.genislik ?? Int(Tema.Boy.silmeKartiEn + Tema.Bosluk.xl * 2),
                           height: s.yukseklik ?? Int(Tema.Boy.todoPanelBoy))
            govde = AnyView(EkVideoOnaySayfasi(oturum: nil, acilabilir: { true }, acilan: { _ in }, kapat: {})
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Tema.tuval))
        case "bitti-yukle-onay":
            guard let youtube = await api.youtube().veri,
                  let baslik = await api.yayinPaketi(ad: MetinOrnegi.ad).veri?.basliklar.first else {
                throw Hata(description: "YouTube onay örneği okunamadı.")
            }
            let bilgi = YuklemeOnayBilgisi(ad: MetinOrnegi.ad, baslik: baslik, kanallar: youtube.kanallar,
                                          kotaMaliyeti: youtube.kota.yuklemeMaliyeti, yeniden: false, oncekiURL: nil)
            boyut = CGSize(width: s.genislik ?? Int(Tema.Boy.silmeKartiEn),
                           height: s.yukseklik ?? Int(Tema.Boy.ayarlarOnizlemeBoy))
            govde = AnyView(YuklemeOnaySayfasi(bilgi: bilgi, oturum: nil, yazilan: String(MetinOrnegi.ad.prefix(8))) {}
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Tema.tuval))
        case "todo-panel":
            guard let model = akis.model else { throw Hata(description: "sunucu hazır olmadı: \(akis.asama)") }
            try await bekle("yapılacaklar yeteneği") { model.yetenek("todolar") }
            let oturum = model.todoOturumu()
            oturum.okuma.baslat()
            try await bekle("videonun yapılacakları") { oturum.okuma.deger != nil }
            boyut = CGSize(width: s.genislik ?? Int(Tema.Boy.todoPanelEn + Tema.Bosluk.xl * 2),
                           height: s.yukseklik ?? Int(Tema.Boy.todoPanelBoy))
            govde = AnyView(VideoTodoPaneli(ad: MetinOrnegi.ad, oturum: oturum, tumunuAc: {})
                .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Tema.tuval))
        case _ where ayarlarBaslangici != nil:
            guard let baslangic = ayarlarBaslangici, let model = akis.model else {
                throw Hata(description: "ayarlar önizlemesi hazır olmadı: \(akis.asama)")
            }
            await akis.ajanModelleri?.yukle()
            try await bekle("ayarlar yetenekleri") { ayarlarYetenekleri.allSatisfy { model.yetenek($0) } }
            let uretim = model.ayarlarB6Oturumu()
            let bakim = model.bakimOturumu()
            var youtube: YoutubeAyarOturumu?
            let yukseklik: CGFloat
            switch baslangic.sekme {
            case .genel:
                uretim.baslat()
                try await bekle("üretim ayarları") { uretim.oncelik.deger != nil && uretim.uretim.deger != nil }
                yukseklik = baslangic.gelismisAcik ? Tema.Boy.ayarlarAyrintiliOnizlemeBoy : Tema.Boy.ayarlarOnizlemeBoy
            case .ajan, .sirlar:
                yukseklik = Tema.Boy.ayarlarAyrintiliOnizlemeBoy
            case .bakim:
                bakim.okuma.baslat()
                try await bekle("bakım özeti") { bakim.okuma.deger != nil }
                yukseklik = baslangic.bakimSecimi == nil ? Tema.Boy.ayarlarBakimOnizlemeBoy : Tema.Boy.ayarlarTemizleOnizlemeBoy
            case .youtube:
                try await bekle("YouTube yeteneği") { model.yetenek("uygulamadan_yukle") }
                let oturum = model.youtubeAyarOturumu()
                oturum.baslat()
                try await bekle("YouTube ayarları") { oturum.okuma.deger != nil }
                youtube = oturum
                yukseklik = baslangic.youtubeKurulumuAcik ? Tema.Boy.ayarlarTemizleOnizlemeBoy : Tema.Boy.ayarlarAyrintiliOnizlemeBoy
            }
            boyut = CGSize(width: s.genislik ?? Int(Tema.Boy.ayarlarEn), height: s.yukseklik ?? Int(yukseklik))
            govde = AnyView(AyarlarEkrani(ayarlar: uyg.ayarlar, ajanModelleri: akis.ajanModelleri,
                                         uretim: uretim, bakim: bakim, youtube: youtube, onizleme: baslangic))
        case _ where acilisSatirlari != nil || ad == "aciliyor":
            boyut = CGSize(width: s.genislik ?? 1200, height: s.yukseklik ?? 800)
            govde = AnyView(AnaPencere(uygulama: uyg))
        default:
            guard let m = akis.model else { throw Hata(description: "sunucu hazır olmadı: \(akis.asama)") }
            if ad.hasPrefix("metin") {
                m.rota = .isKaydi(MetinOrnegi.ad)
                // Kayıtlı düzenlemeler: uyarı önizlemesinde son gönderilen metin = şimdiki metin (iki kutu); çakışmada eski sha.
                if ad == "metin-uyari" || ad == "metin-dar" {
                    m.taslaklar.yaz(MetinOrnegi.ad, sha: MetinOrnegi.sha, metin: MetinOrnegi.metin, gonderilen: .some(MetinOrnegi.metin))
                } else if ad == "metin-cakisma" {
                    m.taslaklar.yaz(MetinOrnegi.ad, sha: MetinOrnegi.sha, metin: MetinOrnegi.duzenlenmis, gonderilen: .some(nil))
                } else if ad == "metin-not" {
                    m.taslaklar.notYaz(MetinOrnegi.ad, "İlk cümleyi kısalt; gece yarısı bilgisini çıkar.")
                }
            } else if bittiBaslangici != nil || ["uretim", "uretim-canli", "uretim-hata", "uretim-kontrol-hata", "uretim-surdur-ucretli", "rapor", "bitti", "bitti-dar"].contains(ad) {
                m.rota = .isKaydi(MetinOrnegi.ad)
            } else if ad.hasPrefix("paket") {
                m.rota = .paket("2026-11-21-bigfoot")
            } else if ad == "kenar-dip" {
                m.rota = .kesif("kesif-0")   // kenar-uzun'un en alt kaydı (geçmiş keşif): açılışta seçili satıra kayması beklenir
            } else if ad == "konum-uzun" {
                m.rota = .isKaydi("is-uzun-1")   // üst çubukta çok uzun konum: dar pencerede kesilir, ⌘K kalır
            } else if ad == "konu-karsilastir" {
                m.rota = .karsilastir(OnizlemeVerileri.kardesGrubu)
            } else if galeriSenaryosu {
                m.rota = .galeri
            } else if kitaplikBaslangici != nil {
                m.rota = .kitaplik
            } else if let planlamaRotasi {
                m.rota = planlamaRotasi
            } else if anaSayfaSenaryosu || ad == "uyari" {
                m.rota = .ana
            } else {
                m.rota = yeniKesifSenaryosu ? .yeni(oyun: "Red Dead Redemption 2") : .kesif("kesif-20261123-a1")
            }
            if ad == "ana-yukleniyor" {
                try await Task.sleep(for: .milliseconds(300))   // yanıt hiç gelmez: iskelet görünür
            } else if ad == "ana-hata" {
                try await bekle("hata") { m.hata != nil }
            } else {
                if kanalSenaryosu {
                    let beklenen = ad == "ana-animasyon" ? OnizlemeKanallari.animasyon : OnizlemeKanallari.kesit
                    try await bekle("seçili kanal") { m.seciliKanal?.kimlik == beklenen }
                }
                if ad == "ana-animasyon" {
                    try await bekle("bölümler") { m.animasyonAkisi && !m.animasyonBolumleri.isEmpty }
                } else {
                    try await bekle("durum") { m.durum != nil }
                    try await bekle("önceki videolar") { m.paketListesi.yuklendi }
                }
                if oyunResmiSenaryosu {
                    try await bekle("oyun küçük resmi yeteneği") { m.yetenek(OYUN_KUCUK_RESMI_YETENEGI) }
                }
                if OnizlemeVerileri.anaEtkilesimSenaryolari.contains(ad) {
                    let ozellikler = OnizlemeVerileri.kenarYetenekleri.union(["kuyruk"])
                    try await bekle("ana sayfa eylemleri") { ozellikler.allSatisfy { m.yetenek($0) } }
                }
                if OnizlemeVerileri.anaKuyrukSenaryolari.contains(ad) {
                    try await bekle("kuyruk yeteneği") { m.yetenek("kuyruk") }
                }
                if OnizlemeVerileri.kardesSenaryolari.contains(ad) {
                    try await bekle("kardeş video yeteneği") { m.yetenek("ayni_konu_coklu") }
                }
                if ad == "ana-paralel" {
                    try await bekle("paralel üretim yeteneği") { m.yetenek("paralel_uretim") }
                }
                if galeriSenaryosu {
                    try await bekle("galeri yetenekleri") { m.yetenek("kontrol_yapisal") && m.yetenek("asama_sureleri") }
                }
                if ["kesif-canli", "kesif-canli-hata", "uretim-canli"].contains(ad) {
                    try await bekle("canlı süreç yeteneği") { m.yetenek("canli_surec") }
                }
                if ad == "uretim-kontrol-hata" {
                    try await bekle("kontrol raporu yeteneği") { m.yetenek("kontrol_yapisal") }
                }
                if let kitaplikBaslangici {
                    try await bekle("kitaplık yetenekleri") { m.yetenek(kitaplikBaslangici.sekme.yetenek) }
                }
                if metinKitaplikSenaryosu {
                    try await bekle("iş kitaplığı yetenekleri") { m.yetenek("stil_hazir") && m.yetenek("muzik_kitapligi") }
                }
                if ad == "metin-kanit-bagi" {
                    try await bekle("kanıt defteri yeteneği") { m.yetenek("kanit_defteri") }
                }
                if planlamaRotasi != nil {
                    try await bekle("planlama yetenekleri") { m.yetenek("todolar") && m.yetenek("kuyruk") }
                }
                if bittiBaslangici != nil {
                    try await bekle("bitmiş video yetenekleri") {
                        OnizlemeVerileri.bittiYetenekleri.allSatisfy { m.yetenek($0) }
                            && (ad != "bitti-karar" || m.yetenek("yayin_varyasyonlari"))
                    }
                }
                if m.durum?.sira.calisan != nil, anaSayfaSenaryosu || ad == "uyari" {
                    try await bekle("ilerleme") { m.anaSayfa.ilerleme != nil }
                }
                if let kenarBaslangici { try await kenariHazirla(kenarBaslangici, model: m) }
            }
            if ad == "palet" || ad.hasPrefix("palet-") { uyg.palet.ac() }
            if ad == "ulasilamiyor" {
                api.baglantiyiKes()
                m.yenile()
                try await bekle("ulaşılamıyor") { m.ulasilamiyor }
            }
            let varsayilan: CGSize
            switch ad {
            case "metin-dar", "bitti-dar": varsayilan = CGSize(width: 900, height: 600)
            case "todolar", "bitti-todo": varsayilan = CGSize(width: 1200, height: 960)
            case "metin", "metin-muzik-onay": varsayilan = CGSize(width: varsayilanBoyut.width, height: 1280)
            case "bitti-yayin", "bitti-varyant", "bitti-cekim", "bitti-cekim-yeniden":
                varsayilan = CGSize(width: 1320, height: 1040)
            case "bitti-karar", "bitti-yukle", "bitti-yukleniyor", "bitti-yuklendi", "bitti-yukle-hata":
                varsayilan = CGSize(width: 1320, height: 1120)
            case "konu-secilemez-acik": varsayilan = CGSize(width: 1440, height: 1000)
            case "ana-uzun", "konum-uzun": varsayilan = CGSize(width: 900, height: 720)
            case "muzik": varsayilan = CGSize(width: varsayilanBoyut.width, height: 1000)
            default: varsayilan = varsayilanBoyut
            }
            boyut = CGSize(width: s.genislik ?? Int(varsayilan.width), height: s.yukseklik ?? Int(varsayilan.height))
            govde = AnyView(AnaPencere(uygulama: uyg))
        }
        // Önizlemede kenar malzemesi yok (ekran dışı çizimde yakalanmaz): düz Tema.kenar.
        // Ağa çıkılmaz (küçük resimler yer tutucu); seçim ve açık kaynaklar mockup'taki gibi kurulur.
        let kanca: (@MainActor (KesifOturumu) -> Void)? = {
            switch ad {
            case "tur": return { o in if let t = o.veri?.turler.first(where: { !$0.kilitli }) { o.turIsaretle(t.anahtar) } }
            case "konu", "konu-secilemez-acik", "konu-cok":
                return { o in if let k = o.veri?.konular.first(where: \.tiklanabilir) { o.konuIsaretle(k) } }
            case "tur-uzun": return { o in if let t = o.veri?.turler.first(where: { !$0.kilitli }) { o.turIsaretle(t.anahtar) } }
            case "kesif-hata":
                return { o in
                    guard o.veri?.durum == .taraniyor else { return }
                    api.kesifHatasiniGoster()
                    o.yukleyici.yenile()
                    akis.model?.yenile()
                }
            default: return nil
            }
        }()
        let uretimKancasi: (@MainActor (UretimOturumu) -> Void)? = {
            switch ad {
            case "rapor": return { o in o.rapor.ac() }
            case "uretim-surdur-ucretli": return { o in o.surdurOnayiniAc() }
            default: return nil
            }
        }()
        let metinBaslangici: MetinBaslangici? = switch ad {
        case "metin-kanit-bagi": .kanitBagi
        case "metin-not": .not
        case "metin-muzik-onay": .muzik
        default: nil
        }
        let tam = AnyView(govde.overlay(alignment: .topLeading) {
            // Ekran dışı kareye, ayrı popover penceresi yerine gerçek menünün içeriğini çiz.
            if ad == "kenar-kanal-menu", let liste = akis.model?.kanalListesi {
                KanalMenusu(kanallar: liste.kanallar, secili: akis.model?.seciliKanal?.kimlik) { _ in }
                    .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kart))
                    .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(Tema.cizgiBelirgin) }
                    .shadow(color: Tema.golge, radius: 12, y: 4)
                    .padding(.leading, Tema.Boy.trafikIsigiPayi)
                    .padding(.top, Tema.Boy.trafikPayi)
            }
        }
            .environment(\.kenarMalzemeli, false).environment(\.gorselYukle, false)
            .environment(\.onizlemeGorseli, { anahtar, oran in
                if anahtar.hasPrefix("kanal:") { return OnizlemeKanallari.logo(anahtar) }
                if ad == "konu-karsilastir", anahtar == OnizlemeVerileri.ikinciKardes { return nil }
                return OnizlemeGorselleri.resim(anahtar: anahtar, oran: oran)
            })
            .environment(\.zorlaHal, s.hal ?? (["ana-hover", "galeri-hover"].contains(ad) ? .hover : nil))
            .environment(\.anaOynatmaOnizlemesi, ad == "ana-oynatma")
            .environment(\.anaKuyrukEklemeHedefi, ad == "ana-kuyruk-surukle" ? OnizlemeVerileri.anaKuyruk.bekleyenler.dropFirst(2).first?.etiket : nil)
            .environment(\.onizlemePaletSorgusu, ad == "palet-sonuc" ? "gizem" : (ad == "palet-bos" ? "zzz" : nil))
            .environment(\.galeriOnizlemeBaslangici, OnizlemeVerileri.galeriBaslangici(senaryo: ad))
            .environment(\.kitaplikOnizlemeBaslangici, kitaplikBaslangici)
            .environment(\.isKitaplikOnizlemeModeli, akis.model)
            .environment(\.isKitaplikOnizlemeMuzigi, OnizlemeVerileri.isKitaplikOnizlemeMuzigi(senaryo: ad))
            .environment(\.metinBaslangici, metinBaslangici)
            .environment(\.bittiOnizlemeBaslangici, bittiBaslangici)
            .environment(\.onizlemeSecilemezKonularAcik, ad == "konu-secilemez-acik")
            .environment(\.kaynaklarAcik, ad == "konu").environment(\.kesifKancasi, kanca).environment(\.uretimKancasi, uretimKancasi))
        try await yaz(tam, boyut: boyut, cikti: cikti)
        await akis.kapat()
    }

    @MainActor
    private static func kenariHazirla(_ baslangic: OnizlemeVerileri.KenarBaslangici, model: StudyoModeli) async throws {
        try await bekle("kenar menüsü yetenekleri") {
            OnizlemeVerileri.kenarYetenekleri.allSatisfy { model.yetenek($0) }
        }
        if baslangic == .menu { return }

        let videolar = kenarBolumleri(durum: model.durum, paketler: model.paketListesi.paketler).videolar
        if baslangic == .silPaket {
            guard let ilkPaket = videolar.first(where: {
                if case .paket = $0.rota { return true }
                return false
            }),
                  case .paket(let kimlik) = ilkPaket.rota else {
                throw Hata(description: "önizleme paketi bulunamadı")
            }
            model.silmeyiAc(.paket(kimlik: kimlik, ad: ilkPaket.ad))
        } else {
            guard let ilkIs = videolar.first(where: {
                if case .isKaydi = $0.rota { return true }
                return false
            }),
                  case .isKaydi(let ad) = ilkIs.rota else {
                throw Hata(description: "bitmiş önizleme işi bulunamadı")
            }
            if baslangic == .ad {
                model.baslikDuzenlemeyiAc(ad: ad)
                return
            }
            model.silmeyiAc(.is(ad: ad, baslik: ilkIs.ad))
        }
        guard let oturum = model.silmeOnayi else { throw Hata(description: "silme onayı açılamadı") }
        try await bekle("silme önizlemesi") { oturum.onizleme.deger != nil }
        if baslangic == .silOnayHazir || baslangic == .silHata || baslangic == .silKismi {
            oturum.onayMetni = oturum.hedef.kimlik
        }
        if baslangic == .silHata || baslangic == .silKismi {
            oturum.sil()
            try await bekle("silme hatası") { oturum.hata != nil }
        }
    }

    @MainActor
    static func bekle(_ ne: String, _ kosul: () -> Bool) async throws {
        for _ in 0..<500 {
            if kosul() { return }
            try await Task.sleep(for: .milliseconds(10))
        }
        throw Hata(description: "beklenen koşul gerçekleşmedi: \(ne)")
    }

    /// Görünür pencere varsa PNG yazılmaz: çıkış 3.
    @MainActor
    static func gorunurPencereDenetle() {
        if EkransizPencere.gorunurPencereVarMi() {
            FileHandle.standardError.write(Data("görünür pencere var; çizim durduruldu, PNG yazılmadı\n".utf8))
            exit(3)
        }
    }

    @MainActor
    static func yaz(_ gorunum: AnyView, boyut: CGSize, cikti: String) async throws {
        gorunurPencereDenetle()
        let pencere = EkransizPencere(boyut: boyut)
        pencere.appearance = NSAppearance(named: .darkAqua)
        pencere.backgroundColor = Tema.zeminNS
        pencere.setContentSize(boyut)
        let host = NSHostingView(rootView: gorunum.preferredColorScheme(.dark))
        host.frame = CGRect(origin: .zero, size: boyut)
        pencere.contentView = host
        // Düzen ve asenkron görev sonuçları için birkaç çizim turu; her turda pencere denetlenir.
        for _ in 0..<12 {
            gorunurPencereDenetle()
            try await Task.sleep(for: .milliseconds(50))
            host.layoutSubtreeIfNeeded()
            host.displayIfNeeded()
        }
        gorunurPencereDenetle()
        guard let rep = host.bitmapImageRepForCachingDisplay(in: host.bounds) else { throw Hata(description: "bitmap açılamadı") }
        host.cacheDisplay(in: host.bounds, to: rep)
        guard let png = rep.representation(using: .png, properties: [:]) else { throw Hata(description: "PNG üretilemedi") }
        gorunurPencereDenetle()
        let hedef = URL(fileURLWithPath: cikti)
        try FileManager.default.createDirectory(at: hedef.deletingLastPathComponent(), withIntermediateDirectories: true)
        try png.write(to: hedef)
    }
}

/// `gorsel-galeri`: yedi sentetik sahnenin 16:9 ve 9:16 hâli (kareleri gözle denetlemek için).
private struct GorselGalerisi: View {
    var body: some View {
        VStack(spacing: 8) {
            ForEach(0..<2, id: \.self) { sira in
                HStack(spacing: 8) {
                    ForEach(0..<OnizlemeGorselleri.sahneSayisi, id: \.self) { n in
                        if let r = OnizlemeGorselleri.ciz(sahne: n, tohum: UInt64(n + 1) * 7919, yatay: sira == 0) {
                            Image(nsImage: r).resizable().scaledToFit()
                        }
                    }
                }
            }
        }
        .padding(8)
    }
}
