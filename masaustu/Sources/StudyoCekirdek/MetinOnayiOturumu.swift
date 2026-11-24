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
    /// Oturumun kendi (istek dışı) görünür iletisi: örn. düzenleyici ile model ayrıştı.
    public private(set) var yerelHata: String?
    /// Giriş yöntemi (IME) bileşimi açıkken onay kapalıdır: bileşen metin henüz modele işlenmemiştir.
    public private(set) var metinBilesimiAcik = false
    public private(set) var notBilesimiAcik = false
    @ObservationIgnored private var canliKaynak: (kimlik: UUID, oku: @MainActor () -> String?)?
    @ObservationIgnored private var metinBilesimleri: Set<UUID> = []
    @ObservationIgnored private var notBilesimleri: Set<UUID> = []
    /// Bileşim sürerken ertelenen yeniden tohumlama: bileşim bitince taslak metni kazanır.
    @ObservationIgnored private var tohumBekliyor = false

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli   // güçlü: model bu nesneyi sahiplenmez; başarı kapanışları `yenile()` kaybolmasın diye modeli güçlü tutar
    @ObservationIgnored private let depo: TaslakDeposu
    @ObservationIgnored private let kayitHatasi: (@MainActor (String?) -> Void)?
    @ObservationIgnored private var yerelHataNo = 0

    /// `yanit`: bağlanma anındaki yanıt; kayıtlı düzenleme (sha, metin, gönderilen) depodan geri yüklenir.
    init(ad: String, api: StudyoAPI, model: StudyoModeli, yukleyici: KayitYukleyici<IsYaniti>, yanit: IsYaniti,
         kayitHatasi: (@MainActor (String?) -> Void)? = nil) {
        self.kayitHatasi = kayitHatasi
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
            // Yeniden okuma ekranı değiştirirse (iş ilerledi) bu ekranla birlikte iletisi de gitmesin: kayıt satırına da bildirilir.
            if let h = self?.hata { kayitHatasi?(h) }
        }
        onay.hataTepkisi = yenile
        duzeltIstegi.hataTepkisi = yenile
    }

    // MARK: Yanıt

    /// Yükleyicinin en son yanıtını uygular: önce kapı durumu (`yanitGuncellendi`), sonra aynı yanıtın anahtarıyla iki kapı.
    /// Yalnız kendi yükleyicisini okur: başka bir kaydın geç yanıtı bu oturuma dokunamaz.
    public func yanitUygula() {
        guard let y = yukleyici.veri else { return }
        durum.yanitGuncellendi(y, tohumla: !metinBilesimiAcik)
        if metinBilesimiAcik, durum.tohumlanmayiBekliyor { tohumBekliyor = true }
        let a = metinIstekAnahtari(ad: ad, yanit: y)
        onay.anahtarDegisti(a)
        duzeltIstegi.anahtarDegisti(a)
    }

    // MARK: Kapı etkinliği (görünüm yalnız bunlara bağlanır)

    public var kilitli: Bool { model.kilitli }
    public var bekliyor: Bool { onay.bekliyor || duzeltIstegi.bekliyor }
    public var onaylaEtkin: Bool { !metinBilesimiAcik && durum.onaylaEtkin(kilitli: kilitli, bekliyor: bekliyor) }
    public var duzeltEtkin: Bool { !notBilesimiAcik && !metinBilesimiAcik && durum.duzeltEtkin(not: not, kilitli: kilitli, bekliyor: bekliyor) }
    /// Not kutusu: bekleme sırasında ve taslak okunamadığında salt okunur.
    public var notKilitli: Bool { bekliyor || durum.yanit.taslak == nil }
    /// Metin kutusu bekleme sırasında salt okunurdur.
    public var duzenlemeKilitli: Bool { bekliyor }
    public var kancaEtkin: Bool { !bekliyor && !metinBilesimiAcik && durum.yanit.taslak != nil }
    /// Bileşim sürerken kapalı: aksi halde bileşimin kesinleşmesi eski metni yeni taslağın üstüne yazardı.
    public var yeniTaslakEtkin: Bool { !bekliyor && !metinBilesimiAcik && durum.cakisma }
    public var okudumGorunur: Bool { durum.yanit.taslak != nil }
    public var uyariKutusuGorunur: Bool { durum.uyariKutusuGerekli }
    /// Görünür hata: üç kaynaktan (onay, düzeltme, oturum) EN YENİSİ; eski bir hata yenisini gizlemez.
    /// Taslak okunamadıysa kendi iletisi ayrıca `taslakHatasi`'nda.
    public var hata: String? {
        let adaylar: [(no: Int, ileti: String?)] = [(onay.hataNo, onay.hata), (duzeltIstegi.hataNo, duzeltIstegi.hata), (yerelHataNo, yerelHata)]
        return adaylar.filter { $0.ileti != nil }.max { $0.no < $1.no }?.ileti ?? nil
    }

    /// Görünüm: düzenleyici bileşim (IME) durumunu bildirir. Her düzenleyici kendi kimliğiyle bildirir; eski (kaldırılan) düzenleyicinin
    /// kapanışı yenisinin durumunu silmez. Kimlik kaldırılırken `false` ile bırakılır.
    public func bilesimDegisti(metin acik: Bool, kimlik: UUID) {
        if acik { metinBilesimleri.insert(kimlik) } else { metinBilesimleri.remove(kimlik) }
        let oncekiAcik = metinBilesimiAcik
        metinBilesimiAcik = !metinBilesimleri.isEmpty
        if oncekiAcik && !metinBilesimiAcik {
            // Bileşim sürerken ertelenen yeniden tohumlama: kesinleşen bileşen metin (az önce `yaz` ile işlenmiş olabilir) taslağın üstüne yazılmaz.
            if tohumBekliyor {
                tohumBekliyor = false
                durum.tohumlaZorla()
                depo.sil(ad)
            }
            yanitUygula()
        }
    }
    public func bilesimDegisti(not acik: Bool, kimlik: UUID) {
        if acik { notBilesimleri.insert(kimlik) } else { notBilesimleri.remove(kimlik) }
        notBilesimiAcik = !notBilesimleri.isEmpty
    }

    /// Düzenleyicideki canlı metin kaynağı. Yalnız aynı kimlik bırakabilir (yeni düzenleyici önce bağlanmış olabilir).
    public func canliBagla(_ kimlik: UUID, _ oku: @escaping @MainActor () -> String?) { canliKaynak = (kimlik, oku) }
    public func canliBirak(_ kimlik: UUID) { if canliKaynak?.kimlik == kimlik { canliKaynak = nil } }
    /// Canlı metin; düzenleyici bağlı değilse nil (onay bu durumda GİTMEZ).
    public var canliMetin: String? { canliKaynak?.oku() }

    /// Onay/düzeltme bileşim yüzünden kapalıysa kısa görünür neden (kapı sessizce kapanmasın).
    public var bilesimNedeni: String? {
        if metinBilesimiAcik { return "Giriş yöntemi bileşimi açık: Return ya da Esc ile bitirince onay, yeni taslak, kanca ve yeniden yaz açılır." }
        if notBilesimiAcik { return "Not için giriş yöntemi bileşimi açık: Return ya da Esc ile bitirince yeniden yaz açılır." }
        return nil
    }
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
        guard !notKilitli else { return }
        not = utf16Sinirla(yeni, enCok: NOT_EN_COK)
    }

    // MARK: Gönderme

    /// "Onayla ve üret". İstek tıklama anında alınır; gönderilen odur (sonradan düzenlenen değil). Kapalıysa hiçbir şey olmaz.
    public func onayla() {
        guard onaylaEtkin else { return }
        // Son savunma: düzenleyicideki canlı metin modelle bayt bayt aynı değilse (ör. geri alma/giriş yöntemi ayrıştırdı)
        // ASLA gönderilmez; model canlı metne çekilir (kutular sıfırlanır) ve ileti görünür.
        // Canlı metin okunamıyorsa (düzenleyici bağlı değil) da gönderilmez: denetim sessizce atlanmaz (kapalı başarısız).
        guard let canli = canliMetin else {
            yerelHataYaz("Metin kutusu okunamadı; onay gönderilmedi. Ekranı yeniden aç.")
            return
        }
        if !tamEsit(canli, durum.metin) {
            yaz(canli)
            yerelHataYaz("Metin kutusu ile onaylanacak metin ayrışmıştı; onay gönderilmedi. Kutular sıfırlandı: metni okuyup yeniden işaretle.")
            return
        }
        yerelHata = nil
        kayitHatasi?(nil)
        let istek = durum.onayIstegi()
        let api = self.api, ad = self.ad, model = self.model, depo = self.depo
        onay.gonder({ await api.metinOnayla(ad: ad, metin: istek.metin, taslakSha: istek.taslakSha, uyarilariKabul: istek.uyarilariKabul) }) { [weak self] _ in
            // Gönderilen metin yalnız hâlâ aynı taslağa dayanan düzenlemeye işlenir (yeni taslak alındıysa dokunulmaz); bu arada
            // düzenlendiyse kutular yeniden gerekir (`onayBasarili` sıfırlar) ve yalnız `gonderilen` güncellenir, metin ezilmez.
            if let self {
                if self.durum.temel == istek.taslakSha {
                    self.durum.onayBasarili(gonderilen: istek.metin)
                    depo.yaz(ad, sha: self.durum.temel, metin: self.durum.metin, gonderilen: .some(self.durum.uyariMetni))
                }
                self.yukleyici.yenile()
            } else if let g = depo.al(ad) {
                if g.sha == istek.taslakSha { depo.yaz(ad, sha: g.sha, metin: g.metin, gonderilen: .some(istek.metin)) }
            } else {
                depo.yaz(ad, sha: istek.taslakSha, metin: istek.metin, gonderilen: .some(istek.metin))
            }
            model.yenile()
        }
    }

    private func yerelHataYaz(_ ileti: String) {
        yerelHata = ileti
        yerelHataNo = TekIstek.sonrakiHataNo()
    }

    /// "Notla yeniden yaz": başarıda düzenleme deposu silinir.
    public func yenidenYaz() {
        guard duzeltEtkin else { return }
        yerelHata = nil
        kayitHatasi?(nil)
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
