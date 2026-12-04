import Foundation
import Security

/// Uygulamadaki tek Security/Keychain sınırı. Yeni kayıtlar dosya tabanlı login keychain'dedir.
public struct AnahtarZinciriDeposu: SirDeposu, EskiSirDeposu {
    public init() {}

    public func oku(servis: String, hesap: String) throws(SirHatasi) -> String {
        let zincir = try Self.loginZinciri()
        let kayit = try Self.kayitBul(Self.yeniSorgu(servis: servis, hesap: hesap, zincir: zincir))
        try Self.aclDenetle(kayit)
        var uzunluk: UInt32 = 0
        var veri: UnsafeMutableRawPointer?
        try Self.denetle(SecKeychainItemCopyContent(kayit, nil, nil, &uzunluk, &veri))
        defer { _ = SecKeychainItemFreeContent(nil, veri) }
        guard veri != nil || uzunluk == 0,
              let deger = String(bytes: UnsafeRawBufferPointer(start: veri, count: Int(uzunluk)), encoding: .utf8)
        else { throw .anahtarZinciri }
        return deger
    }

    public func yaz(servis: String, hesap: String, deger: String) throws(SirHatasi) {
        let zincir = try Self.loginZinciri()
        let sorgu = Self.yeniSorgu(servis: servis, hesap: hesap, zincir: zincir)
        let veri = Data(deger.utf8)
        let kayit: SecKeychainItem
        do throws(SirHatasi) {
            kayit = try Self.kayitBul(sorgu)
        } catch {
            guard error == .yok else { throw error }
            if try Self.ekle(servis: servis, hesap: hesap, veri: veri, zincir: zincir) { return }
            kayit = try Self.kayitBul(sorgu)
        }
        try Self.aclDenetle(kayit)
        guard let uzunluk = UInt32(exactly: veri.count) else { throw .anahtarZinciri }
        let durum = withUnsafeBytes(of: UInt8(0)) { bos in
            veri.withUnsafeBytes { baytlar in
                SecKeychainItemModifyContent(kayit, nil, uzunluk, baytlar.baseAddress ?? bos.baseAddress)
            }
        }
        try Self.denetle(durum)
    }

    public func yoksaYaz(servis: String, hesap: String, deger: String) throws(SirHatasi) -> Bool {
        try Self.ekle(servis: servis, hesap: hesap, veri: Data(deger.utf8), zincir: Self.loginZinciri())
    }

    private static func ekle(servis: String, hesap: String, veri: Data, zincir: SecKeychain) throws(SirHatasi) -> Bool {
        var yeni = Self.sorgu(servis: servis, hesap: hesap)
        yeni[kSecValueData as String] = veri
        yeni[kSecUseKeychain as String] = zincir
        yeni[kSecAttrAccess as String] = try Self.uygulamaErisimi()
        let ekleme = SecItemAdd(yeni as CFDictionary, nil)
        if ekleme == errSecDuplicateItem { return false }
        try Self.denetle(ekleme)
        return true
    }

    public func sil(servis: String, hesap: String) throws(SirHatasi) {
        // Yalnız yeni YouTube kayıtları silinebilir. Aracı, istek kapısında aynı adresleri doğrular.
        guard servis == SirAdresi.youtubeIstemci.servis,
              hesap == SirAdresi.youtubeIstemci.hesap || SirAdresi.youtubeKanal(hesap: hesap) != nil else { throw .anahtarZinciri }
        let sorgu = Self.yeniSorgu(servis: servis, hesap: hesap, zincir: try Self.loginZinciri())
        try Self.denetle(SecItemDelete(sorgu as CFDictionary))
    }

    public func eskiOku(servis: String, hesap: String?) throws(SirHatasi) -> Data {
        // Eski kayıtları önceki okuyucunun kullandığı olağan keychain arama listesinde bul.
        try Self.veriOku(Self.sorgu(servis: servis, hesap: hesap))
    }

    public func eskiYoutubeKanalHesaplari() throws(SirHatasi) -> [String] {
        var sorgu = Self.sorgu(servis: SirGecisi.eskiYoutube, hesap: nil)
        sorgu[kSecMatchLimit as String] = kSecMatchLimitAll
        sorgu[kSecReturnAttributes as String] = true
        var sonuc: CFTypeRef?
        try Self.denetle(SecItemCopyMatching(sorgu as CFDictionary, &sonuc))
        guard let kayitlar = sonuc as? [[String: Any]] else { throw .anahtarZinciri }
        return kayitlar.compactMap { $0[kSecAttrAccount as String] as? String }
            .filter { $0.utf8.starts(with: "kanal:".utf8) }
    }

    private static func loginZinciri() throws(SirHatasi) -> SecKeychain {
        let dizin = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Keychains")
        let guncel = dizin.appendingPathComponent("login.keychain-db").path
        let yol = FileManager.default.fileExists(atPath: guncel) ? guncel : dizin.appendingPathComponent("login.keychain").path
        var zincir: SecKeychain?
        try denetle(SecKeychainOpen(yol, &zincir))
        guard let zincir else { throw .anahtarZinciri }
        return zincir
    }

    private static func buUygulama() throws(SirHatasi) -> SecTrustedApplication {
        var uygulama: SecTrustedApplication?
        try denetle(SecTrustedApplicationCreateFromPath(nil, &uygulama))
        guard let uygulama else { throw .anahtarZinciri }
        return uygulama
    }

    private static func uygulamaErisimi() throws(SirHatasi) -> SecAccess {
        let uygulama = try buUygulama()
        var erisim: SecAccess?
        try denetle(SecAccessCreate("Shorts Stüdyo" as CFString, [uygulama] as CFArray, &erisim))
        guard let erisim else { throw .anahtarZinciri }
        return erisim
    }

    private static func kayitBul(_ sorgu: [String: Any]) throws(SirHatasi) -> SecKeychainItem {
        var sorgu = sorgu
        sorgu[kSecMatchLimit as String] = kSecMatchLimitOne
        sorgu[kSecReturnRef as String] = true
        var sonuc: CFTypeRef?
        try denetle(SecItemCopyMatching(sorgu as CFDictionary, &sonuc))
        guard let sonuc, CFGetTypeID(sonuc) == SecKeychainItemGetTypeID() else { throw .anahtarZinciri }
        return sonuc as! SecKeychainItem
    }

    private static func uygulamaVerisi(_ uygulama: SecTrustedApplication) throws(SirHatasi) -> Data {
        var veri: CFData?
        try denetle(SecTrustedApplicationCopyData(uygulama, &veri))
        guard let veri else { throw .anahtarZinciri }
        return veri as Data
    }

    private static func aclDenetle(_ kayit: SecKeychainItem) throws(SirHatasi) {
        var erisim: SecAccess?
        try denetle(SecKeychainItemCopyAccess(kayit, &erisim))
        guard let erisim else { throw .anahtarZinciri }
        var aclListesi: CFArray?
        try denetle(SecAccessCopyACLList(erisim, &aclListesi))
        guard let girdiler = aclListesi as? [SecACL] else { throw .anahtarZinciri }

        let uygulama = try uygulamaVerisi(buUygulama())
        var listeler: [[Data]?] = []
        for girdi in girdiler {
            let yetkiler = SecACLCopyAuthorizations(girdi) as NSArray
            guard yetkiler.contains(kSecACLAuthorizationDecrypt) || yetkiler.contains(kSecACLAuthorizationAny) else { continue }

            var uygulamalar: CFArray?
            var ad: CFString?
            var secici: SecKeychainPromptSelector = []
            let durum = SecACLCopyContents(girdi, &uygulamalar, &ad, &secici)
            if durum == errSecACLNotSimple { throw .guvensizKayit }
            try denetle(durum)
            guard let uygulamalar else {
                listeler.append(nil)
                continue
            }
            guard let guvenilenler = uygulamalar as? [SecTrustedApplication] else { throw .guvensizKayit }
            var veriler: [Data] = []
            for guvenilen in guvenilenler { veriler.append(try uygulamaVerisi(guvenilen)) }
            listeler.append(veriler)
        }
        guard aclGuvenli(listeler, uygulama: uygulama) else { throw .guvensizKayit }
    }

    static func aclGuvenli(_ listeler: [[Data]?], uygulama: Data) -> Bool {
        !listeler.isEmpty && listeler.allSatisfy { liste in
            guard let liste, !liste.isEmpty else { return false }
            return liste.allSatisfy { $0 == uygulama }
        }
    }

    private static func sorgu(servis: String, hesap: String?) -> [String: Any] {
        var sorgu: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servis]
        sorgu[kSecAttrAccount as String] = hesap
        return sorgu
    }

    private static func yeniSorgu(servis: String, hesap: String, zincir: SecKeychain) -> [String: Any] {
        var sorgu = sorgu(servis: servis, hesap: hesap)
        sorgu[kSecMatchSearchList as String] = [zincir]
        return sorgu
    }

    private static func veriOku(_ sorgu: [String: Any]) throws(SirHatasi) -> Data {
        var sorgu = sorgu
        sorgu[kSecMatchLimit as String] = kSecMatchLimitOne
        sorgu[kSecReturnData as String] = true
        var sonuc: CFTypeRef?
        try denetle(SecItemCopyMatching(sorgu as CFDictionary, &sonuc))
        guard let veri = sonuc as? Data else { throw .anahtarZinciri }
        return veri
    }

    static func denetle(_ durum: OSStatus) throws(SirHatasi) {
        switch durum {
        case errSecSuccess: return
        case errSecItemNotFound: throw .yok
        case errSecAuthFailed, errSecUserCanceled, errSecInteractionNotAllowed: throw .erisimReddedildi
        default: throw .anahtarZinciri
        }
    }
}
