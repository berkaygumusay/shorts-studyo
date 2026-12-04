import Foundation
import Observation

enum AnimasyonKanalBaglami {
    @TaskLocal static var kanalNesli: Int?
}

struct AnimasyonKanalBaglantisi<API: Sendable>: Sendable {
    let api: API
    private let nesil: Int?

    init(_ api: API) {
        self.api = api; nesil = (api as? Istemci)?.secimNesli
    }

    func iste<Veri: Sendable>(_ istek: @Sendable (API) async -> Veri) async -> Veri {
        await AnimasyonKanalBaglami.$kanalNesli.withValue(nesil) { await istek(api) }
    }
}

@MainActor
func animasyonBolumOlayAkisi(api: AnimasyonAPI, kimlik: String, yeniOlay: @escaping (Olay) -> Void) -> OlayAkisi? {
    guard let kaynak = api.olayKaynagi(yol: .bolum(kimlik)) else { return nil }
    let akis = OlayAkisi(kaynak: kaynak, gecmis: OlayGecmisi(), olayCozucu: { veri in
        let cozucu = JSONDecoder()
        cozucu.userInfo[Olay.animasyonAkisi] = true
        return try cozucu.decode(Olay.self, from: veri)
    })
    akis.yeniOlay = { olay in
        guard olay.tur != .motor || olay.ek == nil else { return }
        yeniOlay(olay)
    }
    return akis
}

@MainActor @Observable
public final class AnimasyonAnaOturumu {
    public private(set) var siniflar: [AnimasyonSinifi] = []
    public private(set) var sinif: AnimasyonSinifi?
    public private(set) var oneriler: [AnimasyonOnerisi] = []
    public private(set) var etkinlik: AnimasyonOnerisi?
    public private(set) var sorular: [String]?
    public var kapsam: [String: String] = [:]
    private var kapsamSerisi: String?
    public private(set) var plan: AnimasyonSerisi?
    public private(set) var hata: String?
    public private(set) var bekliyor = false
    private var oneriDurumu: AnimasyonOneriDurumu = .bos
    private var oneriSinifi: String?
    private var oneriNotu: String?
    private var oneriTakipte = false
    private var oneriCakismasi: (istenenSinif: String, eskiSunucu: Bool)?
    private(set) var arkaPlandakiOneri: OneriTakibi?

    struct OneriTakibi {
        let sinif: String?
        let baglanmaSinifi: String
        let baslangic: Date
        let baslatildiMs: Int64?
    }

    public var onerildi: Bool { oneriDurumu == .hazir }
    public var oneriSinifAdi: String? {
        oneriSinifi.map { kimlik in siniflar.first { $0.kimlik == kimlik }?.ad ?? kimlik }
    }
    public var bilgi: String? {
        if let oneriNotu { return oneriNotu }
        if !bekliyor, arkaPlandakiOneri != nil { return "Öneri arka planda sürüyor." }
        return nil
    }
    public var oneriTakipBaslangici: Date? { oneriTakipte ? arkaPlandakiOneri?.baslangic : nil }
    public var oneriEylemi: AnimasyonOneriEylemi? {
        guard let sinif, sinif.acik else { return nil }
        if arkaPlandakiOneri?.baglanmaSinifi == sinif.kimlik || oneriCakismasi?.istenenSinif == sinif.kimlik {
            return .takibeBaglan
        }
        if oneriDurumu == .hazir || oneriDurumu == .hata { return .yenidenOner }
        return .oner
    }
    public var kilitli: Bool { kilit() }
    public var kapsamHazir: Bool {
        guard let sorular, !sorular.isEmpty, kapsamSerisi != nil, etkinlik != nil else { return false }
        return sorular.allSatisfy {
            let yanit = (kapsam[$0] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return (1...2000).contains(yanit.utf16.count)
        }
    }

    @ObservationIgnored private let baglanti: AnimasyonKanalBaglantisi<AnimasyonAPI>
    @ObservationIgnored private let etkin: () -> Bool
    @ObservationIgnored private let kilit: () -> Bool
    @ObservationIgnored private let denemeSiniri: Int
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored private let simdi: () -> Date
    @ObservationIgnored private let yoklamaSimdi: () -> ContinuousClock.Instant

    public init(api: AnimasyonAPI, etkin: @escaping () -> Bool = { true }, kilit: @escaping () -> Bool = { false },
                denemeSiniri: Int = 100, uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
                simdi: @escaping () -> Date = { Date() },
                yoklamaSimdi: @escaping () -> ContinuousClock.Instant = { ContinuousClock.now }) {
        baglanti = AnimasyonKanalBaglantisi(api); self.etkin = etkin; self.kilit = kilit; self.denemeSiniri = min(100, max(0, denemeSiniri)); self.uyu = uyu
        self.simdi = simdi
        self.yoklamaSimdi = yoklamaSimdi
    }

    public func baslat() async {
        guard etkin(), !Task.isCancelled, !bekliyor else { return }
        bekliyor = true; hata = nil
        defer { bekliyor = false }
        let sonuc = await baglanti.iste { await $0.animasyonSiniflari() }
        guard etkin(), !Task.isCancelled else { return }
        siniflar = sonuc.veri?.siniflar ?? []
        hata = sonuc.hataIletisi
        guard sonuc.veri != nil else { return }
        await oneriDurumunuOku()
    }

    public func sinifSec(_ secim: AnimasyonSinifi) {
        guard etkin(), !bekliyor, secim.acik, siniflar.contains(secim), secim != sinif else { return }
        sinif = secim
        oneriler = []; oneriDurumu = .bos; oneriSinifi = nil; oneriNotu = nil
        kapsamiKapat()
    }

    public func kapsamiKapat() {
        guard !bekliyor else { return }
        etkinlik = nil; sorular = nil; kapsam = [:]; kapsamSerisi = nil; plan = nil; hata = nil
    }

    public func oner() async {
        guard etkin(), !Task.isCancelled, !bekliyor, let sinif, let eylem = oneriEylemi,
              eylem == .takibeBaglan || !kilitli else { return }
        kapsamiKapat()
        bekliyor = true; oneriNotu = nil
        defer { bekliyor = false }
        if eylem == .takibeBaglan {
            await oneriDurumunuOku(okumaNotu: "Öneri durumu okunamadı. Takibe yeniden bağlanabilirsin.")
            return
        }

        let baslangic = await baglanti.iste { await $0.animasyonOner(sinif: sinif.kimlik) }
        guard etkin(), !Task.isCancelled else { return }
        switch baslangic {
        case .sonuc(.tamam(_, let veri)):
            await oneriyiTakipEt(veri, eskiSinif: sinif.kimlik)
        case .sonuc(.hata(_, let ileti)):
            hata = ileti
        case .suruyor(let ileti, let eskiSunucu):
            oneriCakismasi = (sinif.kimlik, eskiSunucu)
            await oneriDurumunuOku(okumaNotu: ileti)
        }
    }

    private func oneriDurumunuOku(okumaNotu: String? = nil) async {
        let sonuc = await baglanti.iste { await $0.animasyonOnerileri() }
        guard etkin(), !Task.isCancelled else { return }
        guard let veri = sonuc.veri else { oneriNotu = okumaNotu; return }
        // Kodsuz 409 alan eski sunucu işin sınıfını hiç göndermeyebilir.
        // İstenen sınıf, yalnız tekrar bağlanma düğmesini bulmak için kullanılır.
        let eskiSinif = arkaPlandakiOneri?.sinif
        let baglanmaSinifi = eskiSinif == nil ? arkaPlandakiOneri?.baglanmaSinifi : nil
        let eskiCakismaSinifi = oneriCakismasi?.eskiSunucu == true ? oneriCakismasi?.istenenSinif : nil
        oneriCakismasi = nil
        await oneriyiTakipEt(veri, eskiSinif: eskiSinif, bilinmeyenSinifaBaglan: baglanmaSinifi ?? eskiCakismaSinifi)
    }

    private func oneriyiTakipEt(_ ilkKayit: AnimasyonOnerileri, eskiSinif: String?, bilinmeyenSinifaBaglan: String? = nil) async {
        guard oneriKaydiniUygula(ilkKayit, eskiSinif: eskiSinif, bilinmeyenSinifaBaglan: bilinmeyenSinifaBaglan) else { return }
        oneriTakipte = true
        defer { oneriTakipte = false }
        let sonuc = await yokla(oku: { [baglanti] in await baglanti.iste { await $0.animasyonOnerileri() } }) { kayit in
            oneriKaydiniUygula(kayit, eskiSinif: arkaPlandakiOneri?.sinif, bilinmeyenSinifaBaglan: bilinmeyenSinifaBaglan)
        }
        guard etkin(), !Task.isCancelled else { return }
        switch sonuc {
        case .zamanAsimi:
            oneriNotu = "Öneri hâlâ sürüyor. Takibe yeniden bağlanabilirsin."
        case .yanit(let yanit):
            if let mesaj = yanit.hataIletisi { hata = mesaj }
        case .iptal:
            break
        }
    }

    private func oneriKaydiniUygula(_ kayit: AnimasyonOnerileri, eskiSinif: String?, bilinmeyenSinifaBaglan: String?) -> Bool {
        let kimlik = kayit.sinif ?? eskiSinif
        let kaydinSinifi = siniflar.first { $0.kimlik == kimlik }
        let durum = kayit.oneriDurumu
        oneriDurumu = durum
        switch durum {
        case .sirada, .calisiyor:
            oneriler = []; oneriSinifi = nil
            if kimlik == nil, let bilinmeyenSinifaBaglan {
                oneriNotu = "Süren öneri araştırmasının sınıfı bilinmiyor."
                arastirmaBaslangiciniKaydet(sinif: nil, baglanmaSinifi: bilinmeyenSinifaBaglan, baslatildiMs: kayit.baslatildiMs)
                return true
            }
            guard let kaydinSinifi, kaydinSinifi.acik else {
                arkaPlandakiOneri = nil
                let ad = kaydinSinifi?.ad ?? kimlik ?? "bilinmiyor"
                oneriNotu = "Öneri araştırmasının sınıfı kullanılamıyor (\(ad))."
                return false
            }
            if let sinif, sinif != kaydinSinifi {
                oneriNotu = "Şu an \(kaydinSinifi.ad) için öneri araştırılıyor."
            }
            sinif = kaydinSinifi
            arastirmaBaslangiciniKaydet(sinif: kaydinSinifi.kimlik, baglanmaSinifi: kaydinSinifi.kimlik, baslatildiMs: kayit.baslatildiMs)
            return true
        case .hazir, .hata:
            sinif = kaydinSinifi
            oneriSinifi = kimlik
            oneriler = durum == .hazir ? kayit.oneriler : []
            hata = durum == .hata ? (kayit.hata ?? "Öneri araştırması tamamlanamadı.") : nil
        case .bos, .bilinmiyor:
            oneriler = []; oneriSinifi = nil
        }
        arkaPlandakiOneri = nil; oneriNotu = nil
        return false
    }

    private func arastirmaBaslangiciniKaydet(sinif: String?, baglanmaSinifi: String, baslatildiMs: Int64?) {
        let onceki = arkaPlandakiOneri.flatMap { $0.sinif == sinif && $0.baglanmaSinifi == baglanmaSinifi ? $0 : nil }
        let sunucuAni = baslatildiMs ?? onceki?.baslatildiMs
        if let onceki, onceki.baslatildiMs == sunucuAni { return }

        let an = simdi()
        let baslangic = sunucuAni.flatMap { ms -> Date? in
            guard ms >= 0 else { return nil }
            let tarih = Date(timeIntervalSince1970: Double(ms) / 1_000)
            return tarih <= an ? tarih : nil
        }
        arkaPlandakiOneri = OneriTakibi(sinif: sinif, baglanmaSinifi: baglanmaSinifi, baslangic: baslangic ?? an,
                                       baslatildiMs: sunucuAni)
    }

    public func kapsamiBaslat(_ secim: AnimasyonOnerisi) async {
        guard etkin(), !kilitli, !bekliyor, sinif?.acik == true, oneriler.contains(secim) else { return }
        etkinlik = secim; sorular = nil; kapsam = [:]; kapsamSerisi = nil; plan = nil
        await seriBaslat(yanitlar: [:], soruBekleniyor: true)
    }

    public func planiOlustur() async {
        guard kapsamHazir, let sorular else { return }
        var yanitlar: [String: String] = [:]
        for soru in sorular {
            yanitlar[soru] = kapsam[soru]?.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        await seriBaslat(yanitlar: yanitlar, soruBekleniyor: false)
    }

    private func seriBaslat(yanitlar: [String: String], soruBekleniyor: Bool) async {
        guard etkin(), !Task.isCancelled, !kilitli, !bekliyor, let sinif, sinif.acik, let etkinlik else { return }
        bekliyor = true; hata = nil
        defer { bekliyor = false }
        let baslangic = await baglanti.iste { await $0.animasyonSeriBaslat(sinif: sinif.kimlik, etkinlik: etkinlik.etkinlik, kapsam: yanitlar) }
        guard etkin(), !Task.isCancelled else { return }
        guard let seri = baslangic.veri else { hata = baslangic.hataIletisi; return }
        if !soruBekleniyor, seri.seri != kapsamSerisi {
            kapsamiYenidenIste()
            return
        }
        let sonuc = await yokla(oku: { [baglanti] in await baglanti.iste { await $0.animasyonSeriOku() } }) { yanit in
            yanit.seri == seri.seri && !["soru_bekliyor", "hazir", "hata", "onaylandi"].contains(yanit.durum)
        }
        guard etkin(), !Task.isCancelled else { return }
        let yanit: ApiSonuc<AnimasyonSerisi>
        switch sonuc {
        case .iptal: return
        case .zamanAsimi: hata = "Hazırlık zaman aşımına uğradı."; return
        case .yanit(let okuma): yanit = okuma
        }
        guard let veri = yanit.veri else { hata = yanit.hataIletisi; return }
        guard veri.seri == seri.seri else { kapsamiYenidenIste(); return }
        switch veri.durum {
        case "hata":
            hata = "Seri planı hazırlanamadı."
        case "soru_bekliyor" where soruBekleniyor && !veri.sorular.isEmpty:
            var benzersiz: Set<String> = []
            sorular = veri.sorular.filter { benzersiz.insert($0).inserted }
            kapsamSerisi = seri.seri
        case "hazir", "onaylandi":
            if veri.plan?.bolumler.isEmpty == false { plan = veri }
            else { hata = "Seri planında bölüm yok." }
        default:
            hata = "Seri beklenen aşamada değil."
        }
    }

    private func kapsamiYenidenIste() {
        sorular = nil; kapsam = [:]; kapsamSerisi = nil
        hata = "Etkin seri değişti. Kapsam sorularını yeniden iste."
    }

    private func yokla<Veri: Sendable>(oku: @escaping @Sendable () async -> ApiSonuc<Veri>,
                                      devam: (Veri) -> Bool) async -> OkumaSonucu<Veri> {
        let son = yoklamaSimdi() + .seconds(300)
        for _ in 0..<denemeSiniri {
            let kalan = son - yoklamaSimdi()
            guard kalan > .zero else { break }
            await uyu(min(.seconds(3), kalan))
            guard etkin(), !Task.isCancelled else { return .iptal }
            let okumaSuresi = son - yoklamaSimdi()
            guard okumaSuresi > .zero else { break }
            switch await zamanAsimliOku(zamanAsimi: okumaSuresi, uyu: { try? await Task.sleep(for: $0) }, oku) {
            case .iptal: return .iptal
            case .zamanAsimi: return .zamanAsimi
            case .yanit(let yanit):
                guard etkin(), !Task.isCancelled else { return .iptal }
                if let veri = yanit.veri, devam(veri) { continue }
                return .yanit(yanit)
            }
        }
        return .zamanAsimi
    }
}

@MainActor @Observable
public final class SeriOturumu {
    public let kimlik: String
    public private(set) var plan: AnimasyonSerisi?
    public private(set) var cikarilan: Set<Int> = []
    public private(set) var onayAcik = false
    public private(set) var onaylandi = false
    public var yazilan = ""
    public private(set) var hata: String?
    public private(set) var bekliyor = false
    public var kilitli: Bool { kilit() }
    public var secilebilir: Bool {
        guard let plan, plan.durum == "hazir", plan.plan?.bolumler.isEmpty == false else { return false }
        return etkin() && !kilitli && !bekliyor && !onaylandi
    }
    public var onaylanabilir: Bool { secilebilir && (plan?.plan?.bolumler.contains { !cikarilan.contains($0.sira) } == true) }
    public var imzaGecerli: Bool { onayAcik && onaylanabilir && seriOnayiTutar(yazilan: yazilan, seri: kimlik) }

    @ObservationIgnored private let baglanti: AnimasyonKanalBaglantisi<AnimasyonAPI>
    @ObservationIgnored private let etkin: () -> Bool
    @ObservationIgnored private let kilit: () -> Bool
    @ObservationIgnored private let yenile: () -> Void

    public init(api: AnimasyonAPI, kimlik: String, etkin: @escaping () -> Bool = { true }, kilit: @escaping () -> Bool = { false },
                yenile: @escaping () -> Void = {}) {
        baglanti = AnimasyonKanalBaglantisi(api); self.kimlik = kimlik; self.etkin = etkin; self.kilit = kilit; self.yenile = yenile
    }

    public func baslat() async {
        guard etkin(), !bekliyor, Istemci.adGecerli(kimlik) else { return }
        bekliyor = true; hata = nil
        defer { bekliyor = false }
        let sonuc = await baglanti.iste { await $0.animasyonSeriOku() }
        guard etkin(), !Task.isCancelled else { return }
        plan = nil; hata = sonuc.hataIletisi
        if let veri = sonuc.veri {
            if veri.seri == kimlik { plan = veri }
            else { hata = "Kanalın etkin serisi değişti." }
        }
        cikarilan = []; yazilan = ""; onayAcik = false
    }

    public func cikar(_ sira: Int, secim: Bool) {
        guard !onayAcik, secilebilir, plan?.plan?.bolumler.contains(where: { $0.sira == sira }) == true else { return }
        if secim { cikarilan.insert(sira) } else { cikarilan.remove(sira) }
    }

    public func seriOnayiniAc() {
        guard onaylanabilir else { return }
        onayAcik = true; yazilan = ""; hata = nil
    }

    public func onayiKapat() {
        guard !bekliyor else { return }
        onayAcik = false; yazilan = ""
    }

    public func seriOnayiniGonder() async {
        guard imzaGecerli else { return }
        bekliyor = true; hata = nil
        defer { bekliyor = false }
        let onay = yazilan, cikarilan = self.cikarilan.sorted()
        let sonuc = await baglanti.iste { [kimlik] in await $0.animasyonSeriOnayla(seri: kimlik, onay: onay, cikarilan: cikarilan) }
        guard etkin() else { return }
        if sonuc.veri?.seri == kimlik { onaylandi = true; onayAcik = false; yazilan = ""; yenile() }
        else { hata = sonuc.hataIletisi ?? "Seri kimliği eşleşmiyor." }
    }
}

@MainActor @Observable
public final class BolumOturumu {
    public let kimlik: String
    public private(set) var bolum: AnimasyonBolumu?
    public private(set) var hata: String?
    public private(set) var okuyor = false
    public private(set) var bekliyor = false
    public private(set) var stilOnayi: AnimasyonStilOnerisi?
    public private(set) var metinOnayi: AnimasyonMetni?
    public private(set) var sesTekrarOnayi: AnimasyonMetni?
    public private(set) var muzikTekrarOnayi: String?
    public private(set) var muzikler: [MuzikParcasi] = []
    public private(set) var muzikHatasi: String?
    public var olaylar: [Olay] { akis?.olaylar ?? [] }
    public var bagli: Bool { akis?.bagli == true }
    public var ilerlemeYuzdesi: Double? { akis?.canli.ilerleme?.deger.yuzde }
    public var kalanSureTahmini: CanliSureTahmini? { akis?.canli.ilerleme?.kalanSure }
    public var kilitli: Bool { kilit() }
    public var stilSecilebilir: Bool { yazilabilir && bolum?.stilOnayiBekliyor == true && !stilGonderildi }
    public var metinSecilebilir: Bool {
        yazilabilir && metinGonderildi == nil && metinOnayiGonderilebilir(bolum: bolum, istekSuruyor: bekliyor, kilitli: kilitli)
    }
    public var metinDuzeltilebilir: Bool {
        yazilabilir && metinGonderildi == nil && bolum?.asama == "ucret" && bolum?.stil.secim != nil &&
            ["hazir", "hata"].contains(bolum?.durum ?? "")
    }
    public var muzikSecilebilir: Bool { yazilabilir && bolum?.muzikDegistirilebilir == true }
    public var ucretsizSurdurulebilir: Bool {
        yazilabilir && bolum?.yapimDurdu == true && bolum?.adimDurumu("ses") == "bitti"
    }
    public var sesTekrarOnayiAcilabilir: Bool { yazilabilir && bolum?.sesTekrariGerekli == true }
    public var sesTekrarOnaylanabilir: Bool { sesTekrarOnayiAcilabilir && bolum?.metin.guncelUcretVar == true }
    public var youtubePaketGuncel: Bool { acik && etkin() && kayitGuncel && !okuyor && !bekliyor && bolum?.youtubeTeslimiHazir == true }
    private var yazilabilir: Bool { acik && etkin() && !kilitli && !bekliyor && !okuyor && kayitGuncel }
    private var kayitGuncel = false
    private var metinGonderildi: AnimasyonMetni?
    private var stilGonderildi = false
    private var yenidenOkunacak = false

    @ObservationIgnored private let baglanti: AnimasyonKanalBaglantisi<AnimasyonAPI>
    @ObservationIgnored private let kanal: String?
    @ObservationIgnored private let etkin: () -> Bool
    @ObservationIgnored private let kilit: () -> Bool
    @ObservationIgnored private let akisAcik: Bool
    @ObservationIgnored private var akis: OlayAkisi?
    @ObservationIgnored private var acik = false
    @ObservationIgnored private var nesil = 0
    @ObservationIgnored nonisolated(unsafe) private var okumaGorevi: Task<Void, Never>?

    public init(api: AnimasyonAPI, kimlik: String, kanal: String? = nil, akisAcik: Bool = true, etkin: @escaping () -> Bool = { true },
                kilit: @escaping () -> Bool = { false }) {
        baglanti = AnimasyonKanalBaglantisi(api); self.kimlik = kimlik; self.kanal = kanal
        self.akisAcik = akisAcik; self.etkin = etkin; self.kilit = kilit
    }

    deinit { okumaGorevi?.cancel() }

    public func baslat() async {
        guard !acik, etkin() else { return }
        acik = true
        if akisAcik, akis == nil {
            akis = animasyonBolumOlayAkisi(api: baglanti.api, kimlik: kimlik) { [weak self] _ in
                self?.olayGeldi()
            }
        }
        akis?.baslat()
        await yenile()
    }

    public func durdur() {
        acik = false; nesil += 1; okuyor = false; kayitGuncel = false; yenidenOkunacak = false
        okumaGorevi?.cancel(); okumaGorevi = nil; akis?.durdur()
        stilOnayi = nil; metinOnayi = nil; sesTekrarOnayi = nil; muzikTekrarOnayi = nil
    }

    private func olayGeldi() {
        yenidenOkunacak = true; kayitGuncel = false
        okumaPlanla()
    }

    private func okumaPlanla() {
        guard acik, etkin(), yenidenOkunacak, !okuyor, !bekliyor, okumaGorevi == nil else { return }
        okumaGorevi = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(500))
            guard let self, !Task.isCancelled else { return }
            self.okumaGorevi = nil
            await self.yenile()
        }
    }

    public func yenile() async {
        guard acik, etkin() else { return }
        guard !bekliyor, !okuyor else { yenidenOkunacak = true; return }
        await bolumuOku()
    }

    private func bolumuOku() async {
        nesil += 1; let benim = nesil
        okuyor = true; yenidenOkunacak = false
        defer { if nesil == benim { okuyor = false; okumaPlanla() } }
        let sonuc = await baglanti.iste { [kimlik] in await $0.animasyonBolumOku(bolum: kimlik) }
        guard acik, etkin(), nesil == benim, !Task.isCancelled else { return }
        guard let veri = sonuc.veri, veri.bolum == kimlik, kanal == nil || kanal == veri.kanal else {
            kayitGuncel = false; stilOnayi = nil; metinOnayi = nil; sesTekrarOnayi = nil; muzikTekrarOnayi = nil
            if hata == nil { hata = sonuc.hataIletisi ?? "Bölüm kimliği eşleşmiyor." }
            return
        }
        if let metinOnayi, !veri.metinOnayiBekliyor || veri.metin != metinOnayi {
            self.metinOnayi = nil; hata = "Metin ya da ücret tahmini değişti. Güncel metni yeniden incele."
        }
        if let sesTekrarOnayi, !veri.sesTekrariGerekli || veri.metin != sesTekrarOnayi {
            self.sesTekrarOnayi = nil
            hata = "Ses adımı ya da ücret tahmini değişti. Güncel durumu yeniden incele."
        }
        if let stilOnayi, !veri.stilOnayiBekliyor || !veri.stil.oneriler.contains(stilOnayi) { self.stilOnayi = nil }
        if !veri.muzikDegistirilebilir { muzikTekrarOnayi = nil }
        if metinGonderildi != veri.metin { metinGonderildi = nil }
        bolum = veri; kayitGuncel = !yenidenOkunacak
    }

    public func stilOnayiniAc(_ stil: AnimasyonStilOnerisi) {
        guard stilSecilebilir, bolum?.stil.oneriler.contains(stil) == true, animasyonStilKimligiGecerli(stil.id) else { return }
        stilOnayi = stil; hata = nil
    }

    public func metinOnayiniAc() {
        guard metinSecilebilir else { return }
        metinOnayi = bolum?.metin; hata = nil
    }

    public func onaylariKapat() {
        guard !bekliyor else { return }
        stilOnayi = nil; metinOnayi = nil; sesTekrarOnayi = nil; muzikTekrarOnayi = nil
    }

    public func stilOnayiniGonder() async {
        guard stilSecilebilir, let stilOnayi, bolum?.stil.oneriler.contains(stilOnayi) == true else { return }
        bekliyor = true; hata = nil; self.stilOnayi = nil
        defer { bekliyor = false; okumaPlanla() }
        let sonuc = await baglanti.iste { [kimlik] in await $0.animasyonStilSec(bolum: kimlik, id: stilOnayi.id) }
        guard acik, etkin() else { return }
        hata = sonuc.hataIletisi
        if sonuc.veri?.secim.id == stilOnayi.id { stilGonderildi = true }
        await bolumuOku()
    }

    public func metinOnayiniGonder() async {
        guard metinSecilebilir, let metinOnayi, let sha = metinOnayi.onaySha(guncel: bolum?.metin) else { return }
        bekliyor = true; hata = nil; self.metinOnayi = nil
        defer { bekliyor = false; okumaPlanla() }
        let sonuc = await baglanti.iste { [kimlik] in await $0.animasyonMetinOnayla(bolum: kimlik, sha: sha) }
        guard acik, etkin() else { return }
        switch sonuc {
        case .metinDegisti: hata = "Metin değişti. Güncel metni yeniden incele ve onayla."
        case .sonuc(let yanit):
            hata = yanit.hataIletisi
            if yanit.veri?.kabul == true { metinGonderildi = metinOnayi }
        }
        await bolumuOku()
    }

    public func metinDuzelt(not: String) async {
        let duzeltme = not.trimmingCharacters(in: .whitespacesAndNewlines)
        guard metinDuzeltilebilir, (1...500).contains(duzeltme.utf16.count), let onceki = bolum?.metin else { return }
        bekliyor = true; hata = nil; metinOnayi = nil
        defer { bekliyor = false; okumaPlanla() }
        let sonuc = await baglanti.iste { [kimlik] in await $0.animasyonMetinDuzelt(bolum: kimlik, not: duzeltme) }
        guard acik, etkin() else { return }
        hata = sonuc.hataIletisi
        if sonuc.veri?.kabul == true { metinGonderildi = onceki }
        await bolumuOku()
    }

    public func sesTekrarOnayiniAc() {
        guard sesTekrarOnayiAcilabilir else { return }
        sesTekrarOnayi = bolum?.metin
        hata = nil
    }

    public func sesTekrarOnayiniGonder() async {
        guard sesTekrarOnaylanabilir, let sesTekrarOnayi,
              let sha = sesTekrarOnayi.onaySha(guncel: bolum?.metin) else { return }
        await yapimiSurdur(sha: sha)
    }

    public func ucretsizSurdur() async {
        guard ucretsizSurdurulebilir else { return }
        await yapimiSurdur(sha: nil)
    }

    private func yapimiSurdur(sha: String?) async {
        bekliyor = true; hata = nil; sesTekrarOnayi = nil
        defer { bekliyor = false; okumaPlanla() }
        let sonuc = await baglanti.iste { [kimlik] in await $0.animasyonSurdur(bolum: kimlik, sha: sha) }
        guard acik, etkin() else { return }
        hata = sonuc.hataIletisi
        await bolumuOku()
    }

    public func muzikleriOku() async {
        guard acik, etkin() else { return }
        let sonuc = await baglanti.iste { await $0.muzikKitapligi() }
        guard acik, etkin(), !Task.isCancelled else { return }
        muzikler = sonuc.veri?.ogeler.filter(\.isteSecilebilir) ?? []
        muzikHatasi = sonuc.hataIletisi
    }

    public func muzikSec(kimlik: String) async { await muzigiYaz(kimlik: kimlik, tekrarIzin: nil) }

    public func muzikTekrarOnayiniAc(kimlik: String) {
        guard muzikSecilebilir, muzikler.contains(where: { $0.kimlik == kimlik }) else { return }
        muzikTekrarOnayi = kimlik; hata = nil
    }

    public func muzikTekrarOnayiniGonder() async {
        guard let muzikTekrarOnayi else { return }
        await muzigiYaz(kimlik: muzikTekrarOnayi, tekrarIzin: true)
    }

    private func muzigiYaz(kimlik: String, tekrarIzin: Bool?) async {
        guard muzikSecilebilir, muzikler.contains(where: { $0.kimlik == kimlik }) else { return }
        bekliyor = true; hata = nil; muzikTekrarOnayi = nil
        defer { bekliyor = false; okumaPlanla() }
        let sonuc = await baglanti.iste { [bolum = self.kimlik] in await $0.animasyonMuzikSec(bolum: bolum, kimlik: kimlik, tekrarIzin: tekrarIzin) }
        guard acik, etkin() else { return }
        hata = sonuc.hataIletisi
        await bolumuOku()
    }

    public func medya(_ anahtar: String) async -> Data? {
        guard etkin(), bolum?.medyaVar(anahtar) == true else { return nil }
        let sonuc = await baglanti.iste { [kimlik] in await $0.animasyonMedya(bolum: kimlik, anahtar: anahtar) }
        return etkin() && !Task.isCancelled ? sonuc.veri : nil
    }

    public func videoURL(_ anahtar: String) -> URL? {
        guard etkin(), bolum?.medyaVar(anahtar) == true else { return nil }
        return baglanti.api.animasyonMedyaURL(bolum: kimlik, anahtar: anahtar)
    }
}
