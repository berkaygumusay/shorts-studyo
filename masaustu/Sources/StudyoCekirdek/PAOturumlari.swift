import Foundation
import Observation

@MainActor @Observable
public final class PAAnaOturumu {
    public private(set) var bekliyor = false
    public private(set) var hata: String?
    public var yazilabilir: Bool { etkin() && !kilit() && !bekliyor }

    @ObservationIgnored private let baglanti: AnimasyonKanalBaglantisi<PAAPI>
    @ObservationIgnored private let etkin: () -> Bool
    @ObservationIgnored private let kilit: () -> Bool

    public init(api: PAAPI, etkin: @escaping () -> Bool, kilit: @escaping () -> Bool = { false }) {
        baglanti = AnimasyonKanalBaglantisi(api)
        self.etkin = etkin
        self.kilit = kilit
    }

    func listeyiOku() async -> ApiSonuc<PABolumListesi> {
        guard etkin(), !Task.isCancelled else { return .hata(durum: 0, ileti: "Bölüm listesi kullanılamıyor.") }
        return await baglanti.iste { await $0.paBolumleri() }
    }

    public struct AcilanBolum {
        public let kimlik: String
        public let dosyaHatasi: String?
    }

    public func bolumAc(sarkiAdi: String, sanatci: String, yil: Int, dosya: URL?) async -> AcilanBolum? {
        guard yazilabilir, !Task.isCancelled, PASarki.girisGecerli(ad: sarkiAdi, sanatci: sanatci, yil: yil) else { return nil }
        bekliyor = true; hata = nil
        defer { bekliyor = false }
        let sonuc = await baglanti.iste { await $0.paBolumAc(sarkiAdi: sarkiAdi, sanatci: sanatci, yil: yil) }
        guard etkin(), !Task.isCancelled else { return nil }
        guard let kimlik = sonuc.veri?.bolum, Istemci.adGecerli(kimlik) else {
            hata = sonuc.hataIletisi ?? "Yeni bölüm kimliği doğrulanamadı."
            return nil
        }
        guard let dosya else { return AcilanBolum(kimlik: kimlik, dosyaHatasi: nil) }
        guard !kilit() else { return AcilanBolum(kimlik: kimlik, dosyaHatasi: "Kilit nedeniyle şarkı dosyası eklenemedi.") }
        let ekleme = await baglanti.iste { await paDosyaEkle(dosya, bolum: kimlik, api: $0) }
        guard etkin(), !Task.isCancelled else { return nil }
        return AcilanBolum(kimlik: kimlik, dosyaHatasi: ekleme.hataIletisi)
    }
}

private func paDosyaEkle(_ dosya: URL, bolum: String, api: PAAPI) async -> ApiSonuc<Bos> {
    guard dosya.isFileURL, !Task.isCancelled else { return .hata(durum: 400, ileti: "Yerel şarkı dosyasını seç.") }
    let erisimAcik = dosya.startAccessingSecurityScopedResource()
    defer { if erisimAcik { dosya.stopAccessingSecurityScopedResource() } }
    return await api.paSarki(bolum: bolum, yol: dosya.path)
}

public enum PASurdurmeDugmesi: Equatable, Sendable {
    case surdur, paketiYenidenYap, ucretli
}

@MainActor @Observable
public final class PABolumOturumu {
    public let kimlik: String
    public private(set) var bolum: PABolumu?
    public private(set) var hata: String?
    public private(set) var okuyor = false
    public private(set) var bekliyor = false
    public private(set) var stilOnayi: PAStilOnerisi?
    public private(set) var metinOnayi: AnimasyonMetni?
    public private(set) var sesTekrarOnayi: AnimasyonMetni?
    public private(set) var sorunluCumleler: Set<String> = []
    public var kilitli: Bool { kilit() }
    public var olaylar: [Olay] { akis?.olaylar ?? [] }
    public var bagli: Bool { akis?.bagli == true }
    public var ilerlemeYuzdesi: Double? { akis?.canli.ilerleme?.deger.yuzde }

    public var yazilabilir: Bool {
        acik && etkin() && !kilitli && !okuyor && !bekliyor && kayitGuncel
            && bolum?.eski == false && !["calisiyor", "sirada"].contains(bolum?.durum ?? "")
    }
    public var sesDosyasiDegisebilir: Bool {
        yazilabilir && bolum?.metinOnayli == false && gonderilenMetinSha == nil
    }
    public var stilSecilebilir: Bool { yazilabilir && !stilGonderildi && bolum?.stilOnayiBekliyor == true }
    public var metinSecilebilir: Bool {
        yazilabilir && gonderilenMetinSha == nil && bolum?.metinOnaylanabilir == true && bolum?.metin?.guncelUcretVar == true
    }
    public var metinDuzeltilebilir: Bool { yazilabilir && bolum?.cumleler.isEmpty == false }
    public var sesTekrarOnayiAcilabilir: Bool {
        yazilabilir && bolum?.sesTekrariGerekli == true && bolum?.vurus?.gecici == false
    }
    public var sesTekrarOnaylanabilir: Bool { sesTekrarOnayiAcilabilir && bolum?.metin?.guncelUcretVar == true }
    public var ucretsizSurdurulebilir: Bool {
        yazilabilir && bolum?.yapimDurdu == true && bolum?.adimDurumu("ses") == "bitti"
            && bolum?.vurus?.gecici == false
    }
    public var surdurmeDugmesi: PASurdurmeDugmesi? {
        if ucretsizSurdurulebilir, let bolum {
            return (bolum.asama == "paket" && bolum.paket?.eski == true) || bolum.asama == "kunye"
                ? .paketiYenidenYap : .surdur
        }
        return sesTekrarOnayiAcilabilir ? .ucretli : nil
    }

    private var acik = false
    private var kayitGuncel = false
    private var yenidenOkunacak = false
    private var gonderilenMetinSha: String?
    private var stilGonderildi = false

    @ObservationIgnored private var nesil = 0
    @ObservationIgnored private let baglanti: AnimasyonKanalBaglantisi<PAAPI>
    @ObservationIgnored private let kanal: String?
    @ObservationIgnored private let etkin: () -> Bool
    @ObservationIgnored private let kilit: () -> Bool
    @ObservationIgnored private let akisAcik: Bool
    @ObservationIgnored private let listeyiYenile: () -> Void
    @ObservationIgnored private var akis: OlayAkisi?
    @ObservationIgnored nonisolated(unsafe) private var okumaGorevi: Task<Void, Never>?

    public init(api: PAAPI, kimlik: String, kanal: String? = nil, akisAcik: Bool = true,
                ilkHata: String? = nil, etkin: @escaping () -> Bool,
                kilit: @escaping () -> Bool = { false }, listeyiYenile: @escaping () -> Void = {}) {
        baglanti = AnimasyonKanalBaglantisi(api)
        self.kimlik = kimlik
        self.kanal = kanal
        self.akisAcik = akisAcik
        self.hata = ilkHata
        self.etkin = etkin
        self.kilit = kilit
        self.listeyiYenile = listeyiYenile
    }

    deinit { okumaGorevi?.cancel() }

    public func baslat() async {
        guard !acik, etkin(), Istemci.adGecerli(kimlik), !Task.isCancelled else { return }
        acik = true
        if akisAcik, akis == nil {
            akis = animasyonBolumOlayAkisi(api: baglanti.api, kimlik: kimlik) { [weak self] _ in
                self?.yenidenOkunacak = true
                self?.kayitGuncel = false
                self?.okumaPlanla()
            }
        }
        akis?.baslat()
        await bolumuOku()
    }

    public func durdur() {
        nesil += 1
        acik = false; bekliyor = false; okuyor = false; kayitGuncel = false; yenidenOkunacak = false
        okumaGorevi?.cancel(); okumaGorevi = nil
        akis?.durdur()
        sorunluCumleler = []
        onaylariKapat()
    }

    private func okumaPlanla() {
        guard acik, etkin(), yenidenOkunacak, !okuyor, !bekliyor, okumaGorevi == nil else { return }
        okumaGorevi = Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(500))
            guard let self, !Task.isCancelled else { return }
            self.okumaGorevi = nil
            await self.bolumuOku()
        }
    }

    public func yenile() async {
        guard acik, etkin(), !Task.isCancelled else { return }
        if !bekliyor, !okuyor { hata = nil }
        await listeDegisti()
    }

    public func listeDegisti() async {
        guard acik, etkin(), !Task.isCancelled else { return }
        kayitGuncel = false
        guard !bekliyor, !okuyor else { yenidenOkunacak = true; return }
        await bolumuOku()
    }

    private func bolumuOku(sorunluCumleler yeniSorunlar: Set<String> = []) async {
        guard acik, etkin(), !okuyor, !Task.isCancelled else { return }
        let benim = nesil
        okuyor = true; yenidenOkunacak = false
        defer {
            if nesil == benim { okuyor = false; okumaPlanla() }
        }
        let sonuc = await baglanti.iste { [kimlik] in await $0.paBolumOku(bolum: kimlik) }
        guard acik, etkin(), nesil == benim, !Task.isCancelled else { return }
        // Çakışma sonrası okuma, önceki vurguların yerine bu yanıtın kimliklerini koyar.
        sorunluCumleler = yeniSorunlar
        guard let veri = sonuc.veri, veri.bolum == kimlik, veri.akis == "pa", kanal == nil || veri.kanal == kanal else {
            kayitGuncel = false
            onaylariTemizle()
            if hata == nil { hata = sonuc.hataIletisi ?? "Bölüm veya kanal kimliği eşleşmiyor." }
            return
        }
        if let metinOnayi, !veri.metinOnaylanabilir || veri.metin != metinOnayi {
            self.metinOnayi = nil
            hata = "Metin ya da ücret tahmini değişti. Güncel metni yeniden incele."
        }
        if let sesTekrarOnayi, !veri.sesTekrariGerekli || veri.metin != sesTekrarOnayi {
            self.sesTekrarOnayi = nil
            hata = "Ses adımı ya da ücret tahmini değişti. Güncel durumu yeniden incele."
        }
        if let stilOnayi, !veri.stilOnayiBekliyor || !veri.stil.oneriler.contains(stilOnayi) { self.stilOnayi = nil }
        if veri.eski { onaylariTemizle() }
        if gonderilenMetinSha != veri.metin?.sha || veri.metinOnayli { gonderilenMetinSha = nil }
        if !veri.stilOnayiBekliyor || bolum?.stil.oneriler != veri.stil.oneriler { stilGonderildi = false }
        bolum = veri; kayitGuncel = !yenidenOkunacak
    }

    public func onaylariKapat() {
        guard !bekliyor else { return }
        onaylariTemizle()
    }

    private func onaylariTemizle() {
        stilOnayi = nil; metinOnayi = nil; sesTekrarOnayi = nil
    }

    public func stilOnayiniAc(_ stil: PAStilOnerisi) {
        guard stilSecilebilir, bolum?.stil.oneriler.contains(stil) == true, animasyonStilKimligiGecerli(stil.id) else { return }
        onaylariTemizle()
        stilOnayi = stil; hata = nil
    }

    public func stilOnayiniGonder() async {
        guard stilSecilebilir, let stilOnayi, bolum?.stil.oneriler.contains(stilOnayi) == true else { return }
        await yaz({ await $0.paStilSec(bolum: $1, id: stilOnayi.id) }) { secim in
            stilGonderildi = secim.secim.id == stilOnayi.id
        }
    }

    public func metinOnayiniAc() {
        guard metinSecilebilir else { return }
        onaylariTemizle()
        metinOnayi = bolum?.metin; hata = nil
    }

    public func metinOnayiniGonder() async {
        guard metinSecilebilir, let metinOnayi, let sha = metinOnayi.onaySha(guncel: bolum?.metin) else { return }
        await sesIsteginiYaz({ await $0.paMetinOnayla(bolum: $1, sha: sha) }) { kabul in
            if kabul.kabul { gonderilenMetinSha = sha }
        }
    }

    public func sesTekrarOnayiniAc() {
        guard sesTekrarOnaylanabilir else { return }
        onaylariTemizle()
        sesTekrarOnayi = bolum?.metin; hata = nil
    }

    public func sesTekrarOnayiniGonder() async {
        guard sesTekrarOnaylanabilir, let sesTekrarOnayi, let sha = sesTekrarOnayi.onaySha(guncel: bolum?.metin) else { return }
        await sesIsteginiYaz({ await $0.paSurdur(bolum: $1, sha: sha) })
    }

    public func ucretsizSurdur() async {
        guard ucretsizSurdurulebilir else { return }
        await sesIsteginiYaz({ await $0.paSurdur(bolum: $1, sha: nil) })
    }

    public func kunyeKaydet(_ yayinNo: Int) async {
        guard (1...999).contains(yayinNo), yayinNo != bolum?.kunye.yayinNo else { return }
        await yaz({ await $0.paKunye(bolum: $1, yayinNo: yayinNo) })
    }

    public func sarkiEkle(_ dosya: URL) async {
        guard sesDosyasiDegisebilir else { return }
        await yaz({ await paDosyaEkle(dosya, bolum: $1, api: $0) })
    }

    public func vurusYenile() async {
        guard sesDosyasiDegisebilir, bolum?.sarki?.dosya != nil else { return }
        await yaz({ await $0.paVurus(bolum: $1, olcu: nil, baslangic: nil) })
    }

    public func geciciVurus(bpm: Double, olcu: Int) async {
        guard sesDosyasiDegisebilir, bolum?.sarki?.dosya == nil else { return }
        await yaz({ await $0.paGeciciVurus(bolum: $1, bpm: bpm, olcu: olcu) })
    }

    public func arastir() async { await yaz({ await $0.paArastir(bolum: $1) }) }

    public func dogrula() async {
        guard bolum?.cumleler.isEmpty == false else { return }
        await yaz({ await $0.paDogrula(bolum: $1) })
    }

    public func oneriUygula(_ cumle: PACumle) async {
        guard cumle.oneriUygulanabilir, bolum?.cumleler.contains(cumle) == true, let sha = cumle.dogrulama?.oneriSha256 else { return }
        await yaz({ await $0.paOneriUygula(bolum: $1, cumle: cumle.id, sha: sha) })
    }

    public func metinDuzelt(not: String) async {
        let not = not.trimmingCharacters(in: .whitespacesAndNewlines)
        guard metinDuzeltilebilir, (1...500).contains(not.utf16.count) else { return }
        await yaz({ await $0.animasyonMetinDuzelt(bolum: $1, not: not) })
    }

    private func yaz<Veri: Sendable>(_ istek: @escaping @Sendable (PAAPI, String) async -> ApiSonuc<Veri>,
                                     tamam: (Veri) -> Void = { _ in }) async {
        await yaz(istek, sonucuIsle: { sonuc in
            hata = sonuc.hataIletisi
            if let veri = sonuc.veri { tamam(veri) }
            return []
        })
    }

    private func sesIsteginiYaz(_ istek: @escaping @Sendable (PAAPI, String) async -> PASesIslemiSonucu,
                               tamam: (AnimasyonKabulYaniti) -> Void = { _ in }) async {
        await yaz(istek, sonucuIsle: { yanit in
            switch yanit {
            case .sonuc(let sonuc):
                hata = sonuc.hataIletisi
                if let veri = sonuc.veri { tamam(veri) }
                return []
            case .sesSigmiyor(let cumleler):
                let neden = cumleler.isEmpty ? "Seslendirme ekrana sığmıyor"
                    : "Seslendirme bu cümlelerde ekrana sığmıyor: \(cumleler.joined(separator: ", "))"
                hata = "\(neden). Metni kısaltıp yeniden onaylaman gerekir."
                return Set(cumleler)
            }
        })
    }

    private func yaz<Yanit: Sendable>(_ istek: @escaping @Sendable (PAAPI, String) async -> Yanit,
                                     sonucuIsle: (Yanit) -> Set<String>) async {
        guard yazilabilir, !Task.isCancelled else { return }
        let benim = nesil
        bekliyor = true; kayitGuncel = false; hata = nil
        onaylariTemizle()
        defer {
            if nesil == benim { bekliyor = false; okumaPlanla() }
        }
        let sonuc = await baglanti.iste { [kimlik] in await istek($0, kimlik) }
        guard acik, etkin(), nesil == benim, !Task.isCancelled else { return }
        let yeniSorunlar = sonucuIsle(sonuc)
        await bolumuOku(sorunluCumleler: yeniSorunlar)
        if acik, etkin(), nesil == benim, !Task.isCancelled { listeyiYenile() }
    }

    public func medya(_ anahtar: String) async -> Data? {
        guard acik, etkin(), bolum?.medyaVar(anahtar) == true else { return nil }
        if anahtar == "vurus-tik" || anahtar == "onizleme" {
            guard bolum?.yerelMi(anahtar) == true else { return nil }
        }
        let sonuc = await baglanti.iste { [kimlik] in await $0.paMedya(bolum: kimlik, anahtar: anahtar) }
        return acik && etkin() && !Task.isCancelled ? sonuc.veri : nil
    }

    public func videoURL(_ anahtar: String) -> URL? {
        guard acik, etkin(), let bolum else { return nil }
        switch anahtar {
        case "final": guard bolum.teslimMedyasiVar(anahtar) else { return nil }
        case "onizleme": guard bolum.medyaVar(anahtar), bolum.yerelMi(anahtar) else { return nil }
        default: return nil
        }
        return baglanti.api.paMedyaURL(bolum: kimlik, anahtar: anahtar)
    }
}
