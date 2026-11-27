import AppKit
import AVKit
import SwiftUI
import StudyoCekirdek

enum BittiOnizlemeBaslangici: Sendable {
    case yayin
    case varyant(sira: Int)
    case muzik(kimlik: String)
    case cekim(sira: Int)
}

private struct BittiOnizlemeAnahtari: EnvironmentKey {
    static let defaultValue: BittiOnizlemeBaslangici? = nil
}

extension EnvironmentValues {
    var bittiOnizlemeBaslangici: BittiOnizlemeBaslangici? {
        get { self[BittiOnizlemeAnahtari.self] }
        set { self[BittiOnizlemeAnahtari.self] = newValue }
    }
}

@MainActor
struct BittiB4Oturumlari {
    let model: StudyoModeli
    let yayin: YetenekliOkuma<YayinPaketi>
    let varyant: VaryantOturumu
    let muzik: MuzikDegisimOturumu
    let muzikler: YetenekliOkuma<MuzikKitapligi>
    let cekim: CekimYenidenOturumu
    let durdurma: UretimOturumu
    let kapakAdayiOku: @Sendable (Int) async -> ApiSonuc<Data>
    let varyantVideoURL: @MainActor (String) -> URL

    init(isOturumu: IsOturumu) {
        let kaynaklar = isOturumu.bittiB4Kaynaklari()
        model = kaynaklar.model
        yayin = isOturumu.yayinOkuma()
        varyant = isOturumu.varyantOturumu()
        muzik = isOturumu.muzikDegisimOturumu()
        muzikler = kaynaklar.model.muzikOkuma()
        cekim = isOturumu.cekimYenidenOturumu()
        durdurma = isOturumu.uretimOturumu()
        kapakAdayiOku = kaynaklar.kapakAdayiOku
        varyantVideoURL = kaynaklar.varyantVideoURL
    }

    var muzikSuruyor: Bool { muzik.muzikKaydi.bekliyor || muzik.okuma.deger?.suruyor == true }
    var cekimSuruyor: Bool { cekim.uretim.bekliyor || cekim.okuma.deger?.suruyor == true }
}

struct B4DurdurmaNotu: View {
    let oturum: UretimOturumu
    @State private var onayAnahtari: String?

    var body: some View {
        let bekleyenler = oturum.bekleyenYanKosular
        Group {
            if !bekleyenler.isEmpty || oturum.bilgi != nil || oturum.hata != nil {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    if !bekleyenler.isEmpty {
                        if let onayAnahtari, onayAnahtari == oturum.durdurmaAnahtari {
                            iptalOnayi(bekleyenler)
                        } else {
                            Button("Sıradaki koşuları iptal et") { onayAnahtari = oturum.durdurmaAnahtari }
                                .dugme(.tehlike, .kucuk)
                                .disabled(!oturum.durdurEtkin)
                        }
                    }
                    if let bilgi = oturum.bilgi { BilgiKutusu(metin: bilgi) }
                    if let hata = oturum.hata { HataKutusu(ileti: hata) }
                }
            }
        }
        .onChange(of: oturum.durdurmaAnahtari, initial: true) { _, _ in
            onayAnahtari = nil
            oturum.durdurmaSirasiDegisti()
        }
    }

    private func iptalOnayi(_ bekleyenler: [String]) -> some View {
        B4Karti {
            KenarBasligi(metin: "İptal edilecek koşular")
            ForEach(bekleyenler, id: \.self) { etiket in
                B4Notu(metin: kosuAdi(etiket))
            }
            B4Notu(metin: "Çalışan varyant durdurulmaz.")
            AkisDuzeni(aralik: Tema.Bosluk.s) {
                Button("İptal et") {
                    guard onayAnahtari != nil, onayAnahtari == oturum.durdurmaAnahtari else { return }
                    oturum.durdur()
                    onayAnahtari = nil
                }
                .dugme(.tehlike, .kucuk)
                .disabled(!oturum.durdurEtkin)
                Button("Vazgeç") { onayAnahtari = nil }.dugme(.sessiz, .kucuk)
            }
        }
    }

    private func kosuAdi(_ etiket: String) -> String {
        switch etiket.prefix(while: { $0 != ":" }) {
        case "taslak": "Taslak önizleme"
        case "muzik-degisim": "Müzik değişimi"
        case "cekim-yeniden": "Çekim yeniden üretme"
        case "varyant": "Kanca varyantı (başlamamış ücretli seslendirme iptal edilir)"
        default: etiket
        }
    }
}

struct YayinPaketiIcerigi: View {
    let okuma: YetenekliOkuma<YayinPaketi>
    let paket: String?
    let isAdi: String
    let kapakAdayiOku: @Sendable (Int) async -> ApiSonuc<Data>

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            switch okuma.durum {
            case .gizli: BilgiKutusu(metin: "Yayın paketi bulunamadı.")
            case .yukleniyor: YukleniyorDurumu()
            case .hata(let hata): HataKutusu(ileti: hata)
            case .hazir(let veri): yayinKartlari(veri)
            }
        }
        .onAppear { okuma.yenile() }
        .onDisappear { okuma.durdur() }
    }

    @ViewBuilder private func yayinKartlari(_ veri: YayinPaketi) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            YayinBasliklari(basliklar: veri.basliklar)
            B4Karti {
                yayinSatiri("Açıklama", veri.aciklama)
                yayinSatiri("Sabit yorum", veri.sabitYorum)
                yayinSatiri("Hashtag'ler", veri.hashtag.isEmpty ? nil : veri.hashtag.joined(separator: " "))
            }
            YayinKapaklari(adaylar: veri.kapakAdaylari, dizin: dizin, oku: kapakAdayiOku)
            B4Karti {
                KenarBasligi(metin: "Altyazı (SRT)")
                if let srt = veri.altyaziSrt {
                    Text(verbatim: srt.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline)
                        .prefix(6).joined(separator: "\n"))
                        .font(Tema.gunlukKucuk).foregroundStyle(Tema.acik).textSelection(.enabled)
                        .fixedSize(horizontal: false, vertical: true)
                    AkisDuzeni(aralik: Tema.Bosluk.s) {
                        BittiKopyalamaDugmesi(metin: srt, baslik: "SRT'yi kopyala", tur: .ikincil)
                        if let dosya = srtDosyasi {
                            B4FinderDugmesi(dosya: dosya, tur: .sessiz)
                        }
                    }
                } else {
                    B4Notu(metin: "Bu videoda altyazı yok")
                }
            }
            B4Karti {
                KenarBasligi(metin: "Kaynak izinleri")
                if veri.izinler.isEmpty { B4Notu(metin: "Kaynak izinleri bilinmiyor") }
                ForEach(veri.izinler.indices, id: \.self) { i in
                    KanalIzinSatiri(izin: veri.izinler[i])
                }
            }
        }
    }

    private func yayinSatiri(_ baslik: String, _ metin: String?) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            KenarBasligi(metin: baslik)
            if let metin, !metin.isEmpty {
                YayinSatiri(metin: metin)
            } else {
                B4Notu(metin: "bilinmiyor")
            }
        }
    }

    private var dizin: URL? { paket.map { URL(fileURLWithPath: $0, isDirectory: true) } }

    private var srtDosyasi: URL? {
        guard let dizin else { return nil }
        let beklenen = dizin.appendingPathComponent(isAdi).appendingPathExtension("srt")
        if b4DosyaVar(beklenen) { return beklenen }
        let dosyalar = try? FileManager.default.contentsOfDirectory(at: dizin, includingPropertiesForKeys: nil)
        return dosyalar?.sorted { $0.lastPathComponent < $1.lastPathComponent }
            .first { $0.pathExtension.lowercased() == "srt" && b4DosyaVar($0) }
    }
}

private struct YayinBasliklari: View {
    let basliklar: [String]
    @State private var secim = 0

    var body: some View {
        let secili = basliklar.indices.contains(secim) ? secim : 0
        B4Karti {
            KenarBasligi(metin: "Başlık seçenekleri")
            if basliklar.isEmpty { B4Notu(metin: "Başlık bilinmiyor") }
            ForEach(basliklar.indices, id: \.self) { i in
                HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                    Button { secim = i } label: {
                        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                            Image(systemName: i == secili ? "largecircle.fill.circle" : "circle")
                                .accessibilityHidden(true)
                            Text(verbatim: basliklar[i]).fixedSize(horizontal: false, vertical: true)
                        }
                        .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .buttonStyle(KartDugmeStili(secili: i == secili)).focusEffectDisabled()
                    .accessibilityAddTraits(i == secili ? .isSelected : [])
                    if i == secili {
                        BittiKopyalamaDugmesi(metin: basliklar[i])
                    }
                }
            }
        }
        .onChange(of: basliklar) { _, _ in if !basliklar.indices.contains(secim) { secim = 0 } }
    }
}

struct BittiKopyalamaDugmesi: View {
    let metin: String
    var baslik = "Kopyala"
    var tur: DugmeStili.Aile = .sessiz
    @State private var kopyalamaAni: UUID?

    var body: some View {
        Button {
            let pano = NSPasteboard.general
            pano.clearContents()
            if pano.setString(metin, forType: .string) { kopyalamaAni = UUID() }
        } label: {
            ZStack {
                Text(verbatim: baslik).hidden().accessibilityHidden(true)
                Text(verbatim: "Kopyalandı").hidden().accessibilityHidden(true)
                Text(verbatim: kopyalamaAni == nil ? baslik : "Kopyalandı")
            }
        }
        .dugme(tur, .kucuk)
        .fixedSize(horizontal: true, vertical: false)
        .onChange(of: metin) { _, _ in kopyalamaAni = nil }
        .task(id: kopyalamaAni) { [an = kopyalamaAni] in
            guard let an else { return }
            try? await Task.sleep(for: .milliseconds(1500))
            if !Task.isCancelled, kopyalamaAni == an { kopyalamaAni = nil }
        }
    }
}

private struct YayinKapaklari: View {
    let adaylar: [KapakAdayi]
    let dizin: URL?
    let oku: @Sendable (Int) async -> ApiSonuc<Data>
    @State private var secim: Int?

    var body: some View {
        B4Karti {
            KenarBasligi(metin: "Kapak adayları")
            if adaylar.isEmpty {
                B4Notu(metin: "Kapak adayı yok")
            } else {
                ScrollView(.horizontal) {
                    HStack(alignment: .top, spacing: Tema.Bosluk.s) {
                        let sirali = adaylar.indices.prefix(6).sorted {
                            let sol = adaylar[$0].netlik ?? -.infinity
                            let sag = adaylar[$1].netlik ?? -.infinity
                            return sol == sag ? $0 < $1 : sol > sag
                        }
                        ForEach(sirali, id: \.self) { i in
                            kapak(adaylar[i], n: i + 1)
                        }
                    }
                    .padding(Tema.Bosluk.xs)
                }
                .fixedSize(horizontal: false, vertical: true)
                if let secim, adaylar.indices.contains(secim - 1), let dizin {
                    let dosya = dizin.appendingPathComponent("kapak", isDirectory: true)
                        .appendingPathComponent("kapak-\(secim).jpg")
                    if b4DosyaVar(dosya) { B4FinderDugmesi(dosya: dosya, tur: .ikincil) }
                }
            }
        }
    }

    private func kapak(_ aday: KapakAdayi, n: Int) -> some View {
        let secili = secim == n
        let cerceve = RoundedRectangle(cornerRadius: Tema.Kose.kontrol)
        let netlik = aday.netlik.flatMap { Int(exactly: $0.rounded(.towardZero)) }
        return Button { secim = n } label: {
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                KapakYukleyici(n: n, oku: oku)
                    .clipShape(cerceve)
                    .overlay {
                        cerceve.strokeBorder(secili ? Tema.acik : Tema.cizgi,
                                             lineWidth: secili ? Tema.Boy.studyoKapakSecimCizgisi : Tema.Boy.studyoCizgi)
                    }
                B4Notu(metin: aday.zaman.map { "\(cekimSuresi($0)) sn" } ?? "Zaman bilinmiyor")
                B4Notu(metin: netlik.map { "netlik \($0)" } ?? "Netlik bilinmiyor")
            }
        }
        .buttonStyle(KartDugmeStili(secili: secili)).focusEffectDisabled()
        .accessibilityAddTraits(secili ? .isSelected : [])
    }
}

private struct KapakYukleyici: View {
    let n: Int
    let oku: @Sendable (Int) async -> ApiSonuc<Data>
    @Environment(\.gorselYukle) private var agaCik
    @Environment(\.onizlemeGorseli) private var onizlemeGorseli
    @State private var resim: NSImage?
    @State private var basarisiz = false

    var body: some View {
        let en = Tema.Boy.studyoKapakEn
        let gorsel = resim ?? onizlemeGorseli?("kapak-\(n)", Tema.Boy.afisOrani)
        ZStack {
            Rectangle().fill(Tema.yerTutucu)
            if let gorsel {
                Image(nsImage: gorsel).resizable().scaledToFill().accessibilityHidden(true)
            } else if basarisiz {
                B4Notu(metin: GORSEL_YUKLENEMEDI).multilineTextAlignment(.center)
            } else {
                Image(systemName: "photo").font(Tema.Yazi.oynat).foregroundStyle(Tema.solukGumus)
                    .accessibilityHidden(true)
            }
        }
        .frame(width: en, height: en / Tema.Boy.afisOrani)
        .clipped()
        .accessibilityLabel(Text(verbatim: "Kapak \(n)"))
        .task(id: n) {
            guard agaCik, onizlemeGorseli == nil, resim == nil else { return }
            guard case .tamam(_, let bayt) = await oku(n) else {
                if !Task.isCancelled { basarisiz = true }
                return
            }
            let kare = await Task.detached(priority: .userInitiated) { gorselCoz(bayt, enCokPiksel: 384) }.value
            guard !Task.isCancelled else { return }
            if let kare {
                resim = NSImage(cgImage: kare, size: NSSize(width: kare.width, height: kare.height))
                basarisiz = false
            } else {
                basarisiz = true
            }
        }
    }
}

private struct KanalIzinSatiri: View {
    let izin: KanalIzni

    var body: some View {
        let kanal = izin.kanal ?? "Kanal bilinmiyor"
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Tema.Bosluk.s) {
                kanalAdi(kanal)
                rozet
                if let tarih = izin.istekTarihi { B4Notu(metin: tarih) }
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                kanalAdi(kanal)
                rozet
                if let tarih = izin.istekTarihi { B4Notu(metin: tarih) }
            }
        }
        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
    }

    @ViewBuilder private func kanalAdi(_ kanal: String) -> some View {
        if let url = izin.url.flatMap(guvenliBaglanti) {
            Link(destination: url) { Text(verbatim: kanal).underline() }
        } else {
            Text(verbatim: kanal)
        }
    }

    private var rozet: Rozet {
        switch izin.durum {
        case "istenmedi": Rozet(metin: "İstenmedi", tur: .bilinmiyor)
        case "istendi": Rozet(metin: "İstendi", tur: .notr)
        case "izin": Rozet(metin: "İzin verildi", tur: .parlak)
        case "ret": Rozet(metin: "Reddedildi", tur: .hata)
        default: Rozet(metin: izin.durum)
        }
    }
}

struct VaryantlarIcerigi: View {
    let oturum: VaryantOturumu
    let videoURL: @MainActor (String) -> URL
    let cerez: @MainActor () -> HTTPCookie?
    let oynatilabilir: Bool
    @Environment(\.bittiOnizlemeBaslangici) private var onizleme
    @Environment(\.onizlemede) private var onizlemede
    @State private var onayAcik: Int?

    private var varyantSuruyor: Bool {
        oturum.okuma.deger?.ogeler.contains { $0.durum == "sirada" || $0.durum == "calisiyor" } == true
    }

    private var varyantBilgisi: String {
        let bilgi = "Her varyant aynı gövdeyle farklı bir açılış üretir. Seslendirme baştan yapılır ve ücretlidir; ana video değişmez. En çok 3 varyant."
        guard let liste = oturum.okuma.deger else { return bilgi }
        return "\(bilgi)\nKullanılan: \(liste.ogeler.count) / \(VaryantListesi.VARYANT_EN_COK) (eski varyantlar da sayılır)."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            BilgiKutusu(metin: varyantBilgisi)
            switch oturum.okuma.durum {
            case .gizli: BilgiKutusu(metin: "Varyant listesi bulunamadı.")
            case .yukleniyor: YukleniyorDurumu()
            case .hata(let hata): HataKutusu(ileti: hata)
            case .hazir(let liste): listeIcerigi(liste)
            }
            if let hata = oturum.hata { HataKutusu(ileti: hata) }
        }
        .onAppear {
            oturum.okuma.yenile()
            if case .varyant(let sira)? = onizleme { onayAcik = sira }
        }
        .onDisappear { oturum.okuma.durdur() }
        .task(id: varyantSuruyor && !oturum.uretim.bekliyor) {
            guard !onizlemede else { return }
            while varyantSuruyor, !oturum.uretim.bekliyor, !Task.isCancelled {
                // Okuma zaman aşımından sonra bekleyen varyantları yeniden sorgula.
                try? await Task.sleep(for: .seconds(12))
                guard !Task.isCancelled, varyantSuruyor, !oturum.uretim.bekliyor else { return }
                oturum.okuma.yenile()
            }
        }
    }

    @ViewBuilder private func listeIcerigi(_ liste: VaryantListesi) -> some View {
        if !liste.ogeler.isEmpty {
            KenarBasligi(metin: "Mevcut varyantlar")
            ForEach(liste.ogeler, id: \.kimlik) { varyant in
                VaryantKarti(varyant: varyant, videoURL: videoURL, cerez: cerez, oynatilabilir: oynatilabilir)
            }
        }
        if liste.ogeler.count >= VaryantListesi.VARYANT_EN_COK {
            BilgiKutusu(metin: "Üç varyant hakkı kullanıldı; eski varyantlar da sayılır.")
        } else if !liste.kaynaklarVar {
            BilgiKutusu(metin: "Ham kaynak videolar silindiği için yeni varyant üretilemez.")
        } else {
            KenarBasligi(metin: "Adaylar")
            if liste.adaylar.isEmpty { B4Notu(metin: "Kanca adayı yok") }
            ForEach(liste.adaylar, id: \.sira) { aday in
                VaryantAdayKarti(aday: aday, ucret: liste.ucret, oturum: oturum, onayAcik: $onayAcik)
            }
        }
    }
}

private struct VaryantKarti: View {
    let varyant: Varyant
    let videoURL: @MainActor (String) -> URL
    let cerez: @MainActor () -> HTTPCookie?
    let oynatilabilir: Bool
    @Environment(\.gorselYukle) private var agaCik
    @State private var video = VideoYoneticisi()
    @State private var oynaticiAcik = false

    var body: some View {
        B4Karti {
            Text(verbatim: varyant.kanca).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                .fixedSize(horizontal: false, vertical: true)
            AkisDuzeni(aralik: Tema.Bosluk.s) {
                durumRozeti
                if let sure = varyant.sureSn { B4Notu(metin: "\(cekimSuresi(sure)) sn") }
                if let kontrol = varyant.kontrol {
                    Rozet(metin: kontrol.gecti.map { $0 ? "Kontrol geçti" : "Kontrol geçmedi" } ?? "Kontrol sonucu bilinmiyor")
                    B4Notu(metin: "\(kontrol.dusen) düşen, \(kontrol.uyari) uyarı")
                }
            }
            if let hata = varyant.hata { HataKutusu(ileti: hata) }
            if varyant.durum == "eski" {
                Text("Ana video değişti; bu varyant artık geçerli değil ve oynatılamaz.")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    .fixedSize(horizontal: false, vertical: true)
            } else if varyant.durum == "bitti" {
                Button(oynaticiAcik ? "Kapat" : "Oynat") {
                    oynaticiAcik.toggle()
                    if oynaticiAcik, agaCik, oynatilabilir {
                        video.ac(url: videoURL(varyant.kimlik), cerez: cerez())
                        video.oynatici?.play()
                    } else if !oynaticiAcik {
                        video.kapat()
                    }
                }
                .dugme(.ikincil, .kucuk)
                .disabled(!oynatilabilir && agaCik)
                if oynaticiAcik { oynatici }
            }
        }
        .onDisappear { oynaticiyiKapat() }
        .onChange(of: oynatilabilir) { _, acik in if !acik { oynaticiyiKapat() } }
        .onChange(of: varyant.durum) { _, durum in if durum != "bitti" { oynaticiyiKapat() } }
    }

    private var durumRozeti: Rozet {
        switch varyant.durum {
        case "sirada": Rozet(metin: "Sırada")
        case "calisiyor": Rozet(metin: "Üretiliyor")
        case "bitti": Rozet(metin: "Hazır", tur: .parlak)
        case "eski": Rozet(metin: "Eski", tur: .bilinmiyor)
        case "hata": Rozet(metin: "Hata", tur: .hata)
        default: Rozet(metin: varyant.durum)
        }
    }

    private var oynatici: some View {
        let en = Tema.Boy.studyoKancaEn
        return ZStack {
            Rectangle().fill(Tema.yerTutucu)
            if let hata = video.hata {
                HataKutusu(ileti: hata)
            } else if agaCik {
                OynaticiGorunumu(oynatici: video.oynatici)
                    .accessibilityLabel(Text(verbatim: "Kanca varyantı"))
            } else {
                Image(systemName: "play.fill").font(Tema.Yazi.goruntu).foregroundStyle(Tema.solukGumus)
                    .accessibilityHidden(true)
            }
        }
        .frame(width: en, height: en / Tema.Boy.afisOrani)
        .clipShape(RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
    }

    private func oynaticiyiKapat() {
        oynaticiAcik = false
        video.kapat()
    }
}

func varyantUcretOnayMetni(kanca: String, aday: VaryantAdayi, ucret: VaryantUcreti) -> String {
    let saglayici = ucret.saglayici ?? "bilinmiyor"
    let karakter = varyantKarakterSayisi(kanca: kanca, aday: aday, ucret: ucret)
    let karakterMetni = karakter.map { "Seslendirilecek metin: \($0) karakter." } ?? "Seslendirilecek karakter sayısı bilinmiyor."
    return "Sağlayıcı: \(saglayici). \(karakterMetni) Tutar burada hesaplanmaz; sağlayıcının fiyatına göre faturalanır. "
        + "Her yeni varyant yeniden seslendirilir ve ayrıca ücretlendirilir; aynı kanca metni de yeniden ücretlidir."
}

private struct VaryantAdayKarti: View {
    let aday: VaryantAdayi
    let ucret: VaryantUcreti
    let oturum: VaryantOturumu
    @Binding var onayAcik: Int?
    @State private var kanca: String

    init(aday: VaryantAdayi, ucret: VaryantUcreti, oturum: VaryantOturumu, onayAcik: Binding<Int?>) {
        self.aday = aday
        self.ucret = ucret
        self.oturum = oturum
        _onayAcik = onayAcik
        _kanca = State(initialValue: aday.kanca)
    }

    private var onaylaniyor: Bool { onayAcik == aday.sira }
    private var kancaGecerli: Bool { kancaTekCumleMi(kanca) }
    private var uretilebilir: Bool {
        aday.gecerli && !oturum.uretim.bekliyor && kancaGecerli
    }

    var body: some View {
        B4Karti {
            TextField("", text: $kanca, axis: .vertical)
                .accessibilityLabel(Text(verbatim: "Kanca"))
                .lineLimit(2...4).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                .disabled(onaylaniyor || oturum.uretim.bekliyor)
                .onChange(of: kanca) { _, yeni in
                    guard yeni.rangeOfCharacter(from: .newlines) != nil else { return }
                    kanca = yeni.components(separatedBy: .newlines).joined(separator: " ")
                }
            if !aday.gecerli {
                Text(verbatim: aday.neden ?? "Kanca geçerli değil")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin)
            }
            if onaylaniyor {
                ucretOnayi
            } else {
                Button("Varyant üret") { onayAcik = aday.sira }
                    .dugme(.ikincil, .kucuk)
                    .disabled(!uretilebilir)
            }
            if !kancaGecerli {
                Text("Kanca tek cümle olmalı.")
                    .font(Tema.Yazi.kucuk).foregroundStyle(Tema.hataMetin)
            }
        }
    }

    private var ucretOnayi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text("Bu işlem ücretli seslendirme yapar.")
                .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
            B4Notu(metin: varyantUcretOnayMetni(kanca: kanca, aday: aday, ucret: ucret))
            HStack(spacing: Tema.Bosluk.s) {
                Button("Ücretli üret") {
                    oturum.uret(kanca: kanca)
                    onayAcik = nil
                }
                .dugme(.tehlike, .kucuk)
                .disabled(!uretilebilir)
                Button("Vazgeç") { onayAcik = nil }.dugme(.sessiz, .kucuk)
            }
        }
    }
}

struct MuzikDegisimPaneli: View {
    let oturum: MuzikDegisimOturumu
    let muzikler: YetenekliOkuma<MuzikKitapligi>
    let varyantlar: YetenekliOkuma<VaryantListesi>?
    let yanit: IsYaniti
    let baskaDegisimSuruyor: Bool
    @Environment(\.bittiOnizlemeBaslangici) private var onizleme
    @State private var seciliMuzik: String?
    @State private var db: Double?
    @State private var ofset: Double?
    @State private var onay = false

    private var secenekler: [MuzikParcasi] { muzikler.deger?.ogeler.filter(\.isteSecilebilir) ?? [] }
    private var seciliParca: MuzikParcasi? { secenekler.first { $0.kimlik == seciliMuzik } }
    private var durum: DegisimDurumu? { oturum.okuma.deger }
    private var guncelMuzik: IsMuzigi? {
        if durum?.durum == "bitti", let muzik = durum?.muzik { return muzik }
        return yanit.muzik
    }
    private var degisimSuruyor: Bool {
        baskaDegisimSuruyor || oturum.muzikKaydi.bekliyor || durum?.suruyor == true
    }
    private var degisti: Bool {
        (seciliMuzik == nil || seciliParca != nil)
            && (seciliMuzik != guncelMuzik?.kimlik || db != nil || ofset != nil)
    }

    var body: some View {
        B4Karti {
            KenarBasligi(metin: "Müziği değiştir")
            muzikSecimi
            Text("Yalnız ses yeniden karılır; görüntü aynı kalır. Kontrol geçerse paketteki video ve paylaşım kopyası güncellenir; geçmezse eski video olduğu gibi kalır.")
                .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).fixedSize(horizontal: false, vertical: true)
            if onay {
                muzikOnayi
            } else {
                Button("Değiştir") { onay = true }
                    .dugme(.ikincil, .orta)
                    .disabled(!degisti || durum == nil || degisimSuruyor)
            }
            if let hata = oturum.hata { HataKutusu(ileti: hata) }
            B4DegisimSeridi(okuma: oturum.okuma, suruyor: { _ in "Müzik değiştiriliyor" },
                           bitti: { durum in "Müzik değişti" + (durum.muzik?.ad.map { ": \($0)" } ?? "") },
                           hata: "Müzik değiştirilemedi; eski video duruyor")
        }
        .onAppear {
            seciliMuzik = guncelMuzik?.kimlik
            if case .muzik(let kimlik)? = onizleme {
                seciliMuzik = kimlik
                onay = true
            }
            muzikler.yenile()
            varyantlar?.yenile()
            oturum.okuma.yenile()
            oturum.izle()
        }
        .onDisappear {
            muzikler.durdur()
            oturum.durdur()
        }
        .onChange(of: guncelMuzik) { _, _ in secimiSifirla() }
        .onChange(of: durum) { onceki, yeni in
            if onceki?.suruyor == true, yeni?.durum == "bitti" { secimiSifirla() }
        }
    }

    private var muzikSecimi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            if case .hata(let hata) = muzikler.durum { HataKutusu(ileti: hata) }
            Picker("Müzik", selection: $seciliMuzik) {
                Text("Geçici müzik").tag(nil as String?)
                ForEach(secenekler, id: \.kimlik) { parca in
                    Text(verbatim: "\(parca.ad), \(parca.sanatci)").tag(Optional(parca.kimlik))
                }
                if let seciliMuzik, seciliParca == nil {
                    let ad = seciliMuzik == guncelMuzik?.kimlik ? guncelMuzik?.ad : nil
                    Text(verbatim: ad ?? "bilinmiyor").tag(Optional(seciliMuzik)).disabled(true)
                }
            }
            .onChange(of: seciliMuzik) { _, _ in
                db = nil
                ofset = nil
            }
            DisclosureGroup("Seviye ve başlangıç") { muzikAyarlari }
                .disclosureGroupStyle(TemaAcilirStili())
        }
        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
        .disabled(degisimSuruyor || onay)
    }

    private var muzikAyarlari: some View {
        let seviye = Binding(get: { db ?? (MUZIK_DB_ARALIGI.lowerBound + MUZIK_DB_ARALIGI.upperBound) / 2 },
                             set: { db = $0 })
        let alt = MUZIK_OFSET_ARALIGI.lowerBound
        let ust = max(alt, min(seciliParca?.sureSn ?? MUZIK_OFSET_ARALIGI.upperBound, MUZIK_OFSET_ARALIGI.upperBound))
        let baslangic = Binding(get: { min(ofset ?? alt, ust) }, set: { ofset = $0 })
        return VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.s) {
                Slider(value: seviye, in: MUZIK_DB_ARALIGI, step: 1) { Text("Seviye") }
                B4Notu(metin: db.map { "\(Int($0)) dB" } ?? "varsayılan").fixedSize()
            }
            HStack(spacing: Tema.Bosluk.s) {
                if alt < ust {
                    Slider(value: baslangic, in: alt ... ust, step: 1) { Text("Başlangıç") }
                } else {
                    Text("Başlangıç")
                }
                B4Notu(metin: ofset.map { "\(Int($0)) sn" } ?? "varsayılan").fixedSize()
            }
        }
    }

    private var muzikOnayi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            Text("Paketteki video güncellenecek. Devam edilsin mi?")
                .font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.acik)
            if let uyari = varyantEskimeUyarisi(
                eskiyecekVaryantSayisi(sunucu: durum?.eskiyecekVaryant, liste: varyantlar?.deger)
            ) {
                BilgiKutusu(metin: uyari)
                    .fixedSize(horizontal: false, vertical: true)
            }
            AkisDuzeni(aralik: Tema.Bosluk.s) {
                Button("Evet, müziği değiştir") {
                    oturum.degistir(muzik: seciliMuzik, db: db, ofset: ofset)
                    onay = false
                }
                .dugme(.ikincil, .kucuk)
                .disabled(!degisti || durum == nil || degisimSuruyor)
                Button("Vazgeç") { onay = false }.dugme(.sessiz, .kucuk)
            }
        }
    }

    private func secimiSifirla() {
        seciliMuzik = guncelMuzik?.kimlik
        db = nil
        ofset = nil
        onay = false
    }
}

struct CekimYenidenDurumSeridi: View {
    let oturum: CekimYenidenOturumu

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            if let hata = oturum.hata { HataKutusu(ileti: hata) }
            B4DegisimSeridi(okuma: oturum.okuma, suruyor: { durum in
                durum.sira.map { "Çekim \($0 + 1) yeniden üretiliyor" } ?? "Çekim yeniden üretiliyor"
            }, bitti: { _ in "Çekim yeniden üretildi" }, hata: "Çekim yeniden üretilemedi; eski video duruyor")
        }
        .onAppear {
            oturum.okuma.yenile()
            oturum.izle()
        }
        .onDisappear { oturum.durdur() }
    }
}

struct CekimYenidenFormu: View {
    let oturum: CekimYenidenOturumu
    let varyantlar: YetenekliOkuma<VaryantListesi>?
    let sira: Int
    let degisimSuruyor: Bool
    let kapat: () -> Void
    @State private var not = ""

    var body: some View {
        let sinirliNot = Binding(get: { not }, set: { not = String($0.prefix(500)) })
        B4Karti {
            TextField("", text: sinirliNot, axis: .vertical)
                .lineLimit(1...3)
                .alan(yerTutucu: "örn. Daha yakın kadraj", bos: not.isEmpty)
                .accessibilityLabel(Text(verbatim: "Kurgu notu"))
                .disabled(degisimSuruyor)
            B4Notu(metin: "Kurgu ajanı yalnız bu çekimi yeniden yazar (abonelikten; ücretli ses yok). Kontrol geçmezse eski video kalır.")
            if let uyari = varyantEskimeUyarisi(
                eskiyecekVaryantSayisi(sunucu: oturum.okuma.deger?.eskiyecekVaryant, liste: varyantlar?.deger)
            ) {
                BilgiKutusu(metin: uyari)
                    .fixedSize(horizontal: false, vertical: true)
            }
            HStack(spacing: Tema.Bosluk.s) {
                Button("Yeniden üret") {
                    oturum.uret(sira: sira, not: not)
                    kapat()
                }
                .dugme(.ikincil, .kucuk)
                .disabled(degisimSuruyor)
                Button("Vazgeç", action: kapat).dugme(.sessiz, .kucuk)
            }
        }
        .onAppear {
            varyantlar?.yenile()
            oturum.okuma.yenile()
        }
    }
}

private struct B4DegisimSeridi: View {
    let okuma: YetenekliOkuma<DegisimDurumu>
    let suruyor: (DegisimDurumu) -> String
    let bitti: (DegisimDurumu) -> String
    let hata: String

    var body: some View {
        switch okuma.durum {
        case .gizli, .yukleniyor: EmptyView()
        case .hata(let ileti): HataKutusu(ileti: ileti)
        case .hazir(let durum):
            if durum.suruyor {
                let metin = suruyor(durum)
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
                    IlerlemeCizgisi(deger: nil, etiket: metin)
                }
            } else if durum.durum == "bitti" {
                Rozet(metin: bitti(durum), tur: .parlak)
            } else if durum.durum == "hata" {
                HataKutusu(ileti: durum.hata ?? hata)
            }
        }
    }
}

private struct B4Karti<Icerik: View>: View {
    @ViewBuilder let icerik: Icerik

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) { icerik }
            .padding(Tema.Bosluk.m)
            .frame(maxWidth: .infinity, alignment: .leading)
            .yukseltiKabi()
    }
}

private struct B4Notu: View {
    let metin: String

    var body: some View {
        Text(verbatim: metin).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            .fixedSize(horizontal: false, vertical: true)
    }
}

private struct B4FinderDugmesi: View {
    let dosya: URL
    let tur: DugmeStili.Aile

    var body: some View {
        Button("Finder'da göster") {
            if b4DosyaVar(dosya) { NSWorkspace.shared.activateFileViewerSelecting([dosya]) }
        }
        .dugme(tur, .kucuk)
    }
}

private func b4DosyaVar(_ dosya: URL) -> Bool {
    var dizin: ObjCBool = false
    return FileManager.default.fileExists(atPath: dosya.path, isDirectory: &dizin) && !dizin.boolValue
}
