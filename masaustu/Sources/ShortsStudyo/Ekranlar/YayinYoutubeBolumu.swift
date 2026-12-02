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

    private struct KardesOkumaKimligi: Equatable {
        let grup: String?
        let imza: [String]
        let onay: UUID?
    }

    private var engel: String? { isEngeli ?? oturum.engel }
    private var yuklemeBasligi: String { bolumOnayi ? "YouTube'a Gizli yükle" : "YouTube'da yayınla (Gizli)" }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            if oturum.gonderiyor {
                durumSatiri("Yükleme başlatılıyor…", simge: "arrow.up.circle")
            } else if let durum = oturum.durum {
                switch durum.durum {
                case "sirada": durumSatiri("Sırada", simge: "clock")
                case "yukleniyor": ilerleme(durum.yuzde)
                case "isleniyor": durumSatiri("YouTube işliyor", simge: "clock")
                case "bitti":
                    tamamlandi(durum)
                    normalEylem
                case "hata":
                    hataSatiri(durum.hata)
                default: normalEylem
                }
            } else {
                normalEylem
            }
            if let hata = oturum.okumaHatasi {
                HataKutusu(ileti: hata)
                if oturum.durum?.suruyor != true {
                    Button("Durumu yeniden oku") { oturum.yenile() }.dugme(.ikincil, .kucuk)
                }
            }
        }
        .hareket(deger: oturum.durum?.durum)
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
        .sheet(item: $onay) { bilgi in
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
    }

    private func durumSatiri(_ baslik: String, simge: String) -> some View {
        Label { Text(verbatim: baslik) } icon: { Image(systemName: simge) }
            .font(Tema.Yazi.govdeKalin)
            .foregroundStyle(Tema.acik)
    }

    private func ilerleme(_ yuzde: Double?) -> some View {
        let deger = IlerlemeCizgisi.temizle(yuzde.map { $0 / 100 })
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            let baslik = deger.map { "Yükleniyor · %\(Int(($0 * 100).rounded()))" } ?? "Yükleniyor"
            durumSatiri(baslik, simge: "arrow.up.circle")
            IlerlemeCizgisi(deger: deger, etiket: "YouTube yükleme ilerlemesi")
        }
    }

    @ViewBuilder private func tamamlandi(_ durum: YuklemeDurumu) -> some View {
        durumSatiri("Gizli yüklendi", simge: "checkmark.circle")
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

    @ViewBuilder private func hataSatiri(_ hata: YoutubeHatasi?) -> some View {
        let mesaj = hata?.kod == "kayit_yazilamadi" ? "Yükleme kaydı hazırlanamadı." : hata?.metin
        HataKutusu(ileti: mesaj ?? "YouTube yüklemesi tamamlanamadı.")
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
