import SwiftUI

struct ToastMesaji: Equatable, Identifiable {
    enum Tur { case bilgi, basari, hata }
    let id = UUID()
    var metin: String
    var tur: Tur = .bilgi

    /// Hata kalıcıdır (kapat düğmesiyle kapanır); diğerleri 4 sn sonra söner.
    var kalici: Bool { tur == .hata }
    /// Kalıcı bir hata görünürken gelen bilgi/başarı mesajı onu ezmez.
    static func birlestir(mevcut: ToastMesaji?, yeni: ToastMesaji?) -> ToastMesaji? {
        if let m = mevcut, m.kalici, let y = yeni, !y.kalici { return m }
        return yeni
    }
    var duyuru: String { tur == .hata ? "Hata: \(metin)" : metin }
}

/// Alt ortada kısa bildirim. Eylem adı süreç boyunca aynı kalır ("Kopyala" -> "Kopyalandı").
struct ToastGorunumu: View {
    let mesaj: ToastMesaji
    var kapat: (() -> Void)?

    var body: some View {
        HStack(spacing: Tema.Bosluk.s + 2) {
            Image(systemName: simge).font(.system(size: 14, weight: .semibold)).foregroundStyle(renk).accessibilityHidden(true)
            Text(verbatim: mesaj.metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.parlak).lineLimit(2)
            if mesaj.kalici, let kapat {
                Button(action: kapat) { Image(systemName: "xmark").font(.system(size: 11, weight: .semibold)) }
                    .dugme(.simge, .kucuk)
                    .accessibilityLabel(Text(verbatim: "Kapat"))
            }
        }
        .padding(.leading, Tema.Bosluk.l).padding(.vertical, Tema.Bosluk.m - 1)
        .padding(.trailing, mesaj.kalici && kapat != nil ? Tema.Bosluk.s : Tema.Bosluk.l)
        .yuzenKatman(kose: Tema.Kose.kart, cam: true)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: mesaj.duyuru))
    }

    private var simge: String {
        switch mesaj.tur { case .bilgi: "info.circle"; case .basari: "checkmark.circle.fill"; case .hata: "exclamationmark.triangle.fill" }
    }
    private var renk: Color { mesaj.tur == .hata ? Tema.hata : (mesaj.tur == .basari ? Tema.parlak : Tema.ortaGumus) }
}

/// Görünen bildirim ile sıradaki bilgi: kalıcı hata görünürken gelen bilgi/başarı ekrana hiç çıkmaz (hata geri yazılıp titremez),
/// sıraya girer ve hata kapanınca görünür. Sırada en yenisi kalır.
struct ToastDurumu: Equatable {
    private(set) var gorunen: ToastMesaji?
    private(set) var sirada: ToastMesaji?

    /// Dışarıdan gelen değer (bağlamanın yeni değeri). `nil` her şeyi temizler.
    mutating func gir(_ yeni: ToastMesaji?) {
        guard let yeni else { gorunen = nil; sirada = nil; return }
        if yeni.id == gorunen?.id { return }
        let sonuc = ToastMesaji.birlestir(mevcut: gorunen, yeni: yeni)
        if sonuc?.id == gorunen?.id { sirada = yeni; return }
        gorunen = sonuc
        if !yeni.kalici { sirada = nil }
    }

    /// Görünen kapandı (düğme ya da süre): sıradaki öne geçer.
    mutating func kapat() {
        gorunen = sirada
        sirada = nil
    }
}

private struct ToastKatmani: ViewModifier {
    @Binding var mesaj: ToastMesaji?
    var sure: Duration = .seconds(4)
    @State private var durum = ToastDurumu()
    @Environment(\.accessibilityReduceMotion) private var azalt

    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            if let m = durum.gorunen {
                ToastGorunumu(mesaj: m, kapat: { kapat() })
                    .padding(.bottom, Tema.Bosluk.xl)
                    .transition(azalt ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                    .task(id: m.id) {
                        AccessibilityNotification.Announcement(m.duyuru).post()
                        guard !m.kalici else { return }
                        try? await Task.sleep(for: sure)
                        if !Task.isCancelled, durum.gorunen?.id == m.id { kapat() }
                    }
            }
        }
        .onChange(of: mesaj, initial: true) { _, yeni in
            durum.gir(yeni)
            // Bağlama görünenle eşitlenir; ekran bu yazıdan değil `durum`dan çizildiği için geri yazma titreme yapmaz.
            if mesaj?.id != durum.gorunen?.id { mesaj = durum.gorunen }
        }
        .animation(azalt ? .linear(duration: Tema.Sure.hover) : Tema.Hareket.yay, value: durum.gorunen)
    }

    private func kapat() {
        durum.kapat()
        mesaj = durum.gorunen
    }
}

extension View {
    func toast(_ mesaj: Binding<ToastMesaji?>) -> some View { modifier(ToastKatmani(mesaj: mesaj)) }
}
