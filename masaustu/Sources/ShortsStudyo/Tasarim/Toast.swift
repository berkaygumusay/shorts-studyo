import SwiftUI

struct ToastMesaji: Equatable, Identifiable {
    enum Tur { case bilgi, basari, hata }
    let id = UUID()
    var metin: String
    var tur: Tur = .bilgi
}

/// Alt ortada kısa bildirim. Eylem adı süreç boyunca aynı kalır ("Kopyala" -> "Kopyalandı").
struct ToastGorunumu: View {
    let mesaj: ToastMesaji

    var body: some View {
        HStack(spacing: Tema.Bosluk.s + 2) {
            Image(systemName: simge).font(.system(size: 14, weight: .semibold)).foregroundStyle(renk).accessibilityHidden(true)
            Text(verbatim: mesaj.metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.parlak).lineLimit(2)
        }
        .padding(.horizontal, Tema.Bosluk.l).padding(.vertical, Tema.Bosluk.m - 1)
        .yuzenKatman(kose: Tema.Kose.kart)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: mesaj.tur == .hata ? "Hata: \(mesaj.metin)" : mesaj.metin))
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
                ToastGorunumu(mesaj: m)
                    .padding(.bottom, Tema.Bosluk.xl)
                    .transition(azalt ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                    .task(id: m.id) {
                        AccessibilityNotification.Announcement(m.metin).post()
                        try? await Task.sleep(for: sure)
                        if !Task.isCancelled, mesaj?.id == m.id { mesaj = nil }
                    }
            }
        }
        .animation(azalt ? .linear(duration: Tema.Sure.hover) : Tema.Hareket.yay, value: mesaj)
    }
}

extension View {
    func toast(_ mesaj: Binding<ToastMesaji?>) -> some View { modifier(ToastKatmani(mesaj: mesaj)) }
}
