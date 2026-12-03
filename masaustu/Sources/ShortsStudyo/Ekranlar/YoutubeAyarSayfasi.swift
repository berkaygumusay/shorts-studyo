import SwiftUI
import AppKit
import UniformTypeIdentifiers
import StudyoCekirdek

struct YoutubeAyarSayfasi: View {
    let oturum: YoutubeAyarOturumu
    @Environment(\.accessibilityReduceMotion) private var azalt
    @State private var dosyaSeciliyor = false
    @State private var dosyaHatasi: String?
    @State private var kaldirilacak: String?
    @State private var kaldirmaOnayi = ""
    @State private var kurulumAcik: Bool
    @State private var baglantiOdagiBekliyor = false
    @FocusState private var odak: Odak?

    private enum Odak: Hashable { case istemci, bagla, vazgec, kaldir(String), kaldirmaOnayi(String) }
    private let izinBeklemeMetni = "Tarayıcıda izin bekleniyor…"

    init(oturum: YoutubeAyarOturumu, kurulumAcik: Bool = false) {
        self.oturum = oturum
        _kurulumAcik = State(initialValue: kurulumAcik)
    }

    var body: some View {
        KaydirmaAlani {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                switch oturum.okuma.durum {
                case .hazir(let durum):
                    istemciKarti(durum)
                    kanalKarti(durum)
                    kotaSatiri(durum.kota)
                case .yukleniyor: YukleniyorDurumu()
                case .hata(let hata):
                    HataKutusu(ileti: hata)
                    Button("Yeniden dene") { oturum.okuma.baslat() }.dugme(.ikincil, .kucuk)
                case .gizli: EmptyView()
                }
                if let hata = dosyaHatasi ?? oturum.hata { HataKutusu(ileti: hata) }
                if oturum.kilitli { BilgiKutusu(metin: "Sunucu kilitli.") }
                kurulum
            }
            .padding(Tema.Bosluk.xl)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(idealHeight: Tema.Boy.ayarlarAyrintiliOnizlemeBoy,
               maxHeight: Tema.Boy.ayarlarBakimEnCokBoy)
        .fileImporter(isPresented: $dosyaSeciliyor, allowedContentTypes: [.json]) { sonuc in
            dosyaHatasi = nil
            switch sonuc {
            case .success(let url): oturum.istemciDosyasiniGonder(url)
            case .failure: dosyaHatasi = "İstemci dosyası açılamadı."
            }
        }
        .onAppear { oturum.baslat() }
        .onDisappear { oturum.durdur() }
        .onChange(of: oturum.izinBekleniyor) { _, bekleniyor in
            if bekleniyor {
                baglantiOdagiBekliyor = false
                odak = .vazgec
                AccessibilityNotification.Announcement(izinBeklemeMetni).post()
            } else {
                baglantiOdaginiIste()
            }
        }
        .onChange(of: oturum.yazabilir) { baglantiOdaginiGeriVer() }
    }

    private func istemciKarti(_ durum: YoutubeDurumu) -> some View {
        AyarlarKarti(baslik: durum.istemciVar ? "Google Cloud istemcisi" : "1. Google Cloud istemci dosyası") {
            HStack(spacing: Tema.Bosluk.m) {
                if durum.istemciVar {
                    Label("İstemci dosyası girildi", systemImage: "checkmark")
                        .foregroundStyle(Tema.acik)
                    Spacer(minLength: Tema.Bosluk.s)
                }
                Button(durum.istemciVar ? "Değiştir…" : "İstemci dosyası seç…") {
                    dosyaHatasi = nil
                    dosyaSeciliyor = true
                }
                .dugme(.ikincil, .kucuk)
                .focused($odak, equals: .istemci)
                .disabled(!oturum.yazabilir)
            }
        }
    }

    private func kanalKarti(_ durum: YoutubeDurumu) -> some View {
        AyarlarKarti(baslik: "Kanallar") {
            ForEach(durum.kanallar) { kanal in
                kanalSatiri(kanal)
            }
            if oturum.izinBekleniyor {
                HStack(spacing: Tema.Bosluk.m) {
                    if !azalt { ProgressView().controlSize(.small).accessibilityHidden(true) }
                    Text(verbatim: izinBeklemeMetni).foregroundStyle(Tema.acik)
                    Spacer(minLength: Tema.Bosluk.s)
                    Button("Vazgeç") { oturum.vazgec() }.dugme(.ikincil, .kucuk)
                        .focused($odak, equals: .vazgec)
                }
            } else {
                Button("Kanalı bağla") {
                    dosyaHatasi = nil
                    oturum.bagla { NSWorkspace.shared.open($0) }
                }
                .dugme(.birincil, .kucuk)
                .focused($odak, equals: .bagla)
                .disabled(!durum.istemciVar || !oturum.yazabilir)
            }
        }
        .hareket(deger: oturum.izinBekleniyor, azaltincaDurgun: true)
    }

    private func kanalSatiri(_ kanal: YoutubeKanali) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.m) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    Text(verbatim: kanal.baslik).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                    Text(verbatim: kanal.etiket).foregroundStyle(Tema.acik)
                }
                Spacer(minLength: Tema.Bosluk.s)
                if kaldirilacak != kanal.id {
                    Button("Kaldır…") {
                        dosyaHatasi = nil
                        kaldirilacak = kanal.id
                        kaldirmaOnayi = ""
                    }
                    .dugme(.tehlike, .kucuk)
                    .focused($odak, equals: .kaldir(kanal.id))
                    .disabled(!oturum.yazabilir)
                }
            }
            if kaldirilacak == kanal.id {
                let soru = "Kaldırmak için kanalın etiketini yaz (\(kanal.etiket))"
                Text(verbatim: soru).foregroundStyle(Tema.acik)
                HStack(spacing: Tema.Bosluk.s) {
                    TextField("", text: $kaldirmaOnayi)
                        .focused($odak, equals: .kaldirmaOnayi(kanal.id))
                        .alan(yerTutucu: kanal.etiket, bos: kaldirmaOnayi.isEmpty)
                        .autocorrectionDisabled()
                        .accessibilityLabel(Text(verbatim: soru))
                        .disabled(!oturum.yazabilir)
                        .onAppear { odak = .kaldirmaOnayi(kanal.id) }
                    Button("Vazgeç", action: kaldirmayiKapat).dugme(.ikincil, .kucuk)
                        .disabled(oturum.gonderiyor)
                    Button("Kaldır") {
                        oturum.kanalKaldir(kanal, yazilan: kaldirmaOnayi, tamamlandi: kaldirmayiKapat)
                    }
                    .dugme(.tehlike, .kucuk)
                    .disabled(!oturum.yazabilir || kanal.etiket.isEmpty ||
                              !yuklemeOnayiTutar(yazilan: kaldirmaOnayi, ad: kanal.etiket))
                }
                .onExitCommand(perform: kaldirmayiKapat)
            }
        }
        .hareket(deger: kaldirilacak == kanal.id, azaltincaDurgun: true)
    }

    private func kaldirmayiKapat() {
        guard !oturum.gonderiyor, let kimlik = kaldirilacak else { return }
        kaldirilacak = nil
        kaldirmaOnayi = ""
        if oturum.okuma.deger?.kanallar.contains(where: { $0.id == kimlik }) == true {
            odak = .kaldir(kimlik)
        } else {
            baglantiOdaginiIste()
        }
    }

    private func baglantiOdaginiIste() {
        baglantiOdagiBekliyor = true
        baglantiOdaginiGeriVer()
    }

    private func baglantiOdaginiGeriVer() {
        guard baglantiOdagiBekliyor, oturum.yazabilir, let durum = oturum.okuma.deger else { return }
        baglantiOdagiBekliyor = false
        if durum.istemciVar {
            odak = .bagla
        } else {
            odak = .istemci
        }
    }

    private func kotaSatiri(_ kota: YoutubeKotasi) -> some View {
        let bicim: IntegerFormatStyle<Int> = .number.locale(Locale(identifier: "tr_TR"))
        let gunluk = kota.gunluk.formatted(bicim)
        let yukleme = kota.yuklemeMaliyeti.formatted(bicim)
        let bugun = kota.bugunHarcananTahmini.formatted(bicim)
        return Text(verbatim: "Günlük kota (tahmini): \(gunluk) birim · Yükleme başına ~\(yukleme) · Bugün harcanan ~\(bugun)")
            .foregroundStyle(Tema.acik)
            .fixedSize(horizontal: false, vertical: true)
            .help("Google'ın yayımladığı varsayılanlar; doğrulanmadı. Gerçek değerler Google Cloud Console > Kotalar'da.")
    }

    private var kurulum: some View {
        DisclosureGroup("Bir kerelik kurulum", isExpanded: $kurulumAcik) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                Text("1. Google Cloud Console’da bir proje oluştur.")
                Text("2. Kitaplık’tan YouTube Data API v3’ü etkinleştir.")
                Text("3. OAuth izin ekranında Harici’yi seç, uygulama bilgilerini doldur, youtube.upload ve youtube.readonly kapsamlarını ve bir test kullanıcısı ekle.")
                Text("4. Kimlik bilgileri bölümünde Masaüstü uygulaması türünde OAuth istemcisi oluştur ve JSON dosyasını indir.")
                Text("5. Burada istemci dosyasını seç, Kanalı bağla’ya tıkla ve tarayıcıda kanalı seçip izin ver.")
                Text("6. İndirilen JSON’u sil ya da güvenli bir yere kaldır. İstemci bilgileri Anahtar Zinciri’nde saklanır.")
                Text("Test durumunda yenileme jetonu 7 günde sona erer. Kalıcı bağlantı için uygulamayı Üretim durumuna al.")
                    .font(Tema.Yazi.ikincilKalin)
            }
            .foregroundStyle(Tema.acik)
            .fixedSize(horizontal: false, vertical: true)
            .padding(.top, Tema.Bosluk.s)
        }
        .font(Tema.Yazi.ikincil)
        .foregroundStyle(Tema.parlak)
    }
}
