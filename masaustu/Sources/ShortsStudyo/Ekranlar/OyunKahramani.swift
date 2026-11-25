import SwiftUI
import StudyoCekirdek

/// Kahraman: soru başlığı, büyük oyun arama alanı ("Oyunu bul"), altında son oyun çipleri. Ana sayfa ve Oyun ekranı kullanır.
/// Return ve düğme yalnız aramayı başlatır (`KesifBaslatici.ara`: disk/kilit/bekliyor kapıları aynı); çip yalnız alana yazar.
struct OyunKahramani: View {
    let model: StudyoModeli
    var baslik = "Hangi oyunun videosunu yapıyoruz?"
    var sonOyunlar: [SonOyun] = []
    /// Boş hâlde: örnek oyun çipleri (yalnız alana yazar).
    var ornekler: [String] = []

    @State private var giris: KesifBaslatici
    @State private var metin: String
    @FocusState private var odakta: Bool

    init(model: StudyoModeli, baslik: String = "Hangi oyunun videosunu yapıyoruz?", sonOyunlar: [SonOyun] = [], ornekler: [String] = [], baslangic: String = "") {
        self.ornekler = ornekler
        self.model = model
        self.baslik = baslik
        self.sonOyunlar = sonOyunlar
        _giris = State(initialValue: model.kesifBaslatici())
        _metin = State(initialValue: oyunAdiSinirla(baslangic))
    }

    /// Aramanın neden kapalı olduğu (yazılı; yalnız kapalıysa).
    private var kapaliNedeni: String? {
        if model.kilitli { return "Kilit dosyası var; kilit kalkana dek yeni video başlatılamaz." }
        if model.diskAz { return "Diskte yalnız \(diskBicimi(model.durum?.diskBosGb ?? 0)) kaldı (en az \(diskBicimi(DISK_ESIGI_GB)) gerekir); yer açılana dek yeni video başlatılamaz." }
        return nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            Text(verbatim: baslik).font(Tema.Yazi.goruntu).foregroundStyle(Tema.parlak)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                AramaAlani(metin: $metin, yerTutucu: "Oyunun adını yaz", boy: .kahraman, yukleniyor: giris.istek.bekliyor,
                           hata: giris.istek.hata, eylem: AramaEylemi(baslik: "Oyunu bul") { giris.ara(metin) }, odak: $odakta)
                    .disabled(kapaliNedeni != nil)
                    .onChange(of: metin) { _, yeni in
                        let s = oyunAdiSinirla(yeni)
                        if s != yeni { metin = s }
                    }
                if let n = kapaliNedeni {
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
        Cip(metin: kisa) { metin = oyunAdiSinirla(tam); odakta = true }
            .help(Text(verbatim: "\(tam): alana yaz"))
            .accessibilityLabel(Text(verbatim: "\(tam), alana yaz"))
    }
}
