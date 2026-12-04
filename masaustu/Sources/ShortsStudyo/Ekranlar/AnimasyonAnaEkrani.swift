import SwiftUI
import StudyoCekirdek

struct AnimasyonSayfa<Icerik: View>: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    @ViewBuilder let icerik: Icerik

    var body: some View {
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) { icerik }
                .padding(.horizontal, sayfaPayi)
                .padding(.vertical, Tema.Bosluk.xl)
                .frame(maxWidth: 1040, alignment: .leading)
                .frame(maxWidth: .infinity, alignment: .center)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct AnimasyonBaslik: View {
    let ad: String
    let aciklama: String
    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: ad).font(Tema.Yazi.goruntu).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            Text(verbatim: aciklama).font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct AnimasyonPanel<Icerik: View>: View {
    var secili = false
    @ViewBuilder let icerik: Icerik
    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) { icerik }
            .padding(Tema.Bosluk.m)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(secili ? Tema.yuzey3 : Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(secili ? Tema.ortaGumus : Tema.cizgi) }
            .hareket(Tema.Hareket.hover, deger: secili)
    }
}

struct AnimasyonAnaEkrani: View {
    let kanalAdi: String
    let bolumler: [AnimasyonBolumOzeti]
    let git: (Rota) -> Void
    @State private var oturum: AnimasyonAnaOturumu
    @State private var istek: Islem? = .acilis
    let onizlemedeTakibiBirak: Bool
    let onizlemeKapsami: AnimasyonOnerisi?

    private enum Islem: Equatable { case acilis, siniflar, oner, kapsam(AnimasyonOnerisi), plan }

    init(kanalAdi: String, oturum: AnimasyonAnaOturumu, git: @escaping (Rota) -> Void, onizlemedeTakibiBirak: Bool = false,
         onizlemeKapsami: AnimasyonOnerisi? = nil, bolumler: [AnimasyonBolumOzeti] = []) {
        self.kanalAdi = kanalAdi; self.git = git; self.onizlemeKapsami = onizlemeKapsami
        self.bolumler = bolumler
        self.onizlemedeTakibiBirak = onizlemedeTakibiBirak
        _oturum = State(initialValue: oturum)
    }

    var body: some View {
        AnimasyonSayfa {
            AnimasyonBaslik(ad: kanalAdi, aciklama: "Etkinlik keşfet, kapsamı belirle ve bölüm planını incele.")
            if let hata = oturum.hata { HataKutusu(ileti: hata) }
            if let bilgi = oturum.bilgi { BilgiKutusu(metin: bilgi) }
            if let etkinlik = oturum.etkinlik { kapsam(etkinlik) }
            else { secim; oneriler }
            if oturum.bekliyor {
                if let baslangic = oturum.oneriTakipBaslangici {
                    oneriIlerlemesi(baslangic: baslangic)
                } else {
                    IlerlemeCizgisi(deger: nil, etiket: "Veri hazırlanıyor")
                }
                if istek != nil, (istek != .acilis && istek != .oner) || oturum.oneriTakipBaslangici != nil {
                    Button { istek = nil } label: { Text(verbatim: "Beklemeyi bırak") }
                        .dugme(.sessiz, .kucuk)
                }
            }
            bolumListesi
        }
        .onChange(of: oturum.oneriTakipBaslangici) { _, baslangic in
            if onizlemedeTakibiBirak, istek == .acilis, baslangic != nil { istek = nil }
        }
        .task(id: istek) {
            guard let istek else { return }
            switch istek {
            case .acilis:
                await oturum.baslat()
                if let onizlemeKapsami { await oturum.kapsamiBaslat(onizlemeKapsami) }
            case .siniflar: await oturum.baslat()
            case .oner: await oturum.oner()
            case .kapsam(let etkinlik): await oturum.kapsamiBaslat(etkinlik)
            case .plan: await oturum.planiOlustur()
            }
            guard !Task.isCancelled else { return }
            self.istek = nil
            if let seri = oturum.plan?.seri { git(.seri(seri)) }
        }
    }

    private func oneriIlerlemesi(baslangic: Date) -> some View {
        let etiket = "İnternette araştırılıyor; birkaç dakika sürebilir."
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: etiket).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                .accessibilityHidden(true)
            IlerlemeCizgisi(deger: nil, etiket: etiket, yavas: true)
            TimelineView(.periodic(from: baslangic, by: 1)) { zaman in
                let saniye = Int(zaman.date.timeIntervalSince(baslangic))
                Text(verbatim: "Geçen süre \(animasyonOneriGecenSure(saniye))")
                    .font(Tema.Yazi.canliSayac).foregroundStyle(Tema.ortaGumus)
            }
        }
    }

    @ViewBuilder private var secim: some View {
        SayfaBolumu(metin: "Sınıflar")
        if oturum.siniflar.isEmpty, !oturum.bekliyor {
            if oturum.hata != nil { Button("Sınıfları yeniden oku") { istek = .siniflar }.dugme(.ikincil, .orta) }
            else { BilgiKutusu(metin: "Bu kanalda henüz sınıf yok.") }
        }
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 220), spacing: Tema.Bosluk.m)], spacing: Tema.Bosluk.m) {
            ForEach(oturum.siniflar) { sinif in
                Button { oturum.sinifSec(sinif) } label: {
                    AnimasyonPanel(secili: oturum.sinif == sinif) {
                        HStack {
                            Text(verbatim: sinif.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                            Spacer(minLength: 0)
                            if !sinif.acik { Rozet(metin: "Yakında") }
                            else if oturum.sinif == sinif { Rozet(metin: "Seçili", tur: .parlak) }
                        }
                        Text(verbatim: sinif.programAdi).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    }
                }
                .buttonStyle(.plain)
                .disabled(!sinif.acik || oturum.bekliyor || istek != nil)
            }
        }
        if oturum.oneriTakipBaslangici == nil, let eylem = oturum.oneriEylemi {
            oneriDugmesi(eylem)
        }
    }

    private func oneriDugmesi(_ eylem: AnimasyonOneriEylemi) -> some View {
        let metin: String
        switch eylem {
        case .oner: metin = "Öner"
        case .takibeBaglan: metin = "Takibe bağlan"
        case .yenidenOner: metin = "Yeniden öner"
        }
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Button { istek = .oner } label: { Text(verbatim: metin) }
                .dugme(eylem == .yenidenOner ? .ikincil : .birincil, .orta)
                .disabled(oturum.bekliyor || istek != nil || (oturum.kilitli && eylem != .takibeBaglan))
            if eylem == .yenidenOner {
                Text(verbatim: "Yeni araştırma başlatır; mevcut öneriler yenileriyle değişir.")
                    .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            }
        }
    }

    @ViewBuilder private var oneriler: some View {
        if oturum.onerildi {
            SayfaBolumu(metin: oturum.oneriSinifAdi.map { "Etkinlik önerileri · \($0)" } ?? "Etkinlik önerileri")
            if oturum.oneriler.isEmpty { BilgiKutusu(metin: "Bu sınıf için henüz etkinlik önerisi bulunamadı.") }
            ForEach(oturum.oneriler.indices, id: \.self) { sira in
                let onerilen = oturum.oneriler[sira]
                AnimasyonPanel {
                    HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                        Text(verbatim: onerilen.etkinlik).font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak)
                        Spacer(minLength: 0)
                        if !onerilen.tarihKesin { Rozet(metin: "Tarih doğrulanamadı", tur: .bilinmiyor) }
                    }
                    Text(verbatim: onerilen.tarih ?? "Tarih bilinmiyor").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    Text(verbatim: onerilen.neden).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                    if !onerilen.kaynakAlanAdlari.isEmpty {
                        ScrollView(.horizontal) {
                            HStack(spacing: Tema.Bosluk.xs) {
                                ForEach(onerilen.kaynakAlanAdlari, id: \.self) { alan in Rozet(metin: alan) }
                            }
                        }
                        .scrollIndicators(.hidden)
                        .accessibilityLabel(Text(verbatim: "Kaynak alan adları"))
                    }
                    Button("Bu etkinlikle seri planla") { istek = .kapsam(onerilen) }
                        .dugme(.ikincil, .orta)
                        .disabled(oturum.bekliyor || oturum.kilitli || istek != nil || oturum.sinif?.acik != true)
                }
            }
        }
    }

    @ViewBuilder private var bolumListesi: some View {
        if !bolumler.isEmpty {
            SayfaBolumu(metin: "Bölümler")
            ForEach(bolumler) { bolum in
                Button { git(.bolum(bolum.bolum)) } label: {
                    AnimasyonPanel {
                        HStack {
                            Text(verbatim: bolum.karakter ?? bolum.bolum).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                            Spacer(minLength: Tema.Bosluk.s)
                            Rozet(metin: AnimasyonAsamasi.gosterimAdi(bolum.asama))
                        }
                    }
                }
                .buttonStyle(.plain)
            }
        }
    }

    @ViewBuilder private func kapsam(_ etkinlik: AnimasyonOnerisi) -> some View {
        Button("Önerilere dön") { oturum.kapsamiKapat() }
            .dugme(.sessiz, .kucuk).disabled(oturum.bekliyor || istek != nil)
        SayfaBolumu(metin: "Kapsam · \(etkinlik.etkinlik)")
        if let sorular = oturum.sorular {
            AnimasyonPanel {
                ForEach(sorular, id: \.self) { soru in
                    let yanit = Binding(get: { oturum.kapsam[soru] ?? "" }, set: { oturum.kapsam[soru] = $0 })
                    Text(verbatim: soru).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
                    TextField("", text: yanit, axis: .vertical)
                        .alan(yerTutucu: "Yanıtını yaz", bos: yanit.wrappedValue.isEmpty)
                        .accessibilityLabel(Text(verbatim: soru))
                }
            }
            .disabled(oturum.bekliyor || oturum.kilitli)
            Button("Seri planını oluştur") { istek = .plan }.dugme(.birincil, .orta)
                .disabled(!oturum.kapsamHazir || oturum.kilitli || oturum.bekliyor || istek != nil)
        } else if !oturum.bekliyor, istek == nil {
            Button("Kapsam sorularını iste") { istek = .kapsam(etkinlik) }.dugme(.ikincil, .orta).disabled(oturum.kilitli)
        }
    }
}

struct AnimasyonSeriEkrani: View {
    @State private var oturum: SeriOturumu
    let kapat: () -> Void
    var onizlemeCikarilan: Int?
    var onizlemeOnayiAcik: Bool

    init(oturum: SeriOturumu, kapat: @escaping () -> Void, onizlemeCikarilan: Int? = nil, onizlemeOnayiAcik: Bool = false) {
        self.kapat = kapat; self.onizlemeCikarilan = onizlemeCikarilan; self.onizlemeOnayiAcik = onizlemeOnayiAcik
        _oturum = State(initialValue: oturum)
    }

    var body: some View {
        ZStack {
            AnimasyonSayfa {
                Button("Ana sayfaya dön", action: kapat).dugme(.sessiz, .kucuk)
                AnimasyonBaslik(ad: "Seri planı", aciklama: oturum.kimlik)
                if let hata = oturum.hata { HataKutusu(ileti: hata) }
                if let bolumler = oturum.plan?.plan?.bolumler, !bolumler.isEmpty {
                    ForEach(bolumler) { satir($0) }
                    if oturum.onaylandi || oturum.plan?.durum == "onaylandi" {
                        BilgiKutusu(metin: "Plan onaylandı. Bölümler hazır olduklarında kenar listesinde görünür.")
                    } else {
                        Button("Planı onayla…") { oturum.seriOnayiniAc() }
                            .dugme(.birincil, .orta).disabled(!oturum.onaylanabilir)
                    }
                } else if oturum.bekliyor {
                    IlerlemeCizgisi(deger: nil, etiket: "Seri planı okunuyor")
                } else {
                    BilgiKutusu(metin: "Seri planı henüz hazır değil.")
                    Button("Yeniden oku") { Task { await oturum.baslat() } }.dugme(.ikincil, .orta)
                }
            }
            .disabled(oturum.onayAcik).accessibilityHidden(oturum.onayAcik)
            if oturum.onayAcik { AnimasyonSeriOnaySayfasi(oturum: oturum) }
        }
        .hareket(Tema.Hareket.kesifGecisi, deger: oturum.onayAcik, azaltincaDurgun: true)
        .task {
            await oturum.baslat()
            if let onizlemeCikarilan { oturum.cikar(onizlemeCikarilan, secim: true) }
            if onizlemeOnayiAcik { oturum.seriOnayiniAc() }
        }
    }

    private func satir(_ oge: AnimasyonPlanOgesi) -> some View {
        let cikarildi = oturum.cikarilan.contains(oge.sira)
        return AnimasyonPanel {
            HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                Text(verbatim: oge.sira.formatted(.number)).font(Tema.Yazi.ayarSayi).foregroundStyle(Tema.ortaGumus)
                    .frame(minWidth: 28, alignment: .leading)
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: oge.karakter).font(Tema.Yazi.govdeKalin).foregroundStyle(cikarildi ? Tema.ortaGumus : Tema.parlak)
                    Text(verbatim: "Önerilen yayın: \(oge.onerilenYayinTarihi ?? "bilinmiyor")")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    ForEach(oge.dogrulanamayan.indices, id: \.self) { sira in
                        BilgiKutusu(metin: "Doğrulanamadı: \(oge.dogrulanamayan[sira])")
                    }
                }
                Spacer(minLength: Tema.Bosluk.s)
                Toggle("Çıkar", isOn: Binding(get: { cikarildi }, set: { oturum.cikar(oge.sira, secim: $0) }))
                    .toggleStyle(.checkbox)
                    .accessibilityLabel(Text(verbatim: "\(oge.karakter): Çıkar"))
                    .disabled(!oturum.secilebilir)
            }
        }
    }
}
