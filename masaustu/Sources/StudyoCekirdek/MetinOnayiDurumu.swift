import Foundation

/// Swift `String ==` kanonik eşdeğerliği sayar (é == e+U+0301); kapı kararlarında bayt bayt karşılaştırılır.
public func tamEsit(_ a: String, _ b: String) -> Bool { a.utf8.elementsEqual(b.utf8) }

/// İnsan kapısı 2: ücretli üretimden önce metin onayı. Bütün kararlar burada; görünüm yalnız gösterir.
/// Hata durumunda kapalı kalır: taslak yok, çakışma, kilit, bekleyen istek ya da eksik kutu -> `onaylaEtkin` false.
public struct MetinOnayiDurumu: Equatable, Sendable {
    public private(set) var metin: String
    /// Düzenlemenin dayandığı taslak sha'sı; onay isteğinde `taslak_sha` olarak gider.
    public private(set) var temel: String
    /// Uyarıların üretildiği son gönderilen metin; bilinmiyorsa nil.
    public private(set) var uyariMetni: String?
    public var okudum = false
    public var uyariyiGordum = false
    public private(set) var yanit: IsYaniti
    /// `temel`/`metin` gerçek bir taslaktan ya da kayıtlı düzenlemeden geldi mi (taslaksız bağlanıp sonra okununca tohumlanır).
    private var tohumlu: Bool

    public init(yanit: IsYaniti, kayitli: TaslakDeposu.Giris?) {
        self.yanit = yanit
        self.tohumlu = kayitli != nil || yanit.taslak != nil
        self.temel = kayitli?.sha ?? yanit.taslak?.sha ?? ""
        self.metin = kayitli?.metin ?? yanit.taslak?.cikti.metin ?? ""
        self.uyariMetni = kayitli?.gonderilen
    }

    private mutating func kutulariSifirla() { okudum = false; uyariyiGordum = false }

    public mutating func yaz(_ yeni: String, bekliyor: Bool) {
        if bekliyor { return }
        metin = yeni
        tohumlu = true
        kutulariSifirla()
    }

    /// `tohumla`: false iken (bileşim sürüyor) metin/temel yeniden tohumlanmaz; sonra yeniden uygulanır.
    public mutating func yanitGuncellendi(_ y: IsYaniti, tohumla: Bool = true) {
        // Taslak yokken bağlanıp (okuma hatası) sonra okunduysa ve düzenleme yoksa: taslakla tohumla, sahte çakışma olmasın.
        if tohumla, !tohumlu, let t = y.taslak {
            temel = t.sha
            metin = t.cikti.metin
            uyariMetni = nil
            tohumlu = true
            kutulariSifirla()
        }
        if y.taslak?.sha != yanit.taslak?.sha || y.kayit.guncelleme != yanit.kayit.guncelleme
            || y.kayit.metinUyarilari != yanit.kayit.metinUyarilari { kutulariSifirla() }
        yanit = y
    }

    /// Taslak var ama düzenleme henüz taslakla tohumlanmadı (tohumlama ertelenmişti).
    public var tohumlanmayiBekliyor: Bool { !tohumlu && yanit.taslak != nil }

    /// Ertelenmiş tohumlama: taslak metni her zaman kazanır (bileşimin kesinleşen metni taslağın üstüne yazılmış olabilir).
    public mutating func tohumlaZorla() {
        guard let t = yanit.taslak else { return }
        temel = t.sha
        metin = t.cikti.metin
        uyariMetni = nil
        tohumlu = true
        kutulariSifirla()
    }

    public mutating func yeniTaslagiAl(bekliyor: Bool) {
        guard !bekliyor, let t = yanit.taslak else { return }
        temel = t.sha
        metin = t.cikti.metin
        uyariMetni = nil
        kutulariSifirla()
    }

    public mutating func kancaKullan(_ varyant: String, bekliyor: Bool) {
        yaz(ilkCumleyiDegistir(metin, varyant), bekliyor: bekliyor)
    }

    /// `gonderilen`: tıklama anında `onayIstegi().metin` ile alınan, sunucuya giden metin (sonradan düzenlenen değil).
    public mutating func onayBasarili(gonderilen: String) {
        uyariMetni = gonderilen
        kutulariSifirla()
    }

    public var cakisma: Bool {
        guard let t = yanit.taslak else { return false }
        return t.sha != temel
    }

    public var bilinmiyorSayisi: Int { yanit.taslak?.cikti.iddialar.filter { $0.durum == .bilinmiyor }.count ?? 0 }

    public var uyariKutusuGerekli: Bool { !yanit.kayit.metinUyarilari.isEmpty && uyariMetni.map { tamEsit(metin, $0) } ?? false }

    public var okudumEtiketi: String {
        let n = bilinmiyorSayisi
        return n > 0 ? "Metni okudum (\(n) iddia kanıtsız: 'bilinmiyor')" : "Metni okudum"
    }

    public var uyariEtiketi: String { "Uyarıyı gördüm: denetim \(yanit.kayit.metinUyarilari.count) cümleyi dayanaksız buldu" }

    public var mevcutKancaIndeksi: Int? {
        guard let t = yanit.taslak else { return nil }
        let ilk = jsKirp(ilkCumle(metin))
        return t.cikti.kancaVaryantlari.firstIndex { tamEsit(jsKirp($0), ilk) }
    }

    public var parcalar: [MetinParcasi] { vurgula(metin, yanit.kayit.metinUyarilari.map(\.cumle)) }
    public var kelimeSayisi: Int { StudyoCekirdek.kelimeSayisi(metin) }
    public var tahminiSaniye: Int { StudyoCekirdek.tahminiSaniye(metin) }

    public func onaylaEtkin(kilitli: Bool, bekliyor: Bool) -> Bool {
        yanit.taslak != nil && !kilitli && !bekliyor && !cakisma && okudum && (!uyariKutusuGerekli || uyariyiGordum)
    }

    public func onayIstegi() -> (metin: String, taslakSha: String, uyarilariKabul: Bool) {
        (metin, temel, uyariKutusuGerekli && uyariyiGordum)
    }

    public func duzeltEtkin(not: String, kilitli: Bool, bekliyor: Bool) -> Bool {
        yanit.taslak != nil && !kilitli && !bekliyor && !jsKirp(not).isEmpty
    }

    /// Her yazımda depoya yazılır (`gonderilen` ile birlikte; `yeniTaslagiAl` sonrası nil -> depoda açıkça temizlenmeli).
    public func depoGirisi() -> TaslakDeposu.Giris { TaslakDeposu.Giris(sha: temel, metin: metin, gonderilen: uyariMetni) }
}
