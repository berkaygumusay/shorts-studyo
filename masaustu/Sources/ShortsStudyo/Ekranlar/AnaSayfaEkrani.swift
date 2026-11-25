import SwiftUI
import StudyoCekirdek

/// Ana sayfa. Üst çubuk konumu "Ana sayfa" der; sayfada ayrı başlık yok, kahraman sorusu başlıktır. Yalnız gezinir: satırlar ve afişler
/// `git(rota)` çağırır, hiçbir kapıyı geçmez; tek başlatma kahramandaki arama ("Oyunu bul") içindir.
/// İçerik `anaSayfa(durum:paketler:)` saf türetiminden gelir.
struct AnaSayfaEkrani: View {
    let model: StudyoModeli
    let git: (Rota) -> Void
    @Environment(\.sayfaPayi) private var pay

    private static let bekleyenEnCok = 4

    var body: some View {
        let paketler = model.paketListesi
        let durum = anaSayfaDurumu(durum: model.durum, ulasilamiyor: model.ulasilamiyor, hata: model.hata,
                                   paketlerYuklendi: paketler.yuklendi, paketler: paketler.paketler)
        GeometryReader { g in
            let en = max(0, g.size.width - 2 * pay)
            KaydirmaAlani {
                VStack(alignment: .leading, spacing: 0) {
                    switch durum {
                    case .yukleniyor:
                        OyunKahramani(model: model).padding(.top, ustPay(g.size.height, bos: false))
                        Iskelet(en: en).padding(.top, Tema.Bosluk.xxl + Tema.Bosluk.l)
                    case .hata:
                        OyunKahramani(model: model).padding(.top, ustPay(g.size.height, bos: false))
                        hataBlogu.padding(.top, Tema.Bosluk.xxl + Tema.Bosluk.l)
                    case .bos:
                        OyunKahramani(model: model, ornekler: ["GTA 6", "Red Dead Redemption 2", "Zelda", "Elden Ring"]).padding(.top, ustPay(g.size.height, bos: true))
                        AnaSayfaAdimlari().padding(.top, Tema.Bosluk.xxl + Tema.Bosluk.xl)
                    case .dolu:
                        let s = anaSayfa(durum: model.durum, paketler: paketler.paketler)
                        OyunKahramani(model: model, sonOyunlar: s.sonOyunlar).padding(.top, ustPay(g.size.height, bos: false))
                        icerik(s, en: en).padding(.top, Tema.Bosluk.xxl + Tema.Bosluk.s)
                    }
                }
                .padding(.horizontal, pay)
                .padding(.bottom, Tema.Bosluk.xxl + Tema.Bosluk.s)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    /// Boş hâlde kahraman dikeyde üst üçte birde; dolu hâlde içerik görünsün diye daha yukarıda.
    private func ustPay(_ yukseklik: CGFloat, bos: Bool) -> CGFloat {
        bos ? max(Tema.Bosluk.xxl, yukseklik / 3 - 96) : Tema.Bosluk.xl + Tema.Bosluk.xs
    }

    private var hataBlogu: some View {
        HStack(alignment: .top, spacing: Tema.Bosluk.m) {
            Image(systemName: "exclamationmark.triangle.fill").font(Tema.Yazi.durumSimgesiKucuk).foregroundStyle(Tema.hata).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs + 2) {
                Text(verbatim: "Kayıtlar okunamadı").font(Tema.Yazi.baslik2).foregroundStyle(Tema.parlak).accessibilityAddTraits(.isHeader)
                Text(verbatim: "Sunucu birkaç saniyede bir yeniden denenir; ayrıntı üstteki uyarıda.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                    .fixedSize(horizontal: false, vertical: true)
                Button { model.yenile() } label: { Text(verbatim: "Şimdi dene") }.dugme(.ikincil, .orta).padding(.top, Tema.Bosluk.s)
            }
        }
        .accessibilityElement(children: .contain)
    }

    // MARK: Dolu içerik

    @ViewBuilder
    private func icerik(_ s: AnaSayfa, en: CGFloat) -> some View {
        let bekleyen = Array(s.bekleyenler.prefix(Self.bekleyenEnCok))
        let fazla = s.bekleyenler.count - bekleyen.count
        let iki = en >= Tema.Boy.anaIkiSutun && !bekleyen.isEmpty && !s.surenler.isEmpty
        VStack(alignment: .leading, spacing: Tema.Bosluk.xxl) {
            if iki {
                HStack(alignment: .top, spacing: Tema.Bosluk.xl) {
                    bekleyenBolumu(bekleyen, fazla: fazla, sutun: 1).frame(maxWidth: .infinity, alignment: .topLeading).layoutPriority(1)
                    surenBolumu(s.surenler).frame(width: min(440, max(340, en * 0.4)), alignment: .topLeading)
                }
            } else {
                if !bekleyen.isEmpty { bekleyenBolumu(bekleyen, fazla: fazla, sutun: en >= 860 ? 3 : 2) }
                if !s.surenler.isEmpty { surenBolumu(s.surenler).frame(maxWidth: s.bekleyenler.isEmpty ? 960 : .infinity, alignment: .topLeading) }
            }
            if !s.sonVideolar.isEmpty { videoRafi(s.sonVideolar, en: en) }
            if !s.tamamlanmayanlar.isEmpty { tamamlanmayanBolumu(s.tamamlanmayanlar) }
        }
    }

    private func baslik(_ metin: String, _ adet: Int) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
            SayfaBolumu(metin: metin)
            Text(verbatim: "\(adet)").font(Tema.Yazi.ikincil).foregroundStyle(Tema.solukGumus).monospacedDigit().accessibilityHidden(true)
        }
    }

    private func izgara(sutun: Int) -> [GridItem] {
        Array(repeating: GridItem(.flexible(), spacing: Tema.Bosluk.m, alignment: .top), count: sutun)
    }

    /// `sutun` 1: yan yana yerleşimde sütun genişliğine göre en çok iki kart yan yana (dar sütunda tek).
    private func bekleyenBolumu(_ k: [KenarKaydi], fazla: Int, sutun: Int) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            baslik("Senden bekleyen", k.count + fazla)
            LazyVGrid(columns: sutun == 1 ? [GridItem(.adaptive(minimum: Tema.Boy.anaKartEnAz, maximum: 420), spacing: Tema.Bosluk.m, alignment: .top)] : izgara(sutun: sutun),
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(k) { BekleyenKarti(kayit: $0, git: git) }
            }
            if fazla > 0 {
                Text(verbatim: "\(fazla) kayıt daha kenar listesinde.").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            }
        }
    }

    private func surenBolumu(_ k: [KenarKaydi]) -> some View {
        let canli = k.first { $0.kayitIsareti == .suruyor }
        let sirada = k.filter { $0.id != canli?.id }
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            baslik("Sürüyor", k.count)
            if let c = canli { CanliKart(kayit: c, ilerleme: ilerleme(c), git: git) }
            if !sirada.isEmpty {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(sirada.prefix(3)) { SiradaSatiri(kayit: $0, git: git) }
                    if sirada.count > 3 {
                        Text(verbatim: "\(sirada.count - 3) kayıt daha sırada.").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                            .padding(.horizontal, Tema.Bosluk.s).padding(.top, Tema.Bosluk.xs)
                    }
                }
                .padding(.horizontal, -Tema.Bosluk.s)
            }
        }
    }

    private func tamamlanmayanBolumu(_ k: [KenarKaydi]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            baslik("Tamamlanmayan", k.count)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: Tema.Boy.anaKartEnAz, maximum: 420), spacing: Tema.Bosluk.m, alignment: .top)],
                      alignment: .leading, spacing: Tema.Bosluk.m) {
                ForEach(k) { TamamlanmayanKarti(kayit: $0, git: git) }
            }
        }
    }

    private func videoRafi(_ v: [KenarKaydi], en: CGFloat) -> some View {
        let d = AnaMetin.afisler(genislik: en, enAz: Tema.Boy.afisEnAz, aralik: Tema.Bosluk.l)
        return VStack(alignment: .leading, spacing: Tema.Bosluk.m + 2) {
            baslik("Son videolar", v.count)
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(alignment: .top, spacing: Tema.Bosluk.l) {
                    ForEach(v) { VideoAfisi(model: model, kayit: $0, en: d.en, git: git) }
                }
                .padding(.vertical, Tema.Bosluk.xs).padding(.horizontal, Tema.Bosluk.xs)
            }
            .padding(.horizontal, -Tema.Bosluk.xs)
            .scrollClipDisabled()
        }
    }

    /// Yalnız çalışan işin okunmuş ilerlemesi; başka satırda ya da okuma yokken nil (uydurulmaz).
    private func ilerleme(_ k: KenarKaydi) -> IsIlerlemesi? {
        guard case .isKaydi(let ad) = k.rota, let i = model.anaSayfa.ilerleme, i.ad == ad else { return nil }
        return i
    }
}

/// Yükleniyor iskeleti: gerçek düzenin satır ve afiş izleri (parlama yok).
private struct Iskelet: View {
    let en: CGFloat
    var body: some View {
        let d = AnaMetin.afisler(genislik: en, enAz: Tema.Boy.afisEnAz, aralik: Tema.Bosluk.l)
        VStack(alignment: .leading, spacing: Tema.Bosluk.xxl) {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                Capsule().fill(Tema.yuzey3).frame(width: 140, height: 14)
                HStack(spacing: Tema.Bosluk.m) {
                    ForEach(0..<2, id: \.self) { _ in
                        RoundedRectangle(cornerRadius: Tema.Kose.kart).fill(Tema.kartZemin).frame(height: Tema.Boy.anaKartKutu)
                            .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(Tema.cizgi, lineWidth: 1) }
                    }
                }
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                Capsule().fill(Tema.yuzey3).frame(width: 120, height: 14)
                HStack(spacing: Tema.Bosluk.l) {
                    ForEach(0..<min(d.adet, 5), id: \.self) { _ in
                        RoundedRectangle(cornerRadius: Tema.Kose.kare).fill(Tema.yuzey2).frame(width: d.en, height: d.en * 16 / 9)
                    }
                }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: "Yükleniyor"))
    }
}
