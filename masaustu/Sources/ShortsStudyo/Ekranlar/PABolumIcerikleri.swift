import SwiftUI

struct PAVurusBolumu: View {
    let harita: PAVurusHaritasi

    var body: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Vuruş haritası")
            if harita.gecici { BilgiKutusu(metin: "Gerçek ses dosyası yok; zamanlama geçici.") }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 148), spacing: Tema.Bosluk.m)], alignment: .leading) {
                olcum("Tempo", harita.tempo.gosterim)
                olcum("Ölçü sayısı", String(harita.olcuSayisi))
                olcum("Vokal girişi", harita.vokalGirisi.map(PASureBicimi.saniye) ?? "Bilinmiyor")
            }.padding(.vertical, Tema.Bosluk.xs)
            Divider()
            olcum("Kullanılan segment", harita.segmentMetni)
            ViewThatFits(in: .horizontal) {
                zamanCizgisi.frame(minWidth: 420)
                ScrollView(.horizontal) { zamanCizgisi.frame(width: 420) }
            }
            HStack(spacing: Tema.Bosluk.l) {
                aciklama("line.diagonal", "Vuruş")
                aciklama("lineweight", "Ölçü başı")
                if harita.vokalGirisi != nil { aciklama("diamond.fill", "Vokal girişi") }
            }
        }
    }

    private func olcum(_ ad: String, _ deger: String) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: ad).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            Text(verbatim: deger).font(Tema.Yazi.baslik2.monospacedDigit()).foregroundStyle(Tema.parlak)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private func aciklama(_ simge: String, _ metin: String) -> some View {
        Label {
            Text(verbatim: metin)
        } icon: {
            Image(systemName: simge)
        }
        .font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
    }

    private var zamanCizgisi: some View {
        let son = max(harita.segment.upperBound, harita.vokalGirisi ?? 0)
        let eksenSonu = max(4, (son / 4).rounded(.up) * 4)
        return VStack(spacing: Tema.Bosluk.xs) {
            Canvas { baglam, boyut in
                let eksenY = boyut.height * 0.7
                let kenar = Tema.Bosluk.s
                func x(_ saniye: Double) -> CGFloat {
                    kenar + CGFloat(saniye / eksenSonu) * (boyut.width - 2 * kenar)
                }
                func cizgi(_ bas: CGPoint, _ son: CGPoint) -> Path {
                    Path { yol in
                        yol.move(to: bas)
                        yol.addLine(to: son)
                    }
                }
                baglam.stroke(cizgi(CGPoint(x: x(0), y: eksenY), CGPoint(x: x(eksenSonu), y: eksenY)),
                              with: .color(Tema.cizgiBelirgin))
                let segment = CGRect(x: x(harita.segment.lowerBound), y: eksenY - Tema.Bosluk.s,
                                     width: x(harita.segment.upperBound) - x(harita.segment.lowerBound),
                                     height: Tema.Bosluk.s)
                baglam.fill(Path(segment), with: .color(Tema.yuzey3))
                for vurus in harita.vuruslar where (0...eksenSonu).contains(vurus.saniye) {
                    let konum = x(vurus.saniye)
                    let boy = vurus.olcuBaslangici ? Tema.Bosluk.xl : Tema.Bosluk.m
                    let isaret = cizgi(CGPoint(x: konum, y: eksenY - boy), CGPoint(x: konum, y: eksenY))
                    baglam.stroke(isaret, with: .color(vurus.olcuBaslangici ? Tema.acik : Tema.solukGumus),
                                  lineWidth: vurus.olcuBaslangici ? 2 : 1)
                }
                if let vokal = harita.vokalGirisi {
                    let konum = x(vokal)
                    let bas = Tema.Bosluk.s
                    let uc = Tema.Bosluk.xs
                    baglam.stroke(cizgi(CGPoint(x: konum, y: bas), CGPoint(x: konum, y: eksenY + uc)),
                                  with: .color(Tema.parlak))
                    let isaret = Path { yol in
                        yol.move(to: CGPoint(x: konum, y: bas - uc))
                        yol.addLine(to: CGPoint(x: konum + uc, y: bas))
                        yol.addLine(to: CGPoint(x: konum, y: bas + uc))
                        yol.addLine(to: CGPoint(x: konum - uc, y: bas))
                        yol.closeSubpath()
                    }
                    baglam.fill(isaret, with: .color(Tema.parlak))
                }
            }
            .frame(height: 64)
            HStack {
                ForEach(0...4, id: \.self) { sira in
                    if sira > 0 { Spacer(minLength: 0) }
                    Text(verbatim: PASureBicimi.saniye(Double(sira) * eksenSonu / 4))
                }
            }.font(Tema.Yazi.kucuk.monospacedDigit()).foregroundStyle(Tema.ortaGumus)
        }
        .padding(Tema.Bosluk.s)
        .background(Tema.tuval, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        .accessibilityHidden(true)
    }
}

struct PAArastirmaBolumu: View {
    let olgular: [PAOlgu]

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Araştırma ve bağımsız doğrulama")
            ForEach(olgular) { olgu in
                AnimasyonPanel {
                    Rozet(metin: olgu.tur.rawValue)
                    Text(verbatim: olgu.metin).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                    ScrollView(.horizontal) {
                        HStack(spacing: Tema.Bosluk.xs) {
                            ForEach(olgu.alanAdlari.indices, id: \.self) { sira in
                                Rozet(metin: olgu.alanAdlari[sira])
                            }
                        }
                    }.accessibilityLabel(Text(verbatim: "Kaynak alan adları"))
                    let yeterli = olgu.bagimsizKaynakSayisi >= 2
                    Rozet(metin: yeterli ? "\(olgu.bagimsizKaynakSayisi) bağımsız kaynak" : "tek kaynak — ekrana girmez",
                          simge: yeterli ? "checkmark" : "exclamationmark.triangle")
                    Divider()
                    switch olgu.dogrulama {
                    case .gecti:
                        Text(verbatim: "Bağımsız doğrulama · Geçti")
                            .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                    case .ifadeOnerisi(let oneri):
                        Text(verbatim: "Bağımsız doğrulama · İfade önerisi")
                            .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                        Text(verbatim: oneri).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    }
                }
            }
        }
    }
}

struct PAMetinBolumuGorunumu: View {
    static let sozNotu = "Şarkı sözü ekrana yazılmaz ve çevrilmez."
    let bolumler: [PAMetinBolumu]

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Seslendirme metni")
            BilgiKutusu(metin: Self.sozNotu)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 355), spacing: Tema.Bosluk.m, alignment: .topLeading)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(bolumler) { bolum in
                    AnimasyonPanel {
                        SayfaBolumu(metin: bolum.id.rawValue)
                        ForEach(bolum.ekranlar.indices, id: \.self) { sira in
                            Divider()
                            Text(verbatim: "Ekran \(sira + 1)").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.ortaGumus)
                            cumleSatiri(bolum.ekranlar[sira].birinci)
                            cumleSatiri(bolum.ekranlar[sira].ikinci)
                        }
                    }
                }
            }
        }
    }

    private func cumleSatiri(_ cumle: PACumleTaslagi) -> some View {
        let metin = cumle.metin
        let gerekli = PAMetinKurali.okumaSuresi(metin)
        let sigar = PAMetinKurali.okumaButcesineSigar(metin, sure: cumle.ayrilanSure)
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: metin).font(Tema.Yazi.govde).foregroundStyle(Tema.acik).textSelection(.enabled)
            let sayi = "\(PAMetinKurali.kelimeSayisi(metin))/\(PAMetinKurali.kelimeSiniri) kelime"
            Text(verbatim: sayi).font(Tema.Yazi.kucuk.monospacedDigit())
                .foregroundStyle(PAMetinKurali.kelimeSinirinaSigar(metin) ? Tema.ortaGumus : Tema.hataMetin)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: Tema.Bosluk.s) {
                    okumaSuresi(gerekli, cumle.ayrilanSure).fixedSize()
                    butceDurumu(sigar)
                }
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    okumaSuresi(gerekli, cumle.ayrilanSure)
                    butceDurumu(sigar)
                }
            }
        }
    }

    private func okumaSuresi(_ gerekli: Double, _ ayrilan: Double) -> some View {
        Text(verbatim: "Okuma bütçesi · \(PASureBicimi.saniye(gerekli)) / \(PASureBicimi.saniye(ayrilan))")
            .font(Tema.Yazi.kucuk.monospacedDigit()).foregroundStyle(Tema.ortaGumus)
    }

    private func butceDurumu(_ sigar: Bool) -> some View {
        Rozet(metin: sigar ? "sığıyor" : "SIĞMIYOR", tur: sigar ? .notr : .hata, simge: sigar ? "checkmark" : "xmark")
    }
}

struct PAKontrolBolumu: View {
    let kontroller: [PAKontrol]
    let ocr: PAOCRDenetimi?

    var body: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Yapım kontrolleri")
            ForEach(kontroller) { kontrol in
                Divider()
                HStack {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: kontrol.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                        Text(verbatim: kontrol.id).font(Tema.gunlukKucuk).foregroundStyle(Tema.ortaGumus)
                    }
                    Spacer(minLength: Tema.Bosluk.s)
                    Rozet(metin: kontrol.gecti ? "Geçti" : "Kaldı", tur: kontrol.gecti ? .notr : .hata,
                          simge: kontrol.gecti ? "checkmark" : "xmark")
                }
            }
        }
        if let ocr {
            AnimasyonOCRPaneli(uyari: ocr.hata, bulgular: ocr.bulgular.map {
                .init(saniye: $0.saniye, ileti: $0.ileti, metin: $0.metin)
            }, saniyeMetni: PASureBicimi.saniye)
        }
    }
}
