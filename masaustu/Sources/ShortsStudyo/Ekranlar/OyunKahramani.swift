import SwiftUI
import StudyoCekirdek

/// Kahraman: soru başlığı, büyük oyun arama alanı ("Oyunu bul"), altında son oyunlar veya örnek oyun çipleri.
/// Return ve düğme yalnız aramayı başlatır (`KesifBaslatici.ara`: disk/kilit/bekliyor kapıları aynı); çip yalnız alana yazar.
/// Arama kapalıyken (disk, kilit, ulaşılamıyor) alan ve çipler kapalıdır; neden alanın altında bir kez yazılır.
struct OyunKahramani: View {
    let model: StudyoModeli
    let ekran: BaslaticiEkrani
    var baslik = "Hangi oyunun videosunu yapıyoruz?"
    var sonOyunlar: [SonOyun] = []
    /// Boş hâlde: örnek oyun çipleri (yalnız alana yazar).
    var ornekler: [String] = []

    /// Başlatıcı ve kahraman modeli ilk görünümde bir kez kurulur (her çizimde yeniden kurulmaz).
    @State private var kutu = KahramanKutusu()
    @FocusState private var odakta: Bool
    /// Arama alanı ve çiplerin en çok genişliği (ana sayfa 12 sütunlu ızgaranın 8. sütun sonunu verir).
    var genislik: CGFloat = Tema.Boy.kahramanEnCok
    var baslangic = ""
    var otomatikOdak = false
    var sonOyunlariKartGoster = false

    init(model: StudyoModeli, baslik: String = "Hangi oyunun videosunu yapıyoruz?", sonOyunlar: [SonOyun] = [], ornekler: [String] = [],
         baslangic: String = "", genislik: CGFloat = Tema.Boy.kahramanEnCok, ekran: BaslaticiEkrani = .ana,
         otomatikOdak: Bool = false, sonOyunlariKartGoster: Bool = false) {
        self.model = model
        self.ekran = ekran
        self.baslik = baslik
        self.sonOyunlar = sonOyunlar
        self.ornekler = ornekler
        self.baslangic = baslangic
        self.genislik = genislik
        self.otomatikOdak = otomatikOdak
        self.sonOyunlariKartGoster = sonOyunlariKartGoster
    }

    var body: some View {
        let (giris, kahraman) = kutu.al(model: model, baslangic: baslangic, ekran: ekran)
        @Bindable var k = kahraman
        let nedenler = kahraman.kapaliNedenleri
        VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
            Text(verbatim: baslik).font(Tema.Yazi.goruntu).foregroundStyle(Tema.parlak)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                AramaAlani(metin: $k.metin, yerTutucu: "Oyunun adını yaz", boy: .kahraman, yukleniyor: giris.istek.bekliyor,
                           hata: giris.istek.hata, eylem: AramaEylemi(baslik: "Oyunu bul") { kahraman.ara() }, odak: $odakta)
                    .disabled(!nedenler.isEmpty)
                    .onChange(of: kahraman.metin) { _, yeni in
                        let s = oyunAdiSinirla(yeni)
                        if s != yeni { kahraman.metin = s }
                    }
                ForEach(nedenler, id: \.self) { n in
                    Label { Text(verbatim: n).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).fixedSize(horizontal: false, vertical: true) } icon: {
                        Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Tema.hata)
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel(Text(verbatim: "Arama kapalı: \(n)"))
                }
            }
            .frame(maxWidth: genislik, alignment: .leading)
            if sonOyunlariKartGoster && !sonOyunlar.isEmpty {
                SonOyunIzgarasi(model: model, oyunlar: sonOyunlar) { ad in
                    oyunYaz(kahraman, ad)
                }
                .disabled(kahraman.kapali)
                .padding(.top, Tema.Bosluk.xxl)
            } else if !sonOyunlar.isEmpty || !ornekler.isEmpty {
                AkisDuzeni(aralik: Tema.Bosluk.s) {
                    Text(verbatim: ornekler.isEmpty ? "Son oyunlar" : "Örneğin").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                        .padding(.trailing, Tema.Bosluk.xs).frame(height: Tema.Boy.cip)
                    if ornekler.isEmpty {
                        ForEach(sonOyunlar) { o in cip(kahraman, kisa: o.kisaAd, tam: o.ad, oyun: o.oyun) }
                    } else {
                        ForEach(ornekler, id: \.self) { cip(kahraman, kisa: $0, tam: $0) }
                    }
                }
                .frame(maxWidth: sonOyunlariKartGoster ? .infinity : genislik, alignment: .leading)
            }
        }
        .onAppear {
            giris.gorunduYa()
            if otomatikOdak && kahraman.metin.isEmpty { odakta = true }
        }
        .onDisappear { giris.ayrildi() }
    }

    private func cip(_ kahraman: KahramanModeli, kisa: String, tam: String, oyun: Oyun? = nil) -> some View {
        OyunKucukResimKaynakli(model: model, oyun: oyun) { resim in
            Cip(metin: kisa, oyunResmi: resim) { oyunYaz(kahraman, tam) }
                .disabled(kahraman.kapali)
                .help(Text(verbatim: "\(tam): alana yaz"))
                .accessibilityLabel(Text(verbatim: tam))
        }
    }

    private func oyunYaz(_ kahraman: KahramanModeli, _ ad: String) {
        kahraman.cipSec(ad)
        odakta = true
    }
}

/// İlk kullanımda başlatıcıyı ve kahraman modelini kurar; sonraki çizimlerde aynısını verir (yeniden kurma yok).
@MainActor
final class KahramanKutusu {
    private var kurulu: (KesifBaslatici, KahramanModeli)?
    private(set) var kurulum = 0

    func al(model: StudyoModeli, baslangic: String, ekran: BaslaticiEkrani) -> (KesifBaslatici, KahramanModeli) {
        if let k = kurulu { return k }
        kurulum += 1
        let g = model.kesifBaslatici(ekran: ekran)
        let k = KahramanModeli(
            metin: baslangic,
            nedenler: { AnaMetin.kapaliNedenleri(kilitli: model.kilitli, diskAz: model.diskAz, diskGb: model.durum?.diskBosGb, ulasilamiyor: model.ulasilamiyor) },
            etkin: { g.araEtkin($0) },
            aramaYap: { g.ara($0) })
        kurulu = (g, k)
        return (g, k)
    }
}
