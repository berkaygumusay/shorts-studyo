import SwiftUI
import StudyoCekirdek

struct YayinYoutubeBolumu: View {
    let model: StudyoModeli
    let oturum: YuklemeOturumu
    let youtube: YetenekliOkuma<YoutubeDurumu>
    let baslik: String
    let isEngeli: String?
    let kardesGrubu: String?
    var oturumuYonet = true
    var bolumOnayi = false

    @Environment(\.openSettings) private var ayarlariAc
    @State private var onay: YuklemeOnayBilgisi?
    @State private var yuklenenKardes: String?
    @FocusState private var odak: Odak?

    private enum Odak: Hashable { case durum, eylem }

    private struct KardesOkumaKimligi: Equatable {
        let grup: String?
        let imza: [String]
        let onay: UUID?
    }

    private var engel: String? { isEngeli ?? oturum.engel }
    private var yuklemeBasligi: String { bolumOnayi ? "YouTube'a Gizli yükle" : "YouTube'da yayınla (Gizli)" }

    private var durumMetni: String? {
        if oturum.gonderiyor { return "Yükleme başlatılıyor…" }
        switch oturum.durum?.durum {
        case "sirada": return "Sırada"
        case "yukleniyor": return "Yükleniyor"
        case "isleniyor": return "YouTube işliyor"
        case "bitti": return "Gizli yüklendi"
        case "hata":
            let hata = oturum.durum?.hata
            return hata?.kod == "kayit_yazilamadi" ? "Yükleme kaydı hazırlanamadı." :
                (hata?.metin ?? "YouTube yüklemesi tamamlanamadı.")
        default: return nil
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            if let metin = durumMetni {
                VStack(alignment: .leading, spacing: 0) {
                    if oturum.gonderiyor {
                        durumSatiri(metin, simge: "arrow.up.circle")
                    } else {
                        switch oturum.durum?.durum {
                        case "yukleniyor": ilerleme(oturum.durum?.yuzde)
                        case "bitti": durumSatiri(metin, simge: "checkmark.circle")
                        case "hata": HataKutusu(ileti: metin)
                        default: durumSatiri(metin, simge: "clock")
                        }
                    }
                }
                .focusable()
                .focused($odak, equals: .durum)
            }
            if !oturum.gonderiyor {
                if let durum = oturum.durum, durum.durum == "bitti" {
                    tamamlandi(durum)
                    normalEylem
                } else if oturum.durum?.durum == "hata" {
                    hataEylemi(oturum.durum?.hata)
                } else if durumMetni == nil {
                    normalEylem
                }
            }
            if let hata = oturum.okumaHatasi {
                HataKutusu(ileti: hata)
                if oturum.durum?.suruyor != true {
                    Button("Durumu yeniden oku") { oturum.yenile() }.dugme(.ikincil, .kucuk)
                }
            }
        }
        .hareket(deger: oturum.durum?.durum, azaltincaDurgun: true)
        .onChange(of: oturum.durum?.durum) { _, yeni in
            // HataKutusu hata metnini kendi değişiminde duyurur.
            if yeni != "hata", let metin = durumMetni {
                AccessibilityNotification.Announcement(metin).post()
            }
        }
        .onAppear {
            youtube.baslat(oncekiVeriyiKoru: false)
            if oturumuYonet { oturum.baslat() }
        }
        .onChange(of: model.youtubeAyarlariSurumu) {
            onay = nil
            youtube.baslat(oncekiVeriyiKoru: false)
            oturum.youtubeAyarlariDegisti()
        }
        .onDisappear {
            youtube.durdur()
            if oturumuYonet { oturum.durdur() }
            onay = nil
        }
        .task(id: KardesOkumaKimligi(grup: kardesGrubu, imza: kardesGrubu.map { model.konuDurumImzasi(grup: $0) } ?? [],
                                    onay: onay?.id)) {
            guard let kardesGrubu, model.yetenek("ayni_konu_coklu") else { yuklenenKardes = nil; return }
            let ad = await model.yuklenenKardesAdi(grup: kardesGrubu, haric: oturum.ad)
            if !Task.isCancelled { yuklenenKardes = ad }
        }
        .sheet(item: $onay, onDismiss: { odak = durumMetni == nil ? .eylem : .durum }) { bilgi in
            YuklemeOnaySayfasi(bilgi: bilgi, oturum: oturum, yuklenenKardes: $yuklenenKardes) { onay = nil }
        }
    }

    @ViewBuilder private var normalEylem: some View {
        switch youtube.durum {
        case .hazir(let bilgi) where bilgi.kanallar.isEmpty:
            ayarlarDugmesi("Önce Ayarlar > YouTube'da kanal bağla")
        case .hazir:
            yuklemeDugmesi(oturum.yenidenGerekli ? "Yeniden yükle (Gizli)…" : yuklemeBasligi)
        case .hata(let ileti):
            HataKutusu(ileti: ileti)
            Button("Kanalları yeniden oku") { youtube.baslat() }.dugme(.ikincil, .kucuk)
                .focused($odak, equals: .eylem)
        case .yukleniyor:
            Button(yuklemeBasligi) {}
                .dugme(.birincil, .orta)
                .disabled(true)
                .help("YouTube kanalları okunuyor.")
        case .gizli: EmptyView()
        }
    }

    private func yuklemeDugmesi(_ metin: String) -> some View {
        Button(metin, action: onayiAc)
            .dugme(.birincil, .orta)
            .onKeyPress(.return) { .handled }
            .disabled(engel != nil || youtube.deger?.kanallar.isEmpty != false)
            .focused($odak, equals: .eylem)
            .help(Text(verbatim: engel ?? "YouTube'a Gizli yükleme onayını aç."))
    }

    private func onayiAc() {
        guard engel == nil, let bilgi = youtube.deger, !bilgi.kanallar.isEmpty else { return }
        onay = .init(ad: oturum.ad, baslik: baslik, kanallar: bilgi.kanallar, kotaMaliyeti: bilgi.kota.yuklemeMaliyeti,
                     yeniden: oturum.yenidenGerekli, oncekiURL: bolumOnayi ? nil : oturum.oncekiYukleme?.url,
                     bolumOnayi: bolumOnayi)
    }

    private func ayarlarDugmesi(_ baslik: String) -> some View {
        Button {
            model.youtubeAyarlariIstendi = true
            ayarlariAc()
        } label: {
            Text(verbatim: baslik).underline().foregroundStyle(Tema.acik)
        }
        .buttonStyle(.plain)
        .focused($odak, equals: .eylem)
    }

    private func durumSatiri(_ baslik: String, simge: String) -> some View {
        Label { Text(verbatim: baslik) } icon: { Image(systemName: simge).accessibilityHidden(true) }
            .font(Tema.Yazi.govdeKalin)
            .foregroundStyle(Tema.acik)
    }

    private func ilerleme(_ yuzde: Double?) -> some View {
        let deger = IlerlemeCizgisi.temizle(yuzde.map { $0 / 100 })
        let yuzdeDegeri = deger.map { Int(($0 * 100).rounded()) }
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            let baslik = yuzdeDegeri.map { "Yükleniyor · %\($0)" } ?? "Yükleniyor"
            durumSatiri(baslik, simge: "arrow.up.circle")
            IlerlemeCizgisi(deger: deger, yavas: true)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "YouTube yükleme ilerlemesi"))
        .accessibilityValue(Text(verbatim: yuzdeDegeri.map { "yüzde \($0)" } ?? "sürüyor"))
    }

    @ViewBuilder private func tamamlandi(_ durum: YuklemeDurumu) -> some View {
        if let uyari = durum.hata { BilgiKutusu(metin: uyari.metin) }
        if !bolumOnayi, let yukleme = oturum.oncekiYukleme {
            AkisDuzeni(aralik: Tema.Bosluk.s) {
                if let adres = yukleme.videoID.flatMap(studioAdresi(videoId:)) {
                    Link("YouTube Studio'da aç", destination: adres)
                        .foregroundStyle(Tema.acik)
                }
                if let adres = yukleme.url.flatMap(guvenliBaglanti) {
                    BittiKopyalamaDugmesi(metin: adres.absoluteString, baslik: "Bağlantıyı kopyala", tur: .ikincil)
                }
            }
        }
    }

    @ViewBuilder private func hataEylemi(_ hata: YoutubeHatasi?) -> some View {
        switch hata?.kod {
        case "ag_hatasi", "youtube_reddetti":
            if youtube.deger?.kanallar.isEmpty == false { yuklemeDugmesi("Yeniden dene") }
            else { normalEylem }
        case "zaten_yuklendi": normalEylem
        case "yetki_gerekli": ayarlarDugmesi("Ayarlar > YouTube'da kanalı yeniden bağla")
        case "istemci_yok": ayarlarDugmesi("Ayarlar > YouTube")
        default: EmptyView()
        }
    }
}
