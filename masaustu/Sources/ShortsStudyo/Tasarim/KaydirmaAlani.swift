import SwiftUI

/// Dikey kaydırma alanı; kaydırma çubuğu sistem tercihini izler (kalıcı çubukta içerik onun kadar daralır).
struct KaydirmaAlani<I: View>: View {
    @ViewBuilder let icerik: I
    var body: some View {
        ScrollView { icerik }
            .scrollIndicators(.automatic)
    }
}
