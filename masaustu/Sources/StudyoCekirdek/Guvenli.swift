import Foundation

/// Ajan kaynaklı bağlantı: yalnız ayrıştırılabilen, konaklı `https`; aksi halde nil (düz metin gösterilir).
public func guvenliBaglanti(_ url: String) -> URL? {
    guard let u = URL(string: url), u.scheme?.lowercased() == "https", let h = u.host, !h.isEmpty,
          let c = URLComponents(url: u, resolvingAgainstBaseURL: false), c.user == nil, c.password == nil else { return nil }
    return u
}

/// Küçük resim yalnız 11 karakterlik video kimliğinden; tek izinli konak `i.ytimg.com`.
public func kucukResim(_ id: String) -> URL? {
    let u = Array(id.utf8)
    guard u.count == 11, u.allSatisfy({ ($0 >= 0x30 && $0 <= 0x39) || ($0 >= 0x41 && $0 <= 0x5A) || ($0 >= 0x61 && $0 <= 0x7A) || $0 == 0x5F || $0 == 0x2D }) else { return nil }
    return URL(string: "https://i.ytimg.com/vi/\(id)/mqdefault.jpg")
}

/// Dinamik iş medyası anahtarı tek bir ASCII yol parçasıdır.
public func medyaAnahtariGecerli(_ anahtar: String) -> Bool {
    anahtar.range(of: #"^[a-z0-9][a-z0-9-]{0,39}\z"#, options: .regularExpression) != nil
}

/// Videoların `sure` toplamı `d:ss`; hiçbirinde süre yoksa "süre bilinmiyor".
public func toplamSure(_ videolar: [Video]) -> String {
    let sureler = videolar.compactMap(\.sure).filter { $0.isFinite && $0 >= 0 }
    let ham = sureler.reduce(0, +)
    guard !sureler.isEmpty, ham.isFinite, ham < 1e12 else { return "süre bilinmiyor" }
    let toplam = Int(ham.rounded())
    return "\(toplam / 60):" + String(format: "%02d", toplam % 60)
}
