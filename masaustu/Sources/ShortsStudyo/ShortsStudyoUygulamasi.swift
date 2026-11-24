import SwiftUI
import AppKit
import StudyoCekirdek

/// `--onizleme` ve `--simge-iconset` hiçbir sunucu ya da uygulama modeli başlatmadan döner.
@main
enum Giris {
    static func main() {
        let a = CommandLine.arguments
        if a.count > 1, a[1] == "--onizleme" {
            guard a.count == 4 else {
                FileHandle.standardError.write(Data("kullanım: ShortsStudyo --onizleme <kabuk|kilit|acilamadi|ayarlar|uyari|palet|yeni-kesif|tur|konu|kesif-calisiyor|kesif-hata> <cikti.png>\n".utf8))
                exit(2)
            }
            Onizleme.calistir(ad: a[2], cikti: a[3])
        }
        if a.count > 1, a[1] == "--simge-iconset" {
            guard a.count == 3 else {
                FileHandle.standardError.write(Data("kullanım: ShortsStudyo --simge-iconset <dizin>\n".utf8))
                exit(2)
            }
            exit(Simge.yaz(dizin: a[2]) ? 0 : 1)
        }
        ShortsStudyoUygulamasi.main()
    }
}

/// Ana pencerenin başlığı: pencereyi tanıyan kod (`UygulamaModeli.anaPencereOnde`) ile aynı sabit.
let ANA_PENCERE_BASLIGI = "Shorts Stüdyo"

struct ShortsStudyoUygulamasi: App {
    @NSApplicationDelegateAdaptor(UygulamaTemsilcisi.self) private var temsilci
    private let uygulama = UygulamaModeli.ortak

    var body: some Scene {
        Window(ANA_PENCERE_BASLIGI, id: "ana") {
            AnaPencere(uygulama: uygulama)
        }
        .windowStyle(.hiddenTitleBar)
        .commands {
            CommandGroup(replacing: .newItem) {
                YeniKesifKomutu(uygulama: uygulama)
                PaletKomutu(uygulama: uygulama)
            }
        }

        Settings {
            AyarlarSahnesi(uygulama: uygulama)
        }
    }
}

// Menü düğmeleri `.disabled` kullanmaz: NSMenuItem'ın etkinliği canlı yenilenmiyor (yoklamayla doğrulandı); kapı `UygulamaModeli`
// eylemlerinin içinde. Pencere kapalıyken de ana pencere öne getirilir.
private struct YeniKesifKomutu: View {
    let uygulama: UygulamaModeli
    @Environment(\.openWindow) private var pencereAc
    var body: some View {
        Button {
            pencereAc(id: "ana")
            NSApp.activate(ignoringOtherApps: true)
            uygulama.yeniKesif()
        } label: { Text(verbatim: "Yeni keşif") }
            .keyboardShortcut("n", modifiers: .command)
    }
}

private struct PaletKomutu: View {
    let uygulama: UygulamaModeli
    @Environment(\.openWindow) private var pencereAc
    var body: some View {
        Button {
            let onde = UygulamaModeli.anaPencereOnde   // pencereyi öne getirmeden önce
            pencereAc(id: "ana")
            NSApp.activate(ignoringOtherApps: true)
            uygulama.paletDegistir(anaPencereOnde: onde)
        } label: { Text(verbatim: "Komut paleti") }
            .keyboardShortcut("k", modifiers: .command)
    }
}
