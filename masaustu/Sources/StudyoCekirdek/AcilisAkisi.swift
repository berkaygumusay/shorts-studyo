import Foundation
import Observation

/// `AcilisAkisi`'nın gördüğü süreç yüzeyi (testte sahte; üretimde `SunucuSureci`).
public protocol SunucuSureciArayuzu: Sendable {
    func baslat() -> AsyncStream<SunucuOlayi>
    func durdur() async
}

extension SunucuSureci: SunucuSureciArayuzu {}

/// Uygulama açılışı: depo → kip → ortam → süreç → `.hazir` olayı → `oturumAc` → `StudyoModeli.baslat()`.
/// Görünüm yoktur; bütün dikişler (süreç, istemci, model, dizin denetimi) enjekte edilir.
///
/// Yarışlar: her deneme kendi olay kanalını ve bir nesil numarasını taşır; eski denemenin olayı yeni denemeye
/// ulaşmaz. `kapat()` sticky'dir (kapandıktan sonra `baslat`/`yenidenDene` etkisizdir) ve hiçbir yol
/// kapatmadan sonra `.hazir`'a götürmez. Belirteç yalnız `oturumAc` çağrısının süresince bir yerel değişkende
/// yaşar; hiçbir özellikte, hata iletisinde ya da günlükte yer almaz.
@MainActor @Observable
public final class AcilisAkisi {
    public enum Asama: Equatable, Sendable {
        case basliyor
        case hazir
        case acilamadi(AcilisHatasi)
        case durdu(AcilisHatasi)
        /// `kapat()` sonrası: çıkış sürüyor; hata ekranı ya da yeniden deneme gösterilmez.
        case kapandi
    }

    public static let BEKLENMEDIK_KAPANIS = "Sunucu beklenmedik biçimde kapandı."

    public private(set) var asama: Asama = .basliyor
    public private(set) var model: StudyoModeli?
    public private(set) var istemci: StudyoAPI?
    /// Bu sunucu bağlantısına bağlı tek `AjanModelleriModeli`: sunucu hazır olunca oluşur, aynı bağlantı boyunca aynı nesne kalır,
    /// durdu/yeniden deneme/kapanışta bırakılır (yeni bağlantıya yeni nesne). Yüklemeyi (`yukle()`) görünüm tetikler.
    public private(set) var ajanModelleri: AjanModelleriModeli?
    /// Uygulama ömrü boyunca tek depo: sunucu çökse de yeni modeller aynı taslakları görür.
    @ObservationIgnored public let taslaklar: TaslakDeposu

    /// Çıkışta sorulur mu: yalnız sunucu hazırken ve modelin kendi kuralı söylüyorsa (ikinci bir ilke yok).
    public var cikisSorulmali: Bool { asama == .hazir && (model?.cikisSorulmali ?? false) }

    @ObservationIgnored private let depo: URL?
    public var depoDizini: URL? { depo }
    /// Sır geçişi, sunucu açılmadan da motorun kullandığı Cartesia ayarını okuyabilir.
    public var motorAyarDosyasi: URL? {
        guard let depo else { return nil }
        guard let yol = ortam["MOTOR_DEPO"], !yol.isEmpty else { return depo.appendingPathComponent("ayar.json") }
        let kok = yol.hasPrefix("/") ? URL(fileURLWithPath: yol, isDirectory: true) : depo.appendingPathComponent(yol, isDirectory: true)
        return kok.appendingPathComponent("ayar.json")
    }
    @ObservationIgnored private let ortam: [String: String]
    @ObservationIgnored private let ayarlar: StudyoAyarlari
    @ObservationIgnored private let ev: String
    @ObservationIgnored private let dizinVar: (URL) -> Bool
    @ObservationIgnored private let surecUret: (SunucuKomutu) -> SunucuSureciArayuzu
    @ObservationIgnored private let istemciUret: (URL) -> StudyoAPI
    @ObservationIgnored private let modelUret: ((StudyoAPI, TaslakDeposu) -> StudyoModeli)?
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored private let ciktiBeklemesi: Duration
    @ObservationIgnored private var durdurmaGorevi: Task<Void, Never>?

    @ObservationIgnored private var nesil = 0
    /// Sunucu çökünce bırakılan modelin açık rotası: yeniden denemede yeni model aynı ekranda açılır.
    @ObservationIgnored private var tasinanRota: Rota?
    @ObservationIgnored private var basladi = false
    @ObservationIgnored private var kapaniyor = false
    @ObservationIgnored private var calisGorevi: Task<Void, Never>?
    @ObservationIgnored private var kapatGorevi: Task<Void, Never>?
    @ObservationIgnored private var aktifSurec: SunucuSureciArayuzu?
    @ObservationIgnored private var acilisBekleyenleri: [CheckedContinuation<Void, Never>] = []

    public init(depo: URL?, ortam: [String: String], ayarlar: StudyoAyarlari,
                ev: String = NSHomeDirectory(),
                dizinVar: ((URL) -> Bool)? = nil,
                surecUret: @escaping (SunucuKomutu) -> SunucuSureciArayuzu,
                istemciUret: @escaping (URL) -> StudyoAPI,
                taslaklar: TaslakDeposu? = nil,
                ciktiBeklemesi: Duration = .seconds(3),
                uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) },
                modelUret: ((StudyoAPI, TaslakDeposu) -> StudyoModeli)? = nil) {
        self.taslaklar = taslaklar ?? TaslakDeposu()
        self.ciktiBeklemesi = ciktiBeklemesi
        self.uyu = uyu
        self.depo = depo
        self.ortam = ortam
        self.ayarlar = ayarlar
        self.ev = ev
        self.dizinVar = dizinVar ?? Self.dizinMi
        self.surecUret = surecUret
        self.istemciUret = istemciUret
        self.modelUret = modelUret
    }

    private static func dizinMi(_ u: URL) -> Bool {
        var d: ObjCBool = false
        return FileManager.default.fileExists(atPath: u.path, isDirectory: &d) && d.boolValue
    }

    // MARK: genel

    /// Açılış çözülene (`.hazir` / `.acilamadi`) dek döner. Tek kullanımlık; tekrar çağrı çalışan denemeyi bekler.
    public func baslat() async {
        guard !kapaniyor else { return }
        if !basladi {
            basladi = true
            denemeBaslat()
        }
        await acilisiBekle()
    }

    /// Yalnız `.acilamadi`/`.durdu` ve `yenidenDenenebilir` hatada yeni bir deneme açar. Açılış sürerken gelen
    /// çağrılar o denemeyi bekler (ikinci süreç açılmaz).
    public func yenidenDene() async {
        guard !kapaniyor else { return }
        if calisGorevi != nil, asama == .basliyor {
            await acilisiBekle()
            return
        }
        func yenidenDenenebilir() -> Bool {
            switch asama {
            case .acilamadi(let h), .durdu(let h): return h.yenidenDenenebilir
            case .basliyor, .hazir, .kapandi: return false
            }
        }
        func uygun() -> Bool { !kapaniyor && calisGorevi == nil && yenidenDenenebilir() }
        // Hata zaten görünür ama eski deneme hâlâ sürecini durduruyor: tıklama düşmez, o görev bitince sürer.
        if let eski = calisGorevi, yenidenDenenebilir() { await eski.value }
        guard uygun() else { return }
        // Eski sürecin (ve artıklarının) durduğundan emin olmadan yenisi açılmaz; bu aralıkta kapat/başka çağrı olabilir.
        await surecDurdur()
        guard uygun() else {
            if calisGorevi != nil, asama == .basliyor { await acilisiBekle() }
            return
        }
        denemeBaslat()
        await acilisiBekle()
    }

    /// Model yoklamasını durdurur, sonra süreci durdurur. Eşzamanlı çağıranların hepsi tamamlanmayı bekler.
    public func kapat() async {
        if kapatGorevi == nil {
            kapaniyor = true
            kapatGorevi = Task { @MainActor [self] in await kapatYap() }
        }
        await kapatGorevi?.value
    }

    // MARK: kapatma

    private func kapatYap() async {
        nesil += 1   // uçuştaki her denemenin sonucu artık eskidir
        asamaAyarla(.kapandi)   // çıkış başlar başlamaz: ne hazır ne yeniden deneme görünür
        model?.durdur()
        let gorev = calisGorevi
        gorev?.cancel()
        await surecDurdur()
        await gorev?.value
        modeliBirak()
        calisGorevi = nil
        bekleyenleriSal()
    }

    /// Süreç başına tek, yapılandırılmamış durdurma görevi: iptalden etkilenmez, her yol aynısını bekler (merdiven bir kez).
    private func surecDurdur() async {
        guard let surec = aktifSurec else { return }
        if durdurmaGorevi == nil { durdurmaGorevi = Task { await surec.durdur() } }
        await durdurmaGorevi?.value
    }

    // MARK: deneme

    private func denemeBaslat() {
        nesil += 1
        let n = nesil
        modeliBirak()
        asamaAyarla(.basliyor)
        calisGorevi?.cancel()
        calisGorevi = Task { @MainActor [self] in await calis(n) }
    }

    private enum Ic: Sendable {
        case surec(SunucuOlayi)
        case akisBitti
        case oturum(ApiSonuc<Bos>)
        case ciktiSuresiDoldu
    }

    private enum Evre { case surecBekliyor, oturum, oturumHatasi, hazir }

    private func calis(_ n: Int) async {
        await calisIc(n)
        if n == nesil {
            calisGorevi = nil
            bekleyenleriSal()
        }
    }

    private func calisIc(_ n: Int) async {
        func gecerli() -> Bool { n == nesil && !kapaniyor && !Task.isCancelled }
        func bitir(_ a: Asama) { if gecerli() { asamaAyarla(a) } }

        guard let depo, dizinVar(depo) else {
            return bitir(.acilamadi(AcilisHatasi(tur: .depoYok, ileti: "Depo bulunamadı; Info.plist > StudyoDepo ya da STUDYO_DEPO denetle.")))
        }
        let kip: SunucuKipi
        switch sunucuKipiCoz(ortam) {
        case .failure(let h): return bitir(.acilamadi(h))
        case .success(let k): kip = k
        }
        let cocuk = cocukOrtami(surec: ortam, ayarlar: ayarlar, depo: depo, ev: ev, kip: kip)
        let komut = kip == .duman ? SunucuKomutu.duman(depo: depo, ortam: cocuk) : SunucuKomutu.motor(depo: depo, ortam: cocuk)
        guard gecerli() else { return }

        let surec = surecUret(komut)
        aktifSurec = surec
        durdurmaGorevi = nil
        let akis = surec.baslat()
        let (kanal, devam) = AsyncStream.makeStream(of: Ic.self, bufferingPolicy: .unbounded)
        let aktarici = Task {
            for await o in akis { devam.yield(.surec(o)) }
            devam.yield(.akisBitti)
        }
        var oturumGorevi: Task<Void, Never>?
        var beklemeGorevi: Task<Void, Never>?
        var bekleyenIleti: String?
        let uyu = self.uyu, bekleme = ciktiBeklemesi
        defer { aktarici.cancel(); oturumGorevi?.cancel(); beklemeGorevi?.cancel() }
        var evre = Evre.surecBekliyor
        var aday: StudyoAPI?

        dongu: for await ic in kanal {
            guard gecerli() else { break dongu }
            switch ic {
            case .surec(.hazir(let port, let belirtec)):
                guard evre == .surecBekliyor, let url = URL(string: "http://127.0.0.1:\(port)") else { continue dongu }
                evre = .oturum
                let api = istemciUret(url)
                aday = api
                oturumGorevi = Task {
                    let s = await api.oturumAc(belirtec: belirtec)
                    devam.yield(.oturum(s))
                }
            case .oturum(let sonuc):
                guard evre == .oturum, let api = aday else { continue dongu }
                switch sonuc {
                case .tamam:
                    let m = modelUret?(api, taslaklar) ?? StudyoModeli(api: api, taslaklar: taslaklar)
                    istemci = api
                    ajanModelleri = AjanModelleriModeli(api: api)
                    if let r = tasinanRota { m.rota = r; tasinanRota = nil }
                    model = m
                    evre = .hazir
                    asamaAyarla(.hazir)
                    m.baslat()
                case .hata(let durum, let ileti):
                    if durum == 0 {
                        // Ulaşılamadı: sunucu kendiliğinden ölmüş olabilir; sınıflandırılmış çıkışı kısa süre bekle.
                        // Süre dolmadan süreç durdurulmaz (kendi durdurmamızın çıkışı yanlış okunmasın).
                        evre = .oturumHatasi
                        bekleyenIleti = ileti
                        beklemeGorevi = Task { await uyu(bekleme); devam.yield(.ciktiSuresiDoldu) }
                    } else {
                        await surecDurdur()   // belirteç reddedildi: sunucu açık bırakılmaz
                        bitir(.acilamadi(AcilisHatasi(tur: .diger, ileti: ileti)))
                        break dongu
                    }
                }
            case .ciktiSuresiDoldu:
                guard evre == .oturumHatasi else { continue dongu }
                await surecDurdur()
                bitir(.acilamadi(AcilisHatasi(tur: .diger, ileti: bekleyenIleti ?? "")))
                break dongu
            case .surec(.cikti(let kod, let satirlar)):
                // Sınıflandırılmış hata önce yayınlanır; artıkların temizliği (durdurma) beklenirken kullanıcı hatayı görür.
                let temizle = evre == .oturumHatasi
                sonlandir(acilisHatasiSiniflandir(kod: kod, stderr: satirlar, hazirdiktanSonra: evre == .hazir), evre: evre, n: n)
                if temizle { await surecDurdur() }
                break dongu
            case .akisBitti:
                sonlandir(AcilisHatasi(tur: .diger, ileti: Self.BEKLENMEDIK_KAPANIS), evre: evre, n: n)
                break dongu
            }
        }
    }

    /// Süreç kendiliğinden bitti: hazırken `.durdu` (model durur, bayat durum canlı sayılmaz), değilse `.acilamadi`.
    private func sonlandir(_ h: AcilisHatasi, evre: Evre, n: Int) {
        guard n == nesil, !kapaniyor, !Task.isCancelled else { return }
        if evre == .hazir {
            modeliBirak()
            asamaAyarla(.durdu(h))
        } else {
            asamaAyarla(.acilamadi(h))
        }
    }

    private func modeliBirak() {
        if let r = model?.rota { tasinanRota = r }
        model?.durdur()
        model = nil
        istemci = nil
        ajanModelleri = nil
    }

    // MARK: bekleyenler

    private func asamaAyarla(_ a: Asama) {
        asama = a
        if a != .basliyor { bekleyenleriSal() }
    }

    private func acilisiBekle() async {
        guard asama == .basliyor, calisGorevi != nil else { return }
        await withCheckedContinuation { acilisBekleyenleri.append($0) }
    }

    private func bekleyenleriSal() {
        let b = acilisBekleyenleri
        acilisBekleyenleri = []
        for c in b { c.resume() }
    }
}
