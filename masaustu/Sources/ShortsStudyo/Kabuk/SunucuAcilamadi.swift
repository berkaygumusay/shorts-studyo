import SwiftUI
import StudyoCekirdek

/// Sunucu açılamadı ya da durdu. "Yeniden dene" yalnız çekirdek yeniden denemeye izin veriyorsa görünür; ekranın tek birincil düğmesidir.
struct SunucuAcilamadi: View {
    let hata: AcilisHatasi
    let durdu: Bool
    let yenidenDene: Bool
    var sirAyariniAc: (() -> Void)? = nil
    let eylem: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            HStack(spacing: Tema.Bosluk.m) {
                Image(systemName: "exclamationmark.triangle.fill").font(Tema.Yazi.durumSimgesiKucuk).foregroundStyle(Tema.hata)
                    .frame(width: Tema.Boy.durumRozetiKucuk, height: Tema.Boy.durumRozetiKucuk)
                    .background(Tema.hataZemin, in: Circle())
                    .overlay { Circle().strokeBorder(Tema.hataCerceve, lineWidth: 1) }
                    .accessibilityLabel(Text(verbatim: "hata"))
                Text(verbatim: durdu ? "Sunucu durdu" : "Sunucu açılamadı")
                    .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                    .accessibilityAddTraits(.isHeader)
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Text(verbatim: hata.ileti).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                if let ekBilgi = hata.ekBilgi {
                    Text(verbatim: ekBilgi).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ikincil)
                }
            }
            .textSelection(.enabled)
            if !hata.komutlar.isEmpty {
                ScrollView(.horizontal) {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        ForEach(Array(hata.komutlar.enumerated()), id: \.offset) { i, komut in
                            let sira = i + 1
                            HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                                Text(verbatim: "\(sira).")
                                Text(verbatim: komut).textSelection(.enabled)
                            }
                            .lineLimit(1)
                            .fixedSize(horizontal: true, vertical: false)
                            .accessibilityElement(children: .ignore)
                            .accessibilityLabel(Text(verbatim: "Komut \(sira): \(komut)"))
                        }
                    }
                    .font(Tema.gunluk)
                    .foregroundStyle(Tema.acik)
                }
                .fixedSize(horizontal: false, vertical: true)
            }
            if !hata.satirlar.isEmpty {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    BolumBasligi(metin: "Sunucu çıktısı (son satırlar)")
                    let satirlar = sonSatirlar(hata.satirlar)
                    KaydirmaAlani {
                        VStack(alignment: .leading, spacing: 2) {
                            ForEach(Array(satirlar.enumerated()), id: \.offset) { _, s in
                                Text(verbatim: s).font(Tema.gunlukKucuk).foregroundStyle(Tema.ortaGumus)
                                    .frame(maxWidth: .infinity, alignment: .leading)
                            }
                        }
                        .padding(Tema.Bosluk.m - 2).textSelection(.enabled)
                    }
                    .frame(height: min(200, CGFloat(satirlar.count) * 17 + 24))
                    .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
                    .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
                }
            }
            if yenidenDene || sirAyariniAc != nil {
                HStack(spacing: Tema.Bosluk.m) {
                    if yenidenDene {
                        Button(action: eylem) { Text(verbatim: "Yeniden dene") }
                            .dugme(.birincil, .orta)
                            .keyboardShortcut(.defaultAction)
                    }
                    if let sirAyariniAc {
                        Button(action: sirAyariniAc) { Text(verbatim: "Sırlar ayarını aç") }
                            .dugme(.ikincil, .orta)
                    }
                }
            }
        }
        .padding(Tema.Bosluk.xxl).frame(maxWidth: 620, alignment: .leading)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
