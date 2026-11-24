import Foundation
import Observation

// Metin onayı ekranının çekirdeği: kapı durumu (`MetinOnayiDurumu`) + düzenleme deposu (`TaslakDeposu`) + iki ayrı istek kapısı
// (onay ve düzeltme) + işin yükleyicisi tek nesnede. Görünüm yalnız gösterir ve çağırır; hiçbir kapı kararı görünümde verilmez.
// Hiçbir yöntem klavye ya da varsayılan düğmeyle ayrıcalıklı değildir: onay yalnız `onayla()` ile, o da yalnız `onaylaEtkin` iken gider.

/// Düzeltme notu en çok bu kadar (sunucu: `not.trim().length <= 500`, JS UTF-16 birimi).
public let NOT_EN_COK = 500

/// `TekIstek` anahtarı (`"<ad>|<durum>|<güncelleme>|<sha>"`): iş ilerleyince ya da taslak değişince iki kapı da açılır.
public func metinIstekAnahtari(ad: String, yanit: IsYaniti) -> String {
    "\(ad)|\(yanit.kayit.durum.rawValue)|\(yanit.kayit.guncelleme)|\(yanit.taslak?.sha ?? "")"
}

/// "İddia → kanıt" satırı: işaret + iddia + (kanıtlıysa) kaynak · m:ss, değilse "bilinmiyor".
public struct IddiaSatiri: Equatable, Sendable {
    public var isaret: DurumIsareti
    public var iddia: String
    public var kaynak: String
}

public func iddiaSatiri(_ d: Iddia) -> IddiaSatiri {
    let kaynak: String
    switch d.durum {
    case .bilinmiyor: kaynak = "bilinmiyor"
    case .kanit: kaynak = (d.kaynak ?? "kaynak yok") + (d.zaman.map { " · \(dakikaSaniye($0))" } ?? "")
    }
    return IddiaSatiri(isaret: iddiaIsareti(d.durum), iddia: d.iddia, kaynak: kaynak)
}

public struct KancaSatiri: Equatable, Sendable {
    public var metin: String
    /// Metnin ilk cümlesi şu an bu kanca.
    public var mevcut: Bool
}

/// Ekran okuyucu için önizleme: uyarılı cümleler açıkça işaretlenir (görünümde yalnız altı çizili/çerçeveli).
public func onizlemeEtiketi(_ parcalar: [MetinParcasi]) -> String {
    parcalar.map { $0.uyari ? "[uyarılı cümle: \($0.metin)]" : $0.metin }.joined()
}

@MainActor @Observable
public final class MetinOnayiOturumu {
    public let ad: String
    public private(set) var durum: MetinOnayiDurumu
    public private(set) var not = ""
    /// Onay ve düzeltme ayrı kapılardır; ikisi de bekliyorken diğeri de kapalıdır (`bekliyor`).
    public let onay = TekIstek()
    public let duzeltIstegi = TekIstek()
    public let yukleyici: KayitYukleyici<IsYaniti>

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli   // güçlü: model bu nesneyi sahiplenmez; başarı kapanışları `yenile()` kaybolmasın diye modeli güçlü tutar
    @ObservationIgnored private let depo: TaslakDeposu

    /// `yanit`: bağlanma anındaki yanıt; kayıtlı düzenleme (sha, metin, gönderilen) depodan geri yüklenir.
    init(ad: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<IsYaniti>, yanit: IsYaniti) {
        self.ad = ad
        self.api = api
        self.model = model
        self.depo = model.taslaklar
        self.yukleyici = yukleyici
        self.durum = MetinOnayiDurumu(yanit: yanit, kayitli: model.taslaklar.al(ad))
        // Bağlanırken mevcut anahtar bildirilir (görünümün `initial: true` davranışı): kapılar açık başlar.
        let a = metinIstekAnahtari(ad: ad, yanit: yanit)
        onay.anahtarDegisti(a)
        duzeltIstegi.anahtarDegisti(a)
        // 409: sunucudaki iş değişmiş olabilir; yeniden oku (hata iletisi yine görünür kalır).
        let yenile: @MainActor (Int) -> Void = { [weak self] d in
            guard d == 409 else { return }
            model.yenile()
            self?.yukleyici.yenile()
        }
        onay.hataTepkisi = yenile
        duzeltIstegi.hataTepkisi = yenile
    }

    // MARK: Yanıt

    /// Yükleyicinin en son yanıtını uygular: önce kapı durumu (`yanitGuncellendi`), sonra aynı yanıtın anahtarıyla iki kapı.
    /// Yalnız kendi yükleyicisini okur: başka bir kaydın geç yanıtı bu oturuma dokunamaz.
    public func yanitUygula() {
        guard let y = yukleyici.veri else { return }
        durum.yanitGuncellendi(y)
        let a = metinIstekAnahtari(ad: ad, yanit: y)
        onay.anahtarDegisti(a)
        duzeltIstegi.anahtarDegisti(a)
    }

    // MARK: Kapı etkinliği (görünüm yalnız bunlara bağlanır)

    public var kilitli: Bool { model.kilitli }
    public var bekliyor: Bool { onay.bekliyor || duzeltIstegi.bekliyor }
    public var onaylaEtkin: Bool { durum.onaylaEtkin(kilitli: kilitli, bekliyor: bekliyor) }
    public var duzeltEtkin: Bool { durum.duzeltEtkin(not: not, kilitli: kilitli, bekliyor: bekliyor) }
    /// Metin kutusu bekleme sırasında salt okunurdur.
    public var duzenlemeKilitli: Bool { bekliyor }
    public var kancaEtkin: Bool { !bekliyor && durum.yanit.taslak != nil }
    public var yeniTaslakEtkin: Bool { !bekliyor && durum.cakisma }
    public var okudumGorunur: Bool { durum.yanit.taslak != nil }
    public var uyariKutusuGorunur: Bool { durum.uyariKutusuGerekli }
    /// Görünür hata (en son istek); taslak okunamadıysa kendi iletisi ayrıca `taslakHatasi`'nda.
    public var hata: String? { onay.hata ?? duzeltIstegi.hata }
    public var taslakHatasi: String? { durum.yanit.taslak == nil ? "Taslak okunamadı; işi yeniden oku." : nil }

    // MARK: Metinler

    public var baslik: String {
        let k = durum.yanit.kayit
        return "\(k.baslik) · \(k.oyun.kisaAd) · \(model.turAdi(k.tur))"
    }
    public var sureSatiri: String { "\(durum.tahminiSaniye) sn tahmini · \(durum.kelimeSayisi) kelime" }
    public var geriDonusSatiri: String? { durum.yanit.kayit.geriDonusNedeni.map { "Üretim metni geri gönderdi: \($0)" } }
    public var goruntuYetersizSatiri: String? { durum.yanit.taslak?.cikti.goruntuYetersiz.map { "Görüntü yetersiz: \($0.neden)" } }
    public var uyarilar: [MetinUyarisi] { durum.yanit.kayit.metinUyarilari }
    public var iddiaSatirlari: [IddiaSatiri] { durum.yanit.taslak?.cikti.iddialar.map(iddiaSatiri) ?? [] }
    public var kancalar: [KancaSatiri] {
        guard let t = durum.yanit.taslak else { return [] }
        let m = durum.mevcutKancaIndeksi
        return t.cikti.kancaVaryantlari.enumerated().map { KancaSatiri(metin: $1, mevcut: $0 == m) }
    }
    public var yeniTaslakMetni: String? { durum.yanit.taslak?.cikti.metin }
    public var notSayaci: String { "\(not.utf16.count) / \(NOT_EN_COK)" }

    // MARK: Düzenleme (her yazım depoya gider)

    /// Kullanıcı düzenlemesi. Bekleme sırasında ya da değişiklik yoksa hiçbir şey olmaz; yazımda `gonderilen` depoda korunur.
    public func yaz(_ yeni: String) {
        guard !bekliyor, !tamEsit(yeni, durum.metin) else { return }
        durum.yaz(yeni, bekliyor: false)
        depo.yaz(ad, sha: durum.temel, metin: durum.metin)
    }

    public func kancaKullan(_ varyant: String) {
        guard kancaEtkin else { return }
        yaz(ilkCumleyiDegistir(durum.metin, varyant))
    }

    /// Çakışmada: sunucudaki yeni taslağı al. Gönderilen kaydı depoda açıkça temizlenir.
    public func yeniTaslagiAl() {
        guard yeniTaslakEtkin else { return }
        durum.yeniTaslagiAl(bekliyor: false)
        depo.yaz(ad, sha: durum.temel, metin: durum.metin, gonderilen: .some(nil))
    }

    public func okudumDegistir(_ deger: Bool) {
        guard !bekliyor, okudumGorunur else { return }
        durum.okudum = deger
    }

    public func uyariyiGordumDegistir(_ deger: Bool) {
        guard !bekliyor, durum.uyariKutusuGerekli else { return }
        durum.uyariyiGordum = deger
    }

    /// Düzeltme notu: en çok `NOT_EN_COK` UTF-16 birimi (sunucuyla aynı sayım); aşan kısım kesilir.
    public func notYaz(_ yeni: String) {
        guard !bekliyor else { return }
        not = utf16Sinirla(yeni, enCok: NOT_EN_COK)
    }

    // MARK: Gönderme

    /// "Onayla ve üret". İstek tıklama anında alınır; gönderilen odur (sonradan düzenlenen değil). Kapalıysa hiçbir şey olmaz.
    public func onayla() {
        guard onaylaEtkin else { return }
        let istek = durum.onayIstegi()
        let api = self.api, ad = self.ad, model = self.model, depo = self.depo
        onay.gonder({ await api.metinOnayla(ad: ad, metin: istek.metin, taslakSha: istek.taslakSha, uyarilariKabul: istek.uyarilariKabul) }) { [weak self] _ in
            if let self {
                // Sunucuya giden metin kaydedilir; bu arada düzenlendiyse uyarı kapısı yeniden gerekir (`onayBasarili` kutuları sıfırlar).
                self.durum.onayBasarili(gonderilen: istek.metin)
                depo.yaz(ad, sha: self.durum.temel, metin: self.durum.metin, gonderilen: .some(self.durum.uyariMetni))
                self.yukleyici.yenile()
            } else if let g = depo.al(ad) {
                // Ekran bu arada bırakıldı: düzenleme olduğu gibi kalır, yalnız gönderilen metin işlenir.
                depo.yaz(ad, sha: g.sha, metin: g.metin, gonderilen: .some(istek.metin))
            } else {
                depo.yaz(ad, sha: istek.taslakSha, metin: istek.metin, gonderilen: .some(istek.metin))
            }
            model.yenile()
        }
    }

    /// "Notla yeniden yaz": başarıda düzenleme deposu silinir.
    public func yenidenYaz() {
        guard duzeltEtkin else { return }
        let gonderilecek = jsKirp(not)
        let api = self.api, ad = self.ad, model = self.model, depo = self.depo
        duzeltIstegi.gonder({ await api.metinDuzelt(ad: ad, not: gonderilecek) }) { [weak self] _ in
            depo.sil(ad)
            self?.yukleyici.yenile()
            model.yenile()
        }
    }

    /// Taslak okunamadığında "yeniden oku".
    public func yenidenOku() { yukleyici.yenile() }
}
