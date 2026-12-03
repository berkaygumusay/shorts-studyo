import SwiftUI
import StudyoCekirdek

struct KonuKarsilastirmaEkrani: View {
    let model: StudyoModeli
    let grup: String
    let git: (Rota) -> Void
    @State private var okuma: YetenekliOkuma<KarsilastirmaYaniti>

    init(model: StudyoModeli, grup: String, git: @escaping (Rota) -> Void) {
        self.model = model
        self.grup = grup
        self.git = git
        _okuma = State(initialValue: model.konuKarsilastirmaOkumasi(grup: grup))
    }

    var body: some View {
        SayfaDuzeni {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                uyari
                switch okuma.durum {
                case .yukleniyor:
                    YukleniyorDurumu()
                case .hazir(let yanit):
                    KaydirmaAlani {
                        HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                            ForEach(yanit.isler) { isOzeti in
                                KonuKardesSutunu(model: model, isOzeti: isOzeti, git: git)
                            }
                        }
                        .padding(.bottom, Tema.Bosluk.l)
                    }
                case .hata(let ileti):
                    okumaHatasi(ileti)
                case .gizli:
                    okumaHatasi("Kardeş videolar okunamadı.")
                }
            }
            .padding(.top, Tema.Bosluk.m)
            .frame(maxHeight: .infinity, alignment: .topLeading)
        }
        .onChange(of: model.konuDurumImzasi(grup: grup), initial: true) { okuma.yenile() }
        .onDisappear { okuma.durdur() }
    }

    private var uyari: some View {
        HStack(spacing: Tema.Bosluk.s) {
            Image(systemName: "info.circle").foregroundStyle(Tema.acik).accessibilityHidden(true)
            Text("Yalnız birini yükle. Aynı konudan birden çok videoyu yüklemek YouTube'da tekrarlı içerik sayılabilir.")
                .font(Tema.Yazi.govdeKalin)
                .foregroundStyle(Tema.parlak)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Tema.Bosluk.m)
        .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
        .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kontrol).strokeBorder(Tema.cizgiBelirgin, lineWidth: Tema.Boy.inceCizgi) }
        .accessibilityElement(children: .combine)
    }

    private func okumaHatasi(_ ileti: String) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HataKutusu(ileti: ileti)
            Button("Yeniden dene") { okuma.yenile() }.dugme(.ikincil, .kucuk)
        }
    }
}

private struct KonuKardesSutunu: View {
    let model: StudyoModeli
    let isOzeti: KarsilastirmaIsi
    let git: (Rota) -> Void
    @State private var ayrintiYukleme: YuklemeKaydi?

    private var ozet: IsOzeti? { model.durum?.isler.first { $0.ad == isOzeti.ad } }
    private var yuklendi: Bool { isOzeti.yukleme != nil || ozet?.yukleme != nil || ayrintiYukleme != nil }
    private var asama: String {
        switch isOzeti.asama {
        case .hazirlik: "Hazırlık"
        case .metinOnayi: "Metin onayı"
        case .uretim: "Üretim"
        case .bitti: "Video"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            KayitKaresi(model: model, video: .isKaydi(isOzeti.ad))
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Text(verbatim: isOzeti.baslik)
                    .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                let etiket = isEtiketi(durum: isOzeti.durum, asama: isOzeti.asama)
                // Aşama ve durum etiketi aynıysa tekrar yazılmaz ("Metin onayı · metin onayı").
                Text(verbatim: etiket.lowercased() == asama.lowercased() ? asama : "\(asama) · \(etiket)")
                    .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                if yuklendi { Rozet(metin: "Yüklendi (Gizli)", tur: .parlak) }
            }
            alan("Kanca", isOzeti.kanca ?? "ölçülemedi")
                .textSelection(.enabled)
            alan("Süre", isOzeti.sure.map { "\(sayi($0)) sn" } ?? "ölçülemedi")
            if isOzeti.asama == .bitti, let kontrol = isOzeti.kontrol {
                alan("Kontrol", "\(kontrol.dusen) düşen · \(kontrol.uyari) uyarı")
            } else {
                alan("Kontrol", "kontrol henüz koşmadı")
            }
            ozgunluk
            alan("Kaynak örtüşmesi", isOzeti.kaynakOrtusme.map(yuzde) ?? "ölçülemedi")
            Button("Aç") { git(.isKaydi(isOzeti.ad)) }
                .dugme(.ikincil, .orta)
                .accessibilityLabel(Text(verbatim: "\(isOzeti.baslik) işini aç"))
        }
        .padding(Tema.Bosluk.l)
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .yukseltiKabi()
        .accessibilityElement(children: .contain)
        .accessibilityLabel(Text(verbatim: isOzeti.baslik))
        .task(id: isImzasi(durum: model.durum, ad: isOzeti.ad)) {
            let kayit = await model.kardesYuklemeKaydi(ad: isOzeti.ad)
            if !Task.isCancelled { ayrintiYukleme = kayit }
        }
    }

    private var ozgunluk: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            if isOzeti.ozgunluk.isEmpty {
                alan("Özgünlük", "ölçülemedi")
            } else {
                Text(verbatim: "Özgünlük").font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                ForEach(isOzeti.ozgunluk.indices, id: \.self) { i in
                    let olcum = isOzeti.ozgunluk[i]
                    HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                        Text(verbatim: olcum.etiket).foregroundStyle(Tema.acik)
                        Spacer(minLength: Tema.Bosluk.xs)
                        Text(verbatim: olcumDegeri(olcum)).foregroundStyle(Tema.parlak)
                    }
                    .font(Tema.Yazi.govde)
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    private func alan(_ etiket: String, _ deger: String) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: etiket).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
            Text(verbatim: deger).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }

    private func olcumDegeri(_ olcum: KarsilastirmaOlcumu) -> String {
        switch olcum.deger {
        case .sayi(let deger)? where olcum.birim == "oran": yuzde(deger)
        case .sayi(let deger)?: "\(sayi(deger)) \(olcum.birim)"
        case .metin(let metin)?: metin
        case nil: "ölçülemedi"
        }
    }

    private func sayi(_ deger: Double) -> String {
        deger.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "tr_TR")))
    }

    private func yuzde(_ deger: Double) -> String {
        deger.formatted(.percent.precision(.fractionLength(0...1)).locale(Locale(identifier: "tr_TR")))
    }
}
