import SwiftUI
import AppKit
import Testing
import StudyoCekirdek
@testable import ShortsStudyo

/// Yalnız `isOku` yanıtlayan sahte API (ShortsStudyoTests kendi başına durur).
private final class EkranAPI: StudyoAPI, @unchecked Sendable {
    private let kilit = NSLock()
    private var kuyruk: [IsYaniti] = []
    private var son: IsYaniti?
    private var _onay = 0
    var onayCagrisi: Int { kilit.withLock { _onay } }
    func sonraki(_ y: IsYaniti) { kilit.withLock { kuyruk.append(y) } }
    private static let yok = "yok"
    func oturumAc(belirtec: String) async -> ApiSonuc<Bos> { .tamam(durum: 200, veri: Bos()) }
    func durum() async -> ApiSonuc<DurumYaniti> { .hata(durum: 0, ileti: Self.yok) }
    func turler() async -> ApiSonuc<[TurBilgisi]> { .tamam(durum: 200, veri: []) }
    func kesifBaslat(oyunAdi: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func kesifOku(kimlik: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func oyunSec(kimlik: String, ad: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func turSec(kimlik: String, anahtar: String) async -> ApiSonuc<Kesif> { .hata(durum: 400, ileti: Self.yok) }
    func kesifKonuSec(kimlik: String, aday: String, ek: Bool?) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func kesifIptal(kimlik: String) async -> ApiSonuc<IptalYaniti> { .hata(durum: 400, ileti: Self.yok) }
    func isOku(ad: String) async -> ApiSonuc<IsYaniti> {
        kilit.withLock {
            if !kuyruk.isEmpty { son = kuyruk.removeFirst() }
            return son.map { .tamam(durum: 200, veri: $0) } ?? .hata(durum: 404, ileti: Self.yok)
        }
    }
    func metinDuzelt(ad: String, not: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func metinOnayla(ad: String, metin: String, taslakSha: String, uyarilariKabul: Bool) async -> ApiSonuc<IsKaydi> {
        kilit.withLock { _onay += 1 }
        return .hata(durum: 422, ileti: "test")
    }
    func durdur(ad: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func surdur(ad: String) async -> ApiSonuc<IsKaydi> { .hata(durum: 400, ileti: Self.yok) }
    func medya(ad: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: Self.yok) }
    func paketler() async -> ApiSonuc<PaketListesi> { .hata(durum: 404, ileti: Self.yok) }
    func paketOku(kimlik: String) async -> ApiSonuc<PaketAyrintisi> { .hata(durum: 404, ileti: Self.yok) }
    func paketMedya(kimlik: String, anahtar: MedyaAnahtari) async -> ApiSonuc<Data> { .hata(durum: 404, ileti: Self.yok) }
    func ajanModelleri() async -> ApiSonuc<AjanModelleri> { .hata(durum: 404, ileti: Self.yok) }
    func yetenekler() async -> ApiSonuc<Yetenekler> { .hata(durum: 404, ileti: Self.yok) }
    func oncelik() async -> ApiSonuc<OncelikDurumu> { .hata(durum: 404, ileti: Self.yok) }
    func oncelikAyarla(kip: String) async -> ApiSonuc<OncelikDurumu> { .hata(durum: 404, ileti: Self.yok) }
    func uretimAyari() async -> ApiSonuc<UretimAyari> { .hata(durum: 404, ileti: Self.yok) }
    func uretimAyarla(_ degisiklik: UretimAyariDegisikligi) async -> ApiSonuc<UretimAyari> { .hata(durum: 404, ileti: Self.yok) }
    func ajanModelleriKaydet(genel: String?, asamalar: [String: String?]?) async -> ApiSonuc<AjanModelleri> { .hata(durum: 400, ileti: Self.yok) }
    func olayIstegi(yol: OlayYolu, sonra: Int) -> URLRequest { URLRequest(url: URL(string: "http://127.0.0.1:1/")!) }
    func medyaURL(ad: String, anahtar: MedyaAnahtari) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func paketMedyaURL(kimlik: String, anahtar: MedyaAnahtari) -> URL { URL(string: "http://127.0.0.1:1/")! }
    func medyaCerezi() -> HTTPCookie? { nil }
}

private let ILK = "Ilk cumle. Ikinci cumle."

private func yanit(_ sha: String = "s1", _ metin: String = ILK, _ g: String = "g1") -> IsYaniti {
    let oyun = Oyun(ad: "Red Dead Redemption 2", kisaAd: "RDR2", takmaAdlar: [], yayinci: nil)
    let adimlar = Dictionary(uniqueKeysWithValues: Adim.allCases.map { ($0, AdimDurumu.bekliyor) })
    let k = IsKaydi(aday: "aday-1", oyun: oyun, tur: "gizem", baslik: "RDR2 gizemi", kesif: "k1", asama: .metinOnayi, durum: .bekliyor,
                    adimlar: adimlar, olusturma: "2026-11-23T10:00:00.000Z", guncelleme: g)
    let t = Taslak(cikti: MetinCiktisi(metin: metin, iddialar: [], kancaVaryantlari: ["Ilk cumle.", "Yeni kanca!"]), sha: sha)
    return IsYaniti(kayit: k, taslak: t)
}

@MainActor private func tara(_ v: NSView) -> [DuzTextView] { (v as? DuzTextView).map { [$0] } ?? v.subviews.flatMap { tara($0) } }

@MainActor private func bekleKosul(_ f: () -> Bool) async -> Bool {
    for _ in 0..<300 { if f() { return true }; try? await Task.sleep(for: .milliseconds(10)) }
    return false
}

/// Gerçek `MetinOnayiEkrani`, ekran dışı pencerede.
@MainActor
private final class Ekran {
    let api: EkranAPI
    let model: StudyoModeli
    let io: IsOturumu
    let pencere: EkransizPencere
    var o: MetinOnayiOturumu!
    var yakalanan: MetinOnayiOturumu?

    init(api: EkranAPI, model: StudyoModeli, io: IsOturumu, pencere: EkransizPencere, o: MetinOnayiOturumu?) {
        self.api = api; self.model = model; self.io = io; self.pencere = pencere; self.o = o
    }

    static func kur(_ y: IsYaniti, kayit: (sha: String, metin: String)? = nil) async -> Ekran {
        _ = NSApplication.shared
        let api = EkranAPI()
        let model = StudyoModeli(api: api, uyu: { _ in try? await Task.sleep(for: .seconds(3600)) })
        if let k = kayit { model.taslaklar.yaz("is-1", sha: k.sha, metin: k.metin) }
        api.sonraki(y)
        let io = model.isOturumu("is-1")
        io.baslat()
        _ = await bekleKosul { io.veri != nil }
        let pencere = EkransizPencere(boyut: CGSize(width: 900, height: 800))
        let kutu = Kutu()
        pencere.contentView = NSHostingView(rootView: MetinOnayiEkrani(isOturumu: io).environment(\.metinOturumuKancasi) { kutu.o = $0 })
        let e = Ekran(api: api, model: model, io: io, pencere: pencere, o: nil)
        await e.bekle()
        e.o = kutu.o
        return e
    }

    func bekle() async { for _ in 0..<6 { try? await Task.sleep(for: .milliseconds(30)) } }

    /// Düzenlenen metin kutusu (not ve salt okunur "Yeni taslak" hariç).
    var duzenleyici: DuzTextView {
        tara(pencere.contentView!).first { let e = $0.accessibilityLabel(); return e == "Metin" || e == "Senin düzenlemen" }!
    }

    func yeni(_ y: IsYaniti) async {
        api.sonraki(y)
        io.yukleyici.yenile()
        await bekle()
    }

    var bosKonum: NSRange { NSRange(location: NSNotFound, length: 0) }
}

@MainActor private final class Kutu { var o: MetinOnayiOturumu? }

/// `canliMetin` eski ağaçta kapanış, yenisinde değer: iki ağaçta da derlenen ortak okuyucu.
@MainActor private func canli(_ o: MetinOnayiOturumu) -> String? { o.canliMetin }

@MainActor @Suite(.serialized)
struct MetinOnayiEkraniTestleri {
    @Test func cakisma_gecislerinde_tek_duzenleyici_ve_canli_baglanti_korunur() async {
        let e = await Ekran.kur(yanit("yeni", "Sunucu metni."), kayit: ("eski", "Benim duzenlemem."))
        #expect(e.o.durum.cakisma)
        let once = e.duzenleyici
        #expect(canli(e.o) == "Benim duzenlemem.")
        e.o.yeniTaslagiAl()
        await e.bekle()
        #expect(!e.o.durum.cakisma)
        #expect(e.duzenleyici === once)                              // aynı düzenleyici örneği (odak/geri alma/bileşim korunur)
        #expect(canli(e.o) == e.duzenleyici.string && canli(e.o) == "Sunucu metni.")   // bağlantı kopmadı
        await e.yeni(yanit("s9", "Dokuzuncu.", "g9"))                // sunucu taslağı yine değişti: çakışmaya geri
        #expect(e.o.durum.cakisma)
        #expect(e.duzenleyici === once)
        #expect(canli(e.o) == "Sunucu metni.")
        e.pencere.contentView = nil
    }

    @Test func onay_canli_metin_modelle_ayrisirsa_gitmez_gecisten_sonra() async {
        let e = await Ekran.kur(yanit("yeni", "Sunucu metni."), kayit: ("eski", "Benim duzenlemem."))
        e.o.yeniTaslagiAl()
        await e.bekle()
        e.o.okudumDegistir(true)
        #expect(e.o.onaylaEtkin)
        e.o.onayla()
        _ = await bekleKosul { e.api.onayCagrisi == 1 }
        #expect(e.api.onayCagrisi == 1)                              // eşitken gider (denetim açık kalmadı)
        e.pencere.contentView = nil
    }

    @Test func bilesim_geri_alma_silme_ve_depolama_duzenlemesiyle_kapanirsa_bayrak_takilmaz() async {
        let e = await Ekran.kur(yanit())
        let t = e.duzenleyici
        e.pencere.makeFirstResponder(t)
        for (ad, islem) in [
            ("deleteBackward", { t.deleteBackward(nil) }),
            ("undo", { t.undoManager?.undo() }),
            ("depolama", { t.textStorage?.replaceCharacters(in: NSRange(location: 0, length: t.textStorage!.length), with: "RAW") }),
            ("unmark", { t.unmarkText() }),
        ] as [(String, () -> Void)] {
            t.unmarkText()
            t.setSelectedRange(NSRange(location: 0, length: 0))
            t.insertText("ab", replacementRange: e.bosKonum)
            t.setMarkedText("´", selectedRange: NSRange(location: 1, length: 0), replacementRange: e.bosKonum)
            _ = await bekleKosul { e.o.metinBilesimiAcik }
            #expect(e.o.metinBilesimiAcik, Comment(rawValue: ad))
            islem()
            await e.bekle()
            #expect(t.hasMarkedText() == e.o.metinBilesimiAcik, Comment(rawValue: "bayrak takıldı: \(ad)"))
            #expect(!t.hasMarkedText() ? tamEsit(t.string, e.o.durum.metin) : true, Comment(rawValue: "model≠görünüm: \(ad)"))
        }
        e.pencere.contentView = nil
    }

    @Test func bilesim_acikken_bunu_kullan_kapali() async {
        let e = await Ekran.kur(yanit())
        let t = e.duzenleyici
        e.pencere.makeFirstResponder(t)
        t.setMarkedText("kan", selectedRange: NSRange(location: 3, length: 0), replacementRange: e.bosKonum)
        await e.bekle()
        #expect(e.o.metinBilesimiAcik && !e.o.kancaEtkin)
        t.insertText("KAN", replacementRange: e.bosKonum)
        await e.bekle()
        #expect(!e.o.metinBilesimiAcik && e.o.kancaEtkin && tamEsit(t.string, e.o.durum.metin))
        e.pencere.contentView = nil
    }

    @Test func bilesim_sirasinda_yeni_taslak_alinamaz_commit_ustune_yazmaz() async {
        let e = await Ekran.kur(yanit("yeni", "Sunucu metni."), kayit: ("eski", "Benim duzenlemem."))
        let t = e.duzenleyici
        e.pencere.makeFirstResponder(t)
        t.setSelectedRange(NSRange(location: 0, length: 0))
        t.setMarkedText("kan", selectedRange: NSRange(location: 3, length: 0), replacementRange: e.bosKonum)
        await e.bekle()
        #expect(e.o.metinBilesimiAcik && e.o.durum.cakisma)
        e.o.yeniTaslagiAl()                                   // bileşim sürerken yutulur
        await e.bekle()
        t.insertText("KAN", replacementRange: e.bosKonum)     // bileşim kesinleşir
        await e.bekle()
        #expect(e.o.durum.cakisma && e.o.durum.temel == "eski")   // eski metin yeni taslağın sha'sına taşınmadı
        #expect(tamEsit(t.string, e.o.durum.metin) && t.string.hasPrefix("KAN"))
        e.o.yeniTaslagiAl()                                   // bileşim bitti: artık alınabilir
        await e.bekle()
        #expect(!e.o.durum.cakisma && e.duzenleyici.string == "Sunucu metni.")
        e.pencere.contentView = nil
    }

    @Test func bilesim_sirasinda_kanca_ve_model_degisimi_commiti_ezmez() async {
        let e = await Ekran.kur(yanit())
        let t = e.duzenleyici
        e.pencere.makeFirstResponder(t)
        t.setSelectedRange(NSRange(location: 0, length: 0))
        t.setMarkedText("kan", selectedRange: NSRange(location: 3, length: 0), replacementRange: e.bosKonum)
        await e.bekle()
        e.o.kancaKullan("Yeni kanca!")                         // bileşim sürerken yutulur
        await e.bekle()
        t.insertText("KAN", replacementRange: e.bosKonum)
        await e.bekle()
        #expect(tamEsit(t.string, e.o.durum.metin) && t.string.hasPrefix("KAN") && !t.string.contains("Yeni kanca!"))
        e.pencere.contentView = nil
    }
}
