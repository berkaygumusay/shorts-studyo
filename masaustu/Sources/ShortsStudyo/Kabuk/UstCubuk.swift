import SwiftUI
import StudyoCekirdek

/// ⌘K düğmesi: küçük arama alanıyla aynı dil (yüzey2, çizgi, odakta parlak çerçeve + soluk halka); gerçek bir düğmedir.
private struct KomutCubuguStili: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        Govde(icerik: configuration.label, basili: configuration.isPressed)
    }

    private struct Govde<I: View>: View {
        let icerik: I
        let basili: Bool
        @Environment(\.isFocused) private var odakta
        @Environment(\.zorlaHal) private var zorla
        @State private var uzerinde = false

        var body: some View {
            let h = EtkilesimHali(hover: uzerinde, basili: basili, odak: odakta, zorla: zorla)
            let sekil = RoundedRectangle(cornerRadius: Tema.Kose.aramaKucuk)
            icerik
                .padding(.leading, Tema.Bosluk.s + 2).padding(.trailing, Tema.Boy.aramaPayKucuk + 1)
                .frame(width: Tema.Boy.komutCubugu, height: Tema.Boy.aramaKucuk)
                .background(h.basili ? Tema.yuzey1 : Tema.yuzey2, in: sekil)
                .overlay { sekil.strokeBorder(h.odak ? Tema.parlak : (h.hover ? Tema.cizgiHover : Tema.cizgiBelirgin), lineWidth: h.odak ? Tema.Boy.halkaKalinlik : 1) }
                .overlay { if h.odak { RoundedRectangle(cornerRadius: Tema.Kose.aramaKucuk + 4).strokeBorder(Tema.halkaSoluk, lineWidth: 4).padding(-4) } }
                .contentShape(sekil)
                .onHover { uzerinde = $0 }
                .hareket(deger: h)
        }
    }
}

/// Üst çubuk (52 pt): solda konum, sağda ⌘K düğmesi. Konum kayıtta iki ayrı yazıdır (ad, durum); dar pencerede durum önce düşer,
/// sonra ad kesilir; ⌘K her zaman kalır.
struct UstCubuk: View {
    let uygulama: UygulamaModeli
    let model: StudyoModeli
    /// Kenar listesiyle paylaşılan, bir kez hesaplanmış bölümler.
    let bolumler: KenarBolumleri
    let kenarGorunumu: KenarGorunumu
    let todoOturumu: TodoOturumu
    @Binding var todoAcik: Bool
    @Environment(\.sayfaPayi) private var sayfaPayi

    var body: some View {
        let konum = konumParcalari(rota: model.rota, durum: model.durum, bolumler: bolumler, animasyonBolumleri: model.animasyonBolumleri)
        let paBolumu = seciliPABolumu
        HStack(spacing: Tema.Bosluk.l) {
            if kenarGorunumu == .gizli {
                Button { uygulama.kenarGeciciAc() } label: {
                    Image(systemName: "sidebar.left").font(Tema.Yazi.simge13)
                }
                .dugme(.simge, .kucuk, ozelYukseklik: Tema.Boy.kenarDugmesi)
                .help(Text(verbatim: "Kenar çubuğunu göster"))
                .accessibilityLabel(Text(verbatim: "Kenar çubuğunu göster"))
            }
            if let paBolumu {
                paKonumu(paBolumu)
            } else {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: Tema.Bosluk.m) {
                        ad(konum.ad).fixedSize()
                        if let d = konum.durum { durum(d).fixedSize() }
                    }
                    ad(konum.ad)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .help(Text(verbatim: konum.ad))   // kesilen konumun tamamı
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: [konum.ad, konum.durum].compactMap { $0 }.joined(separator: ", ")))
                .accessibilityAddTraits(.isHeader)
            }

            if let ileti = model.kanalIletisi {
                Text(verbatim: ileti).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                    .lineLimit(1).frame(maxWidth: Tema.Boy.kanalIletiEn, alignment: .trailing)
                    .help(Text(verbatim: ileti))
                    .task(id: ileti) {
                        try? await Task.sleep(for: Tema.Hareket.kanalIletiSuresi)
                        if !Task.isCancelled { model.kanalIletisiniKapat(ileti) }
                    }
            }
            if model.kesitAkisi, model.yetenek("todolar"), case .isKaydi(let ad) = model.rota {
                videoTodoDugmesi(ad).id(ad)
            }
            Button { uygulama.paletDegistir() } label: {
                HStack(spacing: Tema.Bosluk.s + 2) {
                    Image(systemName: "magnifyingglass").font(Tema.Yazi.simge13).foregroundStyle(Tema.solukGumus)
                    Text(verbatim: "Ara ya da komut yaz…").font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus).lineLimit(1)
                    Spacer(minLength: 0)
                    KisayolRozeti(metin: "⌘K")
                }
            }
            .buttonStyle(KomutCubuguStili()).focusEffectDisabled()
            .layoutPriority(1)
            .accessibilityLabel(Text(verbatim: "Komut paleti"))
            .accessibilityHint(Text(verbatim: "Kısayol ⌘K"))
        }
        .padding(.leading, kenarGorunumu == .sutun ? sayfaPayi : Tema.Boy.trafikIsigiPayi)
        .padding(.trailing, sayfaPayi)
        .frame(height: Tema.Boy.ustCubuk)
        .overlay(alignment: .bottom) { Rectangle().fill(Tema.cizgi).frame(height: 1) }
    }

    private var seciliPABolumu: PABolumSatiri? {
        guard model.paAkisi, case .bolum(let kimlik) = model.rota else { return nil }
        return model.paBolumleri.first { $0.bolum == kimlik }
    }

    private func paKonumu(_ bolum: PABolumSatiri) -> some View {
        let altBaslik = "\(bolum.altBaslik) · \(bolum.kunyeMetni)"
        return HStack(spacing: Tema.Bosluk.s) {
            VStack(alignment: .leading, spacing: 0) {
                ad(bolum.baslik)
                durum(altBaslik)
            }
            if bolum.eski { PAEskiRozeti() }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .help(Text(verbatim: "\(bolum.baslik) · \(altBaslik)"))
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }

    private func videoTodoDugmesi(_ ad: String) -> some View {
        let sayi = todoOturumu.okuma.deger.map { videoTodoSayisi(liste: $0, is: ad) } ?? 0
        let etiket = sayi > 0 ? "Yapılacaklar \(sayi)" : "Yapılacaklar"
        return Button { todoAcik.toggle() } label: {
            if sayi > 0 {
                Label { Text(verbatim: etiket).monospacedDigit() } icon: { Image(systemName: "checklist") }
            } else {
                Image(systemName: "checklist")
            }
        }
        .dugme(.ikincil, .orta)
        .fixedSize()
        .accessibilityLabel(Text(verbatim: etiket))
        .help(Text(verbatim: "Videonun yapılacaklarını göster"))
        .popover(isPresented: $todoAcik, arrowEdge: .top) {
            VideoTodoPaneli(ad: ad, oturum: todoOturumu) {
                todoAcik = false
                uygulama.git(.yapilacaklar)
            }
        }
    }

    private func ad(_ s: String) -> some View {
        Text(verbatim: s).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.parlak).lineLimit(1).truncationMode(.tail)
    }
    private func durum(_ s: String) -> some View {
        Text(verbatim: s).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).lineLimit(1)
    }
}

/// Konum: kayıtta (keşif, iş, önceki video) kenar satırıyla aynı ad ve durum; ana sayfa ve yeni videoda tek yazı.
func konumParcalari(rota: Rota, durum: DurumYaniti?, bolumler: KenarBolumleri,
                    animasyonBolumleri: [AnimasyonBolumOzeti] = []) -> (ad: String, durum: String?) {
    switch rota {
    case .galeri: return (konumBasligi(rota: rota, durum: durum), nil) // f3b: GaleriEkrani
    case .ana, .karsilastir, .kitaplik, .yapilacaklar, .yeni, .seri:
        return (konumBasligi(rota: rota, durum: durum), nil)
    case .bolum(let kimlik):
        let bolum = animasyonBolumleri.first { $0.bolum == kimlik }
        let ad = konumBasligi(rota: rota, durum: durum, animasyonBolumleri: animasyonBolumleri)
        return (ad, bolum.map { AnimasyonAsamasi.gosterimAdi($0.asama) })
    case .kesif, .isKaydi, .paket:
        if let k = bolumler.tumu.first(where: { $0.rota == rota }) { return (k.ad, k.durum) }
        return (konumBasligi(rota: rota, durum: durum), nil)
    }
}
