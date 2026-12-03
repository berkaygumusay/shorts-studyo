import AVFoundation
import SwiftUI
import UniformTypeIdentifiers

struct PAAnaEkrani: View {
    static let sesDosyasiBilgisi = "Ses dosyası yalnız bu bilgisayarda vuruş haritası ve şarkılı önizleme için kullanılır; hiçbir yere yüklenmez. Instagram'daki kayıtla aynı sürüm olmalı. Korsan ya da dönüştürücü sitelerden indirilmiş dosya kullanma."

    let kanalAdi: String
    let bolumler: [PABolumOzeti]
    let bolumAc: (PASarkiTaslagi, PASesDosyasi?) -> Void
    let bolumuGoster: (PABolumOzeti) -> Void

    @State private var sarkiAdi: String
    @State private var sanatci: String
    @State private var yil: String
    @State private var ses: PASesDosyasi?
    @State private var dosyaSeciliyor = false
    @State private var dosyaOkunuyor = false
    @State private var dosyaHatasi: String?
    @State private var dosyaOkuma: Task<Void, Never>?

    init(kanalAdi: String, bolumler: [PABolumOzeti], ilkSarki: PASarkiTaslagi?, ilkSes: PASesDosyasi?,
         bolumAc: @escaping (PASarkiTaslagi, PASesDosyasi?) -> Void, bolumuGoster: @escaping (PABolumOzeti) -> Void) {
        self.kanalAdi = kanalAdi
        self.bolumler = bolumler
        self.bolumAc = bolumAc
        self.bolumuGoster = bolumuGoster
        _sarkiAdi = State(initialValue: ilkSarki?.ad ?? "")
        _sanatci = State(initialValue: ilkSarki?.sanatci ?? "")
        _yil = State(initialValue: ilkSarki.map { String($0.yil) } ?? "")
        _ses = State(initialValue: ilkSes)
    }

    private var sarki: PASarkiTaslagi? {
        let ad = sarkiAdi.trimmingCharacters(in: .whitespacesAndNewlines)
        let sanatciAdi = sanatci.trimmingCharacters(in: .whitespacesAndNewlines)
        let yilMetni = yil.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !ad.isEmpty, !sanatciAdi.isEmpty, yilMetni.count == 4,
              let sayi = Int(yilMetni), (1000...9999).contains(sayi) else { return nil }
        return PASarkiTaslagi(ad: ad, sanatci: sanatciAdi, yil: sayi)
    }

    var body: some View {
        AnimasyonSayfa {
            AnimasyonBaslik(ad: "Yeni bölüm", aciklama: kanalAdi)
            AnimasyonPanel {
                SayfaBolumu(metin: "Şarkı bilgileri")
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 210), spacing: Tema.Bosluk.m)], spacing: Tema.Bosluk.m) {
                    alan("Şarkı adı", metin: $sarkiAdi, ornek: "Örnek Şarkı")
                    alan("Sanatçı", metin: $sanatci, ornek: "Örnek Sanatçı")
                    alan("Yıl", metin: $yil, ornek: "1976")
                }.frame(maxWidth: 740, alignment: .leading)
                Divider().padding(.vertical, Tema.Bosluk.xs)
                dosyaSatiri
                BilgiKutusu(metin: Self.sesDosyasiBilgisi)
                if let dosyaHatasi { HataKutusu(ileti: dosyaHatasi) }
                Button {
                    if let sarki { bolumAc(sarki, ses) }
                } label: { Text(verbatim: "Bölümü aç") }
                    .dugme(.birincil, .orta).disabled(sarki == nil || dosyaOkunuyor)
            }
            bolumListesi
        }
        .fileImporter(isPresented: $dosyaSeciliyor, allowedContentTypes: [.audio], onCompletion: dosyayiOku)
        .onDisappear { dosyaOkuma?.cancel() }
    }

    private func alan(_ ad: String, metin: Binding<String>, ornek: String) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: ad).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
            TextField("", text: metin)
                .textFieldStyle(.plain)
                .alan(yerTutucu: ornek, bos: metin.wrappedValue.isEmpty)
                .accessibilityLabel(Text(verbatim: ad))
        }
    }

    private var dosyaSatiri: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Tema.Bosluk.m) {
                dosyaDugmesi
                dosyaAdi.fixedSize(horizontal: true, vertical: false)
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                dosyaDugmesi
                dosyaAdi
            }
        }
    }

    private var dosyaDugmesi: some View {
        Button { dosyaSeciliyor = true } label: { Text(verbatim: "Ses dosyası seç…") }
            .dugme(.ikincil, .orta)
    }

    private var dosyaAdi: some View {
        let metin = dosyaOkunuyor ? "Ses dosyası okunuyor…" :
            ses.map { "\($0.ad) · \(PASureBicimi.saniye($0.sure))" } ?? "Ses dosyası seçilmedi"
        return Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            .lineLimit(1).truncationMode(.middle)
            .help(Text(verbatim: metin))
    }

    private var bolumListesi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Mevcut bölümler")
            ViewThatFits(in: .horizontal) {
                bolumTablosu.frame(minWidth: 560)
                ScrollView(.horizontal) { bolumTablosu.frame(width: 560) }
            }
        }
    }

    private var bolumTablosu: some View {
        AnimasyonPanel {
            bolumSatiri("No.", "Şarkı", "Aşama", "Yayın durumu")
                .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.ortaGumus)
                .accessibilityAddTraits(.isHeader)
            ForEach(bolumler) { bolum in
                Divider()
                Button { bolumuGoster(bolum) } label: {
                    bolumSatiri(bolum.kunye.numara, bolum.sarki.ad, bolum.asama.rawValue, bolum.yayinDurumu)
                        .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        .padding(.vertical, Tema.Bosluk.xs).contentShape(Rectangle())
                }.buttonStyle(.plain)
            }
        }
    }

    private func bolumSatiri(_ no: String, _ sarki: String, _ asama: String, _ durum: String) -> some View {
        HStack(spacing: Tema.Bosluk.m) {
            Text(verbatim: no).monospacedDigit().frame(width: 48, alignment: .leading)
            Text(verbatim: sarki).frame(minWidth: 170, maxWidth: .infinity, alignment: .leading)
            Text(verbatim: asama).frame(width: 120, alignment: .leading)
            Text(verbatim: durum).frame(width: 155, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }

    private func dosyayiOku(_ sonuc: Result<URL, Error>) {
        dosyaOkuma?.cancel()
        dosyaHatasi = nil
        guard case .success(let url) = sonuc else {
            dosyaOkunuyor = false
            dosyaHatasi = "Ses dosyası açılamadı."
            return
        }
        dosyaOkunuyor = true
        dosyaOkuma = Task { @MainActor in
            let erisimAcik = url.startAccessingSecurityScopedResource()
            defer { if erisimAcik { url.stopAccessingSecurityScopedResource() } }
            let varlik = AVURLAsset(url: url)
            let sure = (try? await varlik.load(.duration))?.seconds
            guard !Task.isCancelled else { return }
            dosyaOkunuyor = false
            if let sure, sure.isFinite, sure > 0 {
                ses = PASesDosyasi(ad: url.lastPathComponent, sure: sure)
            } else {
                dosyaHatasi = "Ses dosyasının süresi okunamadı."
            }
        }
    }
}
