import Foundation
import Observation

@MainActor @Observable
public final class YoutubeAyarOturumu {
    public let okuma: YetenekliOkuma<YoutubeDurumu>
    public private(set) var izinBekleniyor = false
    public private(set) var baglamaHatasi: String?
    private let yazma = TekIstek()
    private var acik = false

    @ObservationIgnored private let api: StudyoAPI
    @ObservationIgnored private let model: StudyoModeli
    @ObservationIgnored private var nesil = 0
    @ObservationIgnored nonisolated(unsafe) private var yoklama: Task<Void, Never>?
    @ObservationIgnored nonisolated(unsafe) private var zamanAsimi: Task<Void, Never>?

    init(api: StudyoAPI, model: StudyoModeli) {
        self.api = api
        self.model = model
        self.okuma = YetenekliOkuma(yetenek: "uygulamadan_yukle", model: model) { await api.youtube() }
    }

    deinit { yoklama?.cancel(); zamanAsimi?.cancel() }

    public var yetenekVar: Bool { model.yetenek("uygulamadan_yukle") }
    public var kilitli: Bool { model.kilitli }
    public var gonderiyor: Bool { yazma.bekliyor }
    public var hata: String? { baglamaHatasi ?? yazma.hata }
    public var yazabilir: Bool { acik && yetenekVar && !kilitli && !gonderiyor && !izinBekleniyor && okuma.deger != nil }

    public func baslat() {
        guard yetenekVar, !acik else { return }
        acik = true
        okuma.baslat(oncekiVeriyiKoru: false)
    }

    public func durdur() {
        acik = false
        nesil += 1
        yoklamayiDurdur()
        okuma.durdur()
        baglamaHatasi = nil
        yazma.hatayiTemizle()
    }

    public func vazgec() {
        guard acik, izinBekleniyor else { return }
        yoklamayiDurdur()
        baglamaHatasi = nil
        yazma.gonder({ [api] () async -> ApiSonuc<Bos> in
            switch await api.youtubeBaglaIptal() {
            case .tamam(_, _), .hata(404, _): return .tamam(durum: 200, veri: Bos())
            case .hata(let http, let ileti): return .hata(durum: http, ileti: ileti)
            }
        }, basari: { [weak self] _ in self?.yazimBitti(yenile: false) })
    }

    private func yoklamayiDurdur() {
        yoklama?.cancel()
        yoklama = nil
        zamanAsimi?.cancel()
        zamanAsimi = nil
        izinBekleniyor = false
    }

    public func istemciDosyasiniGonder(_ url: URL) {
        guard yazabilir else { return }
        baglamaHatasi = nil
        yazma.gonder({ [api] () async -> ApiSonuc<YoutubeIstemciYaniti> in
            guard let json = Self.istemciDosyasiniOku(url) else {
                return .hata(durum: 400, ileti: "En çok 64 KB boyutunda bir JSON dosyası seç.")
            }
            let sonuc = await api.youtubeIstemciYaz(json: json)
            if case .hata(let durum, _) = sonuc {
                let metin = durum == 400 ? "Geçerli bir Google Cloud masaüstü istemci dosyası seç." : "İstemci dosyası kaydedilemedi."
                return .hata(durum: durum, ileti: metin)
            }
            return sonuc
        }, basari: { [weak self] _ in self?.yazimBitti(yenile: true) })
    }

    public func kanalKaldir(_ kanal: YoutubeKanali, yazilan: String, tamamlandi: @escaping () -> Void) {
        guard yazabilir, okuma.deger?.kanallar.contains(kanal) == true,
              !kanal.etiket.isEmpty, yuklemeOnayiTutar(yazilan: yazilan, ad: kanal.etiket) else { return }
        baglamaHatasi = nil
        let kimlik = kanal.kanalKimligi
        yazma.gonder({ [api] in await api.youtubeKanalKaldir(kimlik: kimlik, onay: kimlik) }, basari: { [weak self] _ in
            self?.yazimBitti(yenile: true)
            tamamlandi()
        })
    }

    public func bagla(adresiAc: @escaping (URL) -> Bool) {
        guard yazabilir, okuma.deger?.istemciVar == true else { return }
        baglamaHatasi = nil
        let benim = nesil
        yazma.gonder({ [api] in await api.youtubeBagla() }, basari: { [weak self] yanit in
            guard let self else { return }
            self.yazimBitti(yenile: false)
            guard self.acik, self.yetenekVar, self.nesil == benim else { return }
            guard let adres = yetkiAdresiGuvenli(yanit.yetkiURL), adresiAc(adres) else {
                self.baglamaHatasi = "Google izin sayfası açılamadı."
                return
            }
            self.baglamayiYokla()
        })
    }

    private func yazimBitti(yenile: Bool) {
        yazma.anahtarDegisti(UUID().uuidString)
        if yenile { ayarlarDegisti() }
    }

    private func ayarlarDegisti() {
        model.youtubeAyarlariSurumu += 1
        if acik, yetenekVar { okuma.baslat(oncekiVeriyiKoru: false) }
    }

    private func baglamayiYokla() {
        izinBekleniyor = true
        zamanAsimi = Task { [weak self] in
            try? await Task.sleep(for: .seconds(300))
            guard !Task.isCancelled else { return }
            self?.baglamaHatasi = "Kanal bağlantısı zaman aşımına uğradı."
            self?.yoklamayiDurdur()
        }
        yoklama = Task { [weak self, api] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(2))
                guard !Task.isCancelled, self?.yetenekVar == true else { return }
                let sonuc = await api.youtubeBaglaDurumu()
                guard !Task.isCancelled, self?.yetenekVar == true,
                      self?.baglamaDurumunuUygula(sonuc) == true else { return }
            }
        }
    }

    private func baglamaDurumunuUygula(_ sonuc: ApiSonuc<YoutubeBaglamaDurumu>) -> Bool {
        switch sonuc {
        case .tamam(_, let yanit):
            switch yanit.durum {
            case "bekliyor": return true
            case "bitti": ayarlarDegisti()
            case "hata": baglamaHatasi = yanit.hata?.ileti ?? "Kanal bağlanamadı."
            default: baglamaHatasi = "Kanal bağlantısı tamamlanmadı."
            }
        case .hata(0, _): return true
        case .hata(_, let ileti): baglamaHatasi = ileti
        }
        yoklamayiDurdur()
        return false
    }

    private static func istemciDosyasiniOku(_ url: URL) -> String? {
        guard url.isFileURL, url.pathExtension.lowercased() == "json" else { return nil }
        let izin = url.startAccessingSecurityScopedResource()
        defer { if izin { url.stopAccessingSecurityScopedResource() } }
        let sinir = 64 * 1024
        guard let bilgiler = try? url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey]),
              bilgiler.isRegularFile == true, let boyut = bilgiler.fileSize, (1...sinir).contains(boyut),
              let dosya = try? FileHandle(forReadingFrom: url) else { return nil }
        defer { try? dosya.close() }
        guard let icerik = try? dosya.read(upToCount: sinir + 1), (1...sinir).contains(icerik.count) else { return nil }
        return String(data: icerik, encoding: .utf8)
    }
}
