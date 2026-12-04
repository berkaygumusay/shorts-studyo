import SwiftUI
import StudyoCekirdek

@MainActor @Observable
final class SirGecisiOturumu {
    private let gecis: SirGecisi
    private let ayarDosyasi: URL?
    private(set) var bekliyor = false
    private(set) var sonuc: SirGecisi.Sonuc?

    init(gecis: SirGecisi, ayarDosyasi: URL?) {
        self.gecis = gecis
        self.ayarDosyasi = ayarDosyasi
    }

    func tasi() async {
        guard !bekliyor else { return }
        bekliyor = true
        sonuc = nil
        sonuc = await withCheckedContinuation { devam in
            DispatchQueue.global(qos: .userInitiated).async { [gecis, ayarDosyasi] in
                let veri = ayarDosyasi.flatMap { try? Data(contentsOf: $0) }
                devam.resume(returning: gecis.tasi(cartesia: SirGecisi.cartesiaAyari(veri)))
            }
        }
        bekliyor = false
    }
}

struct SirlarAyari: View {
    private static let aciklama = "Eski Anahtar Zinciri kayıtlarını yalnız bu uygulamanın okuyabileceği yeni kayıtlara kopyalar. Eski kayıtlar silinmez. macOS her eski kayıt için izin sorabilir."
    private static let ornekSonuc = SirGecisi.Sonuc(satirlar: [
        .init(tur: .youtubeIstemci, durum: .tasindi),
        .init(tur: .youtubeKanal, durum: .tasindi, sayi: 2),
        .init(tur: .youtubeKanal, durum: .gecersizHesap, sayi: 1),
        .init(tur: .claude, durum: .tasindi),
        .init(tur: .cartesia, durum: .eskiKayitYok)
    ], ayarOkunamadi: false)

    let oturum: SirGecisiOturumu?
    let onizleme: Bool
    @State private var onayAcik = false

    var body: some View {
        KaydirmaAlani {
            AyarlarKarti(baslik: "Sırlar") {
                Text(verbatim: Self.aciklama)
                    .font(Tema.Yazi.ikincil)
                    .foregroundStyle(Tema.ortaGumus)
                    .fixedSize(horizontal: false, vertical: true)

                HStack(spacing: Tema.Bosluk.s) {
                    Button {
                        guard !onizleme, let oturum, !oturum.bekliyor else { return }
                        onayAcik = true
                    } label: { Text(verbatim: "Sırları taşı") }
                        .dugme(.ikincil, .orta)
                        .disabled(onizleme || oturum == nil || oturum?.bekliyor == true)

                    if oturum?.bekliyor == true {
                        ProgressView().controlSize(.small).accessibilityHidden(true)
                        Text(verbatim: "Sırlar taşınıyor…")
                            .font(Tema.Yazi.ikincil)
                            .foregroundStyle(Tema.ortaGumus)
                    }
                }

                if let sonuc = onizleme ? Self.ornekSonuc : oturum?.sonuc {
                    sonucListesi(sonuc)
                }
            }
            .padding(Tema.Bosluk.xl)
        }
        .frame(height: Tema.Boy.ayarlarAyrintiliOnizlemeBoy)
        .sheet(isPresented: $onayAcik) {
            SirGecisiOnayi(iptal: { onayAcik = false }, tasi: {
                onayAcik = false
                guard !onizleme, let oturum else { return }
                Task { await oturum.tasi() }
            })
        }
    }

    private func sonucListesi(_ sonuc: SirGecisi.Sonuc) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            ForEach(sonuc.satirlar, id: \.self) { satir in
                HStack(spacing: Tema.Bosluk.s) {
                    let tur = satir.tur.rawValue
                    Text(verbatim: satir.sayi.map { "\(tur) (\($0))" } ?? tur)
                        .foregroundStyle(Tema.acik)
                    Spacer(minLength: Tema.Bosluk.s)
                    Text(verbatim: satir.durum.rawValue)
                        .foregroundStyle(Tema.ortaGumus)
                }
                .accessibilityElement(children: .combine)
            }
            if sonuc.ayarOkunamadi {
                BilgiKutusu(metin: "Cartesia ayarı okunamadı veya geçersiz. Varsayılan servis adı kullanıldı.")
            }
        }
        .font(Tema.Yazi.ikincil)
    }
}

private struct SirGecisiOnayi: View {
    let iptal: () -> Void
    let tasi: () -> Void
    @FocusState private var iptalOdakta: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            Text(verbatim: "Sırları taşı")
                .font(Tema.baslik)
                .foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            Text(verbatim: "macOS eski kayıtlar için izin isteyebilir. Onay verdiğin kayıtlar uygulamanın Anahtar Zinciri kayıtlarına kopyalanır.")
                .font(Tema.Yazi.ikincil)
                .foregroundStyle(Tema.ortaGumus)
                .fixedSize(horizontal: false, vertical: true)
            HStack(spacing: Tema.Bosluk.s) {
                Spacer(minLength: 0)
                Button(action: iptal) { Text(verbatim: "İptal") }
                    .dugme(.ikincil, .orta)
                    .keyboardShortcut(.cancelAction)
                    .focused($iptalOdakta)
                Button(action: tasi) { Text(verbatim: "Taşı") }
                    .dugme(.birincil, .orta)
                    .onKeyPress(.return) { .handled }
            }
        }
        .padding(Tema.Bosluk.xl)
        .frame(width: Tema.Boy.silmeKartiEn)
        .background(Tema.tuval)
        .defaultFocus($iptalOdakta, true)
        .onAppear { iptalOdakta = true }
        .onExitCommand(perform: iptal)
    }
}
