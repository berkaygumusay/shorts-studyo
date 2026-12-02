import SwiftUI
import AppKit
import StudyoCekirdek

/// `--onizleme` ve `--simge-iconset` hiçbir sunucu ya da uygulama modeli başlatmadan döner.
@main
enum Giris {
    static func main() {
        let a = CommandLine.arguments
        if a.count > 1, a[1] == "--onizleme" {
            guard let secenek = Onizleme.ayristir(Array(a.dropFirst(2))) else {
                FileHandle.standardError.write(Data(Onizleme.kullanim.utf8))
                exit(2)
            }
            Onizleme.calistir(secenek)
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
                AnaSayfaKomutu(uygulama: uygulama)
                YeniKesifKomutu(uygulama: uygulama)
                PaletKomutu(uygulama: uygulama)
                KanalKomutlari(uygulama: uygulama)
            }
            CommandGroup(replacing: .sidebar) {
                Button { uygulama.kenarSabitliginiDegistir() } label: {
                    Text(verbatim: "Kenar çubuğunu sabitle / gizle")
                }
                .keyboardShortcut("s", modifiers: [.command, .control])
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
        if uygulama.acilis.model?.kesitAkisi != false {
            Button {
                pencereAc(id: "ana")
                NSApp.activate(ignoringOtherApps: true)
                uygulama.yeniKesif()
            } label: { Text(verbatim: "Yeni video") }
                .keyboardShortcut("n", modifiers: .command)
        }
    }
}

private struct KanalKomutlari: View {
    let uygulama: UygulamaModeli
    @Environment(\.openWindow) private var pencereAc

    var body: some View {
        if let model = uygulama.acilis.model, model.yetenek("kanallar"), let liste = model.kanalListesi {
            ForEach(Array(liste.kanallar.prefix(9).enumerated()), id: \.offset) { oge in
                Button {
                    guard model.kanalHazir, uygulama.komutlar.gezinmeEtkin else { return }
                    pencereAc(id: "ana")
                    NSApp.activate(ignoringOtherApps: true)
                    uygulama.kanalSec(oge.element.kimlik)
                } label: {
                    Text(verbatim: oge.element.ad)
                }
                .keyboardShortcut(KeyEquivalent(Character(String(oge.offset + 1))), modifiers: [.control, .command])
            }
        }
    }
}

private struct AnaSayfaKomutu: View {
    let uygulama: UygulamaModeli
    @Environment(\.openWindow) private var pencereAc
    var body: some View {
        Button {
            pencereAc(id: "ana")
            NSApp.activate(ignoringOtherApps: true)
            uygulama.anaSayfa()
        } label: { Text(verbatim: "Ana sayfa") }
            .keyboardShortcut("0", modifiers: .command)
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
