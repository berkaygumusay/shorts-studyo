import SwiftUI
import StudyoCekirdek

struct AnimasyonOnaySayfasi<Icerik: View>: View {
    let baslik: String
    let birincil: String
    let etkin: Bool
    let bekliyor: Bool
    let hata: String?
    let kapat: () -> Void
    let onayla: () -> Void
    let baslikYazisi: Font
    let icerik: Icerik
    @FocusState private var vazgecOdakta: Bool

    init(baslik: String, birincil: String, etkin: Bool, bekliyor: Bool, hata: String?,
         kapat: @escaping () -> Void, onayla: @escaping () -> Void, baslikYazisi: Font = Tema.Yazi.baslik1,
         @ViewBuilder icerik: () -> Icerik) {
        self.baslik = baslik
        self.birincil = birincil
        self.etkin = etkin
        self.bekliyor = bekliyor
        self.hata = hata
        self.kapat = kapat
        self.onayla = onayla
        self.baslikYazisi = baslikYazisi
        self.icerik = icerik()
    }

    var body: some View {
        ZStack {
            Tema.modalPerde.ignoresSafeArea().accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                Text(verbatim: baslik).font(baslikYazisi).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
                icerik
                if let hata { HataKutusu(ileti: hata) }
                HStack(spacing: Tema.Bosluk.s) {
                    Spacer(minLength: 0)
                    Button("Vazgeç", action: kapat).dugme(.ikincil, .orta).focused($vazgecOdakta).disabled(bekliyor)
                    Button(action: onayla) { Text(verbatim: birincil) }
                        .dugme(.birincil, .orta).onKeyPress(.return) { .handled }.disabled(!etkin)
                }
                if bekliyor { IlerlemeCizgisi(deger: nil, etiket: "Onay gönderiliyor") }
            }
            .padding(Tema.Bosluk.xl)
            .frame(maxWidth: Tema.Boy.silmeKartiEn)
            .yukseltiKabi()
            .padding(Tema.Bosluk.xl)
            .accessibilityElement(children: .contain)
            .accessibilityAddTraits(.isModal)
        }
        .onAppear { vazgecOdakta = true }
        .onExitCommand(perform: bekliyor ? nil : kapat)
    }
}

struct AnimasyonSeriOnaySayfasi: View {
    @Bindable var oturum: SeriOturumu

    var body: some View {
        let cikarilan = oturum.plan?.plan?.bolumler.filter { oturum.cikarilan.contains($0.sira) } ?? []
        AnimasyonOnaySayfasi(baslik: "Seri planını onayla", birincil: "Planı onayla", etkin: oturum.imzaGecerli,
                             bekliyor: oturum.bekliyor, hata: oturum.hata, kapat: oturum.onayiKapat,
                             onayla: { Task { await oturum.seriOnayiniGonder() } }) {
            BilgiKutusu(metin: "Onaylanan her öğe için bir bölüm açılır.")
            Text(verbatim: cikarilan.isEmpty ? "Çıkarılan bölüm yok" : "Çıkarılan bölümler")
                .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
            if !cikarilan.isEmpty {
                KaydirmaAlani {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        ForEach(cikarilan) { oge in
                            Text(verbatim: "\(oge.sira). \(oge.karakter)").foregroundStyle(Tema.ortaGumus)
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
                .frame(height: min(100, CGFloat(cikarilan.count) * 24))
            }
            Text(verbatim: "Onaylamak için seri kimliğini aynen yaz:").foregroundStyle(Tema.ortaGumus)
            Text(verbatim: oturum.kimlik).font(Tema.gunlukKucuk).textSelection(.enabled)
            TextField("", text: $oturum.yazilan).alan(yerTutucu: "Seri kimliği", bos: oturum.yazilan.isEmpty)
                .autocorrectionDisabled().accessibilityLabel(Text(verbatim: "Seri kimliği"))
                .disabled(oturum.bekliyor || oturum.kilitli)
        }
    }
}

struct AnimasyonStilOnaySayfasi: View {
    let oturum: BolumOturumu
    let stil: AnimasyonStilOnerisi

    var body: some View {
        AnimasyonOnaySayfasi(baslik: "Stil seçimini onayla", birincil: "Stili onayla", etkin: oturum.stilSecilebilir,
                             bekliyor: oturum.bekliyor, hata: oturum.hata, kapat: oturum.onaylariKapat,
                             onayla: { Task { await oturum.stilOnayiniGonder() } }) {
            Text(verbatim: stil.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
            BilgiKutusu(metin: "Seçim kalıcı; metin bu stille yazılır.")
        }
    }
}

struct AnimasyonMetinOnaySayfasi: View {
    let oturum: BolumOturumu
    let metin: AnimasyonMetni

    var body: some View {
        AnimasyonOnaySayfasi(baslik: "Metin ve ücret onayı", birincil: "Onayla ve seslendir", etkin: oturum.metinSecilebilir && metin.ucret != nil,
                             bekliyor: oturum.bekliyor, hata: oturum.hata, kapat: oturum.onaylariKapat,
                             onayla: { Task { await oturum.metinOnayiniGonder() } }) {
            AnimasyonOnaylananMetin(metin: metin)
            AnimasyonUcretKutusu(ucret: metin.ucret)
            BilgiKutusu(metin: "Bu onay ücretli seslendirmeyi başlatır.")
        }
    }
}

struct AnimasyonMuzikOnaySayfasi: View {
    let oturum: BolumOturumu
    let kimlik: String

    var body: some View {
        AnimasyonOnaySayfasi(baslik: "Müzik tekrarına izin ver", birincil: "Tekrara izin ver ve seç", etkin: oturum.muzikSecilebilir,
                             bekliyor: oturum.bekliyor, hata: oturum.hata, kapat: oturum.onaylariKapat,
                             onayla: { Task { await oturum.muzikTekrarOnayiniGonder() } }) {
            Text(verbatim: oturum.muzikler.first { $0.kimlik == kimlik }?.ad ?? kimlik).font(Tema.Yazi.govdeKalin)
            BilgiKutusu(metin: "Bu seçim, bu parçanın kanalda yeniden kullanılmasına açıkça izin verir.")
        }
    }
}

struct AnimasyonSesTekrarOnaySayfasi: View {
    let oturum: BolumOturumu
    let tekrar: AnimasyonMetni

    var body: some View {
        AnimasyonOnaySayfasi(baslik: "Ücretli seslendirmeyi yeniden dene", birincil: "Ücreti onayla ve yeniden dene",
                             etkin: oturum.sesTekrarOnaylanabilir,
                             bekliyor: oturum.bekliyor, hata: oturum.hata, kapat: oturum.onaylariKapat,
                             onayla: { Task { await oturum.sesTekrarOnayiniGonder() } }) {
            AnimasyonOnaylananMetin(metin: tekrar)
            AnimasyonUcretKutusu(ucret: tekrar.ucret)
            BilgiKutusu(metin: "Yeniden deneme ücretli seslendirmeyi tekrar başlatabilir.")
        }
    }
}

/// Sha'ya giren anlatım başlığı, satırlar, kanıt kimlikleri ve okunuş ayrıntıları.
struct AnimasyonOnaylananMetin: View {
    let metin: AnimasyonMetni

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text(verbatim: "Onaylanan metin").font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
            KaydirmaAlani {
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    if let anlatim = metin.narration {
                        Text(verbatim: anlatim.baslik)
                            .font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                        ForEach(anlatim.lines, id: \.id) { satir in
                            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                                Text(verbatim: satir.text).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                                // Seslendirme aracıyla aynı seçim: say.json `say` > anlatım `say` > ekran metni.
                                let ek = metin.okunus?[satir.id]
                                let soylenen = metin.soylenenMetin(satir)
                                if soylenen != satir.text || ek?.speed != nil || ek?.emotion != nil {
                                    okunusSatiri(.init(say: soylenen != satir.text ? soylenen : nil, speed: ek?.speed, emotion: ek?.emotion))
                                }
                                if !satir.facts.isEmpty {
                                    AkisDuzeni(aralik: Tema.Bosluk.xs) {
                                        ForEach(Array(satir.facts.enumerated()), id: \.offset) { oge in
                                            let fact = oge.element
                                            Rozet(metin: fact)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    let fazla = (metin.okunus ?? [:]).keys.filter { k in !(metin.narration?.lines.contains { $0.id == k } ?? false) }.sorted()
                    ForEach(fazla, id: \.self) { k in
                        if let okunus = metin.okunus?[k] {
                            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                                Text(verbatim: k).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
                                okunusSatiri(okunus)
                            }
                        }
                    }
                }
                .textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(height: Tema.Boy.onayMetinYuksekligi)
            if !metin.okunusTam {
                HataKutusu(ileti: "Okunuş dosyası okunamadı; metin onaylanamaz.")
            }
        }
    }

    private func okunusSatiri(_ okunus: AnimasyonMetni.Okunus) -> some View {
        let ekler = [okunus.speed.map { "hız \($0.formatted(.number.precision(.fractionLength(0...2)).locale(Locale(identifier: "tr_TR"))))" },
                     okunus.emotion.map { "duygu: \($0)" }].compactMap { $0 }
        let metin = [okunus.say.map { "Okunuş: \($0)" }, ekler.isEmpty ? nil : ekler.joined(separator: " · ")]
            .compactMap { $0 }.joined(separator: " — ")
        return Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            .fixedSize(horizontal: false, vertical: true)
    }
}

struct PABolumOnaylari: View {
    let oturum: PABolumOturumu

    @ViewBuilder var body: some View {
        if let stil = oturum.stilOnayi {
            AnimasyonOnaySayfasi(baslik: "Stil seçimini onayla", birincil: "Stili onayla", etkin: oturum.stilSecilebilir,
                                 bekliyor: oturum.bekliyor, hata: oturum.hata, kapat: oturum.onaylariKapat,
                                 onayla: { Task { await oturum.stilOnayiniGonder() } }, baslikYazisi: Tema.Yazi.goruntu) {
                Text(verbatim: stil.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                if let yaziTipi = stil.yaziTipi {
                    Text(verbatim: "Yazı tipi · \(yaziTipi)").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
                BilgiKutusu(metin: "Metin seçtiğin stile göre hazırlanır.")
            }
        } else if let metin = oturum.metinOnayi {
            ucretOnayi(metin, tekrar: false)
        } else if let metin = oturum.sesTekrarOnayi {
            ucretOnayi(metin, tekrar: true)
        }
    }

    private func ucretOnayi(_ metin: AnimasyonMetni, tekrar: Bool) -> some View {
        AnimasyonOnaySayfasi(baslik: tekrar ? "Ücretli ses adımını sürdür" : "Metin ve ücret onayı",
                             birincil: tekrar ? "Ücreti onayla ve sürdür" : "Onayla ve seslendir",
                             etkin: tekrar ? oturum.sesTekrarOnaylanabilir : oturum.metinSecilebilir,
                             bekliyor: oturum.bekliyor, hata: oturum.hata, kapat: oturum.onaylariKapat, onayla: {
            Task {
                if tekrar { await oturum.sesTekrarOnayiniGonder() }
                else { await oturum.metinOnayiniGonder() }
            }
        }, baslikYazisi: Tema.Yazi.goruntu) {
            AnimasyonOnaylananMetin(metin: metin)
            AnimasyonUcretKutusu(ucret: metin.ucret)
            BilgiKutusu(metin: "Bu onay ücretli seslendirmeyi başlatır.")
        }
    }
}
