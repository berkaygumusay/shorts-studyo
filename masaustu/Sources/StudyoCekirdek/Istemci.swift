import Foundation

// Yerel arayüz sunucusunun (arayuz/src/sunucu.ts) HTTP istemcisi.
// Oturum çerezi yalnız bu nesnenin belleğinde durur: URLSession çerez deposu kapalı, `Cookie`
// başlığını istemci kendisi ekler. Çerez değeri diske, günlüğe ya da hata iletisine girmez.

public enum ApiSonuc<T: Sendable>: Sendable {
    case tamam(durum: Int, veri: T)
    case hata(durum: Int, ileti: String)

    public var veri: T? {
        if case .tamam(_, let v) = self { return v }
        return nil
    }
    public var hataIletisi: String? {
        if case .hata(_, let m) = self { return m }
        return nil
    }
}

public enum MedyaAnahtari: String, CaseIterable, Sendable { case video, paylas, kareler, kanca, kapak }

/// Medyanın sahibi: uygulamanın işi (`/api/is/<ad>/medya/…`) ya da önceki video paketi (`/api/paket/<kimlik>/medya/…`).
/// Yükleyiciler, video adresi ve raporun kare sayfası bu değerle tek yoldan çalışır.
public enum MedyaKaynagi: Hashable, Sendable { case isKaydi(String), paket(String) }

/// `{"oturum":true}` gibi gövdeler: içerik okunmaz.
public struct Bos: Decodable, Sendable { public init() {} }

public struct IptalYaniti: Codable, Equatable, Sendable { public var iptal: Bool }

public enum AlanDegeri<T: Sendable>: Sendable {
    case dokunma, bos, deger(T)
}

public struct MarkaGovdesi: Encodable, Sendable {
    public var stil: String?
    public var vurgu: String?
    public var acilis: AlanDegeri<String>
    public var not: String?
    public var sfx: MarkaSfx?

    private enum CodingKeys: String, CodingKey { case stil, vurgu, acilis, not, sfx }

    public init(stil: String? = nil, vurgu: String? = nil, acilis: AlanDegeri<String> = .dokunma, not: String? = nil,
                sfx: MarkaSfx? = nil) {
        self.stil = stil
        self.vurgu = vurgu
        self.acilis = acilis
        self.not = not
        self.sfx = sfx
    }

    public func encode(to encoder: Encoder) throws {
        var kutu = encoder.container(keyedBy: CodingKeys.self)
        try kutu.encodeIfPresent(stil, forKey: .stil)
        try kutu.encodeIfPresent(vurgu, forKey: .vurgu)
        try kutu.encodeIfPresent(not, forKey: .not)
        try kutu.encodeIfPresent(sfx, forKey: .sfx)
        switch acilis {
        case .dokunma: break
        case .bos: try kutu.encodeNil(forKey: .acilis)
        case .deger(let kimlik): try kutu.encode(kimlik, forKey: .acilis)
        }
    }
}

public struct MuzikAlGovdesi: Encodable, Sendable {
    public var dosya: String
    public var ad: String
    public var sanatci: String
    public var lisans: MuzikLisansi

    public init(dosya: String, ad: String, sanatci: String, lisans: MuzikLisansi) {
        self.dosya = dosya
        self.ad = ad
        self.sanatci = sanatci
        self.lisans = lisans
    }
}

public enum OlayYolu: Equatable, Sendable { case kesif(String), isKaydi(String), bolum(String) }

public protocol AnimasyonAPI: Sendable {
    func animasyonSiniflari() async -> ApiSonuc<AnimasyonSiniflari>
    func animasyonOner(sinif: String) async -> AnimasyonOneriBaslatmaSonucu
    func animasyonOnerileri() async -> ApiSonuc<AnimasyonOnerileri>
    func animasyonSeriBaslat(sinif: String, etkinlik: String, kapsam: [String: String]) async -> ApiSonuc<AnimasyonSeriBaslangici>
    func animasyonSeriOku() async -> ApiSonuc<AnimasyonSerisi>
    func animasyonSeriOnayla(seri: String, onay: String, cikarilan: [Int]) async -> ApiSonuc<AnimasyonSeriOnayi>
    func animasyonBolumleri() async -> ApiSonuc<AnimasyonBolumListesi>
    func bolumYuklemeDurumu(bolum: String) async -> ApiSonuc<YuklemeDurumu>
    func bolumYukle(bolum: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu
    func animasyonBolumOku(bolum: String) async -> ApiSonuc<AnimasyonBolumu>
    func animasyonStilSec(bolum: String, id: String) async -> ApiSonuc<AnimasyonStilSecimYaniti>
    func animasyonMetinDuzelt(bolum: String, not: String) async -> ApiSonuc<AnimasyonKabulYaniti>
    func animasyonMetinOnayla(bolum: String, sha: String) async -> AnimasyonMetinOnaySonucu
    func animasyonSurdur(bolum: String, sha: String?) async -> ApiSonuc<AnimasyonKabulYaniti>
    func animasyonMuzikSec(bolum: String, kimlik: String, tekrarIzin: Bool?) async -> ApiSonuc<AnimasyonMuzikYaniti>
    func animasyonMedya(bolum: String, anahtar: String) async -> ApiSonuc<Data>
    func animasyonMedyaURL(bolum: String, anahtar: String) -> URL?
    func muzikKitapligi() async -> ApiSonuc<MuzikKitapligi>
    func olayKaynagi(yol: OlayYolu) -> OlayKaynagi?
}

public protocol StudyoAPI: PAAPI {
    func oturumAc(belirtec: String) async -> ApiSonuc<Bos>
    var seciliKanal: String? { get nonmutating set }
    func kanallar() async -> ApiSonuc<KanalListesi>
    func kanalLogosu(yol: String) async -> ApiSonuc<Data>
    func durum() async -> ApiSonuc<DurumYaniti>
    func turler() async -> ApiSonuc<[TurBilgisi]>
    func kesifBaslat(oyunAdi: String) async -> ApiSonuc<Kesif>
    func kesifOku(kimlik: String) async -> ApiSonuc<Kesif>
    func oyunSec(kimlik: String, ad: String) async -> ApiSonuc<Kesif>
    func turSec(kimlik: String, anahtar: String) async -> ApiSonuc<Kesif>
    func kesifKonuSec(kimlik: String, aday: String, ek: Bool?) async -> ApiSonuc<IsKaydi>
    func konuKarsilastir(grup: String) async -> ApiSonuc<KarsilastirmaYaniti>
    func kesifIptal(kimlik: String) async -> ApiSonuc<IptalYaniti>
    func isOku(ad: String) async -> ApiSonuc<IsYaniti>
    func isSilmeOnizlemesi(ad: String) async -> ApiSonuc<SilmeOnizlemesi>
    func isSil(ad: String, onay: String) async -> ApiSonuc<SilmeYaniti>
    func isBasligiDegistir(ad: String, baslik: String) async -> ApiSonuc<BaslikYaniti>
    func metinDuzelt(ad: String, not: String) async -> ApiSonuc<IsKaydi>
    func metinOnayla(ad: String, metin: String, taslakSha: String, uyarilariKabul: Bool) async -> ApiSonuc<IsKaydi>
    func durdur(ad: String) async -> ApiSonuc<IsKaydi>
    func durdurSonucu(ad: String) async -> DurdurSonucu
    func surdur(ad: String) async -> ApiSonuc<IsKaydi>
    func surdur(ad: String, metinSha: String) async -> ApiSonuc<IsKaydi>
    func isMedyasi(ad: String, anahtar: String) async -> ApiSonuc<Data>
    func medya(ad: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data>
    func oyunKucukResmi(yol: String) async -> ApiSonuc<Data>
    func kapakAdayi(ad: String, n: Int) async -> ApiSonuc<Data>
    /// Önceki videolar (uygulamanın üretmediği inceleme paketleri).
    func paketler() async -> ApiSonuc<PaketListesi>
    func paketOku(kimlik: String) async -> ApiSonuc<PaketAyrintisi>
    func paketMedya(kimlik: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data>
    func paketSilmeOnizlemesi(kimlik: String) async -> ApiSonuc<SilmeOnizlemesi>
    func paketSil(kimlik: String, onay: String) async -> ApiSonuc<SilmeYaniti>
    func ajanModelleri() async -> ApiSonuc<AjanModelleri>
    /// API v3: çalışan özellikler. Eski sunucuda 404.
    func yetenekler() async -> ApiSonuc<Yetenekler>
    func youtube() async -> ApiSonuc<YoutubeDurumu>
    func youtubeIstemciYaz(json: String) async -> ApiSonuc<YoutubeIstemciYaniti>
    func youtubeBagla() async -> ApiSonuc<YoutubeBaglaYaniti>
    func youtubeBaglaDurumu() async -> ApiSonuc<YoutubeBaglamaDurumu>
    func youtubeBaglaIptal() async -> ApiSonuc<YoutubeBaglamaDurumu>
    func youtubeKanalKaldir(kimlik: String, onay: String) async -> ApiSonuc<YoutubeKaldirmaYaniti>
    func isYukle(ad: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu
    func isYuklemeDurumu(ad: String) async -> ApiSonuc<YuklemeDurumu>
    func oncelik() async -> ApiSonuc<OncelikDurumu>
    func oncelikAyarla(kip: String) async -> ApiSonuc<OncelikDurumu>
    func uretimAyari() async -> ApiSonuc<UretimAyari>
    func uretimAyarla(_ degisiklik: UretimAyariDegisikligi) async -> ApiSonuc<UretimAyari>
    func bakim() async -> ApiSonuc<BakimOzeti>
    func bakimTemizle(anahtarlar: [String], isler: [String]?) async -> ApiSonuc<BakimTemizlemeYaniti>
    func stiller() async -> ApiSonuc<StilListesi>
    func marka() async -> ApiSonuc<MarkaSeti>
    func markaKaydet(_ g: MarkaGovdesi) async -> ApiSonuc<MarkaSeti>
    func isStiliSec(ad: String, stil: String?) async -> ApiSonuc<IsKaydi>
    func isStiliSec(ad: String, stil: String) async -> ApiSonuc<IsKaydi>
    func isStiliSec(ad: String, stil: String?, sfx: IsSfxSecimi?) async -> ApiSonuc<IsKaydi>
    func isMuzigiSec(ad: String, muzik: String?, db: Double?, ofset: Double?) async -> ApiSonuc<IsKaydi>
    func muzikAl(_ g: MuzikAlGovdesi) async -> ApiSonuc<MuzikKitapligi>
    func muzikSil(kimlik: String) async -> ApiSonuc<MuzikKitapligi>
    func isSureleri(ad: String) async -> ApiSonuc<AsamaSureleri>
    func taslakOnizlemeDurumu(ad: String) async -> ApiSonuc<TaslakOnizlemeDurumu>
    func kontrolRaporu(kaynak: MedyaKaynagi) async -> ApiSonuc<KontrolRaporuV3>
    func cekimler(ad: String) async -> ApiSonuc<CekimListesi>
    func yayinPaketi(ad: String) async -> ApiSonuc<YayinPaketi>
    func yayinSecim(ad: String, govde: YayinSecimGovdesi) async -> ApiSonuc<YayinSecimi>
    func yayinOner(ad: String) async -> ApiSonuc<Bos>
    func kanitDefteri(ad: String) async -> ApiSonuc<KanitDefteri>
    func muzikDegisimi(ad: String) async -> ApiSonuc<DegisimDurumu>
    func cekimYenidenDurumu(ad: String) async -> ApiSonuc<DegisimDurumu>
    func todolar() async -> ApiSonuc<TodoListesi>
    func kuyruk() async -> ApiSonuc<KuyrukDurumu>
    func varyantlar(ad: String) async -> ApiSonuc<VaryantListesi>
    func todoEkle(metin: String, is isAdi: String?) async -> ApiSonuc<TodoListesi>
    func todoGuncelle(kimlik: String, metin: String?, bitti: Bool?, sira: Int?) async -> ApiSonuc<TodoListesi>
    func todoSil(kimlik: String) async -> ApiSonuc<TodoListesi>
    func kuyrukSirala(etiketler: [String]) async -> ApiSonuc<KuyrukDurumu>
    func varyantUret(ad: String, kanca: String) async -> ApiSonuc<VaryantListesi>
    func cekimYeniden(ad: String, sira: Int, not: String) async -> ApiSonuc<IsKaydi>
    func ajanModelleriKaydet(genel: String?, asamalar: [String: String?]?) async -> ApiSonuc<AjanModelleri>
    func olayIstegi(yol: OlayYolu, sonra: Int) -> URLRequest
    func medyaURL(ad: String, anahtar: MedyaAnahtari) -> URL
    func paketMedyaURL(kimlik: String, anahtar: MedyaAnahtari) -> URL
    func muzikMedyaURL(kimlik: String) -> URL
    func varyantVideoURL(ad: String, kimlik: String) -> URL
    func taslakVideoURL(ad: String) -> URL?
    func kapakURL(ad: String) -> URL
    func kapakAdayiURL(ad: String, n: Int) -> URL
    func medyaCerezi() -> HTTPCookie?
}

public extension StudyoAPI {
    var seciliKanal: String? {
        get { nil }
        nonmutating set {}
    }
    func kanallar() async -> ApiSonuc<KanalListesi> { .hata(durum: 404, ileti: "yok") }
    func kanalLogosu(yol: String) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: "yok") }

    func youtube() async -> ApiSonuc<YoutubeDurumu> { .hata(durum: 404, ileti: "yok") }
    func youtubeIstemciYaz(json: String) async -> ApiSonuc<YoutubeIstemciYaniti> { .hata(durum: 404, ileti: "yok") }
    func youtubeBagla() async -> ApiSonuc<YoutubeBaglaYaniti> { .hata(durum: 404, ileti: "yok") }
    func youtubeBaglaDurumu() async -> ApiSonuc<YoutubeBaglamaDurumu> { .hata(durum: 404, ileti: "yok") }
    func youtubeBaglaIptal() async -> ApiSonuc<YoutubeBaglamaDurumu> { .hata(durum: 404, ileti: "yok") }
    func youtubeKanalKaldir(kimlik: String, onay: String) async -> ApiSonuc<YoutubeKaldirmaYaniti> { .hata(durum: 404, ileti: "yok") }
    func isYukle(ad: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu { .hata(durum: 404, ileti: "yok", kod: nil) }
    func isYuklemeDurumu(ad: String) async -> ApiSonuc<YuklemeDurumu> { .hata(durum: 404, ileti: "yok") }

    func isMedyasi(ad: String, anahtar: String) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: "yok") }
    func oyunKucukResmi(yol: String) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: "yok") }

    func durdurSonucu(ad: String) async -> DurdurSonucu {
        switch await durdur(ad: ad) {
        case .tamam(let durum, let kayit): return .tamam(durum: durum, kayit: kayit, uyari: nil)
        case .hata(let durum, let ileti): return .hata(durum: durum, ileti: ileti)
        }
    }

    func surdur(ad: String, metinSha: String) async -> ApiSonuc<IsKaydi> {
        .hata(durum: 422, ileti: "Ücretli seslendirme onayı sunulamıyor")
    }

    func isSilmeOnizlemesi(ad: String) async -> ApiSonuc<SilmeOnizlemesi> { .hata(durum: 404, ileti: "yok") }
    func isSil(ad: String, onay: String) async -> ApiSonuc<SilmeYaniti> { .hata(durum: 404, ileti: "yok") }
    func isBasligiDegistir(ad: String, baslik: String) async -> ApiSonuc<BaslikYaniti> { .hata(durum: 404, ileti: "yok") }
    func paketSilmeOnizlemesi(kimlik: String) async -> ApiSonuc<SilmeOnizlemesi> { .hata(durum: 404, ileti: "yok") }
    func paketSil(kimlik: String, onay: String) async -> ApiSonuc<SilmeYaniti> { .hata(durum: 404, ileti: "yok") }
    func isSureleri(ad: String) async -> ApiSonuc<AsamaSureleri> { .hata(durum: 404, ileti: "yok") }
    func taslakOnizlemeDurumu(ad: String) async -> ApiSonuc<TaslakOnizlemeDurumu> { .hata(durum: 404, ileti: "yok") }
    func taslakVideoURL(ad: String) -> URL? { nil }
    func kontrolRaporu(kaynak: MedyaKaynagi) async -> ApiSonuc<KontrolRaporuV3> { .hata(durum: 404, ileti: "yok") }
    func cekimler(ad: String) async -> ApiSonuc<CekimListesi> { .hata(durum: 404, ileti: "yok") }
    func yayinPaketi(ad: String) async -> ApiSonuc<YayinPaketi> { .hata(durum: 404, ileti: "yok") }
    func yayinSecim(ad: String, govde: YayinSecimGovdesi) async -> ApiSonuc<YayinSecimi> { .hata(durum: 404, ileti: "yok") }
    func yayinOner(ad: String) async -> ApiSonuc<Bos> { .hata(durum: 404, ileti: "yok") }
    func kanitDefteri(ad: String) async -> ApiSonuc<KanitDefteri> { .hata(durum: 404, ileti: "yok") }
    func muzikDegisimi(ad: String) async -> ApiSonuc<DegisimDurumu> { .hata(durum: 404, ileti: "yok") }
    func cekimYenidenDurumu(ad: String) async -> ApiSonuc<DegisimDurumu> { .hata(durum: 404, ileti: "yok") }
    func todolar() async -> ApiSonuc<TodoListesi> { .hata(durum: 404, ileti: "yok") }
    func kuyruk() async -> ApiSonuc<KuyrukDurumu> { .hata(durum: 404, ileti: "yok") }
    func varyantlar(ad: String) async -> ApiSonuc<VaryantListesi> { .hata(durum: 404, ileti: "yok") }
    func todoEkle(metin: String, is isAdi: String?) async -> ApiSonuc<TodoListesi> { .hata(durum: 404, ileti: "yok") }
    func todoGuncelle(kimlik: String, metin: String?, bitti: Bool?, sira: Int?) async -> ApiSonuc<TodoListesi> {
        .hata(durum: 404, ileti: "yok")
    }
    func todoSil(kimlik: String) async -> ApiSonuc<TodoListesi> { .hata(durum: 404, ileti: "yok") }
    func kuyrukSirala(etiketler: [String]) async -> ApiSonuc<KuyrukDurumu> { .hata(durum: 404, ileti: "yok") }
    func varyantUret(ad: String, kanca: String) async -> ApiSonuc<VaryantListesi> { .hata(durum: 404, ileti: "yok") }
    func cekimYeniden(ad: String, sira: Int, not: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 404, ileti: "yok") }
    func oncelik() async -> ApiSonuc<OncelikDurumu> { .hata(durum: 404, ileti: "yok") }
    func oncelikAyarla(kip: String) async -> ApiSonuc<OncelikDurumu> { .hata(durum: 404, ileti: "yok") }
    func uretimAyari() async -> ApiSonuc<UretimAyari> { .hata(durum: 404, ileti: "yok") }
    func uretimAyarla(_ degisiklik: UretimAyariDegisikligi) async -> ApiSonuc<UretimAyari> { .hata(durum: 404, ileti: "yok") }
    func uretimAyarla(ayniKonuEnCok: Int) async -> ApiSonuc<UretimAyari> { await uretimAyarla(.ayniKonuEnCok(ayniKonuEnCok)) }
    func uretimAyarla(paralel: Bool) async -> ApiSonuc<UretimAyari> { await uretimAyarla(.paralel(paralel)) }

    func konuSec(kimlik: String, aday: String) async -> ApiSonuc<IsKaydi> {
        await kesifKonuSec(kimlik: kimlik, aday: aday)
    }
    func kesifKonuSec(kimlik: String, aday: String) async -> ApiSonuc<IsKaydi> {
        await kesifKonuSec(kimlik: kimlik, aday: aday, ek: nil)
    }
    func konuKarsilastir(grup: String) async -> ApiSonuc<KarsilastirmaYaniti> { .hata(durum: 404, ileti: "yok") }
    func bakim() async -> ApiSonuc<BakimOzeti> { .hata(durum: 404, ileti: "yok") }
    func bakimTemizle(anahtarlar: [String], isler: [String]?) async -> ApiSonuc<BakimTemizlemeYaniti> {
        .hata(durum: 404, ileti: "yok")
    }
    func stiller() async -> ApiSonuc<StilListesi> { .hata(durum: 404, ileti: "yok") }
    func marka() async -> ApiSonuc<MarkaSeti> { .hata(durum: 404, ileti: "yok") }
    func markaKaydet(_ g: MarkaGovdesi) async -> ApiSonuc<MarkaSeti> { .hata(durum: 404, ileti: "yok") }
    func isStiliSec(ad: String, stil: String?) async -> ApiSonuc<IsKaydi> {
        guard let stil else { return .hata(durum: 404, ileti: "yok") }
        return await isStiliSec(ad: ad, stil: stil)
    }
    func isStiliSec(ad: String, stil: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 404, ileti: "yok") }
    func isStiliSec(ad: String, stil: String?, sfx: IsSfxSecimi?) async -> ApiSonuc<IsKaydi> {
        guard sfx == nil else { return .hata(durum: 404, ileti: "yok") }
        return await isStiliSec(ad: ad, stil: stil)
    }
    func isMuzigiSec(ad: String, muzik: String?, db: Double?, ofset: Double?) async -> ApiSonuc<IsKaydi> {
        .hata(durum: 404, ileti: "yok")
    }
    func isMuzigiSec(ad: String, muzik: MuzikParcasi, db: Double?, ofset: Double?) async -> ApiSonuc<IsKaydi> {
        guard muzik.isteSecilebilir else { return .hata(durum: 422, ileti: MuzikParcasi.isteSecilemezIletisi) }
        return await isMuzigiSec(ad: ad, muzik: muzik.kimlik, db: db, ofset: ofset)
    }
    func muzikAl(_ g: MuzikAlGovdesi) async -> ApiSonuc<MuzikKitapligi> { .hata(durum: 404, ileti: "yok") }
    func muzikSil(kimlik: String) async -> ApiSonuc<MuzikKitapligi> { .hata(durum: 404, ileti: "yok") }
    func muzikMedyaURL(kimlik: String) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func varyantVideoURL(ad: String, kimlik: String) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func kapakURL(ad: String) -> URL { medyaURL(ad: ad, anahtar: .kapak) }
    func kapakAdayi(ad: String, n: Int) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: "yok") }
    func kapakAdayiURL(ad: String, n: Int) -> URL { URL(string: "http://127.0.0.1:1/")! }

    /// İş ve paket medyası için tek giriş: görsel baytları ve video adresi buradan, kaynağa göre doğru uca gider.
    func medya(kaynak: MedyaKaynagi, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> {
        switch kaynak {
        case .isKaydi(let ad): return await medya(ad: ad, anahtar: anahtar)
        case .paket(let kimlik): return await paketMedya(kimlik: kimlik, anahtar: anahtar)
        }
    }

    func medyaURL(kaynak: MedyaKaynagi, anahtar: MedyaAnahtari) -> URL {
        switch kaynak {
        case .isKaydi(let ad): return medyaURL(ad: ad, anahtar: anahtar)
        case .paket(let kimlik): return paketMedyaURL(kimlik: kimlik, anahtar: anahtar)
        }
    }
}

/// Yönlendirmeleri izlemez: `Cookie` başlığını elle eklediğimiz için başka bir adrese sızabilirdi.
final class YonlendirmeEngeli: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

public final class Istemci: StudyoAPI, @unchecked Sendable {
    public static let ULASILAMIYOR = "sunucuya ulaşılamıyor"
    public static let OTURUM_YOK = "oturum yok: uygulamayı kapatıp yeniden aç"
    public static let COZULEMEDI = "sunucu yanıtı çözülemedi"
    public static let GECERSIZ_AD = "geçersiz ad"
    public static let SILME_ONAYI_TUTMUYOR = "Onay metni kimlikle aynı değil"
    public static let BASLIK_BOS = "Başlık boş olamaz"
    public static let BASLIK_TEK_SATIR = "Başlık tek satır olmalı ve denetim karakteri içermemeli"
    static let BASLIK_UZUN = "Başlık en çok 120 karakter olabilir"
    static let TODO_SINIRI = "En çok 500 yapılacak tutulabilir"
    static let VARYANT_SINIRI = "En çok 3 varyant üretilebilir"
    public static let VARYANT_DISK_DOLU = "Diskte 2 GB'tan az boş alan var; varyant üretilmedi ve ücret doğmadı. Yer açıp yeniden dene."
    static let HAM_KAYNAK_YOK = "Ham kaynak videolar silindi; bu çekim yeniden üretilemez"
    private static let DEGISIM_KULLANIMDA = "Bu işte başka bir değişiklik sürüyor"

    static let cerezAdi = "arayuz_oturum"
    static let istekSuresi: TimeInterval = 10
    static let olaySuresi: TimeInterval = 45

    private let taban: URL
    private let oturum: URLSession
    private let guvenli: URLSessionConfiguration
    private let kilit = NSLock()
    private var cerez: String?

    private var kanal: String?
    private var kanalNesli = 0
    private var kanalHataAlicisi: (@MainActor @Sendable (KanalIstegiHatasi) -> Void)?

    public var seciliKanal: String? {
        get { kilit.withLock { kanal } }
        set {
            let yeni = newValue.flatMap { Self.adGecerli($0) ? $0 : nil }
            kilit.withLock {
                guard kanal != yeni else { return }
                kanal = yeni
                kanalNesli += 1
            }
        }
    }

    var secimNesli: Int { kilit.withLock { kanalNesli } }

    func kanalNesliniYenile() {
        kilit.withLock { kanalNesli += 1 }
    }

    func kanalHataAlicisiniAyarla(_ alici: @escaping @MainActor @Sendable (KanalIstegiHatasi) -> Void) {
        kilit.withLock { kanalHataAlicisi = alici }
    }

    @MainActor
    func kanalHatasiniBildir(durum: Int, veri: Data, istek: URLRequest, nesil: Int) {
        guard istek.value(forHTTPHeaderField: "X-Kanal") != nil, !Task.isCancelled,
              durum == 404 || durum == 409 else { return }
        let kod = try? StudyoJSON.coz(HataKodu.self, veri).kod
        let hata: KanalIstegiHatasi
        switch (durum, kod) {
        case (404, "kanal_yok"): hata = .kanalYok
        case (409, "uretim_turu"): hata = .uretimTuru
        default: return
        }
        let alici = kilit.withLock { kanalNesli == nesil ? kanalHataAlicisi : nil }
        alici?(hata)
    }

    /// Görsel için bayt üst sınırı (testte küçültülebilir).
    let medyaSiniri: Int

    public convenience init(taban: URL, yapilandirma: URLSessionConfiguration = .ephemeral) {
        self.init(taban: taban, yapilandirma: yapilandirma, medyaSiniri: GORSEL_EN_COK)
    }

    init(taban: URL, yapilandirma: URLSessionConfiguration, medyaSiniri: Int) {
        self.medyaSiniri = medyaSiniri
        self.taban = taban
        self.guvenli = Self.guvenliYapilandirma(yapilandirma)
        self.oturum = URLSession(configuration: guvenli, delegate: YonlendirmeEngeli(), delegateQueue: nil)
    }

    deinit { oturum.finishTasksAndInvalidate() }

    /// Bu istemcinin gerçekte kullandığı (sertleştirilmiş) oturum yapılandırması; testler için.
    var kullanilanYapilandirma: URLSessionConfiguration { oturum.configuration }

    /// Uzun ömürlü bir olay akışı için yeni oturum: aynı sertleştirilmiş yapılandırma ve yönlendirme engeli.
    /// Çağıran, akış bitince `invalidateAndCancel()` ile kapatır.
    func olayOturumuYap() -> URLSession {
        URLSession(configuration: guvenli.copy() as! URLSessionConfiguration, delegate: YonlendirmeEngeli(), delegateQueue: nil)
    }

    /// Verilen yapılandırmanın kopyası: çerez deposu ve önbellek kapalı.
    static func guvenliYapilandirma(_ y: URLSessionConfiguration) -> URLSessionConfiguration {
        let k = y.copy() as! URLSessionConfiguration
        k.httpCookieAcceptPolicy = .never
        k.httpShouldSetCookies = false
        k.httpCookieStorage = nil
        k.urlCache = nil
        k.requestCachePolicy = .reloadIgnoringLocalCacheData
        k.connectionProxyDictionary = [:]
        return k
    }

    // MARK: - Çerez

    private var cerezDegeri: String? {
        kilit.lock(); defer { kilit.unlock() }
        return cerez
    }

    private func cerezKaydet(_ deger: String) {
        kilit.lock(); defer { kilit.unlock() }
        cerez = deger
    }

    public func medyaCerezi() -> HTTPCookie? {
        guard let d = cerezDegeri else { return nil }
        return HTTPCookie(properties: [.name: Self.cerezAdi, .value: d, .domain: "127.0.0.1", .path: "/"])
    }

    /// `Set-Cookie` başlıklarından `arayuz_oturum` değerini ayıklar.
    private static func cerezOku(_ y: HTTPURLResponse) -> String? {
        guard let baslik = y.value(forHTTPHeaderField: "Set-Cookie") else { return nil }
        for parca in baslik.split(separator: ",") {
            let ilk = parca.split(separator: ";", maxSplits: 1).first ?? ""
            guard let esit = ilk.firstIndex(of: "=") else { continue }
            let ad = ilk[..<esit].trimmingCharacters(in: .whitespaces)
            let deger = ilk[ilk.index(after: esit)...].trimmingCharacters(in: .whitespaces)
            if ad == cerezAdi, !deger.isEmpty { return deger }
        }
        return nil
    }

    // MARK: - Adres ve istek kurma

    /// Geçersiz ad için sabit, sunucunun desenine uymayan (alt çizgi) ve bu yüzden 404 alan parça: `..` gibi parçalar adrese girmez.
    static let gecersizParca = "_gecersiz"

    private static func yolParcasi(_ s: String) -> String { adGecerli(s) ? s : gecersizParca }

    private static func muzikKimligiGecerli(_ kimlik: String) -> Bool {
        kimlik.range(of: #"^m-[a-z0-9]{10}\z"#, options: .regularExpression) != nil
    }

    static func todoKimligiGecerli(_ kimlik: String) -> Bool {
        kimlik.range(of: #"^t-[a-z0-9]{10}\z"#, options: .regularExpression) != nil
    }

    /// Sunucudaki desen: `^[a-z0-9][a-z0-9-]{0,63}$` (yalnız ASCII).
    static func adGecerli(_ ad: String) -> Bool {
        let b = Array(ad.utf8)
        guard (1...64).contains(b.count) else { return false }
        func harf(_ c: UInt8) -> Bool { (97...122).contains(c) || (48...57).contains(c) }
        return harf(b[0]) && b.dropFirst().allSatisfy { harf($0) || $0 == 45 }
    }

    private func adres(_ yol: String, sorgu: String? = nil) -> URL {
        var b = URLComponents(url: taban, resolvingAgainstBaseURL: false) ?? URLComponents()
        b.percentEncodedPath = yol
        b.percentEncodedQuery = sorgu
        return b.url ?? taban
    }

    private struct HazirIstek {
        var istek: URLRequest
        let kanalNesli: Int?
    }

    private func istek(_ metot: String, _ url: URL, govde: Data? = nil, sure: TimeInterval = Istemci.istekSuresi,
                       cerezle: Bool = true, bosPostGovdesi: Bool = true) -> HazirIstek {
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: sure)
        r.httpMethod = metot
        let bagimsiz = kanaldanBagimsizMi(yol: url.path)
        let secim = kilit.withLock { bagimsiz ? nil : kanal.map { (kimlik: $0, nesil: kanalNesli) } }
        if let secim { r.setValue(secim.kimlik, forHTTPHeaderField: "X-Kanal") }
        r.httpShouldHandleCookies = false
        if metot == "POST" {
            r.setValue("1", forHTTPHeaderField: "X-Arayuz")
            if govde != nil || bosPostGovdesi {
                r.setValue("application/json", forHTTPHeaderField: "Content-Type")
                r.httpBody = govde ?? Data("{}".utf8)
            }
        }
        if cerezle, let d = cerezDegeri { r.setValue("\(Self.cerezAdi)=\(d)", forHTTPHeaderField: "Cookie") }
        return HazirIstek(istek: r, kanalNesli: bagimsiz ? nil : (AnimasyonKanalBaglami.kanalNesli ?? secim?.nesil))
    }

    // MARK: - Aktarım

    private struct Ham { var durum: Int; var yanit: HTTPURLResponse; var veri: Data }
    private struct HataKodu: Decodable { var kod: String }
    private typealias CakismaIletisi = (durum: Int, kod: String, ileti: String)
    private static let SIR_ARACI_YOK = "Sır aracısı yok; Shorts Stüdyo uygulamasından aç."
    private static let silmeCakismalari: [CakismaIletisi] = [
        (400, "onay_tutmadi", SILME_ONAYI_TUTMUYOR),
        (409, "calisiyor", "Bu iş şu an çalışıyor; bitince ya da durdurulunca silinebilir."),
        (409, "sirada", "Bu iş kuyrukta bekliyor; önce kuyruktan çıkar."),
        (409, "sira_mesgul", "Başka bir iş sürüyor; bitince yeniden dene."),
        (409, "is_paketi", "Bu video uygulamadaki bir işe ait; işi Videolar listesinden sil."),
    ]

    private func gonder(_ r: HazirIstek) async -> Ham? {
        if let nesil = r.kanalNesli, nesil != secimNesli { return nil }
        do {
            let (veri, y) = try await oturum.data(for: r.istek)
            guard let h = y as? HTTPURLResponse else { return nil }
            if let nesil = r.kanalNesli {
                guard nesil == secimNesli else { return nil }
                if h.statusCode == 404 || h.statusCode == 409 {
                    await kanalHatasiniBildir(durum: h.statusCode, veri: veri, istek: r.istek, nesil: nesil)
                }
            }
            return Ham(durum: h.statusCode, yanit: h, veri: veri)
        } catch {
            return nil
        }
    }

    private func hataIletisi(_ h: Ham, cakismalar: [CakismaIletisi] = []) -> String {
        let kod = try? StudyoJSON.coz(HataKodu.self, h.veri).kod
        if h.durum == 503, kod == "sir_araci_yok" { return Self.SIR_ARACI_YOK }
        if let kod,
           let cakisma = cakismalar.first(where: { $0.durum == h.durum && $0.kod == kod }) {
            return cakisma.ileti
        }
        if h.yanit.url?.path.hasPrefix("/api/bolum/") == true,
           let kod,
           let ileti = Self.paHataIletileri[kod] {
            if kod == "olgu_dogrulanmadi" {
                return Self.olguHataIletisi(ileti, veri: h.veri)
            }
            return ileti
        }
        if let g = try? StudyoJSON.coz(HataGovdesi.self, h.veri), !g.hata.isEmpty {
            if h.durum == 403, g.hata == "oturum gerekli" { return Self.OTURUM_YOK }
            if h.durum == 409, let yol = h.yanit.url?.path, yol.hasPrefix("/api/kesif/"), yol.hasSuffix("/konu"),
               kod == "sinir" {
                return g.hata.prefix(1).uppercased() + String(g.hata.dropFirst())
            }
            return g.hata
        }
        return "sunucu hatası (\(h.durum))"
    }

    private func ham(_ r: HazirIstek, cakismalar: [CakismaIletisi] = []) async -> ApiSonuc<Ham> {
        guard let h = await gonder(r) else { return .hata(durum: 0, ileti: Self.ULASILAMIYOR) }
        return ham(h, cakismalar: cakismalar)
    }

    private func ham(_ h: Ham, cakismalar: [CakismaIletisi]) -> ApiSonuc<Ham> {
        guard (200..<300).contains(h.durum) else {
            return .hata(durum: h.durum, ileti: hataIletisi(h, cakismalar: cakismalar))
        }
        return .tamam(durum: h.durum, veri: h)
    }

    private func coz<T: Decodable & Sendable>(_ tur: T.Type, _ r: HazirIstek, cakismalar: [CakismaIletisi] = []) async -> ApiSonuc<T> {
        coz(tur, await ham(r, cakismalar: cakismalar))
    }

    private func coz<T: Decodable & Sendable>(_ tur: T.Type, _ sonuc: ApiSonuc<Ham>) -> ApiSonuc<T> {
        switch sonuc {
        case .hata(let d, let m): return .hata(durum: d, ileti: m)
        case .tamam(let d, let h):
            guard let v = try? StudyoJSON.coz(tur, h.veri) else { return .hata(durum: d, ileti: Self.COZULEMEDI) }
            return .tamam(durum: d, veri: v)
        }
    }

    private func get<T: Decodable & Sendable>(_ tur: T.Type, _ yol: String,
                                              cakismalar: [CakismaIletisi] = []) async -> ApiSonuc<T> {
        await coz(tur, istek("GET", adres(yol)), cakismalar: cakismalar)
    }

    private func post<T: Decodable & Sendable, G: Encodable>(_ tur: T.Type, _ yol: String, _ govde: G?,
                                                           cakismalar: [CakismaIletisi] = []) async -> ApiSonuc<T> {
        let veri: Data?
        if let govde { guard let v = try? StudyoJSON.kodla(govde) else { return .hata(durum: 0, ileti: Self.COZULEMEDI) }; veri = v } else { veri = nil }
        return await coz(tur, istek("POST", adres(yol), govde: veri), cakismalar: cakismalar)
    }

    private func adli<T: Sendable>(_ ad: String, _ f: () async -> ApiSonuc<T>) async -> ApiSonuc<T> {
        guard Self.adGecerli(ad) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await f()
    }

    private struct BelirtecGovdesi: Encodable { var belirtec: String }
    private struct SilmeGovdesi: Encodable { var onay: String }
    private struct BaslikGovdesi: Encodable { var baslik: String }
    private struct OyunAdiGovdesi: Encodable { var oyunAdi: String; enum CodingKeys: String, CodingKey { case oyunAdi = "oyun_adi" } }
    private struct AdGovdesi: Encodable { var ad: String }
    private struct AnahtarGovdesi: Encodable { var anahtar: String }
    private struct AdayGovdesi: Encodable { var aday: String; var ek: Bool? }
    private struct NotGovdesi: Encodable { var not: String }
    private struct TodoEkleGovdesi: Encodable {
        var metin: String
        var isAdi: String?
        enum CodingKeys: String, CodingKey { case metin, isAdi = "is" }
    }
    private struct TodoGuncelleGovdesi: Encodable {
        var metin: String?
        var bitti: Bool?
        var sira: Int?
    }
    private struct OnayGovdesi: Encodable {
        var metin: String
        var taslakSha: String
        var uyarilariKabul: Bool?
        enum CodingKeys: String, CodingKey { case metin, taslakSha = "taslak_sha", uyarilariKabul = "uyarilari_kabul" }
    }
    private struct ModelGovdesi: Encodable { var genel: String?; var asamalar: [String: String?]? }
    private struct OncelikGovdesi: Encodable { let kip: String }
    private struct IsStiliGovdesi: Encodable {
        var stil: String?
        var sfx: IsSfxSecimi?

        enum CodingKeys: String, CodingKey { case stil, sfx }

        func encode(to encoder: Encoder) throws {
            var kutu = encoder.container(keyedBy: CodingKeys.self)
            try kutu.encode(stil, forKey: .stil)
            try kutu.encodeIfPresent(sfx, forKey: .sfx)
        }
    }
    private struct BakimTemizlemeGovdesi: Encodable {
        var anahtarlar: [String]
        var isler: [String]?
    }
    private struct IsMuzigiGovdesi: Encodable {
        var muzik: String?
        var db: Double?
        var ofset: Double?

        enum CodingKeys: String, CodingKey { case muzik, db, ofset }

        func encode(to encoder: Encoder) throws {
            var kutu = encoder.container(keyedBy: CodingKeys.self)
            try kutu.encode(muzik, forKey: .muzik)
            try kutu.encodeIfPresent(db, forKey: .db)
            try kutu.encodeIfPresent(ofset, forKey: .ofset)
        }
    }

    // MARK: - StudyoAPI

    public func oturumAc(belirtec: String) async -> ApiSonuc<Bos> {
        let r = istek("POST", adres("/api/oturum"), govde: try? StudyoJSON.kodla(BelirtecGovdesi(belirtec: belirtec)), cerezle: false)
        switch await ham(r) {
        case .hata(let d, let m): return .hata(durum: d, ileti: m)
        case .tamam(let d, let h):
            guard let v = try? StudyoJSON.coz(Bos.self, h.veri), let c = Self.cerezOku(h.yanit) else {
                return .hata(durum: d, ileti: Self.COZULEMEDI)
            }
            cerezKaydet(c)
            return .tamam(durum: d, veri: v)
        }
    }

    public func durum() async -> ApiSonuc<DurumYaniti> { await get(DurumYaniti.self, "/api/durum") }
    public func turler() async -> ApiSonuc<[TurBilgisi]> { await get([TurBilgisi].self, "/api/turler") }

    public func kesifBaslat(oyunAdi: String) async -> ApiSonuc<Kesif> {
        await post(Kesif.self, "/api/kesif", OyunAdiGovdesi(oyunAdi: oyunAdi))
    }
    public func kesifOku(kimlik: String) async -> ApiSonuc<Kesif> {
        await adli(kimlik) { await get(Kesif.self, "/api/kesif/\(kimlik)") }
    }
    public func oyunSec(kimlik: String, ad: String) async -> ApiSonuc<Kesif> {
        await adli(kimlik) { await post(Kesif.self, "/api/kesif/\(kimlik)/oyun", AdGovdesi(ad: ad)) }
    }
    public func turSec(kimlik: String, anahtar: String) async -> ApiSonuc<Kesif> {
        await adli(kimlik) { await post(Kesif.self, "/api/kesif/\(kimlik)/tur", AnahtarGovdesi(anahtar: anahtar)) }
    }
    public func kesifKonuSec(kimlik: String, aday: String, ek: Bool?) async -> ApiSonuc<IsKaydi> {
        await adli(kimlik) {
            await post(IsKaydi.self, "/api/kesif/\(kimlik)/konu", AdayGovdesi(aday: aday, ek: ek == true ? true : nil))
        }
    }
    public func konuKarsilastir(grup: String) async -> ApiSonuc<KarsilastirmaYaniti> {
        await adli(grup) { await get(KarsilastirmaYaniti.self, "/api/konu/\(grup)/karsilastir") }
    }
    public func kesifIptal(kimlik: String) async -> ApiSonuc<IptalYaniti> {
        await adli(kimlik) { await post(IptalYaniti.self, "/api/kesif/\(kimlik)/iptal", Optional<Bos2>.none) }
    }
    public func isOku(ad: String) async -> ApiSonuc<IsYaniti> {
        await adli(ad) { await get(IsYaniti.self, "/api/is/\(ad)") }
    }
    public func isSilmeOnizlemesi(ad: String) async -> ApiSonuc<SilmeOnizlemesi> {
        await adli(ad) { await get(SilmeOnizlemesi.self, "/api/is/\(ad)/silme-onizleme", cakismalar: Self.silmeCakismalari) }
    }
    public func isSil(ad: String, onay: String) async -> ApiSonuc<SilmeYaniti> {
        await adli(ad) {
            guard tamEsit(onay, ad) else { return .hata(durum: 400, ileti: Self.SILME_ONAYI_TUTMUYOR) }
            return await post(SilmeYaniti.self, "/api/is/\(ad)/sil", SilmeGovdesi(onay: onay), cakismalar: Self.silmeCakismalari)
        }
    }
    public func isBasligiDegistir(ad: String, baslik: String) async -> ApiSonuc<BaslikYaniti> {
        await adli(ad) {
            let kirpilmis = baslik.trimmingCharacters(in: .whitespacesAndNewlines)
            if let hata = Self.baslikHatasi(kirpilmis) { return .hata(durum: 400, ileti: hata) }
            return await post(BaslikYaniti.self, "/api/is/\(ad)/ad", BaslikGovdesi(baslik: kirpilmis))
        }
    }

    static func baslikHatasi(_ kirpilmis: String) -> String? {
        if kirpilmis.isEmpty { return BASLIK_BOS }
        if kirpilmis.rangeOfCharacter(from: .newlines) != nil
            || kirpilmis.unicodeScalars.contains(where: { $0.properties.generalCategory == .control }) {
            return BASLIK_TEK_SATIR
        }
        if kirpilmis.count > 120 { return BASLIK_UZUN }
        return nil
    }
    public func metinDuzelt(ad: String, not: String) async -> ApiSonuc<IsKaydi> {
        await adli(ad) { await post(IsKaydi.self, "/api/is/\(ad)/metin-duzelt", NotGovdesi(not: not)) }
    }
    public func metinOnayla(ad: String, metin: String, taslakSha: String, uyarilariKabul: Bool) async -> ApiSonuc<IsKaydi> {
        await adli(ad) {
            await post(IsKaydi.self, "/api/is/\(ad)/metin-onayla",
                       OnayGovdesi(metin: metin, taslakSha: taslakSha, uyarilariKabul: uyarilariKabul ? true : nil))
        }
    }
    public func durdur(ad: String) async -> ApiSonuc<IsKaydi> {
        switch await durdurSonucu(ad: ad) {
        case .tamam(let durum, let kayit, _): return .tamam(durum: durum, veri: kayit)
        case .varyantCalisiyor(let ileti): return .hata(durum: 409, ileti: ileti)
        case .hata(let durum, let ileti): return .hata(durum: durum, ileti: ileti)
        }
    }

    public func durdurSonucu(ad: String) async -> DurdurSonucu {
        struct EkAlanlar: Decodable { let uyari: String? }
        guard Self.adGecerli(ad) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        let istek = self.istek("POST", adres("/api/is/\(ad)/durdur"))
        guard let yanit = await gonder(istek) else { return .hata(durum: 0, ileti: Self.ULASILAMIYOR) }
        if yanit.durum == 409, (try? StudyoJSON.coz(HataKodu.self, yanit.veri).kod) == "varyant_calisiyor" {
            return .varyantCalisiyor(hataIletisi(yanit))
        }
        guard (200..<300).contains(yanit.durum) else {
            return .hata(durum: yanit.durum, ileti: hataIletisi(yanit))
        }
        guard let kayit = try? StudyoJSON.coz(IsKaydi.self, yanit.veri) else {
            return .hata(durum: yanit.durum, ileti: Self.COZULEMEDI)
        }
        let uyari = try? StudyoJSON.coz(EkAlanlar.self, yanit.veri).uyari
        return .tamam(durum: yanit.durum, kayit: kayit, uyari: uyari)
    }
    public func surdur(ad: String) async -> ApiSonuc<IsKaydi> {
        await adli(ad) {
            // Boş bayt dizisi istek kurucusunun varsayılan `{}` gövdesini eklemesini önler.
            await coz(IsKaydi.self, istek("POST", adres("/api/is/\(ad)/surdur"), govde: Data()))
        }
    }

    public func surdur(ad: String, metinSha: String) async -> ApiSonuc<IsKaydi> {
        struct Govde: Encodable {
            let metin_sha256: String
            let ucretli_onay = true
        }
        return await adli(ad) {
            await post(IsKaydi.self, "/api/is/\(ad)/surdur", Govde(metin_sha256: metinSha))
        }
    }

    public static let MEDYA_COK_BUYUK = "medya çok büyük"

    /// İş ve paket medyasının TEK okuma yolu. Akışla okur: `Content-Length` biliniyorsa ve sınırı aşıyorsa yanıt başlıkları gelir gelmez
    /// reddedilir ve gövde okunmadan bırakılır (ağda zaten gönderilmiş baytlar olabilir); bilinmiyorsa okunan bayt sınırı aşınca akış kesilir.
    /// Hata yanıtlarının gövdesi küçük bir üst sınırla okunur (sunucunun `hata` iletisi için). Yönlendirme izlenmez (oturum delegesi).
    private func medyaOku(_ url: URL) async -> ApiSonuc<Data> {
        let r = istek("GET", url)
        if let nesil = r.kanalNesli, nesil != secimNesli { return .hata(durum: 0, ileti: Self.ULASILAMIYOR) }
        do {
            let (akis, y) = try await oturum.bytes(for: r.istek)
            guard let h = y as? HTTPURLResponse else { return .hata(durum: 0, ileti: Self.ULASILAMIYOR) }
            let tamam = (200..<300).contains(h.statusCode)
            let sinir = tamam ? medyaSiniri : 64 * 1024
            if tamam, h.expectedContentLength > Int64(medyaSiniri) { return .hata(durum: h.statusCode, ileti: Self.MEDYA_COK_BUYUK) }
            var veri = Data()
            for try await b in akis {
                veri.append(b)
                if veri.count > sinir {
                    if tamam { return .hata(durum: h.statusCode, ileti: Self.MEDYA_COK_BUYUK) }
                    break
                }
            }
            if let nesil = r.kanalNesli {
                guard nesil == secimNesli else { throw CancellationError() }
                if h.statusCode == 404 || h.statusCode == 409 {
                    await kanalHatasiniBildir(durum: h.statusCode, veri: veri, istek: r.istek, nesil: nesil)
                }
            }
            if !tamam {
                return .hata(durum: h.statusCode, ileti: hataIletisi(Ham(durum: h.statusCode, yanit: h, veri: veri)))
            }
            return .tamam(durum: h.statusCode, veri: veri)
        } catch {
            return .hata(durum: 0, ileti: Self.ULASILAMIYOR)
        }
    }

    func kanalMedyaOkuyucu() -> KanalMedyaOkuyucu? {
        kilit.withLock { kanal.map { KanalMedyaOkuyucu(istemci: self, nesil: kanalNesli, kimlik: $0) } }
    }

    func medyaParcasi(url: URL, kanal: KanalMedyaOkuyucu, baslangic: Int64, son: Int64) async throws -> KanalMedyaOkuyucu.Parca {
        try Task.checkCancellation()
        guard kanal.nesil == secimNesli else { throw CancellationError() }
        guard let bilesenler = URLComponents(url: url, resolvingAgainstBaseURL: false), bilesenler.query == nil,
              url == adres(bilesenler.percentEncodedPath), !kanaldanBagimsizMi(yol: url.path),
              baslangic >= 0, son >= baslangic, son - baslangic < 1024 * 1024
        else { throw URLError(.badURL) }
        let hazir = istek("GET", url)
        guard hazir.kanalNesli == kanal.nesil, kanal.nesil == secimNesli else { throw CancellationError() }
        var r = hazir.istek
        r.setValue("bytes=\(baslangic)-\(son)", forHTTPHeaderField: "Range")
        let (akis, yanit) = try await oturum.bytes(for: r)
        guard let h = yanit as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        if h.statusCode == 404 || h.statusCode == 409 {
            var veri = Data()
            for try await bayt in akis {
                veri.append(bayt)
                if veri.count >= 64 * 1024 { break }
            }
            await kanalHatasiniBildir(durum: h.statusCode, veri: veri, istek: r, nesil: kanal.nesil)
        }
        guard h.statusCode == 206, let aralik = h.value(forHTTPHeaderField: "Content-Range"),
              aralik.hasPrefix("bytes "), let mimeTuru = h.mimeType else { throw URLError(.badServerResponse) }
        let p = aralik.dropFirst("bytes ".count).split(omittingEmptySubsequences: false, whereSeparator: { $0 == "-" || $0 == "/" })
        guard p.count == 3, Int64(p[0]) == baslangic, let bitis = Int64(p[1]), let uzunluk = Int64(p[2]), uzunluk > 0,
              bitis >= baslangic, bitis == min(son, uzunluk - 1) else { throw URLError(.badServerResponse) }
        let gereken = Int(bitis - baslangic + 1)
        var veri = Data()
        veri.reserveCapacity(gereken)
        for try await bayt in akis {
            guard veri.count < gereken else { throw URLError(.badServerResponse) }
            veri.append(bayt)
        }
        try Task.checkCancellation()
        guard kanal.nesil == secimNesli else { throw CancellationError() }
        guard veri.count == gereken else { throw URLError(.badServerResponse) }
        return .init(veri: veri, uzunluk: uzunluk, mimeTuru: mimeTuru)
    }

    public func isMedyasi(ad: String, anahtar: String) async -> ApiSonuc<Data> {
        guard medyaAnahtariGecerli(anahtar) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await adli(ad) { await medyaOku(adres("/api/is/\(Self.yolParcasi(ad))/medya/\(anahtar)")) }
    }

    public func medya(ad: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> {
        await adli(ad) { await medyaOku(medyaURL(ad: ad, anahtar: anahtar)) }
    }

    public func oyunKucukResmi(yol: String) async -> ApiSonuc<Data> {
        guard Self.yerelMedyaYoluGecerli(yol, onek: oyunKucukResmiOneki) else {
            return .hata(durum: 400, ileti: Self.GECERSIZ_AD)
        }
        return await medyaOku(adres(yol))
    }

    public func kanalLogosu(yol: String) async -> ApiSonuc<Data> {
        guard Self.yerelMedyaYoluGecerli(yol, onek: "/api/kanal/"),
              let cozulmus = yol.removingPercentEncoding,
              !cozulmus.contains(".."), !cozulmus.contains("?"), !cozulmus.contains("#")
        else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await medyaOku(adres(yol))
    }

    private static func yerelMedyaYoluGecerli(_ yol: String, onek: String) -> Bool {
        guard yol.hasPrefix(onek),
              let url = URL(string: yol, encodingInvalidCharacters: false),
              let bilesenler = URLComponents(url: url, resolvingAgainstBaseURL: false),
              bilesenler.percentEncodedPath == yol else { return false }
        return yol.split(separator: "/").allSatisfy { parca in
            guard let cozulmus = String(parca).removingPercentEncoding else { return false }
            // Kodlanmış eğik çizgiden sonra da "." ve ".." parçalarını reddet.
            return cozulmus != "." && cozulmus != ".." && !cozulmus.split(whereSeparator: { $0 == "/" || $0 == "\\" })
                .contains(where: { $0 == "." || $0 == ".." })
        }
    }

    public func kapakAdayi(ad: String, n: Int) async -> ApiSonuc<Data> {
        guard (1...6).contains(n) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await adli(ad) {
            let sonuc = await medyaOku(kapakAdayiURL(ad: ad, n: n))
            if case .tamam(let durum, let veri) = sonuc, !gorselVerisiGecerli(veri) {
                return .hata(durum: durum, ileti: GORSEL_YUKLENEMEDI)
            }
            return sonuc
        }
    }

    // MARK: Önceki videolar

    public func paketler() async -> ApiSonuc<PaketListesi> { await get(PaketListesi.self, "/api/paketler") }

    public func paketOku(kimlik: String) async -> ApiSonuc<PaketAyrintisi> {
        await paketli(kimlik) { await get(PaketAyrintisi.self, "/api/paket/\(kimlik)") }
    }

    public func paketMedya(kimlik: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> {
        await paketli(kimlik) { await medyaOku(paketMedyaURL(kimlik: kimlik, anahtar: anahtar)) }
    }

    public func paketSilmeOnizlemesi(kimlik: String) async -> ApiSonuc<SilmeOnizlemesi> {
        await paketli(kimlik) {
            await get(SilmeOnizlemesi.self, "/api/paket/\(kimlik)/silme-onizleme", cakismalar: Self.silmeCakismalari)
        }
    }

    public func paketSil(kimlik: String, onay: String) async -> ApiSonuc<SilmeYaniti> {
        await paketli(kimlik) {
            guard tamEsit(onay, kimlik) else { return .hata(durum: 400, ileti: Self.SILME_ONAYI_TUTMUYOR) }
            return await post(SilmeYaniti.self, "/api/paket/\(kimlik)/sil", SilmeGovdesi(onay: onay), cakismalar: Self.silmeCakismalari)
        }
    }

    /// Paket kimliği iş adından uzundur (`<tarih>-<ad>`, ≤ 75 bayt): kendi doğrulaması (`paketKimligiGecerli`).
    private func paketli<T: Sendable>(_ kimlik: String, _ f: () async -> ApiSonuc<T>) async -> ApiSonuc<T> {
        guard paketKimligiGecerli(kimlik) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await f()
    }

    public func ajanModelleri() async -> ApiSonuc<AjanModelleri> { await get(AjanModelleri.self, "/api/ajan/modeller") }
    public func kanallar() async -> ApiSonuc<KanalListesi> { await get(KanalListesi.self, "/api/kanallar") }
    public func yetenekler() async -> ApiSonuc<Yetenekler> { await get(Yetenekler.self, "/api/yetenekler") }
    public func youtube() async -> ApiSonuc<YoutubeDurumu> {
        await get(YoutubeDurumu.self, "/api/youtube")
    }

    public func youtubeIstemciYaz(json: String) async -> ApiSonuc<YoutubeIstemciYaniti> {
        struct Govde: Encodable { let istemci_json: String }
        switch await post(YoutubeIstemciYaniti.self, "/api/youtube/istemci", Govde(istemci_json: json)) {
        case .tamam(let durum, let yanit): return .tamam(durum: durum, veri: yanit)
        case .hata(503, let ileti) where ileti == Self.SIR_ARACI_YOK:
            return .hata(durum: 503, ileti: Self.SIR_ARACI_YOK)
        case .hata(let durum, _):
            // Bu uçta sunucu/çözümleme iletisi dosya içeriğini yansıtabilir.
            let ileti = durum == 400 ? "Geçerli bir Google Cloud masaüstü istemci dosyası seç." : "İstemci dosyası kaydedilemedi."
            return .hata(durum: durum, ileti: ileti)
        }
    }

    public func youtubeBagla() async -> ApiSonuc<YoutubeBaglaYaniti> {
        await post(YoutubeBaglaYaniti.self, "/api/youtube/bagla", Optional<String>.none)
    }

    public func youtubeBaglaDurumu() async -> ApiSonuc<YoutubeBaglamaDurumu> {
        await get(YoutubeBaglamaDurumu.self, "/api/youtube/bagla")
    }

    public func youtubeBaglaIptal() async -> ApiSonuc<YoutubeBaglamaDurumu> {
        await post(YoutubeBaglamaDurumu.self, "/api/youtube/bagla/iptal", Bos2())
    }

    private static func kanalKimligiGecerli(_ kimlik: String) -> Bool {
        kimlik.range(of: #"^[A-Za-z0-9_-]{1,64}\z"#, options: .regularExpression) != nil
    }

    public func youtubeKanalKaldir(kimlik: String, onay: String) async -> ApiSonuc<YoutubeKaldirmaYaniti> {
        guard Self.kanalKimligiGecerli(kimlik) else { return .hata(durum: 400, ileti: "Geçersiz YouTube kanal kimliği.") }
        return await post(YoutubeKaldirmaYaniti.self, "/api/youtube/kanal/\(kimlik)/kaldir", SilmeGovdesi(onay: onay))
    }

    public func isYukle(ad: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu {
        await youtubeYukle(kok: "/api/is", ad: ad, onay: onay, kanalKimligi: kanalKimligi, yeniden: yeniden)
    }

    public func bolumYukle(bolum: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu {
        guard !bolum.isEmpty, onay.utf8.elementsEqual(bolum.utf8) else {
            return .hata(durum: 400, ileti: "Yazılan bölüm kimliği eşleşmiyor.", kod: "onay_tutmadi")
        }
        return await youtubeYukle(kok: "/api/bolum", ad: bolum, onay: onay, kanalKimligi: kanalKimligi, yeniden: yeniden)
    }

    private func youtubeYukle(kok: String, ad: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu {
        struct Govde: Encodable { let onay: String; let kanal_kimligi: String?; let yeniden: Bool? }
        guard Self.adGecerli(ad) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD, kod: nil) }
        guard kanalKimligi.map(Self.kanalKimligiGecerli) != false else {
            return .hata(durum: 400, ileti: "Geçersiz YouTube kanal kimliği.", kod: nil)
        }
        let govde = Govde(onay: onay, kanal_kimligi: kanalKimligi, yeniden: yeniden)
        guard let veri = try? StudyoJSON.kodla(govde) else { return .hata(durum: 0, ileti: Self.COZULEMEDI, kod: nil) }
        guard let ham = await gonder(istek("POST", adres("\(kok)/\(ad)/yukle"), govde: veri)) else {
            return .hata(durum: 0, ileti: Self.ULASILAMIYOR, kod: "ag_hatasi")
        }
        if ham.durum == 202 {
            // 202 işlemin kabul edildiğini bildirir. Durum gövdesi okunamasa da GET ile izlemeye geç.
            let durum = (try? StudyoJSON.coz(YuklemeDurumu.self, ham.veri)) ?? .init(durum: "sirada")
            return .tamam(durum: ham.durum, veri: durum)
        }
        let kod = try? StudyoJSON.coz(HataKodu.self, ham.veri).kod
        return .hata(durum: ham.durum, ileti: hataIletisi(ham), kod: kod)
    }

    public func isYuklemeDurumu(ad: String) async -> ApiSonuc<YuklemeDurumu> {
        await adli(ad) { await get(YuklemeDurumu.self, "/api/is/\(ad)/yukleme") }
    }

    public func bolumYuklemeDurumu(bolum: String) async -> ApiSonuc<YuklemeDurumu> {
        await adli(bolum) { await get(YuklemeDurumu.self, "/api/bolum/\(bolum)/yukleme") }
    }

    public func oncelik() async -> ApiSonuc<OncelikDurumu> { await get(OncelikDurumu.self, "/api/oncelik") }
    public func oncelikAyarla(kip: String) async -> ApiSonuc<OncelikDurumu> {
        await post(OncelikDurumu.self, "/api/oncelik", OncelikGovdesi(kip: kip))
    }
    public func uretimAyari() async -> ApiSonuc<UretimAyari> { await get(UretimAyari.self, "/api/uretim") }
    public func uretimAyarla(_ degisiklik: UretimAyariDegisikligi) async -> ApiSonuc<UretimAyari> {
        await post(UretimAyari.self, "/api/uretim", degisiklik)
    }
    public func bakim() async -> ApiSonuc<BakimOzeti> { await get(BakimOzeti.self, "/api/bakim") }

    public func bakimTemizle(anahtarlar: [String], isler: [String]?) async -> ApiSonuc<BakimTemizlemeYaniti> {
        guard anahtarlar.allSatisfy(BakimKalemi.temizlemeAnahtariGecerli) else {
            return .hata(durum: 400, ileti: "Geçersiz bakım kalemi")
        }
        if let isler, !isler.allSatisfy(Self.adGecerli) {
            return .hata(durum: 400, ileti: Self.GECERSIZ_AD)
        }
        return await post(BakimTemizlemeYaniti.self, "/api/bakim/temizle",
                          BakimTemizlemeGovdesi(anahtarlar: anahtarlar, isler: isler))
    }
    public func stiller() async -> ApiSonuc<StilListesi> { await get(StilListesi.self, "/api/stiller") }
    public func marka() async -> ApiSonuc<MarkaSeti> { await get(MarkaSeti.self, "/api/marka") }
    public func muzikKitapligi() async -> ApiSonuc<MuzikKitapligi> { await get(MuzikKitapligi.self, "/api/muzik") }

    public func markaKaydet(_ g: MarkaGovdesi) async -> ApiSonuc<MarkaSeti> {
        await post(MarkaSeti.self, "/api/marka", g)
    }

    public func isStiliSec(ad: String, stil: String?) async -> ApiSonuc<IsKaydi> {
        await isStiliSec(ad: ad, stil: stil, sfx: nil)
    }

    public func isStiliSec(ad: String, stil: String) async -> ApiSonuc<IsKaydi> {
        await isStiliSec(ad: ad, stil: Optional(stil))
    }

    public func isStiliSec(ad: String, stil: String?, sfx: IsSfxSecimi?) async -> ApiSonuc<IsKaydi> {
        await adli(ad) { await post(IsKaydi.self, "/api/is/\(ad)/stil", IsStiliGovdesi(stil: stil, sfx: sfx)) }
    }

    public func isMuzigiSec(ad: String, muzik: String?, db: Double?, ofset: Double?) async -> ApiSonuc<IsKaydi> {
        await adli(ad) {
            await post(IsKaydi.self, "/api/is/\(ad)/muzik", IsMuzigiGovdesi(muzik: muzik, db: db, ofset: ofset),
                       cakismalar: [(409, "kullanimda", Self.DEGISIM_KULLANIMDA)])
        }
    }

    public func muzikAl(_ g: MuzikAlGovdesi) async -> ApiSonuc<MuzikKitapligi> {
        await post(MuzikKitapligi.self, "/api/muzik/al", g)
    }

    public func muzikSil(kimlik: String) async -> ApiSonuc<MuzikKitapligi> {
        guard Self.muzikKimligiGecerli(kimlik) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await post(MuzikKitapligi.self, "/api/muzik/\(kimlik)/sil", nil as Bos2?,
                          cakismalar: [(409, "kullanimda", "Bu parça bir işte kullanılıyor; silinemez")])
    }

    public func isSureleri(ad: String) async -> ApiSonuc<AsamaSureleri> {
        await adli(ad) { await get(AsamaSureleri.self, "/api/is/\(ad)/sureler") }
    }

    public func taslakOnizlemeDurumu(ad: String) async -> ApiSonuc<TaslakOnizlemeDurumu> {
        await adli(ad) { await get(TaslakOnizlemeDurumu.self, "/api/is/\(ad)/taslak") }
    }

    public func kontrolRaporu(kaynak: MedyaKaynagi) async -> ApiSonuc<KontrolRaporuV3> {
        switch kaynak {
        case .isKaydi(let ad):
            return await adli(ad) { await get(KontrolRaporuV3.self, "/api/is/\(ad)/kontrol") }
        case .paket(let kimlik):
            return await paketli(kimlik) { await get(KontrolRaporuV3.self, "/api/paket/\(kimlik)/kontrol") }
        }
    }

    public func cekimler(ad: String) async -> ApiSonuc<CekimListesi> {
        await adli(ad) { await get(CekimListesi.self, "/api/is/\(ad)/cekimler") }
    }

    public func yayinPaketi(ad: String) async -> ApiSonuc<YayinPaketi> {
        await adli(ad) { await get(YayinPaketi.self, "/api/is/\(ad)/yayin") }
    }

    public func yayinSecim(ad: String, govde: YayinSecimGovdesi) async -> ApiSonuc<YayinSecimi> {
        await adli(ad) { await post(YayinSecimi.self, "/api/is/\(ad)/yayin/secim", govde) }
    }

    public func yayinOner(ad: String) async -> ApiSonuc<Bos> {
        await adli(ad) {
            let yol = adres("/api/is/\(ad)/yayin/oner")
            switch await ham(istek("POST", yol, govde: Data("{}".utf8))) {
            case .tamam(202, _): return .tamam(durum: 202, veri: Bos())
            case .tamam(let durum, _): return .hata(durum: durum, ileti: Self.COZULEMEDI)
            case .hata(let durum, let ileti): return .hata(durum: durum, ileti: ileti)
            }
        }
    }

    public func kanitDefteri(ad: String) async -> ApiSonuc<KanitDefteri> {
        await adli(ad) { await get(KanitDefteri.self, "/api/is/\(ad)/kanit") }
    }

    public func muzikDegisimi(ad: String) async -> ApiSonuc<DegisimDurumu> {
        await adli(ad) { await get(DegisimDurumu.self, "/api/is/\(ad)/muzik-degisim") }
    }

    public func cekimYenidenDurumu(ad: String) async -> ApiSonuc<DegisimDurumu> {
        await adli(ad) { await get(DegisimDurumu.self, "/api/is/\(ad)/cekim-yeniden") }
    }

    public func todolar() async -> ApiSonuc<TodoListesi> { await get(TodoListesi.self, "/api/todolar") }
    public func kuyruk() async -> ApiSonuc<KuyrukDurumu> { await get(KuyrukDurumu.self, "/api/kuyruk") }

    public func varyantlar(ad: String) async -> ApiSonuc<VaryantListesi> {
        await adli(ad) { await get(VaryantListesi.self, "/api/is/\(ad)/varyantlar") }
    }

    public func todoEkle(metin: String, is isAdi: String?) async -> ApiSonuc<TodoListesi> {
        await post(TodoListesi.self, "/api/todolar", TodoEkleGovdesi(metin: metin, isAdi: isAdi),
                   cakismalar: [(409, "sinir", Self.TODO_SINIRI)])
    }

    public func todoGuncelle(kimlik: String, metin: String?, bitti: Bool?, sira: Int?) async -> ApiSonuc<TodoListesi> {
        guard Self.todoKimligiGecerli(kimlik) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await post(TodoListesi.self, "/api/todolar/\(kimlik)", TodoGuncelleGovdesi(metin: metin, bitti: bitti, sira: sira))
    }

    public func todoSil(kimlik: String) async -> ApiSonuc<TodoListesi> {
        guard Self.todoKimligiGecerli(kimlik) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await post(TodoListesi.self, "/api/todolar/\(kimlik)/sil", nil as Bos2?)
    }

    public func kuyrukSirala(etiketler: [String]) async -> ApiSonuc<KuyrukDurumu> {
        await post(KuyrukDurumu.self, "/api/kuyruk/sirala", ["etiketler": etiketler])
    }

    public func varyantUret(ad: String, kanca: String) async -> ApiSonuc<VaryantListesi> {
        struct Govde: Encodable {
            let kanca: String
            let ucretli_onay = true
        }
        return await adli(ad) {
            await post(VaryantListesi.self, "/api/is/\(ad)/varyant", Govde(kanca: kanca),
                       cakismalar: [(409, "kaynak_yok", "Ham kaynak videolar silindi; varyant üretilemez"),
                                    (409, "kullanimda", Self.DEGISIM_KULLANIMDA), (409, "sinir", Self.VARYANT_SINIRI)])
        }
    }

    public func cekimYeniden(ad: String, sira: Int, not: String) async -> ApiSonuc<IsKaydi> {
        guard (0...999_999_999_999_999).contains(sira) else {
            return .hata(durum: 400, ileti: "Çekim sırası geçersiz")
        }
        guard not.utf16.count <= 500 else { return .hata(durum: 400, ileti: "Not en çok 500 karakter olabilir") }
        guard not.range(of: #"[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]"#, options: .regularExpression) == nil else {
            return .hata(durum: 400, ileti: "Not tek satır olmalı ve gizli karakter içermemeli")
        }
        return await adli(ad) {
            await post(IsKaydi.self, "/api/is/\(ad)/cekim/\(sira)/yeniden", NotGovdesi(not: not),
                       cakismalar: [(409, "kaynak_yok", Self.HAM_KAYNAK_YOK), (409, "kullanimda", Self.DEGISIM_KULLANIMDA)])
        }
    }

    public func ajanModelleriKaydet(genel: String?, asamalar: [String: String?]?) async -> ApiSonuc<AjanModelleri> {
        await post(AjanModelleri.self, "/api/ajan/modeller", ModelGovdesi(genel: genel, asamalar: asamalar))
    }

    // MARK: - Akış ve medya için istek/URL

    public func olayIstegi(yol: OlayYolu, sonra: Int) -> URLRequest {
        let p: String
        switch yol {
        case .kesif(let k): p = "/api/kesif/\(Self.yolParcasi(k))/olaylar"
        case .isKaydi(let a): p = "/api/is/\(Self.yolParcasi(a))/olaylar"
        case .bolum(let kimlik): p = "/api/bolum/\(Self.yolParcasi(kimlik))/olaylar"
        }
        var r = istek("GET", adres(p, sorgu: "sonra=\(sonra)"), sure: Self.olaySuresi).istek
        r.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        return r
    }

    public func olayKaynagi(yol: OlayYolu) -> OlayKaynagi? {
        if case .bolum(let kimlik) = yol, !Self.adGecerli(kimlik) { return nil }
        return URLOlayKaynagi(istemci: self, yol: yol)
    }

    public func medyaURL(ad: String, anahtar: MedyaAnahtari) -> URL {
        adres("/api/is/\(Self.yolParcasi(ad))/medya/\(anahtar.rawValue)")
    }

    public func kapakAdayiURL(ad: String, n: Int) -> URL {
        let parca = (1...6).contains(n) ? "kapak-\(n)" : Self.gecersizParca
        return adres("/api/is/\(Self.yolParcasi(ad))/medya/\(parca)")
    }

    public func varyantVideoURL(ad: String, kimlik: String) -> URL {
        let parca = ["v-1", "v-2", "v-3"].contains(kimlik) ? kimlik : Self.gecersizParca
        return adres("/api/is/\(Self.yolParcasi(ad))/varyant/\(parca)/medya/video")
    }

    public func taslakVideoURL(ad: String) -> URL? {
        adres("/api/is/\(Self.yolParcasi(ad))/medya/taslak")
    }

    public func muzikMedyaURL(kimlik: String) -> URL {
        adres("/api/muzik/\(Self.muzikKimligiGecerli(kimlik) ? kimlik : Self.gecersizParca)/medya")
    }

    public func paketMedyaURL(kimlik: String, anahtar: MedyaAnahtari) -> URL {
        adres("/api/paket/\(paketKimligiGecerli(kimlik) ? kimlik : Self.gecersizParca)/medya/\(anahtar.rawValue)")
    }
}

/// Gövdesiz POST için tür yer tutucusu (`{}` gönderilir).
private struct Bos2: Encodable {}

public extension AnimasyonAPI {
    private func animasyonYok<T: Sendable>() -> ApiSonuc<T> { .hata(durum: 404, ileti: "Animasyon verisi yok.") }
    func animasyonSiniflari() async -> ApiSonuc<AnimasyonSiniflari> { animasyonYok() }
    func animasyonOner(sinif: String) async -> AnimasyonOneriBaslatmaSonucu { .sonuc(animasyonYok()) }
    func animasyonOnerileri() async -> ApiSonuc<AnimasyonOnerileri> { animasyonYok() }
    func animasyonSeriBaslat(sinif: String, etkinlik: String, kapsam: [String: String]) async -> ApiSonuc<AnimasyonSeriBaslangici> { animasyonYok() }
    func animasyonSeriOku() async -> ApiSonuc<AnimasyonSerisi> { animasyonYok() }
    func animasyonSeriOnayla(seri: String, onay: String, cikarilan: [Int]) async -> ApiSonuc<AnimasyonSeriOnayi> { animasyonYok() }
    func animasyonBolumleri() async -> ApiSonuc<AnimasyonBolumListesi> { animasyonYok() }
    func bolumYuklemeDurumu(bolum: String) async -> ApiSonuc<YuklemeDurumu> { animasyonYok() }
    func bolumYukle(bolum: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu {
        .hata(durum: 404, ileti: "Bölüm yükleme ucu yok.", kod: nil)
    }
    func animasyonBolumOku(bolum: String) async -> ApiSonuc<AnimasyonBolumu> { animasyonYok() }
    func animasyonStilSec(bolum: String, id: String) async -> ApiSonuc<AnimasyonStilSecimYaniti> { animasyonYok() }
    func animasyonMetinDuzelt(bolum: String, not: String) async -> ApiSonuc<AnimasyonKabulYaniti> { animasyonYok() }
    func animasyonMetinOnayla(bolum: String, sha: String) async -> AnimasyonMetinOnaySonucu { .sonuc(animasyonYok()) }
    func animasyonSurdur(bolum: String, sha: String?) async -> ApiSonuc<AnimasyonKabulYaniti> { animasyonYok() }
    func animasyonMuzikSec(bolum: String, kimlik: String, tekrarIzin: Bool?) async -> ApiSonuc<AnimasyonMuzikYaniti> { animasyonYok() }
    func animasyonMedya(bolum: String, anahtar: String) async -> ApiSonuc<Data> { animasyonYok() }
    func animasyonMedyaURL(bolum: String, anahtar: String) -> URL? { nil }
    func muzikKitapligi() async -> ApiSonuc<MuzikKitapligi> { animasyonYok() }
    func olayKaynagi(yol: OlayYolu) -> OlayKaynagi? { nil }
}

public extension Istemci {
    private static var animasyonHatalari: [CakismaIletisi] {
        [(409, "sinif_kapali", "Bu sınıf henüz açılmadı."),
         (409, "oner_suruyor", "Şu an başka bir sınıf için öneri araştırılıyor."),
         (422, "ucretli_onay_gerekli", "Sunucu ücretli seslendirme için açık onay istiyor. Ücret tahminini yeniden kontrol et.")]
    }

    func animasyonSiniflari() async -> ApiSonuc<AnimasyonSiniflari> {
        await get(AnimasyonSiniflari.self, "/api/animasyon/siniflar", cakismalar: Self.animasyonHatalari)
    }

    func animasyonOner(sinif: String) async -> AnimasyonOneriBaslatmaSonucu {
        guard Self.adGecerli(sinif) else { return .sonuc(.hata(durum: 400, ileti: Self.GECERSIZ_AD)) }
        guard let govde = try? StudyoJSON.kodla(["sinif": sinif]) else {
            return .sonuc(.hata(durum: 0, ileti: Self.COZULEMEDI))
        }
        guard let yanit = await gonder(istek("POST", adres("/api/animasyon/oner"), govde: govde)) else {
            return .sonuc(.hata(durum: 0, ileti: Self.ULASILAMIYOR))
        }
        if yanit.durum == 409 {
            let kod = try? StudyoJSON.coz(HataKodu.self, yanit.veri).kod
            if kod == "oner_suruyor" {
                return .suruyor(ileti: hataIletisi(yanit, cakismalar: Self.animasyonHatalari), eskiSunucu: false)
            }
            if kod == nil,
               let mesaj = try? StudyoJSON.coz(HataGovdesi.self, yanit.veri).hata,
               mesaj.hasPrefix("öneri zaten sırada veya çalışıyor") {
                return .suruyor(ileti: "Öneri araştırması sürüyor.", eskiSunucu: true)
            }
        }
        return .sonuc(coz(AnimasyonOnerileri.self, ham(yanit, cakismalar: Self.animasyonHatalari)))
    }

    func animasyonOnerileri() async -> ApiSonuc<AnimasyonOnerileri> {
        await get(AnimasyonOnerileri.self, "/api/animasyon/oner", cakismalar: Self.animasyonHatalari)
    }

    private struct SeriGovdesi: Encodable { let sinif: String; let etkinlik: String; let kapsam: [String: String] }

    func animasyonSeriBaslat(sinif: String, etkinlik: String, kapsam: [String: String]) async -> ApiSonuc<AnimasyonSeriBaslangici> {
        await adli(sinif) {
            let govde = SeriGovdesi(sinif: sinif, etkinlik: etkinlik, kapsam: kapsam)
            let sonuc = await post(AnimasyonSeriBaslangici.self, "/api/animasyon/seri", govde, cakismalar: Self.animasyonHatalari)
            if case .tamam(let durum, let veri) = sonuc, !Self.adGecerli(veri.seri) {
                return .hata(durum: durum, ileti: "Seri kimliği okunamadı.")
            }
            return sonuc
        }
    }

    func animasyonSeriOku() async -> ApiSonuc<AnimasyonSerisi> {
        await get(AnimasyonSerisi.self, "/api/animasyon/seri", cakismalar: Self.animasyonHatalari)
    }

    func animasyonBolumleri() async -> ApiSonuc<AnimasyonBolumListesi> {
        let sonuc = await get(AnimasyonBolumListesi.self, "/api/bolumler", cakismalar: Self.animasyonHatalari)
        if case .hata(404, _) = sonuc { return .tamam(durum: 404, veri: .init(bolumler: [])) }
        return sonuc
    }

    private struct SeriOnayGovdesi: Encodable { let onay: String; let cikarilan: [Int]? }

    func animasyonSeriOnayla(seri: String, onay: String, cikarilan: [Int]) async -> ApiSonuc<AnimasyonSeriOnayi> {
        guard seriOnayiTutar(yazilan: onay, seri: seri) else { return .hata(durum: 400, ileti: "Seri kimliği eşleşmiyor.") }
        return await adli(seri) {
            let govde = SeriOnayGovdesi(onay: onay, cikarilan: cikarilan.isEmpty ? nil : cikarilan)
            return await post(AnimasyonSeriOnayi.self, "/api/animasyon/seri/\(seri)/onayla", govde, cakismalar: Self.animasyonHatalari)
        }
    }

    func animasyonBolumOku(bolum: String) async -> ApiSonuc<AnimasyonBolumu> {
        await adli(bolum) { await get(AnimasyonBolumu.self, "/api/bolum/\(bolum)", cakismalar: Self.animasyonHatalari) }
    }

    func animasyonStilSec(bolum: String, id: String) async -> ApiSonuc<AnimasyonStilSecimYaniti> {
        guard animasyonStilKimligiGecerli(id) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await adli(bolum) {
            await post(AnimasyonStilSecimYaniti.self, "/api/bolum/\(bolum)/stil", ["id": id], cakismalar: Self.animasyonHatalari)
        }
    }

    func animasyonMetinDuzelt(bolum: String, not: String) async -> ApiSonuc<AnimasyonKabulYaniti> {
        guard not.utf16.count <= 500, !not.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
            return .hata(durum: 400, ileti: "Düzeltme notu 1–500 karakter olmalı.")
        }
        return await adli(bolum) {
            await post(AnimasyonKabulYaniti.self, "/api/bolum/\(bolum)/metin-duzelt", ["not": not], cakismalar: Self.animasyonHatalari)
        }
    }

    private struct MetinUcretOnayGovdesi: Encodable {
        let metinSha: String
        let ucretliOnay = true
        enum CodingKeys: String, CodingKey { case metinSha = "metin_sha256", ucretliOnay = "ucretli_onay" }
    }

    func animasyonMetinOnayla(bolum: String, sha: String) async -> AnimasyonMetinOnaySonucu {
        guard Self.adGecerli(bolum), animasyonShaGecerli(sha) else { return .sonuc(.hata(durum: 400, ileti: Self.GECERSIZ_AD)) }
        guard let veri = try? StudyoJSON.kodla(MetinUcretOnayGovdesi(metinSha: sha)),
              let yanit = await gonder(istek("POST", adres("/api/bolum/\(bolum)/metin-onayla"), govde: veri))
        else { return .sonuc(.hata(durum: 0, ileti: Self.ULASILAMIYOR)) }
        if yanit.durum == 409, (try? StudyoJSON.coz(HataKodu.self, yanit.veri).kod) == "metin_degisti" { return .metinDegisti }
        if yanit.durum == 202 {
            guard let veri = try? StudyoJSON.coz(AnimasyonKabulYaniti.self, yanit.veri) else {
                return .sonuc(.hata(durum: yanit.durum, ileti: Self.COZULEMEDI))
            }
            return .sonuc(.tamam(durum: yanit.durum, veri: veri))
        }
        return .sonuc(.hata(durum: yanit.durum, ileti: hataIletisi(yanit, cakismalar: Self.animasyonHatalari)))
    }

    func animasyonSurdur(bolum: String, sha: String? = nil) async -> ApiSonuc<AnimasyonKabulYaniti> {
        if let sha, !animasyonShaGecerli(sha) {
            return .hata(durum: 400, ileti: Self.GECERSIZ_AD)
        }
        let govde = sha.map { MetinUcretOnayGovdesi(metinSha: $0) }
        return await adli(bolum) {
            await post(AnimasyonKabulYaniti.self, "/api/bolum/\(bolum)/surdur", govde,
                       cakismalar: Self.animasyonHatalari +
                           [(409, "metin_degisti", "Metin değişti. Güncel metni yeniden incele ve onayla.")])
        }
    }

    private struct BolumMuzikGovdesi: Encodable {
        let kimlik: String
        let tekrarIzin: Bool?
        enum CodingKeys: String, CodingKey { case kimlik, tekrarIzin = "tekrar_izin" }
    }

    func animasyonMuzikSec(bolum: String, kimlik: String, tekrarIzin: Bool?) async -> ApiSonuc<AnimasyonMuzikYaniti> {
        await adli(bolum) {
            await adli(kimlik) {
                await post(AnimasyonMuzikYaniti.self, "/api/bolum/\(bolum)/muzik",
                           BolumMuzikGovdesi(kimlik: kimlik, tekrarIzin: tekrarIzin), cakismalar: Self.animasyonHatalari)
            }
        }
    }

    func animasyonMedyaURL(bolum: String, anahtar: String) -> URL? {
        guard Self.adGecerli(bolum), bolumMedyaAnahtariGecerli(anahtar) else { return nil }
        return adres("/api/bolum/\(bolum)/medya/\(anahtar)")
    }

    func animasyonMedya(bolum: String, anahtar: String) async -> ApiSonuc<Data> {
        guard let url = animasyonMedyaURL(bolum: bolum, anahtar: anahtar) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await medyaOku(url)
    }

}

public protocol PAAPI: AnimasyonAPI {
    func paBolumleri() async -> ApiSonuc<PABolumListesi>
    func paBolumOku(bolum: String) async -> ApiSonuc<PABolumu>
    func paBolumAc(sarkiAdi: String, sanatci: String, yil: Int) async -> ApiSonuc<PABolumAcmaYaniti>
    func paStilSec(bolum: String, id: String) async -> ApiSonuc<PAStilSecimYaniti>
    func paMetinOnayla(bolum: String, sha: String) async -> PASesIslemiSonucu
    func paSurdur(bolum: String, sha: String?) async -> PASesIslemiSonucu
    func paKunye(bolum: String, yayinNo: Int) async -> ApiSonuc<Bos>
    func paSarki(bolum: String, yol: String) async -> ApiSonuc<Bos>
    func paVurus(bolum: String, olcu: Int?, baslangic: PAVurusBaslangici?) async -> ApiSonuc<Bos>
    func paGeciciVurus(bolum: String, bpm: Double, olcu: Int) async -> ApiSonuc<Bos>
    func paArastir(bolum: String) async -> ApiSonuc<Bos>
    func paDogrula(bolum: String) async -> ApiSonuc<Bos>
    func paOneriUygula(bolum: String, cumle: String, sha: String) async -> ApiSonuc<Bos>
    func paMedya(bolum: String, anahtar: String) async -> ApiSonuc<Data>
    func paMedyaURL(bolum: String, anahtar: String) -> URL?
}

public extension PAAPI {
    private func paYok<T: Sendable>() -> ApiSonuc<T> { .hata(durum: 404, ileti: "Bölüm verisi yok.") }

    func paBolumleri() async -> ApiSonuc<PABolumListesi> { paYok() }
    func paBolumOku(bolum: String) async -> ApiSonuc<PABolumu> { paYok() }
    func paBolumAc(sarkiAdi: String, sanatci: String, yil: Int) async -> ApiSonuc<PABolumAcmaYaniti> { paYok() }
    func paStilSec(bolum: String, id: String) async -> ApiSonuc<PAStilSecimYaniti> { paYok() }
    func paMetinOnayla(bolum: String, sha: String) async -> PASesIslemiSonucu { .sonuc(paYok()) }
    func paSurdur(bolum: String, sha: String?) async -> PASesIslemiSonucu { .sonuc(paYok()) }
    func paKunye(bolum: String, yayinNo: Int) async -> ApiSonuc<Bos> { paYok() }
    func paSarki(bolum: String, yol: String) async -> ApiSonuc<Bos> { paYok() }
    func paVurus(bolum: String, olcu: Int?, baslangic: PAVurusBaslangici?) async -> ApiSonuc<Bos> { paYok() }
    func paGeciciVurus(bolum: String, bpm: Double, olcu: Int) async -> ApiSonuc<Bos> { paYok() }
    func paArastir(bolum: String) async -> ApiSonuc<Bos> { paYok() }
    func paDogrula(bolum: String) async -> ApiSonuc<Bos> { paYok() }
    func paOneriUygula(bolum: String, cumle: String, sha: String) async -> ApiSonuc<Bos> { paYok() }
    func paMedya(bolum: String, anahtar: String) async -> ApiSonuc<Data> { paYok() }
    func paMedyaURL(bolum: String, anahtar: String) -> URL? { nil }
}

public extension Istemci {
    private static var paHataIletileri: [String: String] {
        [
            "sarki_gecersiz": "Şarkı dosyası kabul edilmedi. Desteklenen biçimde, 30 saniye–15 dakika arası bir yerel ses dosyası seç.",
            "onayli": "Metin ve ücret onaylandığı için şarkı dosyası ve vuruş haritası değiştirilemez.",
            "kunye_kullanimda": "Bu yayın numarası başka bir bölümde kullanılıyor.",
            "kunye_yok": "Yapımdan önce yayın numarasını kaydet.",
            "vurus_gecici": "Kapı 3 ve yapım için şarkı dosyasından gerçek harita gerekir.",
            "olgu_dogrulanmadi": "Doğrulanmamış olguya bağlı cümleler var.",
            "sigmiyor": "Bazı cümleler ayrılan okuma süresine veya kelime sınırına sığmıyor.",
            "ses_sigmiyor": "Seslendirme ekrana sığmıyor. Metni kısaltıp yeniden onaylaman gerekir.",
            "oneri_degisti": "Öneri değişti. Uygulamadan önce güncel öneriyi incele.",
            "eski_bolum": "Eski bölüm · salt okunur",
        ]
    }

    private static func olguHataIletisi(_ ileti: String, veri: Data) -> String {
        // Sözleşme, cümle kimliklerinin alan adını belirtmiyor.
        let sunucu = try? StudyoJSON.coz(HataGovdesi.self, veri).hata
        let govde = (try? JSONSerialization.jsonObject(with: veri)) as? [String: Any]
        let diziler = govde?.values.compactMap { $0 as? [String] }.filter {
            !$0.isEmpty && $0.allSatisfy(PACumle.kimlikGecerli)
        } ?? []
        var parcalar = [ileti]
        if let sunucu, !sunucu.isEmpty, sunucu != ileti { parcalar.append(sunucu) }
        if diziler.count == 1 { parcalar.append("Cümleler · " + diziler[0].joined(separator: ", ")) }
        return parcalar.joined(separator: " ")
    }

    func paBolumleri() async -> ApiSonuc<PABolumListesi> {
        await get(PABolumListesi.self, "/api/bolumler")
    }

    func paBolumOku(bolum: String) async -> ApiSonuc<PABolumu> {
        await adli(bolum) { await get(PABolumu.self, "/api/bolum/\(bolum)") }
    }

    func paStilSec(bolum: String, id: String) async -> ApiSonuc<PAStilSecimYaniti> {
        guard animasyonStilKimligiGecerli(id) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await adli(bolum) {
            await post(PAStilSecimYaniti.self, "/api/bolum/\(bolum)/stil", ["id": id], cakismalar: Self.animasyonHatalari)
        }
    }

    func paMetinOnayla(bolum: String, sha: String) async -> PASesIslemiSonucu {
        await paSesIstegi(bolum: bolum, islem: "metin-onayla", sha: sha, kabulDurumu: 202)
    }

    func paSurdur(bolum: String, sha: String?) async -> PASesIslemiSonucu {
        await paSesIstegi(bolum: bolum, islem: "surdur", sha: sha)
    }

    private func paSesIstegi(bolum: String, islem: String, sha: String?, kabulDurumu: Int? = nil) async -> PASesIslemiSonucu {
        guard Self.adGecerli(bolum), sha.map(animasyonShaGecerli) != false else {
            return .sonuc(.hata(durum: 400, ileti: Self.GECERSIZ_AD))
        }
        let govde: Data?
        do { govde = try sha.map { try StudyoJSON.kodla(MetinUcretOnayGovdesi(metinSha: $0)) } }
        catch { return .sonuc(.hata(durum: 0, ileti: Self.COZULEMEDI)) }

        let hazirIstek = istek("POST", adres("/api/bolum/\(bolum)/\(islem)"), govde: govde, bosPostGovdesi: false)
        guard let yanit = await gonder(hazirIstek) else {
            return .sonuc(.hata(durum: 0, ileti: Self.ULASILAMIYOR))
        }
        if yanit.durum == 409, (try? StudyoJSON.coz(HataKodu.self, yanit.veri).kod) == "ses_sigmiyor" {
            let govde = (try? JSONSerialization.jsonObject(with: yanit.veri)) as? [String: Any]
            let hamKimlikler = govde?["cumleler"] as? [Any] ?? []
            var gorulen: Set<String> = []
            let kimlikler = hamKimlikler.compactMap { $0 as? String }
                .filter { PACumle.kimlikGecerli($0) && gorulen.insert($0).inserted }
            return .sesSigmiyor(cumleler: kimlikler)
        }
        if (200..<300).contains(yanit.durum), kabulDurumu == nil || kabulDurumu == yanit.durum {
            guard let kabul = try? StudyoJSON.coz(AnimasyonKabulYaniti.self, yanit.veri) else {
                return .sonuc(.hata(durum: yanit.durum, ileti: Self.COZULEMEDI))
            }
            return .sonuc(.tamam(durum: yanit.durum, veri: kabul))
        }
        let cakismalar = Self.animasyonHatalari +
            [(409, "metin_degisti", "Metin değişti. Güncel metni yeniden incele ve onayla.")]
        return .sonuc(.hata(durum: yanit.durum, ileti: hataIletisi(yanit, cakismalar: cakismalar)))
    }

    private struct PABolumGovdesi: Encodable {
        let sarkiAdi: String
        let sanatci: String
        let yil: Int
        enum CodingKeys: String, CodingKey { case sarkiAdi = "sarki_adi", sanatci, yil }
    }

    func paBolumAc(sarkiAdi: String, sanatci: String, yil: Int) async -> ApiSonuc<PABolumAcmaYaniti> {
        guard PASarki.girisGecerli(ad: sarkiAdi, sanatci: sanatci, yil: yil) else {
            return .hata(durum: 400, ileti: "Şarkı ve sanatçı adı 1–100 karakter olmalı. Geçerli bir yayın yılı gir.")
        }
        let govde = PABolumGovdesi(sarkiAdi: sarkiAdi.trimmingCharacters(in: .whitespacesAndNewlines),
                                   sanatci: sanatci.trimmingCharacters(in: .whitespacesAndNewlines), yil: yil)
        let sonuc = await post(PABolumAcmaYaniti.self, "/api/bolum", govde)
        if case .tamam(let durum, let veri) = sonuc, durum != 201 || !Self.adGecerli(veri.bolum) {
            return .hata(durum: durum, ileti: "Yeni bölüm kimliği doğrulanamadı.")
        }
        return sonuc
    }

    private func paYaz<G: Encodable>(_ bolum: String, _ islem: String, _ govde: G?, durum: Int) async -> ApiSonuc<Bos> {
        await adli(bolum) {
            let veri: Data?
            do { veri = try govde.map { try StudyoJSON.kodla($0) } }
            catch { return .hata(durum: 0, ileti: Self.COZULEMEDI) }
            switch await ham(istek("POST", adres("/api/bolum/\(bolum)/\(islem)"), govde: veri)) {
            case .tamam(let d, _) where d == durum: return .tamam(durum: d, veri: Bos())
            case .tamam(let d, _): return .hata(durum: d, ileti: "Beklenmeyen sunucu yanıtı (\(d)).")
            case .hata(let d, let ileti): return .hata(durum: d, ileti: ileti)
            }
        }
    }

    func paKunye(bolum: String, yayinNo: Int) async -> ApiSonuc<Bos> {
        guard (1...999).contains(yayinNo) else { return .hata(durum: 400, ileti: "Yayın numarası 1–999 olmalı.") }
        return await paYaz(bolum, "kunye", ["yayin_no": yayinNo], durum: 200)
    }

    func paSarki(bolum: String, yol: String) async -> ApiSonuc<Bos> {
        guard yol.hasPrefix("/") else { return .hata(durum: 400, ileti: "Yerel şarkı dosyasını seç.") }
        return await paYaz(bolum, "sarki", ["yol": yol], durum: 200)
    }

    private struct PAVurusGovdesi: Encodable {
        let olcu: Int?
        let baslangic: PAVurusBaslangici?
        let geciciBpm: Double?
        enum CodingKeys: String, CodingKey { case olcu, baslangic, geciciBpm = "gecici_bpm" }
    }

    func paVurus(bolum: String, olcu: Int?, baslangic: PAVurusBaslangici?) async -> ApiSonuc<Bos> {
        if let olcu, !(8...32).contains(olcu) { return .hata(durum: 400, ileti: "Ölçü sayısı 8–32 olmalı.") }
        if case .saniye(let sn)? = baslangic, !sn.isFinite || sn < 0 {
            return .hata(durum: 400, ileti: "Başlangıç geçerli bir saniye değeri olmalı.")
        }
        return await paYaz(bolum, "vurus", PAVurusGovdesi(olcu: olcu, baslangic: baslangic, geciciBpm: nil), durum: 202)
    }

    func paGeciciVurus(bolum: String, bpm: Double, olcu: Int) async -> ApiSonuc<Bos> {
        guard (40...220).contains(bpm), (8...32).contains(olcu) else {
            return .hata(durum: 400, ileti: "Tempo 40–220 BPM, ölçü sayısı 8–32 olmalı.")
        }
        return await paYaz(bolum, "vurus", PAVurusGovdesi(olcu: olcu, baslangic: nil, geciciBpm: bpm), durum: 202)
    }

    func paArastir(bolum: String) async -> ApiSonuc<Bos> {
        await paYaz(bolum, "arastir", nil as Bos2?, durum: 202)
    }

    func paDogrula(bolum: String) async -> ApiSonuc<Bos> {
        await paYaz(bolum, "dogrula", nil as Bos2?, durum: 202)
    }

    func paOneriUygula(bolum: String, cumle: String, sha: String) async -> ApiSonuc<Bos> {
        guard PACumle.kimlikGecerli(cumle), animasyonShaGecerli(sha) else {
            return .hata(durum: 400, ileti: "Cümle kimliği veya öneri özeti geçersiz.")
        }
        return await paYaz(bolum, "oneri/\(cumle)/uygula", ["oneri_sha256": sha], durum: 202)
    }

    func paMedyaURL(bolum: String, anahtar: String) -> URL? {
        guard Self.adGecerli(bolum), paMedyaAnahtariGecerli(anahtar) else { return nil }
        return adres("/api/bolum/\(bolum)/medya/\(anahtar)")
    }

    func paMedya(bolum: String, anahtar: String) async -> ApiSonuc<Data> {
        guard let url = paMedyaURL(bolum: bolum, anahtar: anahtar) else { return .hata(durum: 400, ileti: Self.GECERSIZ_AD) }
        return await medyaOku(url)
    }
}
