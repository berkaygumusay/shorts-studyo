import SwiftUI
import StudyoCekirdek

struct YuklemeOnayBilgisi: Identifiable {
    let id = UUID()
    let ad: String
    let baslik: String
    let kanallar: [YoutubeKanali]
    let kotaMaliyeti: Int
    let yeniden: Bool
    let oncekiURL: String?
    var bolumOnayi = false
}

struct YuklemeOnaySayfasi: View {
    let bilgi: YuklemeOnayBilgisi
    let oturum: YuklemeOturumu?
    @Binding private var yuklenenKardes: String?
    let kapat: () -> Void
    @State private var yazilan: String
    @State private var kanalKimligi: String
    @State private var ikinciKopya = false
    @FocusState private var vazgecOdakta: Bool

    init(bilgi: YuklemeOnayBilgisi, oturum: YuklemeOturumu?, yuklenenKardes: Binding<String?> = .constant(nil), yazilan: String = "", kapat: @escaping () -> Void) {
        self.bilgi = bilgi
        self.oturum = oturum
        _yuklenenKardes = yuklenenKardes
        self.kapat = kapat
        _yazilan = State(initialValue: yazilan)
        _kanalKimligi = State(initialValue: bilgi.kanallar.first?.kanalKimligi ?? "")
    }

    private var onaylandi: Bool {
        guard let oturum, oturum.engel == nil, oturum.yenidenGerekli == bilgi.yeniden,
              bilgi.kanallar.contains(where: { $0.kanalKimligi == kanalKimligi }),
              yuklemeOnayiTutar(yazilan: yazilan, ad: bilgi.ad) else { return false }
        return !bilgi.yeniden || ikinciKopya
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            Text("YouTube'a Gizli yükle")
                .font(Tema.baslik)
                .foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            ozet
            if let ad = yuklenenKardes {
                BilgiKutusu(metin: "Bu konudan \(ad) zaten yüklendi; ikincisini yüklemek tekrarlı içerik sayılabilir.")
            }
            if bilgi.yeniden {
                let onceki = bilgi.bolumOnayi ? "" : " (\(bilgi.oncekiURL ?? "bağlantı bilinmiyor"))"
                BilgiKutusu(metin: "Bu video zaten yüklendi\(onceki). Yeniden yükleme ayrı bir Gizli video oluşturur. Tekrarlı içerik riski vardır.")
                Toggle("Evet, ikinci bir kopya yükle", isOn: $ikinciKopya).foregroundStyle(Tema.acik)
            }
            onayAlani
            HStack(spacing: Tema.Bosluk.s) {
                Spacer(minLength: Tema.Bosluk.s)
                Button("Vazgeç", action: kapat)
                    .dugme(.ikincil, .orta)
                    .focused($vazgecOdakta)
                Button("Gizli yükle") {
                    guard onaylandi, let oturum else { return }
                    oturum.yukle(onay: yazilan, kanalKimligi: kanalKimligi, yeniden: bilgi.yeniden)
                    if oturum.gonderiyor { kapat() }
                }
                .dugme(.birincil, .orta)
                .onKeyPress(.return) { .handled }
                .disabled(!onaylandi)
            }
        }
        .padding(Tema.Bosluk.xl)
        .frame(idealWidth: Tema.Boy.silmeKartiEn, maxWidth: Tema.Boy.silmeKartiEn)
        .background(Tema.tuval)
        .tint(Tema.acik)
        .preferredColorScheme(.dark)
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
        .onAppear { vazgecOdakta = true }
        .onExitCommand(perform: kapat)
    }

    private var ozet: some View {
        let birim = bilgi.kotaMaliyeti.formatted(.number.locale(Locale(identifier: "tr_TR")))
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text(verbatim: bilgi.baslik)
                .font(Tema.Yazi.govdeKalin)
                .foregroundStyle(Tema.parlak)
            if bilgi.kanallar.count > 1 {
                Picker("Kanal", selection: $kanalKimligi) {
                    ForEach(bilgi.kanallar) { kanal in
                        Text(verbatim: "\(kanal.baslik) · \(kanal.etiket)").tag(kanal.kanalKimligi)
                    }
                }
            } else if let kanal = bilgi.kanallar.first {
                Text(verbatim: "Kanal: \(kanal.etiket)")
            }
            Text("Görünürlük: Gizli")
            // Değer sunucunun ayarından (ayar.json > youtube.kota); Google varsayılanı, doğrulanmadı.
            Text(verbatim: "Yükleme ~\(birim) kota birimi (tahmini, doğrulanmadı)")
                .help(Text(verbatim: "Google'ın yayımladığı varsayılan; gerçek değer Google Cloud Console > Kotalar'da."))
        }
        .font(Tema.Yazi.govde)
        .foregroundStyle(Tema.acik)
        .fixedSize(horizontal: false, vertical: true)
    }

    private var onayAlani: some View {
        let istenen = bilgi.bolumOnayi ? "bölüm kimliğini" : "videonun adını"
        let etiket = "Onaylamak için \(istenen) yaz: \(bilgi.ad)"
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text(verbatim: etiket).foregroundStyle(Tema.acik).textSelection(.enabled)
            TextField("", text: $yazilan)
                .alan(yerTutucu: bilgi.ad, bos: yazilan.isEmpty)
                .autocorrectionDisabled()
                .accessibilityLabel(Text(verbatim: etiket))
        }
    }
}
