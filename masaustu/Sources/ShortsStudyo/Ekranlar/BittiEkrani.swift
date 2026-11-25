import SwiftUI
import AppKit
import StudyoCekirdek

extension BittiEylemleri {
    /// Gerçek sistem: Finder'da seç, panoya yaz. Hiçbir şey yüklenmez ya da başka yerde açılmaz.
    static let sistem = BittiEylemleri(
        kopyala: { yol in
            let p = NSPasteboard.general
            p.clearContents()
            return p.setString(yol, forType: .string)
        },
        goster: { url in NSWorkspace.shared.activateFileViewerSelecting([url]) })
}

/// Bitmiş video: solda dikey oynatıcı (no autoplay), sağda Finder/kopyala/rapor, onaydan geçmeyen yayın metinleri ve görseller.
/// Karar çekirdekte (`BittiKaynagi`: uygulamanın bitmiş işi ya da önceki video paketi); burada yalnız çizilir ve çağrılır.
/// Yükleme düğmesi yok; her iki kaynak da salt okunurdur.
struct BittiEkrani: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    @State private var o: any BittiKaynagi
    @State private var video = VideoYoneticisi()
    @Environment(\.gorselYukle) private var agaCik

    init(isOturumu: IsOturumu) {
        _o = State(initialValue: isOturumu.bittiOturumu(eylemler: .sistem))
    }

    /// Önceki video: aynı gövde, üstte `<ad> · <tarih> · uygulama kaydı yok`.
    init(paketOturumu: PaketOturumu) {
        _o = State(initialValue: paketOturumu)
    }

    var body: some View {
        ZStack {
            if !o.yuklendi {
                IlkYukleme(durum: { (o.yuklemeHatasi, o.okuyor) }, yenile: { o.yenidenOku() }, yuklenemedi: o.yuklenemediIletisi)
            } else {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(verbatim: o.baslik).font(Tema.baslik).foregroundStyle(Tema.parlak).lineLimit(1)
                            .accessibilityAddTraits(.isHeader)
                        if let n = o.baslikNotu {
                            Text(verbatim: "· \(n)").font(.system(size: 12, weight: .semibold)).foregroundStyle(Tema.ikincil).lineLimit(1)
                        }
                        Spacer(minLength: 0)
                    }
                    HStack(alignment: .top, spacing: 16) {
                        VideoAlani(o: o, video: video, agaCik: agaCik, yenidenDene: { videoyuAyarla(o.videoAcik) })
                        YanSutun(o: o)
                    }
                    .frame(maxHeight: .infinity)
                }
                .padding(.horizontal, sayfaPayi).padding(.top, 2).padding(.bottom, 16)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        // Oynatıcı yalnız kilit yokken açık; kilit perdesi gelince, ekran bırakılınca ya da kayıt değişince kapatılır.
        .onChange(of: o.videoAcik, initial: true) { _, acik in videoyuAyarla(acik) }
        // Pencere kapanıp açılınca `onDisappear` oynatıcıyı kapatmıştır ama `videoAcik` değişmediği için onChange tetiklenmez:
        // görününce (zaten açık değilse) yeniden aç; boş oynatıcı kalmaz.
        .onAppear { if video.oynatici == nil { videoyuAyarla(o.videoAcik) } }
        .onDisappear { video.kapat(); o.kapat() }
    }

    private func videoyuAyarla(_ acik: Bool) {
        guard agaCik else { return }   // ekran dışı önizleme: ağa çıkılmaz
        if acik && o.videoYokIletisi == nil { video.ac(url: o.videoURL, cerez: o.videoCerezi()) } else { video.kapat() }
    }
}

/// 9:16 oynatıcı alanı. Önizlemede çizilmiş yer tutucu; videosu olmayan işte açık ileti; oynatma hatası görünür.
private struct VideoAlani: View {
    let o: any BittiKaynagi
    let video: VideoYoneticisi
    let agaCik: Bool
    let yenidenDene: () -> Void

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 12).fill(Tema.yerTutucu)
            if let m = o.videoYokIletisi {
                Text(verbatim: m).font(.system(size: 12)).foregroundStyle(Tema.metin).multilineTextAlignment(.center)
                    .textSelection(.enabled).padding(14)
            } else if let m = video.hata {
                VStack(spacing: 10) {
                    Text(verbatim: m).font(.system(size: 12)).foregroundStyle(Tema.metin).multilineTextAlignment(.center)
                        .textSelection(.enabled)
                    Button { yenidenDene() } label: { Text(verbatim: "Yeniden dene") }
                        .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                }
                .padding(14)
            } else if agaCik, o.videoAcik {
                OynaticiGorunumu(oynatici: video.oynatici)
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                    .accessibilityLabel(Text(verbatim: "Bitmiş video"))
            } else if !agaCik {
                Image(systemName: "play.fill").font(.system(size: 30)).foregroundStyle(Tema.soluk).accessibilityHidden(true)
            }
        }
        .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Tema.dugmeCizgi, lineWidth: 1) }
        .aspectRatio(9.0 / 16.0, contentMode: .fit)
        .frame(maxHeight: 560)
        .frame(maxHeight: .infinity, alignment: .top)
        .frame(minWidth: 150)
    }
}

private struct YanSutun: View {
    let o: any BittiKaynagi

    var body: some View {
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: 10) {
                dugmeler
                if let p = o.paket {
                    Text(verbatim: p).font(Tema.gunlukKucuk).foregroundStyle(Tema.ikincil).textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    Text(verbatim: "paket yolu bilinmiyor").font(.system(size: 12)).foregroundStyle(Tema.soluk)
                }
                if let s = o.eylemSonucu {
                    if s.tamam {
                        Text(verbatim: s.ileti).font(.system(size: 12)).foregroundStyle(Tema.orta)
                    } else {
                        HataKutusu(ileti: s.ileti)
                    }
                }
                if !o.kareUyarilari.isEmpty {
                    BolumBasligi(metin: "Son bakışta emin olunmayan kareler").padding(.top, 4)
                    VStack(alignment: .leading, spacing: 3) {
                        ForEach(Array(o.kareUyarilari.enumerated()), id: \.offset) { _, t in
                            Text(verbatim: t).font(.system(size: 12.5)).foregroundStyle(Tema.metin).textSelection(.enabled)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 10))
                    .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Tema.cizgi, lineWidth: 1) }
                }
                BolumBasligi(metin: "Ajanın yazdığı, onaydan geçmeyen metinler").padding(.top, 4)
                YayinKutusu(m: o.yayinMetinleri)
                HStack(alignment: .top, spacing: 12) {
                    GorselAlani(baslik: "Kanca karesi", yukleyici: o.kancaGorseli, enYukseklik: 150).frame(maxWidth: 110)
                    GorselAlani(baslik: "Kare sayfası", yukleyici: o.karelerGorseli, enYukseklik: 150)
                }
                .padding(.top, 2)
            }
            .padding(.trailing, 4).padding(.bottom, 8)
        }
        .frame(maxWidth: .infinity)
    }

    private var dugmeler: some View {
        AkisDuzeni(aralik: 8) {
            if o.paketVar {
                Button { o.finderdaGoster() } label: { Text(verbatim: "Finder'da göster") }
                    .buttonStyle(BirincilDugmeStili()).focusEffectDisabled()
                Button { o.yoluKopyala() } label: { Text(verbatim: "Yolu kopyala") }
                    .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
            }
            Button { o.raporuAc() } label: { Text(verbatim: "Kontrol raporu") }
                .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
        }
    }
}

/// Ajanın yazdığı yayın metinleri: hepsi `Text(verbatim:)`, seçilebilir; başlık altında "onaydan geçmeyen" uyarısı yukarıdadır.
private struct YayinKutusu: View {
    let m: YayinMetinleri

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if m.bilinmiyor {
                Text(verbatim: "yayın metni bilinmiyor").font(.system(size: 12)).foregroundStyle(Tema.soluk)
            }
            if let b = m.basliklar { bolum("Başlıklar", b.isEmpty ? ["bilinmiyor"] : b) }
            if let a = m.aciklama { bolum("Açıklama", [a.isEmpty ? "bilinmiyor" : a]) }
            if let s = m.sabitYorum { bolum("Sabit yorum", [s.isEmpty ? "bilinmiyor" : s]) }
            if !m.ekranYazilari.isEmpty { bolum("Ekran yazıları", m.ekranYazilari) }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(Tema.yuzey, in: RoundedRectangle(cornerRadius: 10))
        .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Tema.cizgi, lineWidth: 1) }
    }

    private func bolum(_ baslik: String, _ satirlar: [String]) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(verbatim: baslik).font(.system(size: 11)).foregroundStyle(Tema.soluk)
            ForEach(Array(satirlar.enumerated()), id: \.offset) { _, t in
                Text(verbatim: t).font(.system(size: 12.5)).foregroundStyle(Tema.metin).textSelection(.enabled)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}
