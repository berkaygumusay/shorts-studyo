import AVFoundation
import SwiftUI
import StudyoCekirdek

struct MuzikParcaSatiri: View {
    let model: StudyoModeli
    let parca: MuzikParcasi
    let calar: MuzikCalar?
    let bekliyor: Bool
    let silOnayi: Bool
    let calmayaBas: () -> Void
    let silmeyiSor: () -> Void
    let silmeyiKapat: () -> Void
    let sil: () -> Void

    @Environment(\.gorselYukle) private var medyaYukle
    @Environment(\.kitaplikOnizlemeBaslangici) private var onizleme
    @Environment(\.openURL) private var urlAc
    @State private var tepeler: [Float] = []

    private var silinebilir: Bool { !bekliyor && !model.kilitli && parca.kullanim <= 0 }

    var body: some View {
        let gercektenCaliyor = calar?.calan == parca.kimlik
        let ornekCaliyor = onizleme?.calanParca == parca.kimlik
        let caliyor = gercektenCaliyor || ornekCaliyor
        let ilerleme = gercektenCaliyor ? (calar?.ilerleme ?? 0) : (ornekCaliyor ? 0.5 : 0)
        let medya = medyaYukle && !model.kilitli ? model.muzikMedyaURL(parca.kimlik) : nil

        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.m) {
                Button(action: calmayaBas) {
                    Image(systemName: caliyor ? "stop.fill" : "play.fill")
                }
                .buttonStyle(DugmeStili(aile: .simge, boy: .buyuk, ozelKose: Tema.Boy.dugmeBuyuk / 2))
                .background(caliyor ? Tema.yuzey3 : Tema.yuzey2, in: Circle())
                .focusEffectDisabled()
                .disabled(model.kilitli)
                .accessibilityLabel(Text(verbatim: caliyor ? "Durdur: \(parca.ad)" : "Dinle: \(parca.ad)"))

                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: parca.ad).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak).lineLimit(1)
                    if !parca.sanatci.isEmpty {
                        Text(verbatim: parca.sanatci).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik).lineLimit(1)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                parcaBilgileri
                parcaMenusu
            }
            MuzikDalgaGorunumu(tepeler: onizleme?.dalgalar[parca.kimlik] ?? tepeler, ilerleme: ilerleme,
                              sar: gercektenCaliyor ? { oran in calar?.sar(oran, kimlik: parca.kimlik) } : nil)

            if silOnayi {
                HStack(spacing: Tema.Bosluk.s) {
                    Text("Bu parça kitaplıktan ve diskten silinir.")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                    Spacer()
                    Button("Vazgeç", action: silmeyiKapat).dugme(.sessiz, .kucuk).disabled(bekliyor)
                    Button("Sil", action: sil).dugme(.tehlike, .kucuk).disabled(!silinebilir)
                }
            }
        }
        .padding(Tema.Bosluk.m)
        .yukseltiKabi()
        .task(id: medya) {
            tepeler = []
            guard let medya else { return }
            let sonuc = await MuzikDalgaYukleyici.ortak.yukle(url: medya, cerez: model.medyaCerezi())
            if !Task.isCancelled { tepeler = sonuc }
        }
    }

    private var parcaBilgileri: some View {
        HStack(spacing: Tema.Bosluk.s) {
            if let sure = parca.sureSn, let saniye = Int(exactly: sure.rounded(.down)), saniye >= 0 {
                Text(verbatim: "\(saniye / 60):\(String(format: "%02d", saniye % 60))")
                    .font(Tema.Yazi.govde.monospacedDigit()).foregroundStyle(Tema.acik)
                    .fixedSize()
            }
            if !parca.lisans.tur.isEmpty {
                Rozet(metin: parca.lisans.tur).help(Text(verbatim: parca.lisans.kaynak))
            }
            if parca.kullanim > 0 {
                Rozet(metin: "\(parca.kullanim) videoda")
                    .fixedSize()
            }
        }
    }

    private var parcaMenusu: some View {
        Menu {
            if let kaynak = lisansBaglantisi {
                Button("Lisans kaynağını aç") { urlAc(kaynak) }
            }
            Button("Sil…", role: .destructive, action: silmeyiSor)
                .disabled(!silinebilir || silOnayi)
        } label: {
            Image(systemName: "ellipsis").font(Tema.Yazi.paletSimge)
                .frame(width: Tema.Boy.dugmeOrta, height: Tema.Boy.dugmeOrta)
        }
        .menuStyle(.borderlessButton)
        .menuIndicator(.hidden)
        .fixedSize()
        .help(parca.kullanim > 0 ? "Kullanılan parça silinemez" : "Parça işlemleri")
        .accessibilityLabel(Text(verbatim: "\(parca.ad) işlemleri"))
    }

    private var lisansBaglantisi: URL? {
        guard let bilesenler = URLComponents(string: parca.lisans.kaynak),
              let sema = bilesenler.scheme?.lowercased(), ["http", "https"].contains(sema),
              let konak = bilesenler.host, !konak.isEmpty,
              bilesenler.user == nil, bilesenler.password == nil else { return nil }
        return bilesenler.url
    }
}

struct MuzikDalgaGorunumu: View {
    let tepeler: [Float]
    let ilerleme: Double
    let sar: ((Double) -> Void)?
    var yukseklik = Tema.Boy.muzikDalgaBoy

    var body: some View {
        GeometryReader { geometri in
            Canvas { baglam, boyut in
                let sinir = boyut.width * CGFloat(ilerleme)
                if tepeler.isEmpty {
                    let cizgi = CGRect(x: 0, y: (boyut.height - Tema.Boy.muzikDalgaCizgi) / 2,
                                       width: boyut.width, height: Tema.Boy.muzikDalgaCizgi)
                    baglam.fill(Path(cizgi), with: .color(Tema.ortaGumus))
                    let calinan = CGRect(x: 0, y: cizgi.minY, width: sinir, height: cizgi.height)
                    baglam.fill(Path(calinan), with: .color(Tema.parlak))
                } else {
                    let adim = boyut.width / CGFloat(tepeler.count)
                    let cubukEn = adim * Tema.Boy.muzikDalgaCubukOrani
                    for (sira, deger) in tepeler.enumerated() {
                        let x = CGFloat(sira) * adim + (adim - cubukEn) / 2
                        let yukseklik = max(Tema.Boy.muzikDalgaCizgi, CGFloat(deger) * boyut.height)
                        let cubuk = CGRect(x: x, y: (boyut.height - yukseklik) / 2, width: cubukEn, height: yukseklik)
                        baglam.fill(Path(cubuk), with: .color(cubuk.midX < sinir ? Tema.parlak : Tema.ortaGumus))
                    }
                }
            }
            .contentShape(Rectangle())
            .onTapGesture(coordinateSpace: .local) { konum in
                let en = geometri.size.width
                if en > 0 { sar?(Double(konum.x / en)) }
            }
        }
        .frame(height: yukseklik)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text("Çalma konumu"))
        .accessibilityValue(Text(ilerleme, format: .percent.precision(.fractionLength(0))))
        .accessibilityAdjustableAction { yon in
            switch yon {
            case .increment: sar?(ilerleme + Tema.Oran.muzikKonumErisilebilirlikAdimi)
            case .decrement: sar?(ilerleme - Tema.Oran.muzikKonumErisilebilirlikAdimi)
            @unknown default: break
            }
        }
        .accessibilityHidden(sar == nil)
        .allowsHitTesting(sar != nil)
    }
}

@MainActor @Observable
final class MuzikCalar {
    private(set) var calan: String?
    private(set) var ilerleme = 0.0

    private let model: StudyoModeli
    private let oynatici = AVPlayer()
    @ObservationIgnored private var bitisBildirimi: NSObjectProtocol?
    @ObservationIgnored private var durumGozlemi: NSKeyValueObservation?
    @ObservationIgnored private var zamanGozlemi: Any?
    @ObservationIgnored private var kitaplikSuresi: Double?

    init(model: StudyoModeli) {
        self.model = model
        oynatici.allowsExternalPlayback = false
    }

    func degistir(_ parca: MuzikParcasi) {
        let onceki = calan
        durdur()
        guard onceki != parca.kimlik else { return }

        let secenekler: [String: Any]? = model.medyaCerezi().map { [AVURLAssetHTTPCookiesKey: [$0]] }
        let varlik = AVURLAsset(url: model.muzikMedyaURL(parca.kimlik), options: secenekler)
        let oge = AVPlayerItem(asset: varlik)
        bitisBildirimi = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime, object: oge, queue: .main
        ) { [weak self, weak oge] _ in
            Task { @MainActor in
                if let oge { self?.ogeDurdu(oge) }
            }
        }
        durumGozlemi = oge.observe(\.status, options: [.new]) { [weak self] oge, _ in
            if oge.status == .failed {
                Task { @MainActor in self?.ogeDurdu(oge) }
            }
        }
        oynatici.replaceCurrentItem(with: oge)
        calan = parca.kimlik
        kitaplikSuresi = parca.sureSn
        let aralik = CMTime(seconds: Tema.Sure.muzikKonumGozlemAraligi, preferredTimescale: 600)
        zamanGozlemi = oynatici.addPeriodicTimeObserver(forInterval: aralik, queue: .main) { [weak self, weak oge] zaman in
            Task { @MainActor in
                guard let self, let oge, self.oynatici.currentItem === oge, let sure = self.sure,
                      zaman.seconds.isFinite else { return }
                self.ilerleme = min(1, max(0, zaman.seconds / sure))
            }
        }
        oynatici.play()
    }

    private var sure: Double? {
        if let sure = oynatici.currentItem?.duration.seconds, sure.isFinite, sure > 0 { return sure }
        if let sure = kitaplikSuresi, sure.isFinite, sure > 0 { return sure }
        return nil
    }

    func sar(_ oran: Double, kimlik: String) {
        guard calan == kimlik, oran.isFinite, let sure else { return }
        let konum = min(1, max(0, oran))
        let zaman = CMTime(seconds: konum * sure, preferredTimescale: 600)
        oynatici.seek(to: zaman, toleranceBefore: .zero, toleranceAfter: .zero)
        ilerleme = konum
    }

    private func ogeDurdu(_ oge: AVPlayerItem) {
        if oynatici.currentItem === oge { durdur() }
    }

    func durdur() {
        if let zamanGozlemi { oynatici.removeTimeObserver(zamanGozlemi) }
        zamanGozlemi = nil
        if let bitisBildirimi { NotificationCenter.default.removeObserver(bitisBildirimi) }
        bitisBildirimi = nil
        durumGozlemi?.invalidate()
        durumGozlemi = nil
        oynatici.pause()
        oynatici.replaceCurrentItem(with: nil)
        calan = nil
        kitaplikSuresi = nil
        ilerleme = 0
    }
}
