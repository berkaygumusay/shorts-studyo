import Foundation
import Observation

@MainActor @Observable
public final class YayinOturumu {
    public let okuma: YetenekliOkuma<YayinPaketi>
    public private(set) var kayitSayisi = 0
    public private(set) var oneriyor = false
    public var kaydediyor: Bool { istek.bekliyor && !oneriyor }
    public var hata: String? { yerelHata ?? istek.hata }
    public var duzenlenebilir: Bool { model.yetenek("yayin_varyasyonlari") }
    public var yazabilir: Bool { duzenlenebilir && !model.kilitli && okuma.deger != nil }

    private let istek = TekIstek()
    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private let ad: String
    @ObservationIgnored private let uyu: @Sendable (Duration) async -> Void
    @ObservationIgnored private var gorunur = true
    @ObservationIgnored nonisolated(unsafe) private var oneriOkumasi: Task<Void, Never>?
    private var yerelHata: String?

    init(api: any StudyoAPI, model: StudyoModeli, ad: String, okuma: YetenekliOkuma<YayinPaketi>,
         uyu: @escaping @Sendable (Duration) async -> Void) {
        self.api = api
        self.model = model
        self.ad = ad
        self.okuma = okuma
        self.uyu = uyu
        istek.hataTepkisi = { [weak self] _ in self?.oneriyor = false }
    }

    deinit { oneriOkumasi?.cancel() }

    public func baslat() {
        gorunur = true
        yenile()
    }

    public func yenile() {
        if gorunur && !oneriyor { okuma.yenile() }
    }

    public func durdur() {
        gorunur = false
        okuma.durdur()
        if oneriOkumasi != nil {
            oneriOkumasi?.cancel()
            oneriyiBitir()
        }
    }

    public func kaydet(_ govde: YayinSecimGovdesi) {
        guard gorunur, yazabilir, !istek.bekliyor, let paket = okuma.deger else { return }
        let secim = paket.secim
        let onceki = YayinSecimGovdesi(baslik: secim?.baslik, aciklama: secim?.aciklama,
                                      hashtag: secim?.hashtag, kapak: secim?.kapak)
        let govde = govde.degisenAlanlar(onceki: onceki)
        guard govde != .init() else { return }
        yerelHata = yayinSecimHatasi(govde)
        guard yerelHata == nil else { return }
        if let kapak = govde.kapak, !paket.kapakAdaylari.contains(where: { $0.sira == kapak }) {
            yerelHata = "Seçilen kapak artık pakette yok."
            return
        }
        let api = self.api, ad = self.ad
        istek.gonder({ await api.yayinSecim(ad: ad, govde: govde) }) { [weak self] secim in
            guard let self else { return }
            if var paket = self.okuma.deger {
                paket.secim = secim
                self.okuma.uygula(paket)
            }
            self.kayitSayisi += 1
            if self.gorunur { self.okuma.yenile() }
            self.istek.anahtarDegisti(UUID().uuidString)
        }
    }

    public func oner() {
        guard gorunur, yazabilir, !istek.bekliyor else { return }
        yerelHata = nil
        oneriyor = true
        let api = self.api, ad = self.ad, onceki = okuma.deger?.varyasyonlar
        istek.gonder({ await api.yayinOner(ad: ad) }) { [weak self] _ in
            guard let self else { return }
            if self.gorunur { self.yeniOnerileriOku(onceki: onceki) } else { self.oneriyiBitir() }
        }
    }

    private func yeniOnerileriOku(onceki: YayinVaryasyonlari?) {
        okuma.durdur()
        let api = self.api, ad = self.ad, uyu = self.uyu
        oneriOkumasi = Task { [weak self] in
            // 202 kabulü bildirir. Sözleşmedeki GET yeni varyasyonları gösterene kadar bekle.
            for deneme in 0..<60 {
                if deneme > 0 { await uyu(.seconds(2)) }
                guard !Task.isCancelled else { return }
                let sonuc = await api.yayinPaketi(ad: ad)
                guard !Task.isCancelled, let self else { return }
                switch sonuc {
                case .tamam(_, let paket):
                    self.okuma.uygula(paket)
                    if let varyasyonlar = paket.varyasyonlar, varyasyonlar != onceki {
                        self.oneriyiBitir()
                        return
                    }
                case .hata(let durum, let ileti) where [400, 403, 404, 410, 423].contains(durum):
                    self.oneriyiBitir(hata: ileti)
                    return
                case .hata: break
                }
            }
            self?.oneriyiBitir(hata: "Yeni öneriler henüz görünmüyor.")
        }
    }

    private func oneriyiBitir(hata: String? = nil) {
        oneriOkumasi = nil
        yerelHata = hata
        oneriyor = false
        istek.anahtarDegisti(UUID().uuidString)
    }
}

@MainActor @Observable
public final class TodoOturumu {
    public let okuma: YetenekliOkuma<TodoListesi>
    public let ekleme = TekIstek()
    public let bittiKaydi = TekIstek()
    public let metinKaydi = TekIstek()
    public let silme = TekIstek()
    public let siralama = TekIstek()

    public var yaziyor: Bool { istekler.contains { $0.bekliyor } }

    public var hata: String? {
        if let dogrulamaHatasi { return dogrulamaHatasi }
        if ekleme.hataDurumu == 409 { return Istemci.TODO_SINIRI }
        return istekler.compactMap(\.hata).first
    }

    public var acikSayisi: Int {
        guard let liste = okuma.deger else { return 0 }
        return liste.ogeler.filter { !$0.bitti }.count + liste.oneriler.count
    }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    private var dogrulamaHatasi: String?
    private var istekler: [TekIstek] { [ekleme, bittiKaydi, metinKaydi, silme, siralama] }

    public init(api: any StudyoAPI, model: StudyoModeli) {
        self.api = api
        self.model = model
        okuma = model.todoOkuma()
    }

    public func ekle(metin: String, is isAdi: String?) {
        guard !yaziyor, let metin = dogrula(metin), model.yetenek("todolar") else { return }
        let api = self.api
        gonder(ekleme) { await api.todoEkle(metin: metin, is: isAdi) }
    }

    public func oneriyiTodoYap(_ o: TodoOnerisi) {
        guard model.yetenek("todolar"), !yaziyor else { return }
        let api = self.api
        gonder(ekleme) { await api.todoEkle(metin: o.metin, is: o.is) }
    }

    public func bittiDegistir(_ t: Todo) {
        guard model.yetenek("todolar"), !yaziyor, Istemci.todoKimligiGecerli(t.kimlik) else { return }
        let api = self.api
        gonder(bittiKaydi) { await api.todoGuncelle(kimlik: t.kimlik, metin: nil, bitti: !t.bitti, sira: nil) }
    }

    public func metniDegistir(_ t: Todo, _ yeni: String) {
        guard !yaziyor, Istemci.todoKimligiGecerli(t.kimlik), let metin = dogrula(yeni),
              model.yetenek("todolar") else { return }
        let api = self.api
        gonder(metinKaydi) { await api.todoGuncelle(kimlik: t.kimlik, metin: metin, bitti: nil, sira: nil) }
    }

    public func sil(_ t: Todo) {
        guard model.yetenek("todolar"), !yaziyor, Istemci.todoKimligiGecerli(t.kimlik) else { return }
        let api = self.api
        gonder(silme) { await api.todoSil(kimlik: t.kimlik) }
    }

    public func tasi(_ t: Todo, yukari: Bool) {
        guard model.yetenek("todolar"), !yaziyor, Istemci.todoKimligiGecerli(t.kimlik),
              let liste = okuma.deger else { return }
        // Ekran videoya göre gruplu: komşu yalnız aynı işe bağlı açık todolardan seçilir.
        let ogeler = liste.ogeler.filter { !$0.bitti && $0.is == t.is }.sorted { $0.sira < $1.sira }
        guard let i = ogeler.firstIndex(where: { $0.kimlik == t.kimlik }) else { return }
        let hedef = i + (yukari ? -1 : 1)
        guard ogeler.indices.contains(hedef) else { return }
        let sira = ogeler[hedef].sira
        let api = self.api
        gonder(siralama) { await api.todoGuncelle(kimlik: t.kimlik, metin: nil, bitti: nil, sira: sira) }
    }

    private func dogrula(_ metin: String) -> String? {
        let kirpilmis = metin.trimmingCharacters(in: .whitespacesAndNewlines)
        guard (1...500).contains(kirpilmis.count) else {
            dogrulamaHatasi = "Not 1 ile 500 karakter arasında olmalı"
            return nil
        }
        return kirpilmis
    }

    private func gonder(_ kapi: TekIstek, _ istek: @escaping () async -> ApiSonuc<TodoListesi>) {
        // Her yanıt listenin tamamını taşır; yazmalar aynı oturumda sırayla uygulanır.
        dogrulamaHatasi = nil
        for onceki in istekler { onceki.hatayiTemizle() }
        kapi.gonder(istek) { [weak self, weak kapi] liste in
            self?.okuma.uygula(liste)
            kapi?.anahtarDegisti(UUID().uuidString)
        }
    }
}

/// Etiket varsa başa taşır ve diğer etiketleri kendi sıralarında bırakır.
public func basaAlinmisSira(_ etiketler: [String], etiket: String) -> [String]? {
    guard let konum = etiketler.firstIndex(of: etiket) else { return nil }
    var sira = etiketler
    let hedef = sira.remove(at: konum)
    sira.insert(hedef, at: 0)
    return sira
}

@MainActor @Observable
public final class KuyrukOturumu {
    public let okuma: YetenekliOkuma<KuyrukDurumu>
    public let siralama = TekIstek()
    public var hata: String? {
        if siralama.hataDurumu == 409 { return "Kuyruk bu arada değişti; yeniden okundu" }
        return siralama.hata
    }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli

    public init(api: any StudyoAPI, model: StudyoModeli) {
        self.api = api
        self.model = model
        okuma = model.kuyrukOkuma()
        siralama.hataTepkisi = { [weak self] durum in
            if durum == 409 { self?.okuma.yenile() }
        }
    }

    public var siralamaYapilabilir: Bool {
        model.yetenek("kuyruk") && !model.kilitli && !siralama.bekliyor && okuma.deger != nil
    }

    public func tasi(etiket: String, yukari: Bool) {
        guard siralamaYapilabilir, let liste = okuma.deger else { return }
        let etiketler = liste.bekleyenler.filter { $0.sira != 0 }.map(\.etiket)
        guard let i = etiketler.firstIndex(of: etiket) else { return }
        let hedef = i + (yukari ? -1 : 1)
        guard etiketler.indices.contains(hedef) else { return }
        surukle(tasinan: etiket, hedef: etiketler[hedef], sonrasina: !yukari)
    }

    public func basaAl(etiket: String) {
        guard siralamaYapilabilir, let liste = okuma.deger,
              liste.bekleyenler.contains(where: { $0.etiket == etiket && $0.sira != 0 }) else { return }
        let etiketler = liste.bekleyenler.map(\.etiket)
        guard let yeni = basaAlinmisSira(etiketler, etiket: etiket), yeni != etiketler else { return }
        sirayiGonder(yeni, durumuYenile: true)
    }

    @discardableResult
    public func surukle(tasinan: String, hedef: String, sonrasina: Bool) -> Bool {
        guard siralamaYapilabilir, let liste = okuma.deger else { return false }
        let siralanabilir = liste.bekleyenler.filter { $0.sira != 0 }.map(\.etiket)
        guard siralanabilir.contains(tasinan), siralanabilir.contains(hedef),
              let yeni = suruklenmisSira(liste.bekleyenler.map(\.etiket), tasinan: tasinan, hedef: hedef, sonrasina: sonrasina)
        else { return false }
        sirayiGonder(yeni, durumuYenile: true)
        return true
    }

    private func sirayiGonder(_ etiketler: [String], durumuYenile: Bool = false) {
        let api = self.api
        siralama.gonder({ await api.kuyrukSirala(etiketler: etiketler) }) { [weak self, weak model = model] liste in
            self?.okuma.uygula(liste)
            self?.siralama.anahtarDegisti(UUID().uuidString)
            if durumuYenile {
                // Uygula, istek sırasında başlayan okumayı iptal eder. O sırada başka kayıtlar kuyruğa girmiş olabilir.
                self?.okuma.yenile()
                model?.yenile()
            }
        }
    }
}

@MainActor @Observable
public final class VaryantOturumu {
    public let okuma: YetenekliOkuma<VaryantListesi>
    public let yukleyici: KayitYukleyici<IsYaniti>
    public let uretim = TekIstek()
    public var hata: String? { dogrulamaHatasi ?? uretim.hata }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private let ad: String
    private var dogrulamaHatasi: String?

    public convenience init(api: any StudyoAPI, model: StudyoModeli, ad: String) {
        self.init(api: api, model: model, ad: ad, yukleyici: model.isOturumu(ad).yukleyici)
    }

    init(api: any StudyoAPI, model: StudyoModeli, ad: String, yukleyici: KayitYukleyici<IsYaniti>) {
        self.api = api
        self.model = model
        self.ad = ad
        self.yukleyici = yukleyici
        okuma = model.varyantOkuma(ad: ad)
    }

    /// Yalnız kullanıcı tam kanca metniyle üretimi seçtiğinde çağrılır.
    public func uret(kanca: String) {
        guard model.yetenek("varyantlar"), !uretim.bekliyor else { return }
        guard yukleyici.veri?.kayit.asama == .bitti else {
            dogrulamaHatasi = "Varyant üretmek için iş bitmiş olmalı"
            return
        }
        guard let liste = okuma.deger else {
            dogrulamaHatasi = "Varyant listesi henüz okunmadı"
            return
        }
        guard liste.ogeler.count < VaryantListesi.VARYANT_EN_COK else {
            dogrulamaHatasi = Istemci.VARYANT_SINIRI
            return
        }
        guard !liste.ogeler.contains(where: { $0.kanca == kanca && ($0.durum == "sirada" || $0.durum == "calisiyor") }) else {
            dogrulamaHatasi = "Bu kancayla bir varyant zaten sırada veya üretiliyor"
            return
        }
        dogrulamaHatasi = nil
        let api = self.api, ad = self.ad
        uretim.gonder({ () async -> ApiSonuc<VaryantListesi> in
            let sonuc = await api.varyantUret(ad: ad, kanca: kanca)
            if case .hata(507, _) = sonuc {
                return .hata(durum: 507, ileti: Istemci.VARYANT_DISK_DOLU)
            }
            return sonuc
        }) { [weak self] liste in
            self?.okuma.uygula(liste)
            self?.uretim.anahtarDegisti(UUID().uuidString)
        }
    }
}

@MainActor
struct DegisimOkumasi {
    let okuma: YetenekliOkuma<DegisimDurumu>
    private let sayac: Sayac
    var okuyor: Bool { sayac.etkin > 0 }

    init(yetenek: String, model: StudyoModeli, oku: @escaping @Sendable () async -> ApiSonuc<DegisimDurumu>) {
        let sayac = Sayac()
        self.sayac = sayac
        okuma = YetenekliOkuma(yetenek: yetenek, model: model) { await sayac.oku(oku) }
    }

    @MainActor
    private final class Sayac {
        private(set) var etkin = 0

        func oku(_ istek: @Sendable () async -> ApiSonuc<DegisimDurumu>) async -> ApiSonuc<DegisimDurumu> {
            guard !Task.isCancelled else { return .hata(durum: 0, ileti: Istemci.ULASILAMIYOR) }
            etkin += 1
            defer { etkin -= 1 }
            return await istek()
        }
    }
}

@MainActor
private final class DegisimIzleme {
    private enum Gorunurluk { case baslamadi, gorunur, durdu }

    private let degisimOkumasi: DegisimOkumasi
    private var okuma: YetenekliOkuma<DegisimDurumu> { degisimOkumasi.okuma }
    private let uyu: @Sendable (Duration) async -> Void
    private var gorunurluk = Gorunurluk.baslamadi
    private var gozlemKurulu = false
    nonisolated(unsafe) private var gorev: Task<Void, Never>?

    init(degisimOkumasi: DegisimOkumasi, uyu: @escaping @Sendable (Duration) async -> Void) {
        self.degisimOkumasi = degisimOkumasi
        self.uyu = uyu
    }

    deinit { gorev?.cancel() }

    func izle() {
        guard gorunurluk != .gorunur else { return }
        let yenidenAcildi = gorunurluk == .durdu
        gorunurluk = .gorunur
        if yenidenAcildi, okuma.deger?.suruyor == true { okuma.yenile() }
        durumuIzle()
    }

    func durdur() {
        gorunurluk = .durdu
        gorev?.cancel()
        gorev = nil
        okuma.durdur()
    }

    func kabulEdildi(sira: Int? = nil) {
        // 202'den sonra ilk durum yanıtı gelene kadar ikinci bir yazmayı engelle.
        okuma.uygula(DegisimDurumu(durum: "sirada", sira: sira))
        if gorunurluk != .durdu { okuma.yenile() }
    }

    private func durumuIzle() {
        guard gorunurluk == .gorunur, gorev == nil else { return }
        if okuma.deger?.suruyor == true {
            gorev = Task { [weak self, uyu] in
                while !Task.isCancelled, self?.okuma.deger?.suruyor == true {
                    await uyu(.seconds(2))
                    guard !Task.isCancelled, let self else { return }
                    guard self.okuma.deger?.suruyor == true else { break }
                    // Yenileme önceki okumayı iptal eder. Yavaş yanıtın tamamlanmasına izin ver.
                    if !self.degisimOkumasi.okuyor { self.okuma.yenile() }
                }
                guard !Task.isCancelled else { return }
                self?.gorev = nil
                self?.durumuIzle()
            }
        } else if !gozlemKurulu {
            // İlk okuma ya da bir yazma yanıtı durumu değiştirene kadar bekleme görevi gerekmez.
            gozlemKurulu = true
            withObservationTracking {
                _ = okuma.durum
            } onChange: { [weak self] in
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    self.gozlemKurulu = false
                    self.durumuIzle()
                }
            }
        }
    }
}

@MainActor @Observable
public final class MuzikDegisimOturumu {
    public let okuma: YetenekliOkuma<DegisimDurumu>
    public let yukleyici: KayitYukleyici<IsYaniti>
    public let muzikKaydi = TekIstek()
    public var hata: String? { dogrulamaHatasi ?? muzikKaydi.hata }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private let ad: String
    @ObservationIgnored private let izleme: DegisimIzleme
    private var dogrulamaHatasi: String?

    public convenience init(api: any StudyoAPI, model: StudyoModeli, ad: String) {
        let oturum = model.isOturumu(ad)
        self.init(api: api, model: model, ad: ad, yukleyici: oturum.yukleyici, degisimOkumasi: oturum.muzikDegisimOkumasi())
    }

    init(api: any StudyoAPI, model: StudyoModeli, ad: String, yukleyici: KayitYukleyici<IsYaniti>,
         degisimOkumasi: DegisimOkumasi,
         uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) }) {
        self.api = api
        self.model = model
        self.ad = ad
        self.yukleyici = yukleyici
        okuma = degisimOkumasi.okuma
        izleme = DegisimIzleme(degisimOkumasi: degisimOkumasi, uyu: uyu)
    }

    /// Görünürken ilk durum `okuma.baslat()` ile alınır.
    public func izle() { izleme.izle() }
    public func durdur() { izleme.durdur() }

    public func degistir(muzik: String?, db: Double?, ofset: Double?) {
        degistir(kimlik: muzik, db: db, ofset: ofset, isteSecilebilir: true)
    }

    /// Tür bilgisi olan kitaplık seçimi ses efektlerini yerelde eler.
    public func degistir(muzik: MuzikParcasi, db: Double?, ofset: Double?) {
        degistir(kimlik: muzik.kimlik, db: db, ofset: ofset, isteSecilebilir: muzik.isteSecilebilir)
    }

    private func degistir(kimlik: String?, db: Double?, ofset: Double?, isteSecilebilir: Bool) {
        guard model.yetenek("muzik_degistir"), yukleyici.veri?.kayit.asama == .bitti,
              !muzikKaydi.bekliyor, okuma.deger?.suruyor != true else { return }
        guard isteSecilebilir else {
            dogrulamaHatasi = MuzikParcasi.isteSecilemezIletisi
            return
        }
        dogrulamaHatasi = nil
        let api = self.api, ad = self.ad
        muzikKaydi.gonder({ await api.isMuzigiSec(ad: ad, muzik: kimlik, db: db, ofset: ofset) }) { [weak self] _ in
            self?.izleme.kabulEdildi()
            self?.muzikKaydi.anahtarDegisti(UUID().uuidString)
        }
    }
}

@MainActor @Observable
public final class CekimYenidenOturumu {
    public let okuma: YetenekliOkuma<DegisimDurumu>
    public let yukleyici: KayitYukleyici<IsYaniti>
    public let uretim = TekIstek()
    /// Çağıran, görünür çekim listesinden günceller.
    public var kaynaklarVar = false
    public var hata: String? { dogrulamaHatasi ?? uretim.hata }

    @ObservationIgnored private let api: any StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private let ad: String
    @ObservationIgnored private let izleme: DegisimIzleme
    private var dogrulamaHatasi: String?
    @ObservationIgnored private var sonYazma: (asama: Asama, okumaSayisi: Int)?

    public convenience init(api: any StudyoAPI, model: StudyoModeli, ad: String) {
        let oturum = model.isOturumu(ad)
        self.init(api: api, model: model, ad: ad, yukleyici: oturum.yukleyici, degisimOkumasi: oturum.cekimYenidenOkumasi())
    }

    init(api: any StudyoAPI, model: StudyoModeli, ad: String, yukleyici: KayitYukleyici<IsYaniti>,
         degisimOkumasi: DegisimOkumasi,
         uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) }) {
        self.api = api
        self.model = model
        self.ad = ad
        self.yukleyici = yukleyici
        okuma = degisimOkumasi.okuma
        izleme = DegisimIzleme(degisimOkumasi: degisimOkumasi, uyu: uyu)
    }

    /// Görünürken ilk durum `okuma.baslat()` ile alınır.
    public func izle() { izleme.izle() }
    public func durdur() { izleme.durdur() }

    private var asama: Asama? {
        if let sonYazma, sonYazma.okumaSayisi == yukleyici.okumaSayisi { return sonYazma.asama }
        return yukleyici.veri?.kayit.asama
    }

    public func uret(sira: Int, not: String) {
        guard model.yetenek("cekim_yeniden"), !uretim.bekliyor, okuma.deger?.suruyor == false else { return }
        guard asama == .bitti else {
            dogrulamaHatasi = "Çekimi yeniden üretmek için iş bitmiş olmalı"
            return
        }
        guard kaynaklarVar else {
            dogrulamaHatasi = Istemci.HAM_KAYNAK_YOK
            return
        }
        dogrulamaHatasi = nil
        let api = self.api, ad = self.ad, model = self.model
        uretim.gonder({ await api.cekimYeniden(ad: ad, sira: sira, not: not) }) { [weak self, weak yukleyici] kayit in
            if let yukleyici { self?.sonYazma = (kayit.asama, yukleyici.okumaSayisi) }
            model.yenile()
            yukleyici?.yenile()
            self?.izleme.kabulEdildi(sira: sira)
            self?.uretim.anahtarDegisti(UUID().uuidString)
        }
    }
}
