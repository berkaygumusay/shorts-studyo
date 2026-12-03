import Foundation
@testable import StudyoCekirdek

/// İptale duyarlı kapı: `bekle()` ya `ac()` ile ya (duyarlıysa) görev iptaliyle döner.
final class Kapi: @unchecked Sendable {
    private let kilit = NSLock()
    private var acik = false
    private var bekleyenler: [Int: CheckedContinuation<Void, Never>] = [:]
    private var sonId = 0
    let iptalDuyarli: Bool

    init(iptalDuyarli: Bool = true) { self.iptalDuyarli = iptalDuyarli }

    func bekle() async {
        let id = kilit.withLock { () -> Int in sonId += 1; return sonId }
        await withTaskCancellationHandler {
            await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
                let hemen = kilit.withLock { () -> Bool in
                    if acik || (iptalDuyarli && Task.isCancelled) { return true }
                    bekleyenler[id] = c
                    return false
                }
                if hemen { c.resume() }
            }
        } onCancel: {
            guard iptalDuyarli else { return }
            let c = kilit.withLock { bekleyenler.removeValue(forKey: id) }
            c?.resume()
        }
    }

    func ac() {
        let hepsi = kilit.withLock { () -> [CheckedContinuation<Void, Never>] in
            acik = true
            let h = Array(bekleyenler.values)
            bekleyenler = [:]
            return h
        }
        for c in hepsi { c.resume() }
    }
}

struct SahteYanit<T: Sendable>: @unchecked Sendable {
    var sonuc: ApiSonuc<T>
    var kapi: Kapi?
    /// Doğruysa görev iptal edilse bile gerçek sonucu döndürür (kötü davranan API).
    var iptaliYoksay: Bool
}

/// Yöntem başına sıralı yanıt kuyruğu + çağrı sayacı + isteğe bağlı askıda tutma. Kuyruk boşsa `ULASILAMIYOR`.
/// Görev iptal edilmişse (ve `iptaliYoksay` değilse) `Istemci` gibi `ULASILAMIYOR` döner.
final class SahteAPI: StudyoAPI, @unchecked Sendable {
    private let kilit = NSLock()
    private var kuyruklar: [String: [Any]] = [:]
    private var cagrilar: [String: Int] = [:]
    private var bitenler: [String: Int] = [:]
    private var modelKayitlari: [ModelKaydi] = []
    private var oturumBelirtecleri: [String] = []
    private var _kaynak: OlayKaynagi?
    private var _onaylar: [Onay] = []
    private var _duzeltmeler: [String] = []
    private var _paketMedya: [String] = []
    private var _medyaCerezi: HTTPCookie?
    private var _todoEklemeleri: [TodoEkleme] = []
    private var _todoGuncellemeleri: [TodoGuncelleme] = []

    private var _kuyrukSiralamalari: [[String]] = []
    var kuyrukSiralamalari: [[String]] { kilit.withLock { _kuyrukSiralamalari } }

    struct TodoEkleme: Equatable { var metin: String; var isAdi: String? }
    struct TodoGuncelleme: Equatable { var kimlik: String; var metin: String?; var bitti: Bool?; var sira: Int? }
    var todoEklemeleri: [TodoEkleme] { kilit.withLock { _todoEklemeleri } }
    var todoGuncellemeleri: [TodoGuncelleme] { kilit.withLock { _todoGuncellemeleri } }

    /// SSE kaynağı (yalnız testte): `olayKaynagi` bunu verir; nil ise SSE yoktur.
    var kaynak: OlayKaynagi? { get { kilit.withLock { _kaynak } } set { kilit.withLock { _kaynak = newValue } } }
    struct Onay: Equatable { var ad: String; var metin: String; var taslakSha: String; var uyarilariKabul: Bool }
    /// `metinOnayla` çağrılarının bağımsız değişkenleri (sırayla).
    var onaylar: [Onay] { kilit.withLock { _onaylar } }
    /// `metinDuzelt` notları (sırayla).
    var duzeltmeler: [String] { kilit.withLock { _duzeltmeler } }

    /// `paketMedya` çağrılarının `kimlik/anahtar` değerleri (sırayla).
    var paketMedyaIstekleri: [String] { kilit.withLock { _paketMedya } }

    /// `oturumAc` çağrılarının belirteçleri (yalnız testte; üretimde hiçbir yerde tutulmaz).
    var belirtecler: [String] { kilit.withLock { oturumBelirtecleri } }

    struct ModelKaydi { var genel: String?; var asamalar: [String: String?]? }
    /// `ajanModelleriKaydet` çağrılarının bağımsız değişkenleri (sırayla).
    var modelKaydi: [ModelKaydi] { kilit.withLock { modelKayitlari } }

    func ekle<T: Sendable>(_ yontem: String, _ sonuc: ApiSonuc<T>, kapi: Kapi? = nil, iptaliYoksay: Bool = false) {
        kilit.withLock { kuyruklar[yontem, default: []].append(SahteYanit(sonuc: sonuc, kapi: kapi, iptaliYoksay: iptaliYoksay)) }
    }

    func cagri(_ yontem: String) -> Int { kilit.withLock { cagrilar[yontem] ?? 0 } }
    func biten(_ yontem: String) -> Int { kilit.withLock { bitenler[yontem] ?? 0 } }

    private func yanitla<T: Sendable>(_ yontem: String, _: T.Type = T.self) async -> ApiSonuc<T> {
        let y: SahteYanit<T>? = kilit.withLock {
            cagrilar[yontem, default: 0] += 1
            guard var k = kuyruklar[yontem], !k.isEmpty, let ilk = k.removeFirst() as? SahteYanit<T> else { return nil }
            kuyruklar[yontem] = k
            return ilk
        }
        defer { kilit.withLock { bitenler[yontem, default: 0] += 1 } }
        guard let y else { return .hata(durum: 0, ileti: Istemci.ULASILAMIYOR) }
        if let k = y.kapi { await k.bekle() }
        if Task.isCancelled && !y.iptaliYoksay { return .hata(durum: 0, ileti: Istemci.ULASILAMIYOR) }
        return y.sonuc
    }

    func oturumAc(belirtec: String) async -> ApiSonuc<Bos> {
        kilit.withLock { oturumBelirtecleri.append(belirtec) }
        return await yanitla("oturumAc")
    }
    func durum() async -> ApiSonuc<DurumYaniti> { await yanitla("durum") }
    func turler() async -> ApiSonuc<[TurBilgisi]> { await yanitla("turler") }
    func kesifBaslat(oyunAdi: String) async -> ApiSonuc<Kesif> { await yanitla("kesifBaslat") }
    func kesifOku(kimlik: String) async -> ApiSonuc<Kesif> { await yanitla("kesifOku") }
    func oyunSec(kimlik: String, ad: String) async -> ApiSonuc<Kesif> { await yanitla("oyunSec") }
    func turSec(kimlik: String, anahtar: String) async -> ApiSonuc<Kesif> { await yanitla("turSec") }
    func kesifKonuSec(kimlik: String, aday: String, ek: Bool?) async -> ApiSonuc<IsKaydi> { await yanitla("konuSec") }
    func konuKarsilastir(grup: String) async -> ApiSonuc<KarsilastirmaYaniti> { await yanitla("konuKarsilastir") }
    func kesifIptal(kimlik: String) async -> ApiSonuc<IptalYaniti> { await yanitla("kesifIptal") }
    func isOku(ad: String) async -> ApiSonuc<IsYaniti> { await yanitla("isOku") }
    func youtube() async -> ApiSonuc<YoutubeDurumu> { await yanitla("youtube") }
    func youtubeIstemciYaz(json: String) async -> ApiSonuc<YoutubeIstemciYaniti> { await yanitla("youtubeIstemciYaz") }
    func youtubeBagla() async -> ApiSonuc<YoutubeBaglaYaniti> { await yanitla("youtubeBagla") }
    func youtubeBaglaDurumu() async -> ApiSonuc<YoutubeBaglamaDurumu> { await yanitla("youtubeBaglaDurumu") }
    func youtubeKanalKaldir(kimlik: String, onay: String) async -> ApiSonuc<YoutubeKaldirmaYaniti> { await yanitla("youtubeKanalKaldir") }
    func isYukle(ad: String, onay: String, kanalKimligi: String?, yeniden: Bool?) async -> YuklemeBaslatmaSonucu {
        switch await yanitla("isYukle", YuklemeDurumu.self) {
        case .tamam(let durum, let veri): return .tamam(durum: durum, veri: veri)
        case .hata(let durum, let ileti): return .hata(durum: durum, ileti: ileti, kod: nil)
        }
    }
    func isYuklemeDurumu(ad: String) async -> ApiSonuc<YuklemeDurumu> { await yanitla("isYuklemeDurumu") }
    func isSilmeOnizlemesi(ad: String) async -> ApiSonuc<SilmeOnizlemesi> { await yanitla("isSilmeOnizlemesi") }
    func isSil(ad: String, onay: String) async -> ApiSonuc<SilmeYaniti> { await yanitla("isSil") }
    func isBasligiDegistir(ad: String, baslik: String) async -> ApiSonuc<BaslikYaniti> { await yanitla("isBasligiDegistir") }
    func paketSilmeOnizlemesi(kimlik: String) async -> ApiSonuc<SilmeOnizlemesi> { await yanitla("paketSilmeOnizlemesi") }
    func paketSil(kimlik: String, onay: String) async -> ApiSonuc<SilmeYaniti> { await yanitla("paketSil") }
    func isSureleri(ad: String) async -> ApiSonuc<AsamaSureleri> { await yanitla("isSureleri") }
    func kontrolRaporu(kaynak: MedyaKaynagi) async -> ApiSonuc<KontrolRaporuV3> { await yanitla("kontrolRaporu") }
    func cekimler(ad: String) async -> ApiSonuc<CekimListesi> { await yanitla("cekimler") }
    func yayinPaketi(ad: String) async -> ApiSonuc<YayinPaketi> { await yanitla("yayinPaketi") }
    func yayinSecim(ad: String, govde: YayinSecimGovdesi) async -> ApiSonuc<YayinSecimi> { await yanitla("yayinSecim") }
    func yayinOner(ad: String) async -> ApiSonuc<Bos> { await yanitla("yayinOner") }
    func muzikDegisimi(ad: String) async -> ApiSonuc<DegisimDurumu> { await yanitla("muzikDegisimi") }
    func cekimYenidenDurumu(ad: String) async -> ApiSonuc<DegisimDurumu> { await yanitla("cekimYenidenDurumu") }
    func todolar() async -> ApiSonuc<TodoListesi> { await yanitla("todolar") }
    func kuyruk() async -> ApiSonuc<KuyrukDurumu> { await yanitla("kuyruk") }
    func varyantlar(ad: String) async -> ApiSonuc<VaryantListesi> { await yanitla("varyantlar") }
    func todoEkle(metin: String, is isAdi: String?) async -> ApiSonuc<TodoListesi> {
        kilit.withLock { _todoEklemeleri.append(TodoEkleme(metin: metin, isAdi: isAdi)) }
        return await yanitla("todoEkle")
    }
    func todoGuncelle(kimlik: String, metin: String?, bitti: Bool?, sira: Int?) async -> ApiSonuc<TodoListesi> {
        kilit.withLock { _todoGuncellemeleri.append(TodoGuncelleme(kimlik: kimlik, metin: metin, bitti: bitti, sira: sira)) }
        return await yanitla("todoGuncelle")
    }
    func todoSil(kimlik: String) async -> ApiSonuc<TodoListesi> { await yanitla("todoSil") }
    func kuyrukSirala(etiketler: [String]) async -> ApiSonuc<KuyrukDurumu> {
        kilit.withLock { _kuyrukSiralamalari.append(etiketler) }
        return await yanitla("kuyrukSirala")
    }
    func varyantUret(ad: String, kanca: String) async -> ApiSonuc<VaryantListesi> { await yanitla("varyantUret") }
    func cekimYeniden(ad: String, sira: Int, not: String) async -> ApiSonuc<IsKaydi> { await yanitla("cekimYeniden") }
    func metinDuzelt(ad: String, not: String) async -> ApiSonuc<IsKaydi> {
        kilit.withLock { _duzeltmeler.append(not) }
        return await yanitla("metinDuzelt")
    }
    func metinOnayla(ad: String, metin: String, taslakSha: String, uyarilariKabul: Bool) async -> ApiSonuc<IsKaydi> {
        kilit.withLock { _onaylar.append(Onay(ad: ad, metin: metin, taslakSha: taslakSha, uyarilariKabul: uyarilariKabul)) }
        return await yanitla("metinOnayla")
    }
    func durdur(ad: String) async -> ApiSonuc<IsKaydi> { await yanitla("durdur") }
    func surdur(ad: String) async -> ApiSonuc<IsKaydi> { await yanitla("surdur") }
    func surdur(ad: String, metinSha: String) async -> ApiSonuc<IsKaydi> { await yanitla("surdur:\(metinSha)") }
    func isMedyasi(ad: String, anahtar: String) async -> ApiSonuc<Data> { await yanitla("isMedyasi") }
    func medya(ad: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> { await yanitla("medya") }
    func oyunKucukResmi(yol: String) async -> ApiSonuc<Data> { await yanitla("oyunKucukResmi") }
    func paketler() async -> ApiSonuc<PaketListesi> { await yanitla("paketler") }
    func paketOku(kimlik: String) async -> ApiSonuc<PaketAyrintisi> { await yanitla("paketOku") }
    func paketMedya(kimlik: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> {
        kilit.withLock { _paketMedya.append("\(kimlik)/\(anahtar.rawValue)") }
        return await yanitla("paketMedya")
    }
    func ajanModelleri() async -> ApiSonuc<AjanModelleri> { await yanitla("ajanModelleri") }
    func kanallar() async -> ApiSonuc<KanalListesi> { await yanitla("kanallar") }
    func yetenekler() async -> ApiSonuc<Yetenekler> { await yanitla("yetenekler") }
    func oncelik() async -> ApiSonuc<OncelikDurumu> { await yanitla("oncelik") }
    func oncelikAyarla(kip: String) async -> ApiSonuc<OncelikDurumu> { await yanitla("oncelikAyarla") }
    func uretimAyari() async -> ApiSonuc<UretimAyari> { await yanitla("uretimAyari") }
    func uretimAyarla(_ degisiklik: UretimAyariDegisikligi) async -> ApiSonuc<UretimAyari> { await yanitla("uretimAyarla") }
    func bakim() async -> ApiSonuc<BakimOzeti> { await yanitla("bakim") }
    func bakimTemizle(anahtarlar: [String], isler: [String]?) async -> ApiSonuc<BakimTemizlemeYaniti> {
        await yanitla("bakimTemizle")
    }
    func stiller() async -> ApiSonuc<StilListesi> { await yanitla("stiller") }
    func marka() async -> ApiSonuc<MarkaSeti> { await yanitla("marka") }
    func muzikKitapligi() async -> ApiSonuc<MuzikKitapligi> { await yanitla("muzikKitapligi") }
    func markaKaydet(_ g: MarkaGovdesi) async -> ApiSonuc<MarkaSeti> { await yanitla("markaKaydet") }
    func isStiliSec(ad: String, stil: String) async -> ApiSonuc<IsKaydi> { await yanitla("isStiliSec") }
    func isMuzigiSec(ad: String, muzik: String?, db: Double?, ofset: Double?) async -> ApiSonuc<IsKaydi> {
        await yanitla("isMuzigiSec")
    }
    func muzikAl(_ g: MuzikAlGovdesi) async -> ApiSonuc<MuzikKitapligi> { await yanitla("muzikAl") }
    func muzikSil(kimlik: String) async -> ApiSonuc<MuzikKitapligi> { await yanitla("muzikSil") }
    func ajanModelleriKaydet(genel: String?, asamalar: [String: String?]?) async -> ApiSonuc<AjanModelleri> {
        kilit.withLock { modelKayitlari.append(ModelKaydi(genel: genel, asamalar: asamalar)) }
        return await yanitla("ajanModelleriKaydet")
    }
    func olayIstegi(yol: OlayYolu, sonra: Int) -> URLRequest { URLRequest(url: URL(string: "http://127.0.0.1:1/")!) }
    func medyaURL(ad: String, anahtar: MedyaAnahtari) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func paketMedyaURL(kimlik: String, anahtar: MedyaAnahtari) -> URL { URL(string: "http://127.0.0.1:1/paket/\(kimlik)/\(anahtar.rawValue)")! }
    func medyaCerezi() -> HTTPCookie? { kilit.withLock { _medyaCerezi } }
    func medyaCereziAyarla(_ c: HTTPCookie?) { kilit.withLock { _medyaCerezi = c } }
    func olayKaynagi(yol: OlayYolu) -> OlayKaynagi? { kaynak }
}

/// Enjekte saat: `uyu` çağrıları kaydedilir ve `birak` ile (ya da iptalle) döner; gerçek bekleme yoktur.
final class SahteSaat: @unchecked Sendable {
    private struct Bekleyen { var id: Int; var sure: Duration; var c: CheckedContinuation<Void, Never> }
    private let kilit = NSLock()
    private var bekleyenler: [Bekleyen] = []
    private var _kayit: [Duration] = []
    private var sonId = 0

    var kayit: [Duration] { kilit.withLock { _kayit } }
    func kayitSayisi(_ d: Duration) -> Int { kilit.withLock { _kayit.filter { $0 == d }.count } }
    func bekleyen(_ d: Duration) -> Int { kilit.withLock { bekleyenler.filter { $0.sure == d }.count } }
    var toplamBekleyen: Int { kilit.withLock { bekleyenler.count } }

    var uyu: @Sendable (Duration) async -> Void { { [self] d in await self.bekle(d) } }

    func bekle(_ d: Duration) async {
        let id = kilit.withLock { () -> Int in sonId += 1; return sonId }
        await withTaskCancellationHandler {
            await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
                let hemen = kilit.withLock { () -> Bool in
                    _kayit.append(d)
                    if Task.isCancelled { return true }
                    bekleyenler.append(Bekleyen(id: id, sure: d, c: c))
                    return false
                }
                if hemen { c.resume() }
            }
        } onCancel: {
            let b = kilit.withLock { () -> Bekleyen? in
                guard let i = bekleyenler.firstIndex(where: { $0.id == id }) else { return nil }
                return bekleyenler.remove(at: i)
            }
            b?.c.resume()
        }
    }

    /// Bu süreyi bekleyen ilk uykuyu uyandırır.
    @discardableResult func birak(_ d: Duration) -> Bool {
        let b = kilit.withLock { () -> Bekleyen? in
            guard let i = bekleyenler.firstIndex(where: { $0.sure == d }) else { return nil }
            return bekleyenler.remove(at: i)
        }
        b?.c.resume()
        return b != nil
    }
}

final class SahteSimdi: @unchecked Sendable {
    private let kilit = NSLock()
    private var t = ContinuousClock.now
    var simdi: ContinuousClock.Instant { kilit.withLock { t } }
    func ilerlet(_ d: Duration) { kilit.withLock { t = t.advanced(by: d) } }
}

@MainActor
func yarat(_ n: Int = 40) async { for _ in 0..<n { await Task.yield() } }

func durumYaniti(disk: Double = 50, kilitli: Bool = false, calisan: String? = nil, bekleyenler: [String] = []) -> DurumYaniti {
    var d = durumOrnegi(calisan: calisan, bekleyenler: bekleyenler)
    d.diskBosGb = disk
    d.kilitli = kilitli
    return d
}
