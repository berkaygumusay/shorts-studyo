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
    }

    public static let KAPATILDI = "Sunucu kapatıldı."
    public static let BEKLENMEDIK_KAPANIS = "Sunucu beklenmedik biçimde kapandı."

    public private(set) var asama: Asama = .basliyor
    public private(set) var model: StudyoModeli?
    public private(set) var istemci: StudyoAPI?

    /// Çıkışta sorulur mu: yalnız sunucu hazırken ve modelin kendi kuralı söylüyorsa (ikinci bir ilke yok).
    public var cikisSorulmali: Bool { asama == .hazir && (model?.cikisSorulmali ?? false) }

    @ObservationIgnored private let depo: URL?
    @ObservationIgnored private let ortam: [String: String]
    @ObservationIgnored private let ayarlar: StudyoAyarlari
    @ObservationIgnored private let ev: String
    @ObservationIgnored private let dizinVar: (URL) -> Bool
    @ObservationIgnored private let surecUret: (SunucuKomutu) -> SunucuSureciArayuzu
    @ObservationIgnored private let istemciUret: (URL) -> StudyoAPI
    @ObservationIgnored private let modelUret: ((StudyoAPI) -> StudyoModeli)?

    @ObservationIgnored private var nesil = 0
    @ObservationIgnored private var basladi = false
    @ObservationIgnored private var kapaniyor = false
    @ObservationIgnored private var calisGorevi: Task<Void, Never>?
    @ObservationIgnored private var kapatGorevi: Task<Void, Never>?
    @ObservationIgnored private var aktifSurec: SunucuSureciArayuzu?
    @ObservationIgnored private var acilisBekleyenleri: [CheckedContinuation<Void, Never>] = []

    public init(depo: URL?, ortam: [String: String], ayarlar: StudyoAyarlari,
                ev: String = NSHomeDirectory(),
                dizinVar: @escaping (URL) -> Bool = { var d: ObjCBool = false; return FileManager.default.fileExists(atPath: $0.path, isDirectory: &d) && d.boolValue },
                surecUret: @escaping (SunucuKomutu) -> SunucuSureciArayuzu,
                istemciUret: @escaping (URL) -> StudyoAPI,
                modelUret: ((StudyoAPI) -> StudyoModeli)? = nil) {
        self.depo = depo
        self.ortam = ortam
        self.ayarlar = ayarlar
        self.ev = ev
        self.dizinVar = dizinVar
        self.surecUret = surecUret
        self.istemciUret = istemciUret
        self.modelUret = modelUret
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
        switch asama {
        case .acilamadi(let h), .durdu(let h):
            guard h.yenidenDenenebilir, calisGorevi == nil else { return }
        case .basliyor, .hazir:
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
        model?.durdur()
        let gorev = calisGorevi
        gorev?.cancel()
        let surec = aktifSurec
        await surec?.durdur()
        await gorev?.value
        modeliBirak()
        switch asama {
        case .basliyor, .hazir: asamaAyarla(.durdu(AcilisHatasi(tur: .diger, ileti: Self.KAPATILDI)))
        case .acilamadi, .durdu: break
        }
        calisGorevi = nil
        bekleyenleriSal()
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
    }

    private enum Evre { case surecBekliyor, oturum, hazir }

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
        let akis = surec.baslat()
        let (kanal, devam) = AsyncStream.makeStream(of: Ic.self, bufferingPolicy: .unbounded)
        let aktarici = Task {
            for await o in akis { devam.yield(.surec(o)) }
            devam.yield(.akisBitti)
        }
        var oturumGorevi: Task<Void, Never>?
        defer { aktarici.cancel(); oturumGorevi?.cancel() }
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
                    let m = modelUret?(api) ?? StudyoModeli(api: api)
                    istemci = api
                    model = m
                    evre = .hazir
                    asamaAyarla(.hazir)
                    m.baslat()
                case .hata(_, let ileti):
                    await surec.durdur()   // belirteç reddedildi: sunucu açık bırakılmaz
                    bitir(.acilamadi(AcilisHatasi(tur: .diger, ileti: ileti)))
                    break dongu
                }
            case .surec(.cikti(let kod, let satirlar)):
                sonlandir(acilisHatasiSiniflandir(kod: kod, stderr: satirlar), evre: evre, n: n)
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
        model?.durdur()
        model = nil
        istemci = nil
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
