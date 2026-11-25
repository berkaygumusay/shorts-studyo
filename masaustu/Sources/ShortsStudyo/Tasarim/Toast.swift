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
        .yuzenKatman(kose: Tema.Kose.kart)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: mesaj.duyuru))
    }

    private var simge: String {
        switch mesaj.tur { case .bilgi: "info.circle"; case .basari: "checkmark.circle.fill"; case .hata: "exclamationmark.triangle.fill" }
    }
    private var renk: Color { mesaj.tur == .hata ? Tema.hata : (mesaj.tur == .basari ? Tema.parlak : Tema.ortaGumus) }
}

private struct ToastKatmani: ViewModifier {
    @Binding var mesaj: ToastMesaji?
    var sure: Duration = .seconds(4)
    @Environment(\.accessibilityReduceMotion) private var azalt

    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            if let m = mesaj {
                ToastGorunumu(mesaj: m, kapat: { mesaj = nil })
                    .padding(.bottom, Tema.Bosluk.xl)
                    .transition(azalt ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                    .task(id: m.id) {
                        AccessibilityNotification.Announcement(m.duyuru).post()
                        guard !m.kalici else { return }
                        try? await Task.sleep(for: sure)
                        if !Task.isCancelled, mesaj?.id == m.id { mesaj = nil }
                    }
            }
        }
        .onChange(of: mesaj) { eski, yeni in
            let sonuc = ToastMesaji.birlestir(mevcut: eski, yeni: yeni)
            if sonuc != yeni { mesaj = sonuc }
        }
        .animation(azalt ? .linear(duration: Tema.Sure.hover) : Tema.Hareket.yay, value: mesaj)
    }
}

extension View {
    func toast(_ mesaj: Binding<ToastMesaji?>) -> some View { modifier(ToastKatmani(mesaj: mesaj)) }
}
