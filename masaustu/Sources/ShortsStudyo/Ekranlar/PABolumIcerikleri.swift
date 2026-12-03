import SwiftUI
import StudyoCekirdek

struct PAVurusBolumu: View {
    let harita: PAVurusHaritasi

    var body: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Vuruş haritası")
            if harita.gecici {
                Rozet(metin: "Geçici harita", simge: "clock")
                BilgiKutusu(metin: "Kapı 3 ve yapım için şarkı dosyasından gerçek harita gerekir.")
            }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 148), spacing: Tema.Bosluk.m)], alignment: .leading) {
                olcum("Tempo", tempo)
                olcum("Ölçü sayısı", String(harita.olcuSayisi))
                olcum("Vokal girişi", harita.vokalGirisSn.map(PASureBicimi.saniye) ?? "bilinmiyor")
            }.padding(.vertical, Tema.Bosluk.xs)
            Divider()
            olcum("Kullanılan segment", "\(PASureBicimi.sayi(harita.segment.basSn))–\(PASureBicimi.saniye(harita.segment.sonSn)) · \(harita.segment.ad)")
            ViewThatFits(in: .horizontal) {
                zamanCizgisi.frame(minWidth: 420)
                ScrollView(.horizontal) { zamanCizgisi.frame(width: 420) }
            }
            HStack(spacing: Tema.Bosluk.l) {
                aciklama("line.diagonal", "Vuruş")
                aciklama("lineweight", "Ölçü başı")
                if harita.vokalGirisSn != nil { aciklama("diamond.fill", "Vokal girişi") }
            }
        }
    }

    private var tempo: String {
        if harita.tempo == "degisken" { return "değişken" }
        return harita.bpm.map { "\(PASureBicimi.sayi($0)) BPM" } ?? "bilinmiyor"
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
        let son = max(harita.segment.sonSn, harita.vokalGirisSn ?? 0)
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
                let segment = CGRect(x: x(harita.segment.basSn), y: eksenY - Tema.Bosluk.s,
                                     width: x(harita.segment.sonSn) - x(harita.segment.basSn),
                                     height: Tema.Bosluk.s)
                baglam.fill(Path(segment), with: .color(Tema.yuzey3))
                for vurus in harita.vuruslar where (0...eksenSonu).contains(vurus.t) {
                    let konum = x(vurus.t)
                    let boy = vurus.olcuBasi ? Tema.Bosluk.xl : Tema.Bosluk.m
                    let isaret = cizgi(CGPoint(x: konum, y: eksenY - boy), CGPoint(x: konum, y: eksenY))
                    baglam.stroke(isaret, with: .color(vurus.olcuBasi ? Tema.acik : Tema.solukGumus),
                                  lineWidth: vurus.olcuBasi ? 2 : 1)
                }
                if let vokal = harita.vokalGirisSn {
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
            if olgular.isEmpty { BilgiKutusu(metin: "Henüz olgu yok") }
            ForEach(olgular) { olgu in
                AnimasyonPanel {
                    Rozet(metin: turAdi(olgu.tur))
                    Text(verbatim: olgu.metin).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                    let alanlar = olgu.kaynaklar.map(\.alan)
                    if !alanlar.isEmpty {
                        AkisDuzeni(aralik: Tema.Bosluk.xs) {
                            ForEach(Array(alanlar.enumerated()), id: \.offset) { alan in
                                Rozet(metin: alan.element)
                            }
                        }.accessibilityLabel(Text(verbatim: "Kaynak alan adları"))
                    }
                    Rozet(metin: "en az \(olgu.bagimsizKaynak) bağımsız kaynak")
                    Divider()
                    Text(verbatim: "Bağımsız doğrulama · \(PADurumMetni.dogrulama(olgu.dogrulama.durum))")
                        .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                    if let oneri = olgu.dogrulama.oneri {
                        Text(verbatim: oneri).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    }
                }
            }
        }
    }

    private func turAdi(_ tur: String) -> String {
        switch tur {
        case "sarki_icerigi": "Şarkı içeriği"
        case "tarihce": "Tarihçe"
        case "yorum": "Yorum"
        default: "bilinmiyor"
        }
    }
}

struct PAMetinBolumuGorunumu: View {
    let ekranlar: [PAMetinEkrani]
    let yazilabilir: Bool
    let uygula: (PACumle) -> Void

    private var gruplar: [(anahtar: String, ad: String)] {
        var gruplar = [("baslik", "Başlık"), ("tarihce", "Tarihçe"), ("anlam", "Anlam"), ("kapanis", "Kapanış")]
        let diger = Set(ekranlar.map(\.bolum)).subtracting(gruplar.map { $0.0 })
        gruplar += diger.sorted().map { ($0, "bilinmiyor") }
        return gruplar
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Seslendirme metni")
            BilgiKutusu(metin: "Şarkı sözü ekrana yazılmaz ve çevrilmez.")
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 355), spacing: Tema.Bosluk.m, alignment: .topLeading)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(Array(gruplar.enumerated()), id: \.offset) { grup in
                    let icerik = ekranlar.filter { $0.bolum == grup.element.anahtar }
                    if !icerik.isEmpty {
                        AnimasyonPanel {
                            SayfaBolumu(metin: grup.element.ad)
                            ForEach(Array(icerik.enumerated()), id: \.offset) { ekran in
                                Divider()
                                Text(verbatim: "Ekran \(ekran.element.ekran) · \(ekran.element.olcuBas). ölçü · \(ekran.element.olcuSayisi) ölçü")
                                    .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.ortaGumus)
                                ForEach(ekran.element.cumleler) { cumle in cumleSatiri(cumle) }
                            }
                        }
                    }
                }
            }
        }
    }

    private func cumleSatiri(_ cumle: PACumle) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: cumle.metin).font(Tema.Yazi.govde).foregroundStyle(Tema.acik).textSelection(.enabled)
            Text(verbatim: "\(cumle.kelime) kelime · \(cumle.id)")
                .font(Tema.Yazi.kucuk.monospacedDigit()).foregroundStyle(Tema.ortaGumus)
            Text(verbatim: "Ayrılan süre \(PASureBicimi.saniye(cumle.sureSn)) · gereken \(PASureBicimi.saniye(cumle.gerekenSn))")
                .font(Tema.Yazi.kucuk.monospacedDigit()).foregroundStyle(Tema.ortaGumus)
            AkisDuzeni(aralik: Tema.Bosluk.xs) {
                Rozet(metin: cumle.sigiyor ? "Sığıyor" : "Sığmıyor", tur: cumle.sigiyor ? .notr : .hata,
                      simge: cumle.sigiyor ? "checkmark" : "xmark")
                Rozet(metin: "Doğrulama · \(PADurumMetni.dogrulama(cumle.dogrulama?.durum))")
            }
            if let oneri = cumle.dogrulama?.oneri {
                Text(verbatim: oneri).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).textSelection(.enabled)
                if cumle.oneriUygulanabilir {
                    Button { uygula(cumle) } label: { Text(verbatim: "Öneriyi uygula") }
                        .dugme(.ikincil, .kucuk).disabled(!yazilabilir)
                        .accessibilityLabel(Text(verbatim: "Öneriyi uygula · \(cumle.metin)"))
                }
            }
        }
    }
}

struct PAKontrolBolumu: View {
    let kontroller: [PAKontrol]

    var body: some View {
        AnimasyonPanel {
            SayfaBolumu(metin: "Yapım kontrolleri")
            if kontroller.isEmpty { BilgiKutusu(metin: "Henüz kontrol sonucu yok") }
            ForEach(Array(kontroller.enumerated()), id: \.offset) { satir in
                let kontrol = satir.element
                Divider()
                HStack {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: kontrol.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                        Text(verbatim: kontrol.ileti).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    }
                    Spacer(minLength: Tema.Bosluk.s)
                    Rozet(metin: PADurumMetni.kontrol(kontrol.durum), tur: kontrol.durum == "kaldi" ? .hata : .notr,
                          simge: kontrol.durum == "gecti" ? "checkmark" : nil)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

enum PADurumMetni {
    static func bolum(_ durum: String) -> String {
        switch durum {
        case "bitti": "Bitti"
        case "hazir": "Hazır"
        case "bekliyor": "Bekliyor"
        case "calisiyor": "Çalışıyor"
        case "sirada": "Sırada"
        case "hata": "Hata"
        case "eski": "Paket eski"
        default: "bilinmiyor"
        }
    }

    static func dogrulama(_ durum: String?) -> String {
        switch durum {
        case "bekliyor": "Bekliyor"
        case "gecti": "Geçti"
        case "oneri": "İfade önerisi"
        case "ret": "Reddedildi"
        default: "bilinmiyor"
        }
    }

    static func kontrol(_ durum: String) -> String {
        switch durum {
        case "gecti": "Geçti"
        case "kaldi": "Kaldı"
        case "uyari": "Uyarı"
        case "kosmadi": "Koşmadı"
        default: "bilinmiyor"
        }
    }
}

struct PAEskiRozeti: View {
    var body: some View {
        Rozet(metin: "Eski bölüm · salt okunur", simge: "lock")
    }
}

enum PASureBicimi {
    static func sayi(_ deger: Double) -> String {
        deger.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "tr_TR")))
    }

    static func saniye(_ deger: Double) -> String { "\(sayi(deger)) sn" }
}
