import SwiftUI
import StudyoCekirdek

struct KonuKaresiGorunumu: View {
    let kare: KonuKaresi?
    let etiket: String
    var kose: CGFloat = Tema.Kose.kare

    @Environment(\.onizlemeGorseli) private var onizlemeGorseli
    @Environment(\.gorselYukle) private var gorselYukle

    var body: some View {
        if let kare, let kanca = onizlemeGorseli {
            let resim = kanca(kare.id, 16.0 / 9.0)
            gorsel(resim.map { .hazir(Image(nsImage: $0)) } ?? .bos)
        } else if let kare, gorselYukle {
            AsyncImage(url: kare.url) { faz in
                switch faz {
                case .empty: gorsel(.yukleniyor)
                case .success(let resim): gorsel(.hazir(resim))
                case .failure: gorsel(.hata("Kare yüklenemedi"))
                @unknown default: gorsel(.bos)
                }
            }
        } else {
            gorsel(.bos)
        }
    }

    private func gorsel(_ durum: KareGorsel.Durum) -> some View {
        KareGorsel(oran: .yatay, durum: durum, kose: kose, etiket: etiket)
    }
}

struct KonuKarti: View {
    let konu: Konu
    let secili: Bool
    let incelenen: Bool
    let sec: () -> Void

    var body: some View {
        let metin = konuKartMetni(konu)
        let kanit = konuKaniti(konu)
        let kanitYazisi = kanitMetni(kanit)
        let secilebilir = konuGruplari([konu]).secilemez.isEmpty

        Button(action: sec) {
            VStack(alignment: .leading, spacing: 0) {
                gorselBolgesi(metin, secilebilir: secilebilir)

                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    Text(verbatim: konu.baslik)
                        .font(Tema.Yazi.baslik2)
                        .foregroundStyle(secilebilir ? Tema.parlak : Tema.ortaGumus)
                        .lineLimit(1)
                    Text(verbatim: konu.aciklama)
                        .font(Tema.Yazi.ikincil).foregroundStyle(secilebilir ? Tema.ortaGumus : Tema.solukGumus)
                        .lineLimit(2)

                    KanitNoktalari(kanal: kanit.kanal)
                        .help(Text(verbatim: kanitYazisi))

                    if let neden = metin.neden {
                        Rozet(metin: neden, tur: .bilinmiyor, simge: "lock")
                    } else if metin.surprizbozan {
                        Rozet(metin: "Sürprizbozan", tur: .notr, simge: "eye.slash")
                    }
                }
                .padding(Tema.Bosluk.l)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .gorselKart(secili: secili)
        .accessibilityLabel(Text(verbatim: erisilebilirEtiket(metin, kanitYazisi: kanitYazisi)))
        .accessibilityValue(Text(verbatim: incelenen ? "İncelenen konu" : ""))
        .accessibilityAddTraits(secili ? .isSelected : [])
    }

    private func gorselBolgesi(_ metin: KonuKartMetni, secilebilir: Bool) -> some View {
        let kareler = konuKareleri(konu)
        let griTon = secilebilir ? 0.0 : 1.0

        return ZStack(alignment: .topLeading) {
            KonuKaresiGorunumu(kare: kareler.first, etiket: konu.baslik, kose: 0)
                .frame(maxWidth: .infinity)
                .grayscale(griTon)
                .overlay {
                    if !secilebilir {
                        Rectangle().fill(Tema.secilemezPerde)
                            .allowsHitTesting(false)
                            .accessibilityHidden(true)
                    }
                }

            if konu.onerilen {
                Rozet(metin: "Önerilen", tur: .parlak)
                    .padding(Tema.Bosluk.s)
            }
        }
        .overlay(alignment: .bottomTrailing) {
            if metin.sure != "süre bilinmiyor" {
                Text(verbatim: metin.sure)
                    .font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.parlak)
                    .monospacedDigit()
                    .padding(.horizontal, Tema.Boy.kareEtiketYatayPay)
                    .padding(.vertical, Tema.Boy.kareEtiketDikeyPay)
                    .background(Tema.kareEtiketZemin, in: RoundedRectangle(cornerRadius: Tema.Kose.tus))
                    .padding(Tema.Bosluk.s)
            }
        }
        .overlay(alignment: .bottomLeading) {
            if kareler.count > 1 {
                let kose = Tema.Kose.kare / 2
                HStack(spacing: Tema.Bosluk.xs) {
                    ForEach(kareler.dropFirst()) { kare in
                        KonuKaresiGorunumu(kare: kare, etiket: konu.baslik, kose: kose)
                            .frame(width: Tema.Boy.konuKucukKareEn, height: Tema.Boy.konuKucukKareBoy)
                            .overlay {
                                RoundedRectangle(cornerRadius: kose).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1)
                            }
                            .grayscale(griTon)
                            .overlay {
                                if !secilebilir {
                                    Rectangle().fill(Tema.secilemezPerde)
                                        .allowsHitTesting(false)
                                        .accessibilityHidden(true)
                                }
                            }
                    }
                }
                .padding(Tema.Bosluk.s)
            }
        }
    }

    private func erisilebilirEtiket(_ metin: KonuKartMetni, kanitYazisi: String) -> String {
        var parcalar = [konu.baslik, konu.aciklama, kanitYazisi]
        if let neden = metin.neden { parcalar.append("Seçilemez: \(neden)") }
        if metin.onerilen { parcalar.append("Önerilen") }
        if metin.surprizbozan { parcalar.append("Sürprizbozan") }
        return parcalar.joined(separator: ". ")
    }
}

private struct KanitNoktalari: View {
    let kanal: Int

    var body: some View {
        HStack(spacing: Tema.Boy.kanitNoktaAralik) {
            ForEach(0..<3) { nokta in
                Circle().fill(nokta < kanal ? Tema.parlak : Tema.cizgiBelirgin)
                    .frame(width: Tema.Boy.kanitNokta, height: Tema.Boy.kanitNokta)
            }
        }
        .accessibilityHidden(true)
    }
}
