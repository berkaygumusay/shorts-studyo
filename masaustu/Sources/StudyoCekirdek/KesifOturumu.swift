import Foundation
import Observation

// Seçili bir keşif/iş kaydının görünüm ömrü boyunca yaşayan çekirdek nesneleri. Görünümler yalnız bunları gösterir ve çağırır:
// kayıt yükleyici (SSE dahil, seçili kayıt başına tek akış), kayıt başına tek `TekIstek` kapısı, seçim durumu, konu devamı.
// Görünüm yeniden kurulsa da (durum değişince alt ekran değişir) nesne üst görünümde yaşar; kayıt değişince bırakılır.

// MARK: Saf yardımcılar

/// Kenar listesindeki satırın imzası (keşif için `durum`); satır yoksa "".
public func kesifImzasi(durum: DurumYaniti?, kimlik: String) -> String {
    durum?.kesifler.first { $0.kimlik == kimlik }?.durum.rawValue ?? ""
}

/// Kenar listesindeki iş satırının imzası (`durum|asama|guncelleme`); satır yoksa "".
public func isImzasi(durum: DurumYaniti?, ad: String) -> String {
    guard let i = durum?.isler.first(where: { $0.ad == ad }) else { return "" }
    return "\(i.durum.rawValue)|\(i.asama.rawValue)|\(i.guncelleme)"
}

/// `TekIstek` anahtarı: keşif ilerleyince (durum, seçilen tür, oyun) kapı açılır; kayıt henüz yüklenmediyse "".
public func kesifIstekAnahtari(_ k: Kesif?) -> String {
    guard let k else { return "" }
    return "\(k.kimlik)|\(k.durum.rawValue)|\(k.secilenTur ?? "")|\(k.oyun?.ad ?? "")"
}

/// Sunucu `oyun_adi` için en çok 200 karakter (JS `maxLength` ile aynı birim: UTF-16).
public let OYUN_ADI_EN_COK = 200

public func oyunAdiSinirla(_ metin: String) -> String { utf16Sinirla(metin, enCok: OYUN_ADI_EN_COK) }

/// "✓ Tanındı: <ad> (<kısa ad>)" + yayıncı varsa " · <yayıncı>".
public func tanindiSatiri(_ o: Oyun) -> String {
    var s = "✓ Tanındı: \(o.ad) (\(o.kisaAd))"
    if let y = o.yayinci { s += " · \(y)" }
    return s
}

/// Konu ekranı başlığı: "<kısa ad> · <tür> — bir konu seç".
public func konuBasligi(_ k: Kesif) -> String {
    let tur = k.turler.first { $0.anahtar == k.secilenTur }?.ad ?? k.secilenTur ?? ""
    let oyun = k.oyun?.kisaAd ?? k.girdi
    return (tur.isEmpty ? oyun : "\(oyun) · \(tur)") + " — bir konu seç"
}

/// Tür kartı alt metni: kilitli türde "yakında".
public func turKartAciklamasi(_ t: KesifTuru) -> String { t.kilitli ? "yakında" : t.aciklama }

public func tiklanabilirKonuVar(_ k: Kesif) -> Bool { k.konular.contains { $0.tiklanabilir } }

/// İlk geçerli videonun küçük resmi (yalnız `i.ytimg.com`); bozuk kimlikte nil.
public func konuKucukResmi(_ k: Konu) -> URL? {
    for v in k.videolar { if let u = kucukResim(v.id) { return u } }
    return nil
}

public struct KonuKartMetni: Equatable, Sendable {
    public var videoSayisi: String
    public var kanal: String
    public var ekKaynak: String?
    public var sure: String
    /// Rozet metni: "5:13 klip"; süre bilinmiyorsa "süre bilinmiyor".
    public var sureEtiketi: String
    /// Yalnız tıklanamayan konuda: sunucunun nedeni ya da "seçilemez".
    public var neden: String?
    public var onerilen: Bool
    public var surprizbozan: Bool
}

public func konuKartMetni(_ k: Konu) -> KonuKartMetni {
    let sure = toplamSure(k.videolar)
    return KonuKartMetni(videoSayisi: "\(k.videolar.count) video", kanal: "\(k.videoKaynak) kanal",
                  ekKaynak: k.ekKaynaklar.isEmpty ? nil : "+\(k.ekKaynaklar.count) kaynak", sure: sure,
                  sureEtiketi: sure == "süre bilinmiyor" ? sure : "\(sure) klip",
                  neden: k.tiklanabilir ? nil : (k.nedenTiklanamaz ?? "seçilemez"),
                  onerilen: k.onerilen, surprizbozan: k.surprizbozan)
}

/// Açılır kaynak listesi satırı: `baglanti` varsa `ana` bağlantı, `ek` yanındaki düz metin; yoksa her şey düz metin.
public struct KaynakSatiri: Equatable, Sendable {
    public var ana: String
    public var ek: String?
    public var baglanti: URL?
}

public func kaynakSatirlari(_ k: Konu) -> [KaynakSatiri] {
    var s: [KaynakSatiri] = []
    for v in k.videolar {
        if let u = guvenliBaglanti(v.url) {
            s.append(KaynakSatiri(ana: v.baslik, ek: "· \(v.kanal)", baglanti: u))
        } else {
            s.append(KaynakSatiri(ana: "\(v.baslik) · \(v.kanal) · \(v.url)", ek: nil, baglanti: nil))
        }
    }
    for e in k.ekKaynaklar { s.append(KaynakSatiri(ana: e, ek: nil, baglanti: guvenliBaglanti(e))) }
    return s
}

// MARK: Yeni keşif (rota .yeni)

public enum BaslaticiEkrani: Sendable, Equatable { case yeni, ana }

/// "Yeni video" ve ana sayfa aramalarının `TekIstek` kapısı. Başarıda yalnız başlatıcı aktifken ve rota kendi ekranına aitken keşfe geçer.
@MainActor @Observable
public final class KesifBaslatici {
    public let istek = TekIstek()
    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli   // güçlü: modelin bu nesneyi sahiplenmesi yok (döngü olmaz); başarı kapanışları da modeli güçlü tutar, böylece oturum bırakılsa da `yenile()` kaybolmaz
    @ObservationIgnored private let ekran: BaslaticiEkrani
    @ObservationIgnored private var aktif = false

    init(api: StudyoAPI, model: StudyoModeli, ekran: BaslaticiEkrani) {
        self.api = api
        self.model = model
        self.ekran = ekran
        istek.anahtarDegisti("")
    }

    public func gorunduYa() { aktif = true }
    public func ayrildi() { aktif = false }

    public func araEtkin(_ metin: String) -> Bool {
        model.kesitAkisi && StudyoCekirdek.araEtkin(metin: metin, diskAz: model.diskAz, kilitli: model.kilitli, bekliyor: istek.bekliyor)
    }

    /// Return da "Ara" da buraya gelir; kapı kapalıysa hiçbir şey olmaz.
    public func ara(_ metin: String) {
        guard araEtkin(metin) else { return }
        let ad = kirpilmisOyunAdi(metin)
        let api = self.api
        let model = self.model   // güçlü: oturum bırakılsa da kenar listesi yenilensin
        let ekran = self.ekran
        let kanalNesli = model.kanalNesli
        istek.gonder({ await api.kesifBaslat(oyunAdi: ad) }) { [weak self] k in
            guard model.kanalNesli == kanalNesli else { return }
            model.yenile()
            guard self?.aktif == true else { return }
            switch (ekran, model.rota) {
            case (.yeni, .yeni(_)), (.ana, .ana): model.rota = .kesif(k.kimlik)
            default: break
            }
        }
    }
}

// MARK: Keşif (rota .kesif)

@MainActor @Observable
public final class KesifOturumu {
    public let kimlik: String
    public let yukleyici: KayitYukleyici<Kesif>
    /// oyun seçimi, tür tarama başlatma, iptal: hepsi bu tek kapıdan.
    public let adimIstegi = TekIstek()
    public let konuIstegi = TekIstek()
    /// 202 sonrası iş bulunamadı / durum okunamadı iletisi.
    public private(set) var kayip: String?
    /// İşaretlenmiş (henüz gönderilmemiş) tür.
    public private(set) var isaretliTur: String?
    public private(set) var konuSecimi = KonuSecimi()

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli   // güçlü: modelin bu nesneyi sahiplenmesi yok (döngü olmaz); başarı kapanışları da modeli güçlü tutar, böylece oturum bırakılsa da `yenile()` kaybolmaz
    /// Ekran görünür (baslat..durdur). `nesil` her `durdur`da artar: ayrılıp dönen kullanıcı, uçuştaki eski yanıtla rotadan çekilmez.
    @ObservationIgnored private var aktif = false
    @ObservationIgnored private var nesil = 0

    init(kimlik: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<Kesif>) {
        self.kimlik = kimlik
        self.api = api
        self.model = model
        self.yukleyici = yukleyici
    }

    public var veri: Kesif? { yukleyici.veri }
    public var olaylar: [Olay] { yukleyici.olaylar }

    public var canliSurecVar: Bool { model.yetenek("canli_surec") }

    public var asama: String? {
        guard canliSurecVar else { return nil }
        let kayitAsamasi = veri?.kesifAsamasi
        guard let olayAsamasi = yukleyici.canli.asama else { return kayitAsamasi }
        if let tarama = veri?.taramaBaslangici.flatMap(isoTarih), olayAsamasi.zaman < tarama { return kayitAsamasi }
        if kayitAsamasi == nil || yukleyici.kayitOkumaBaslangici.map({ olayAsamasi.zaman >= $0 }) == true {
            return olayAsamasi.ad
        }
        return kayitAsamasi
    }

    public var hataAsamasi: String? { canliSurecVar ? veri?.hataAsamasi : nil }
    public var bulunanVideolar: [BulunanVideo] { canliSurecVar ? yukleyici.canli.bulunanVideolar : [] }
    public var yuzde: Double? { canliSurecVar ? yukleyici.canli.ilerleme?.deger.yuzde : nil }

    public var kalanSureTahmini: CanliSureTahmini? {
        guard canliSurecVar else { return nil }
        if let olay = yukleyici.canli.ilerleme?.kalanSure { return olay }
        guard let alindi = yukleyici.kayitAlindi else { return nil }
        return CanliSureTahmini(ms: veri?.kalanSureTahminiMs, alindi: alindi)
    }

    public func kalanSure(simdi: Date = .now) -> TimeInterval? { kalanSureTahmini?.kalan(simdi: simdi) }

    public func baslat() {
        aktif = true
        let rota = Rota.kesif(kimlik)
        model.seritKaynagiBagla(rota: rota) { [weak self] in
            guard let o = self, let k = o.veri else { return nil }
            return adimSeridiKonumu(rota: rota, kesif: k, is: nil)
        }
        yukleyici.baslat()
    }
    public func durdur() {
        aktif = false
        nesil += 1
        model.seritKaynagiBirak(rota: .kesif(kimlik))
        yukleyici.durdur()
    }

    /// Kenar listesi satırının imzası; görünüm `.onChange(of:initial: true)` ile `yukleyici.imzaDegisti`'ye iletir.
    public var imza: String { kesifImzasi(durum: model.durum, kimlik: kimlik) }
    /// `TekIstek` anahtarı; görünüm `.onChange(of:initial: true)` ile `anahtarDegisti`'ye iletir.
    public var istekAnahtari: String { kesifIstekAnahtari(yukleyici.veri) }
    public func anahtarDegisti(_ a: String) {
        adimIstegi.anahtarDegisti(a)
        konuIstegi.anahtarDegisti(a)
    }

    public var yenidenKapali: Bool { model.kilitli || adimIstegi.bekliyor }

    /// Başarı kapanışı: oturum bu arada bırakılsa da model yenilenir (güçlü `model`), oturum yalnız yaşıyorsa yenilenir.
    private static func bitti(_ model: StudyoModeli, _ oturum: KesifOturumu?) {
        model.yenile()
        oturum?.yukleyici.yenile()
    }

    // MARK: oyun / tür / iptal

    public func oyunSec(_ ad: String) {
        guard !yenidenKapali else { return }
        let api = self.api, k = kimlik, model = self.model
        adimIstegi.gonder({ await api.oyunSec(kimlik: k, ad: ad) }) { [weak self] _ in Self.bitti(model, self) }
    }

    /// Tür kartı yalnız işaretler; kilitli tür işaretlenmez. POST "Taramayı başlat" ile gider.
    public func turIsaretle(_ anahtar: String) {
        guard let t = veri?.turler.first(where: { $0.anahtar == anahtar }), !t.kilitli else { return }
        isaretliTur = anahtar
    }

    public var taramaEtkin: Bool {
        StudyoCekirdek.taramaEtkin(secilenTur: isaretliTur, turler: veri?.turler ?? [], kilitli: model.kilitli, bekliyor: adimIstegi.bekliyor)
    }

    public func taramayiBaslat() {
        guard taramaEtkin, let tur = isaretliTur else { return }
        let api = self.api, k = kimlik, model = self.model
        adimIstegi.gonder({ await api.turSec(kimlik: k, anahtar: tur) }) { [weak self] _ in Self.bitti(model, self) }
    }

    public func iptal() {
        guard !yenidenKapali else { return }
        let api = self.api, k = kimlik, model = self.model
        adimIstegi.gonder({ await api.kesifIptal(kimlik: k) }) { [weak self] _ in Self.bitti(model, self) }
    }

    // MARK: konu

    public func konuIsaretle(_ konu: Konu) { konuSecimi.sec(konu) }

    /// Seçili aday yeni listede yoksa ya da tıklanamaz olduysa düşer.
    public var seciliKonu: String? {
        guard let k = veri else { return nil }
        var s = konuSecimi
        s.kesifGuncellendi(k)
        return s.secili
    }

    public var devamEtkin: Bool {
        guard let k = veri else { return false }
        var s = konuSecimi
        s.kesifGuncellendi(k)
        return s.devamEtkin(kesif: k, kilitli: model.kilitli, diskAz: model.diskAz, bekliyor: konuIstegi.bekliyor)
    }

    /// 202 → durumu yenile → bu keşif+aday için en yeni işi bul → `.isKaydi`. Kullanıcı bu arada başka yere gittiyse rotaya dokunulmaz.
    public func devamEt() {
        guard devamEtkin, let aday = seciliKonu else { return }
        kayip = nil
        let api = self.api, k = kimlik, model = self.model, bu = nesil, kanalNesli = model.kanalNesli
        konuIstegi.gonder({ await api.konuSec(kimlik: k, aday: aday) }) { [weak self] kayit in
            // Oturum bırakılmış olsa da kenar listesi yenilenir; rota yalnız hâlâ aynı görünüm ömründeyse değişir.
            guard model.kanalNesli == kanalNesli else { return }
            model.yenile()
            guard let self else { return }
            self.yukleyici.yenile()
            let aday = kayit.aday
            Task { [weak self] in
                guard model.kanalNesli == kanalNesli else { return }
                let s = await api.durum()
                guard model.kanalNesli == kanalNesli else { return }
                self?.isBulundu(s, aday: aday, nesil: bu)
            }
        }
    }

    private func isBulundu(_ s: ApiSonuc<DurumYaniti>, aday: String, nesil bu: Int) {
        guard aktif, bu == nesil else { return }
        switch s {
        case .hata(_, let ileti): kayip = ileti
        case .tamam(_, let d):
            guard let ad = isAdiBul(durum: d, kesif: kimlik, aday: aday) else { kayip = IS_YOK; return }
            if model.rota == .kesif(kimlik) { model.rota = .isKaydi(ad) }
        }
    }

    // MARK: gezinme

    /// "Yeni keşif" / "Aynı oyunla yeni keşif".
    public func yeniKesif(ayniOyunla: Bool) {
        model.rota = .yeni(oyun: ayniOyunla ? (veri?.oyun?.ad ?? veri?.girdi) : nil)
    }
}

// MARK: İş (rota .isKaydi)

@MainActor @Observable
public final class IsOturumu {
    public let ad: String
    public let yukleyici: KayitYukleyici<IsYaniti>
    @ObservationIgnored private let model: StudyoModeli   // güçlü: modelin bu nesneyi sahiplenmesi yok (döngü olmaz); başarı kapanışları da modeli güçlü tutar, böylece oturum bırakılsa da `yenile()` kaybolmaz

    @ObservationIgnored private let api: StudyoAPI
    /// Kontrol raporu sayfası: kayıt başına tek; üretim ve bitti ekranları paylaşır, kabuk (`seciliRapor`) pencere düzeyinde barındırır.
    public let rapor: RaporOturumu

    init(ad: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<IsYaniti>) {
        self.ad = ad
        self.api = api
        self.model = model
        self.yukleyici = yukleyici
        self.rapor = RaporOturumu(ad: ad, api: api, metin: { [weak yukleyici] in yukleyici?.veri?.kontrolRaporu })
    }

    public func sureOkuma() -> YetenekliOkuma<AsamaSureleri> {
        YetenekliOkuma(yetenek: "asama_sureleri", model: model) { [api, ad] in await api.isSureleri(ad: ad) }
    }

    public func ekVideoAc(ek: Bool, bilinenAdlar: Set<String>) async -> ApiSonuc<EkVideoYaniti> {
        guard ek, model.yetenek("ayni_konu_coklu"), let kayit = veri?.kayit else {
            return .hata(durum: 400, ileti: "Konu kaydı okunamadı")
        }
        guard !model.kilitli else { return .hata(durum: 423, ileti: "Sunucu kilitli") }
        let oncekiAdlar = bilinenAdlar.union(model.durum?.isler.map(\.ad) ?? []).union([ad])
        switch await api.kesifKonuSec(kimlik: kayit.kesif, aday: kayit.aday, ek: ek) {
        case .hata(let durum, let ileti):
            return .hata(durum: durum, ileti: ileti)
        case .tamam(let durum, let yeni):
            defer { model.yenile() }
            if let ad = yeni.ad, !ad.isEmpty {
                return .tamam(durum: durum, veri: EkVideoYaniti(ad: ad))
            }

            // Şu anki sunucu 202'de kayıt döndürür, adı durum özetinde görünür.
            let yeniDurum = await api.durum()
            let grup = yeni.kardes?.grup ?? kayit.kardes?.grup ?? ad
            let siralar = yeni.kardes.map { [$0.sira] } ?? [2, 3]
            let beklenenAdlar = Set(siralar.map { ekVideoAdi(grup: grup, sira: $0) })
            let adaylar = yeniDurum.veri?.isler.filter {
                $0.kesif == kayit.kesif && $0.aday == kayit.aday
                    && beklenenAdlar.contains($0.ad) && !oncekiAdlar.contains($0.ad)
            } ?? []
            let ad = adaylar.count == 1 ? adaylar.first?.ad : nil
            return .tamam(durum: durum, veri: EkVideoYaniti(ad: ad))
        }
    }

    public var asamaSureleriVar: Bool { model.yetenek("asama_sureleri") }
    public var taslakOnizlemeVar: Bool { model.yetenek("taslak_onizleme") }
    public var taslakKuyrukta: Bool {
        let etiket = "taslak:\(ad)"
        let sira = model.durum?.sira
        return sira?.calisanEtiketleri.contains(etiket) == true || sira?.bekleyenler.contains(etiket) == true
    }

    public func taslakOnizlemeOkuma() -> YetenekliOkuma<TaslakOnizlemeDurumu> {
        YetenekliOkuma(yetenek: "taslak_onizleme", model: model) { [api, ad] in await api.taslakOnizlemeDurumu(ad: ad) }
    }

    public func taslakVideoURL() -> URL? { api.taslakVideoURL(ad: ad) }
    public func medyaCerezi() -> HTTPCookie? { api.medyaCerezi() }

    public func gorselOkuma(_ anahtar: MedyaAnahtari) -> MedyaYukleyici {
        MedyaYukleyici(api: api, ad: ad, anahtar: anahtar)
    }

    public func kontrolOkuma() -> YetenekliOkuma<KontrolRaporuV3> {
        YetenekliOkuma(yetenek: "kontrol_yapisal", model: model) { [api, ad] in await api.kontrolRaporu(kaynak: .isKaydi(ad)) }
    }

    public func cekimOkuma() -> YetenekliOkuma<CekimListesi> {
        YetenekliOkuma(yetenek: "cekimler", model: model) { [api, ad] in await api.cekimler(ad: ad) }
    }

    public func yayinOkuma() -> YetenekliOkuma<YayinPaketi> {
        YetenekliOkuma(yetenekVar: { [model] in
            model.yetenek("yayin_paketi") || model.yetenek("yayin_varyasyonlari")
        }) { [api, ad] in await api.yayinPaketi(ad: ad) }
    }

    public func yayinOturumu(
        uyu: @escaping @Sendable (Duration) async -> Void = { try? await Task.sleep(for: $0) }
    ) -> YayinOturumu {
        YayinOturumu(api: api, model: model, ad: ad, okuma: yayinOkuma(), uyu: uyu)
    }

    public var kanitDefteriVar: Bool { model.yetenek("kanit_defteri") }

    public func kanitDefteriOku() async -> KanitDefteri? {
        guard kanitDefteriVar else { return nil }
        return await api.kanitDefteri(ad: ad).veri
    }

    public func muzikDegisimOkuma() -> YetenekliOkuma<DegisimDurumu> {
        muzikDegisimOkumasi().okuma
    }

    public func cekimYenidenOkuma() -> YetenekliOkuma<DegisimDurumu> {
        cekimYenidenOkumasi().okuma
    }

    func muzikDegisimOkumasi() -> DegisimOkumasi {
        DegisimOkumasi(yetenek: "muzik_degistir", model: model) { [api, ad] in await api.muzikDegisimi(ad: ad) }
    }

    func cekimYenidenOkumasi() -> DegisimOkumasi {
        DegisimOkumasi(yetenek: "cekim_yeniden", model: model) { [api, ad] in await api.cekimYenidenDurumu(ad: ad) }
    }

    public func varyantOkuma() -> YetenekliOkuma<VaryantListesi> { model.varyantOkuma(ad: ad) }

    public func varyantOturumu() -> VaryantOturumu {
        VaryantOturumu(api: api, model: model, ad: ad, yukleyici: yukleyici)
    }

    public func cekimYenidenOturumu() -> CekimYenidenOturumu {
        CekimYenidenOturumu(api: api, model: model, ad: ad, yukleyici: yukleyici, degisimOkumasi: cekimYenidenOkumasi())
    }

    public func muzikDegisimOturumu() -> MuzikDegisimOturumu {
        MuzikDegisimOturumu(api: api, model: model, ad: ad, yukleyici: yukleyici, degisimOkumasi: muzikDegisimOkumasi())
    }

    public func yuklemeOturumu() -> YuklemeOturumu {
        YuklemeOturumu(ad: ad, api: api, yetenekVar: { [model] in model.yetenek("uygulamadan_yukle") },
                       kilitli: { [model] in model.kilitli },
                       kayit: { [weak yukleyici] in yukleyici?.veri?.yukleme })
    }

    public func bittiB4Kaynaklari() -> (
        model: StudyoModeli,
        kapakAdayiOku: @Sendable (Int) async -> ApiSonuc<Data>,
        varyantVideoURL: @MainActor (String) -> URL
    ) {
        (model, { [api, ad] n in await api.kapakAdayi(ad: ad, n: n) },
         { [api, ad] kimlik in api.varyantVideoURL(ad: ad, kimlik: kimlik) })
    }

    public func kitaplikSecimi() -> IsKitaplikSecimi {
        IsKitaplikSecimi(api: api, model: model, ad: ad,
                        kaydiOku: { [weak yukleyici] in (yukleyici?.veri?.kayit, yukleyici?.okumaSayisi ?? 0) },
                        yenile: { [weak yukleyici] in yukleyici?.yenile() })
    }

    /// Metin onayı ekranının oturumu: bu işin yüklü yanıtından kurulur (yanıt yoksa nil); yükleyici bu oturumunkidir.
    public func metinOturumu() -> MetinOnayiOturumu? {
        guard let y = veri else { return nil }
        return MetinOnayiOturumu(ad: ad, api: api, model: model, yukleyici: yukleyici, yanit: y,
                                 kayitHatasi: { [weak self] in self?.hataBildir($0) })
    }

    /// Ekran değişse de (ör. 409 sonrası yeniden okuma işi ilerletti) kaybolmayan, kayıt düzeyinde görünür ileti.
    /// Kapatılabilir; yeniden okumadan sonra gelen BİR SONRAKİ durum değişikliğinde (iş ilerledi) kendiliğinden kalkar.
    public private(set) var bildirilenHata: String?
    @ObservationIgnored private var hataImzasi: String?
    @ObservationIgnored private var hataYenilendi = false
    @ObservationIgnored private var hataOkumasi = 0

    private func yanitImzasi() -> String? { veri.map { "\($0.kayit.durum.rawValue)|\($0.kayit.asama.rawValue)|\($0.kayit.guncelleme)" } }

    func hataBildir(_ ileti: String?) {
        bildirilenHata = ileti
        hataImzasi = yanitImzasi()
        hataYenilendi = false
        hataOkumasi = yukleyici.okumaSayisi
    }

    public func bildirilenHatayiKapat() { bildirilenHata = nil }

    /// Görünüm her kabul edilen okumada çağırır: hatadan sonraki İLK okuma hatayı doğuran yeniden okumadır (değişmese de sayılır;
    /// hata kalır, imza güncellenir); ondan sonraki her durum değişikliği hatayı çözülmüş sayar.
    public func yanitGeldi() {
        guard bildirilenHata != nil, yukleyici.okumaSayisi > hataOkumasi, let yeni = yanitImzasi() else { return }
        if !hataYenilendi { hataYenilendi = true; hataImzasi = yeni; return }
        if yeni != hataImzasi { bildirilenHata = nil }
    }

    /// Üretim ekranının oturumu (yanıt yüklenmeden de kurulur: ekran "yükleniyor" gösterir); yükleyici bu oturumunkidir.
    public func uretimOturumu() -> UretimOturumu {
        UretimOturumu(ad: ad, api: api, model: model, yukleyici: yukleyici, rapor: rapor)
    }

    /// Bitmiş video ekranının oturumu; Finder/pano işlemleri görünüm hedefinden gelir.
    public func bittiOturumu(eylemler: BittiEylemleri) -> BittiOturumu {
        BittiOturumu(ad: ad, api: api, model: model, yukleyici: yukleyici, eylemler: eylemler, rapor: rapor)
    }

    public var veri: IsYaniti? { yukleyici.veri }
    public var olaylar: [Olay] { yukleyici.olaylar }
    public var imza: String { isImzasi(durum: model.durum, ad: ad) }
    public func baslat() {
        let rota = Rota.isKaydi(ad)
        // Palet "Finder'da göster": yalnız bitmiş ve paketli işte.
        model.isPaketiKaynagiBagla(rota: rota) { [weak self] in
            guard let o = self, let k = o.veri?.kayit, k.durum == .bitti, let p = k.paket, !p.isEmpty else { return nil }
            return (o.ad, p)
        }
        model.seritKaynagiBagla(rota: rota) { [weak self] in
            guard let o = self, let y = o.veri else { return nil }
            return adimSeridiKonumu(rota: rota, kesif: nil, is: y)
        }
        model.raporKaynagiBagla(rota: rota, rapor: rapor)
        yukleyici.baslat()
    }
    public func durdur() {
        model.seritKaynagiBirak(rota: .isKaydi(ad))
        model.isPaketiKaynagiBirak(rota: .isKaydi(ad))
        model.raporKaynagiBirak(rota: .isKaydi(ad))
        rapor.kapat()
        yukleyici.durdur()
    }
}
