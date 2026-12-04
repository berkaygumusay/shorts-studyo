import AppKit
import SwiftUI
import StudyoCekirdek

struct PAPaketEkrani: View {
    let bolum: PABolumu
    let oturum: PABolumOturumu
    let model: StudyoModeli?
    let depo: URL?
    let okuyucu: KanalMedyaOkuyucu?
    let onizleme: Bool

    @Environment(\.gorselYukle) private var gorselYukle
    @State private var finderHatasi: String?

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Instagram paketi")
            Text(verbatim: PAKunyesi.numara(bolum.kunye.yayinNo))
                .font(Tema.Yazi.govdeKalin.monospacedDigit()).foregroundStyle(Tema.acik)
            if let uyari = bolum.paketYayinNoUyarisi { HataKutusu(ileti: uyari) }
            if bolum.paketHazir || bolum.eski {
                teslim
                if let depo, let klasor = bolum.paketKlasoru(depo: depo), !onizleme {
                    Button {
                        guard model?.seciliKanal?.kimlik == bolum.kanal else {
                            finderHatasi = "Paket klasörünün yolu doğrulanamadı."
                            return
                        }
                        finderHatasi = finderdaGostermeHatasi(klasor.path)
                        if finderHatasi == nil { NSWorkspace.shared.activateFileViewerSelecting([klasor]) }
                    } label: { Text(verbatim: "Finder'da göster") }
                    .dugme(.ikincil, .orta)
                    if let finderHatasi { HataKutusu(ileti: finderHatasi) }
                }
            } else if bolum.paket?.eski != true {
                BilgiKutusu(metin: "Instagram paketi henüz hazır değil.")
            }
            if let paket = bolum.gorunenPaket {
                metinKarti(ad: "Instagram açıklaması", metin: paket.caption, kaydirilabilir: true)
                metinKarti(ad: "Alternatif metin", metin: paket.altText)
            }
            if !bolum.eski, bolum.medyaVar("onizleme"), bolum.yerelMi("onizleme") {
                AnimasyonPaketMedyaKarti(ad: "Şarkılı önizleme · yalnız bu bilgisayarda") {
                    video("onizleme")
                }.frame(maxWidth: 250, alignment: .leading)
            }
            if !bolum.eski { BilgiKutusu(metin: "Instagram paylaşımını sen yaparsın.") }
        }
    }

    private func metinKarti(ad: String, metin: String, kaydirilabilir: Bool = false) -> some View {
        let metinGorunumu = Text(verbatim: metin)
            .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
        let icerik = Group {
            if bolum.paketMetniKopyalanabilir { metinGorunumu.textSelection(.enabled) }
            else { metinGorunumu.textSelection(.disabled) }
        }
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
        return AnimasyonPanel {
            HStack {
                SayfaBolumu(metin: ad)
                Spacer(minLength: Tema.Bosluk.s)
                BittiKopyalamaDugmesi(metin: metin, baslik: "Kopyala", tur: .ikincil, geribildirimHareketli: true)
                    .accessibilityHint(Text(verbatim: ad))
                    .disabled(!bolum.paketMetniKopyalanabilir)
            }
            if kaydirilabilir {
                KaydirmaAlani { icerik }.frame(maxHeight: Tema.Boy.paketAciklamaYuksekligi)
            } else { icerik }
        }
    }

    private var teslim: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 180, maximum: 250), spacing: Tema.Bosluk.m, alignment: .top)],
                  alignment: .leading, spacing: Tema.Bosluk.m) {
            if bolum.teslimMedyasiVar("final") {
                AnimasyonPaketMedyaKarti(ad: "final.mp4") {
                    video("final")
                    Text(verbatim: "Yalnız Türkçe anlatım sesi")
                        .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                }
            }
            if bolum.teslimMedyasiVar("kapak") {
                AnimasyonPaketMedyaKarti(ad: "Kapak") { gorsel("kapak") }
            }
            if bolum.teslimMedyasiVar("contact") {
                AnimasyonPaketMedyaKarti(ad: "Kare sayfası") { gorsel("contact") }
            }
        }.frame(maxWidth: 744, alignment: .leading)
    }

    @ViewBuilder private func video(_ anahtar: String) -> some View {
        if onizleme { PAOrnekKare(cizim: .plak, sarki: bolum.sarki) }
        else if gorselYukle, let url = oturum.videoURL(anahtar), let okuyucu {
            AnimasyonPaketVideosu(url: url, okuyucu: okuyucu, yerel: anahtar == "onizleme")
        }
    }

    @ViewBuilder private func gorsel(_ anahtar: String) -> some View {
        if onizleme { PAOrnekKare(cizim: .plak, sarki: bolum.sarki, kapak: anahtar == "kapak") }
        else { AnimasyonMedyaGorseli(anahtar: anahtar, onizleme: false, tumGorsel: anahtar == "contact", medya: oturum.medya) }
    }
}
