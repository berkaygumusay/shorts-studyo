import SwiftUI
import AppKit
import OSLog
import StudyoCekirdek

/// Uygulama ömrü boyunca tek: açılış akışı (sunucu, modeller), ayarlar, palet ve çıkış durumu. Pencere kapansa da yaşar.
/// Görünümler bunu parametre olarak alır; ön izleme kendi örneğini sahte süreç ve sahte API ile kurar.
@MainActor @Observable
final class UygulamaModeli {
    let acilis: AcilisAkisi
    let ayarlar: AyarlarModeli
    let palet: PaletModeli
    let sirGecisi: SirGecisiOturumu?
    var kenarSabit: Bool {
        get { ayarlar.kenarSabit }
        set { ayarlar.kenarSabit = newValue }
    }
    var kenarGecici = false
    var kanalMenusuAcik = false
    @ObservationIgnored var kapanis = KapanisDurumu()
    /// Paletten "Finder'da göster" başarısızsa görünür ileti (pencerede HataKutusu); kapatılana ya da bir sonraki başarıya dek durur.
    var eylemHatasi: String?
    /// Ana pencere `@Environment(\.openSettings)` ile bağlar (macOS 14); bağlı değilse Ayarlar açılmaz.
    @ObservationIgnored var ayarAcici: (() -> Void)?
    var sirlarIstendi = false

    init(acilis: AcilisAkisi, ayarlar: AyarlarModeli, sirGecisi: SirGecisiOturumu? = nil) {
        self.acilis = acilis
        self.ayarlar = ayarlar
        self.palet = PaletModeli(acilis: acilis)
        self.sirGecisi = sirGecisi
    }

    /// Üretim örneği: `Info.plist > StudyoDepo`, yoksa `STUDYO_DEPO`; ayarlar `UserDefaults.standard`'tan.
    static let ortak: UygulamaModeli = {
        let ortam = ProcessInfo.processInfo.environment
        let yol = (Bundle.main.object(forInfoDictionaryKey: "StudyoDepo") as? String).flatMap { $0.isEmpty ? nil : $0 }
            ?? ortam["STUDYO_DEPO"].flatMap { $0.isEmpty ? nil : $0 }
        let depo = yol.map { URL(fileURLWithPath: $0) }
        let ayarlar = AyarlarModeli(ortam: ortam, defaults: .standard)
        let gercek = sunucuKipiCoz(ortam) == .success(.motor) && ortam["ARAYUZ_TEST"] != "1"
        let sirDeposu = gercek ? AnahtarZinciriDeposu() : nil
        let sirAraci = sirDeposu.map { depo in
            SirAraci(depo: depo) { olay in
                Logger(subsystem: "local.shorts-studyo.ShortsStudyo", category: "sir-araci")
                    .error("\(olay.description, privacy: .public)")
            }
        }
        let akis = AcilisAkisi(depo: depo, ortam: ortam, ayarlar: StudyoAyarlari.oku(.standard),
                               surecUret: { SunucuSureci(komut: $0, sirAraci: sirAraci) }, istemciUret: { Istemci(taban: $0) },
                               modelUret: { StudyoModeli(api: $0, taslaklar: $1, ayarlar: ayarlar) })
        let gecis = sirDeposu.map { depo in
            SirGecisiOturumu(gecis: SirGecisi(eski: depo, yeni: depo), ayarDosyasi: akis.motorAyarDosyasi)
        }
        return UygulamaModeli(acilis: akis, ayarlar: ayarlar, sirGecisi: gecis)
    }()

    var kilitli: Bool { acilis.model?.kilitli ?? false }
    var komutlar: KabukKomutDurumu {
        kabukKomutDurumu(asama: acilis.asama, kilitli: kilitli, modalAcik: acilis.model?.silmeOnayi != nil)
    }
    var paletGorunur: Bool { palet.acik }

    func kenarSabitliginiDegistir() {
        kenarSabit.toggle()
        kenarGeciciKapat()
    }

    func kenarGeciciAc() {
        if !kenarSabit { kenarGecici = true }
    }

    func kenarGeciciKapat() {
        kenarGecici = false
        kanalMenusuAcik = false
    }

    func kenardaBaslikDuzenle(_ ad: String) {
        kenarGeciciAc()
        acilis.model?.baslikDuzenlemeyiAc(ad: ad)
    }

    /// Ana pencere görünür ve anahtar mı (kapalıyken ya da Ayarlar öndeyken hayır).
    static var anaPencereOnde: Bool {
        guard let w = NSApp.keyWindow else { return false }
        return w.isVisible && w.title == ANA_PENCERE_BASLIGI
    }

    // Menü düğmeleri `.disabled` kullanmaz (NSMenuItem'ın etkinliği canlı yenilenmiyor); kapı her eylemin içindedir.
    func yeniKesif() {
        guard komutlar.yeniKesifEtkin, acilis.model?.kesitAkisi == true else { return }
        eylemHatasi = nil
        acilis.model?.seciliRapor?.kapat()   // açık rapor sayfası kapanır, sonra eylem çalışır
        acilis.model?.rota = .yeni(oyun: nil)
    }

    /// Menü ⌘K'si pencereyi öne getirmeden önce `anaPencereOnde`'yi okur; karar çekirdekte (`PaletModeli.menudenDegistir`).
    func paletDegistir(anaPencereOnde: Bool = true) {
        guard komutlar.paletEtkin else { return }
        acilis.model?.seciliRapor?.kapat()   // ⌘K açık raporu kapatır, sonra palet açılır/kapanır
        palet.menudenDegistir(anaPencereOnde: anaPencereOnde)
    }
    func paletKapat() { palet.kapat() }

    func git(_ rota: Rota) {
        guard komutlar.gezinmeEtkin, let model = acilis.model, model.rotaKullanilabilir(rota) else { return }
        eylemHatasi = nil
        model.rota = rota
    }

    func kanalSec(_ kimlik: String) {
        guard komutlar.gezinmeEtkin, let model = acilis.model, model.kanalHazir,
              kimlik != model.seciliKanal?.kimlik else { return }
        paletKapat()
        kenarGeciciKapat()
        eylemHatasi = nil
        model.kanalSec(kimlik)
    }

    /// Ana sayfa (⌘0): yalnız gezinir; açık rapor sayfası kapanır.
    func anaSayfa() {
        guard komutlar.gezinmeEtkin else { return }
        acilis.model?.seciliRapor?.kapat()
        git(.ana)
    }

    /// Ayarlar penceresi (⌘,): kapıya bağlı değildir (kilitliyken de açılır); yalnız pencereyi açar.
    func ayarlariAc() {
        NSApp.activate(ignoringOtherApps: true)
        ayarAcici?()
    }

    func sirAyarlariniAc() {
        sirlarIstendi = true
        ayarlariAc()
    }

    func calistir(_ eylem: PaletEylemi) {
        guard komutlar.paletEtkin else { return }
        palet.kapat()
        switch eylem {
        case .git(let r): git(r)
        case .yeniKesif: yeniKesif()
        case .ayarlar: ayarlariAc()
        case .finderdaGoster(let yol):
            if let h = finderdaGostermeHatasi(yol) {
                eylemHatasi = h
            } else {
                eylemHatasi = nil
                NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: yol)])
            }
        }
    }
}
