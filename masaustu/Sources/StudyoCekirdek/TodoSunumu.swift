import Foundation

public func todoOneriAciklamasi(_ tur: String) -> String? {
    switch tur {
    case "metin_onayi": "Seslendirme ve üretim, metni onaylayınca başlar."
    case "gecici_muzik": "Geçici müzikle yüklenen video telif uyarısı alabilir; kitaplıktan lisanslı bir parça seç."
    case "izin_istenmedi": "Kullandığın kaynak videonun kanalından henüz izin istenmedi; yüklemeden önce iste."
    case "kontrol_uyari": "Kontrol raporunda uyarı var; yüklemeden önce rapora bak."
    case "kare_uyarisi": "Bazı kareler için uyarı var (zaman ve neden kayıtlı); yüklemeden önce bak."
    default: nil
    }
}

public struct TodoGrubu: Equatable, Sendable, Identifiable {
    public let isAdi: String?
    public let kayit: IsOzeti?
    public let aciklar: [Todo]
    public let oneriler: [TodoOnerisi]
    public let tamamlananlar: [Todo]

    public var id: String? { isAdi }
    public var acikSayisi: Int { aciklar.count + oneriler.count }
    public var ilkAcikMetin: String? { aciklar.first?.metin ?? oneriler.first?.metin }

    init(isAdi: String?, kayit: IsOzeti?, ogeler: [Todo], oneriler: [TodoOnerisi]) {
        self.isAdi = isAdi
        self.kayit = kayit
        let sirali = ogeler.sorted { $0.sira < $1.sira }
        aciklar = sirali.filter { !$0.bitti }
        tamamlananlar = sirali.filter(\.bitti)
        self.oneriler = oneriler
    }
}

public func todoIsleriEnYeniOnce(_ isler: [IsOzeti]) -> [IsOzeti] {
    let zamanli: [(kayit: IsOzeti, zaman: Date)] = isler.map { kayit in
        let zaman: Date = isoTarih(kayit.guncelleme) ?? Date.distantPast
        return (kayit: kayit, zaman: zaman)
    }
    let sirali = zamanli.sorted { (a: (kayit: IsOzeti, zaman: Date), b: (kayit: IsOzeti, zaman: Date)) -> Bool in
        if a.zaman == b.zaman { return a.kayit.ad < b.kayit.ad }
        return a.zaman > b.zaman
    }
    return sirali.map { $0.kayit }
}

public func todoGruplari(liste: TodoListesi, isler: [IsOzeti]) -> [TodoGrubu] {
    let ogeler = Dictionary(grouping: liste.ogeler, by: \.is)
    let oneriler = Dictionary(grouping: liste.oneriler, by: \.is)
    var adlar = Set(ogeler.keys).union(oneriler.keys)
    func grup(_ ad: String?, _ kayit: IsOzeti?) -> TodoGrubu {
        TodoGrubu(isAdi: ad, kayit: kayit, ogeler: ogeler[ad] ?? [], oneriler: oneriler[ad] ?? [])
    }
    var gruplar: [TodoGrubu] = []
    if adlar.remove(nil) != nil { gruplar.append(grup(nil, nil)) }
    for kayit in todoIsleriEnYeniOnce(isler) where adlar.remove(kayit.ad) != nil {
        gruplar.append(grup(kayit.ad, kayit))
    }
    gruplar.append(contentsOf: adlar.compactMap { $0 }.sorted().map { grup($0, nil) })
    return gruplar
}

public func videoTodoGrubu(liste: TodoListesi, is isAdi: String) -> TodoGrubu {
    TodoGrubu(isAdi: isAdi, kayit: nil, ogeler: liste.ogeler.filter { $0.is == isAdi },
              oneriler: liste.oneriler.filter { $0.is == isAdi })
}

public func videoTodoSayisi(liste: TodoListesi, is isAdi: String) -> Int {
    liste.ogeler.lazy.filter { !$0.bitti && $0.is == isAdi }.count + liste.oneriler.lazy.filter { $0.is == isAdi }.count
}
