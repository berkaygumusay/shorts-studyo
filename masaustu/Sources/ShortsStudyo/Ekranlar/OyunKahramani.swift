import SwiftUI
import StudyoCekirdek

/// Kahraman: soru başlığı, büyük oyun arama alanı ("Oyunu bul"), altında son oyun / örnek çipleri. Ana sayfa ve Oyun ekranı kullanır.
/// Return ve düğme yalnız aramayı başlatır (`KesifBaslatici.ara`: disk/kilit/bekliyor kapıları aynı); çip yalnız alana yazar.
/// Arama kapalıyken (disk, kilit, ulaşılamıyor) alan ve çipler kapalıdır; neden alanın altında bir kez yazılır.
struct OyunKahramani: View {
    let model: StudyoModeli
    var baslik = "Hangi oyunun videosunu yapıyoruz?"
    var sonOyunlar: [SonOyun] = []
    /// Boş hâlde: örnek oyun çipleri (yalnız alana yazar).
    var ornekler: [String] = []

    @State private var kahraman: KahramanModeli
    @State private var giris: KesifBaslatici
    @FocusState private var odakta: Bool

    init(model: StudyoModeli, baslik: String = "Hangi oyunun videosunu yapıyoruz?", sonOyunlar: [SonOyun] = [], ornekler: [String] = [], baslangic: String = "") {
        self.model = model
        self.baslik = baslik
        self.sonOyunlar = sonOyunlar
        self.ornekler = ornekler
        let g = model.kesifBaslatici()
        _giris = State(initialValue: g)
        _kahraman = State(initialValue: KahramanModeli(
            metin: baslangic,
            nedeni: { AnaMetin.kapaliNedeni(kilitli: model.kilitli, diskAz: model.diskAz, diskGb: model.durum?.diskBosGb, ulasilamiyor: model.ulasilamiyor) },
            etkin: { g.araEtkin($0) },
            aramaYap: { g.ara($0) }))
    }

    var body: some View {
        @Bindable var k = kahraman
        let neden = kahraman.kapaliNedeni
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            Text(verbatim: baslik).font(Tema.Yazi.goruntu).foregroundStyle(Tema.parlak)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
                AramaAlani(metin: $k.metin, yerTutucu: "Oyunun adını yaz", boy: .kahraman, yukleniyor: giris.istek.bekliyor,
                           hata: giris.istek.hata, eylem: AramaEylemi(baslik: "Oyunu bul") { kahraman.ara() }, odak: $odakta)
                    .disabled(neden != nil)
                    .onChange(of: kahraman.metin) { _, yeni in
                        let s = oyunAdiSinirla(yeni)
                        if s != yeni { kahraman.metin = s }
                    }
                if let n = neden {
                    Label { Text(verbatim: n).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).fixedSize(horizontal: false, vertical: true) } icon: {
                        Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Tema.hata)
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityLabel(Text(verbatim: "Arama kapalı: \(n)"))
                }
            }
            .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
            if !sonOyunlar.isEmpty || !ornekler.isEmpty {
                AkisDuzeni(aralik: Tema.Bosluk.s) {
                    Text(verbatim: ornekler.isEmpty ? "Son oyunlar" : "Örneğin").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                        .padding(.trailing, Tema.Bosluk.xs).frame(height: Tema.Boy.cip)
                    if ornekler.isEmpty {
                        ForEach(sonOyunlar) { o in cip(kisa: o.kisaAd, tam: o.ad) }
                    } else {
                        ForEach(ornekler, id: \.self) { cip(kisa: $0, tam: $0) }
                    }
                }
                .frame(maxWidth: Tema.Boy.kahramanEnCok, alignment: .leading)
            }
        }
        .onAppear { giris.gorunduYa() }
        .onDisappear { giris.ayrildi() }
    }

    private func cip(kisa: String, tam: String) -> some View {
        Cip(metin: kisa) { kahraman.cipSec(tam); odakta = true }
            .disabled(kahraman.kapali)
            .help(Text(verbatim: "\(tam): alana yaz"))
            .accessibilityLabel(Text(verbatim: "\(tam), alana yaz"))
    }
}
