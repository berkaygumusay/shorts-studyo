import SwiftUI
import StudyoCekirdek

struct KonuKartlariEkrani: View {
    let oturum: KesifOturumu
    let kesif: Kesif

    @Environment(\.sayfaPayi) private var sayfaPayi
    @Environment(\.onizlemeSecilemezKonularAcik) private var onizlemeSecilemezKonularAcik
    @State private var siralama: KonuSiralamasi = .onerilen
    @State private var secilemezAcik: Bool?
    @State private var incelenen: String?
    @State private var ayrintiAcik = false

    var body: some View {
        GeometryReader { geometri in
            if geometri.size.width >= Tema.Boy.konuPanelEsigi {
                HStack(spacing: 0) {
                    konuListesiAlani
                    KonuAyrintisi(
                        konu: incelenenKonu,
                        oturum: oturum,
                        incelenen: incelenen,
                        devamGoster: true,
                        devamDugmesi: devamDugmesi(ayrintiGorunur: true)
                    )
                    .frame(width: Tema.Boy.konuPanel)
                }
            } else {
                VStack(spacing: 0) {
                    konuListesiAlani
                    if ayrintiAcik {
                        KonuAyrintisi(
                            konu: incelenenKonu,
                            oturum: oturum,
                            incelenen: incelenen,
                            devamGoster: false,
                            devamDugmesi: EmptyView()
                        )
                        .frame(height: Tema.Boy.konuAyrintiDar)
                    }
                    KonuHatalari(
                        oturum: oturum,
                        pay: EdgeInsets(top: Tema.Bosluk.s, leading: sayfaPayi, bottom: Tema.Bosluk.s, trailing: sayfaPayi)
                    )
                    darAltCubuk
                }
            }
        }
        .background(Tema.tuval)
        .onAppear { incelenen = oturum.seciliKonu }
        .onChange(of: oturum.seciliKonu) { _, yeni in
            if incelenen == nil, let yeni { incelenen = yeni }
        }
    }

    private var incelenenKonu: Konu? {
        kesif.konular.first { $0.aday == incelenen }
    }

    private var konuListesiAlani: some View {
        let gruplar = konuGruplari(kesif.konular)
        let secilebilir = konuListesi(gruplar.secilebilir, suzgec: .hepsi, siralama: siralama)

        return KaydirmaAlani {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
                ustBolum

                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    HStack(spacing: Tema.Bosluk.m) {
                        SayfaBolumu(metin: "Seçilebilir (\(secilebilir.count))")
                        Spacer()
                        siralamaMenusu
                    }
                    if secilebilir.isEmpty {
                        HStack(spacing: Tema.Bosluk.m) {
                            Text(verbatim: "Seçilebilir konu yok")
                                .font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
                                .lineLimit(1)
                            Spacer()
                            Button { oturum.yeniKesif(ayniOyunla: true) } label: {
                                Text(verbatim: "Aynı oyunla yeni video")
                            }
                            .dugme(.ikincil, .orta)
                        }
                    } else {
                        konuIzgarasi(secilebilir)
                    }
                }

                if !gruplar.secilemez.isEmpty {
                    secilemezBolumu(gruplar.secilemez, baslangictaAcik: secilebilir.isEmpty || onizlemeSecilemezKonularAcik)
                }

                if !kesif.reddedilen.isEmpty { reddedilen }
            }
            .padding(.horizontal, sayfaPayi)
            .padding(.top, Tema.Bosluk.xl)
            .padding(.bottom, Tema.Bosluk.xl)
        }
    }

    private var ustBolum: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: "Bir konu seç")
                .font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            Text(verbatim: oyunVeTur)
                .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                .lineLimit(1)
        }
    }

    private func konuIzgarasi(_ konular: [Konu]) -> some View {
        LazyVGrid(
            columns: [GridItem(.adaptive(minimum: Tema.Boy.konuKartEnAz), spacing: Tema.Boy.oluk, alignment: .top)],
            alignment: .leading,
            spacing: Tema.Boy.oluk
        ) {
            ForEach(konular, id: \.aday) { k in
                KonuKarti(
                    konu: k,
                    secili: oturum.seciliKonu == k.aday,
                    incelenen: incelenen == k.aday
                ) {
                    incelenen = k.aday
                    oturum.konuIsaretle(k)
                }
            }
        }
        .focusSection()
    }

    private func secilemezBolumu(_ konular: [Konu], baslangictaAcik: Bool) -> some View {
        let acik = Binding<Bool>(
            get: { secilemezAcik ?? baslangictaAcik },
            set: { secilemezAcik = $0 }
        )
        return DisclosureGroup(isExpanded: acik) {
            konuIzgarasi(konular)
        } label: {
            Text(verbatim: "Seçilemez konular (\(konular.count))")
        }
        .disclosureGroupStyle(TemaAcilirStili())
    }

    private var oyunVeTur: String {
        let oyunAdi = kesif.oyun?.ad ?? kesif.girdi
        let tur = kesif.turler.first { $0.anahtar == kesif.secilenTur }?.ad
        return oyunAdi + (tur.map { ", \($0) konuları" } ?? "")
    }

    private var siralamaMenusu: some View {
        Menu {
            ForEach(KonuSiralamasi.allCases, id: \.self) { s in
                Button { siralama = s } label: {
                    if s == siralama {
                        Label {
                            Text(verbatim: s.baslik)
                        } icon: {
                            Image(systemName: "checkmark")
                        }
                    } else {
                        Text(verbatim: s.baslik)
                    }
                }
            }
        } label: {
            Label {
                Text(verbatim: "Sırala: \(siralama.baslik)")
            } icon: {
                Image(systemName: "arrow.up.arrow.down")
            }
        }
        .menuStyle(.borderlessButton).fixedSize()
        .foregroundStyle(Tema.acik).font(Tema.Yazi.ikincil)
    }

    private var reddedilen: some View {
        DisclosureGroup {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                ForEach(Array(kesif.reddedilen.enumerated()), id: \.offset) { _, r in
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        Text(verbatim: r.baslik)
                            .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
                        Text(verbatim: r.neden)
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                    .textSelection(.enabled)
                }
            }
            .padding(.leading, Tema.Bosluk.l)
        } label: {
            Text(verbatim: "Reddedilen konular (\(kesif.reddedilen.count))")
        }
        .disclosureGroupStyle(TemaAcilirStili())
    }

    private var darAltCubuk: some View {
        let secili = kesif.konular.first { $0.aday == oturum.seciliKonu }
        let metin = secili.map { ayrintiAcik ? $0.baslik : "Devam etmeden önce ayrıntıya bak" } ?? "Bir konu seç"

        return HStack(spacing: Tema.Bosluk.m) {
            Text(verbatim: metin)
                .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                .lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button { ayrintiAcik.toggle() } label: {
                Text(verbatim: ayrintiAcik ? "Ayrıntıyı gizle" : "Ayrıntı")
            }
            .dugme(.sessiz, .kucuk)
            .disabled(incelenen == nil)
            devamDugmesi(ayrintiGorunur: ayrintiAcik).fixedSize(horizontal: true, vertical: false)
        }
        .padding(.horizontal, sayfaPayi)
        .padding(.vertical, Tema.Bosluk.m)
        .background(Tema.tuval)
        .overlay(alignment: .top) { Rectangle().fill(Tema.cizgi).frame(height: 1) }
    }

    private func devamDugmesi(ayrintiGorunur: Bool) -> some View {
        Button { oturum.devamEt() } label: {
            Text(verbatim: "Bu konuyla devam").frame(maxWidth: .infinity)
        }
        .dugme(.birincil, .buyuk)
        .disabled(!devamDugmesiEtkin(
            incelenen: incelenen,
            secili: oturum.seciliKonu,
            devamEtkin: oturum.devamEtkin,
            ayrintiGorunur: ayrintiGorunur
        ))
        .focusable(false)
    }
}

private struct KonuAyrintisi<Devam: View>: View {
    let konu: Konu?
    let oturum: KesifOturumu
    let incelenen: String?
    let devamGoster: Bool
    let devamDugmesi: Devam

    var body: some View {
        VStack(spacing: 0) {
            if let konu {
                KaydirmaAlani {
                    ayrintiIcerigi(konu)
                }
                .id(incelenen)
            } else {
                BosDurum(
                    simge: "rectangle.stack",
                    baslik: "Bir konu seç",
                    aciklama: "Bir kartı seçince kaynakları ve ayrıntısı burada görünür."
                )
                .padding(.horizontal, Tema.Bosluk.xl)
                .frame(maxHeight: .infinity)
            }

            if devamGoster { devamBolgesi }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Tema.yuzey1)
        .overlay(alignment: .leading) { Rectangle().fill(Tema.cizgi).frame(width: 1) }
    }

    private func ayrintiIcerigi(_ konu: Konu) -> some View {
        let metin = konuKartMetni(konu)

        return VStack(alignment: .leading, spacing: Tema.Bosluk.l) {
            KonuKaresiGorunumu(kare: konuKareleri(konu).first, etiket: konu.baslik)
            Text(verbatim: konu.baslik)
                .font(Tema.Yazi.canliAd).foregroundStyle(Tema.parlak)
                .accessibilityAddTraits(.isHeader)
            if metin.onerilen || metin.surprizbozan {
                AkisDuzeni(aralik: Tema.Bosluk.xs + 2) {
                    if metin.onerilen { Rozet(metin: "Önerilen", tur: .parlak) }
                    if metin.surprizbozan { Rozet(metin: "Sürprizbozan", tur: .notr, simge: "eye.slash") }
                }
            }
            if let neden = metin.neden {
                BilgiKutusu(metin: "Bu konu seçilemez: \(neden)")
            }

            Text(verbatim: konu.aciklama)
                .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                .fixedSize(horizontal: false, vertical: true)
                .textSelection(.enabled)

            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                kaynakBasligi("Kaynak videolar")
                ForEach(Array(konu.videolar.enumerated()), id: \.offset) { _, video in
                    videoSatiri(video)
                }
            }

            if !konu.ekKaynaklar.isEmpty {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    kaynakBasligi("Ek kaynaklar")
                    ForEach(Array(konu.ekKaynaklar.enumerated()), id: \.offset) { _, kaynak in
                        ekKaynakSatiri(kaynak)
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(Tema.Bosluk.xl)
    }

    private func kaynakBasligi(_ baslik: String) -> some View {
        Text(verbatim: baslik)
            .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
            .accessibilityAddTraits(.isHeader)
    }

    private func videoSatiri(_ video: Video) -> some View {
        let sure = toplamSure([video])
        let kanal = video.kanal + (sure == "süre bilinmiyor" ? "" : ", \(sure)")
        let baslik = Text(verbatim: video.baslik)
            .font(Tema.Yazi.govde).foregroundStyle(Tema.parlak)
            .lineLimit(2)

        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            if let baglanti = guvenliBaglanti(video.url) {
                Link(destination: baglanti) { baslik }
            } else {
                HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                    baslik
                    Rozet(metin: "Bağlantı güvensiz", tur: .bilinmiyor).fixedSize()
                }
            }
            Text(verbatim: kanal).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
        }
    }

    private func ekKaynakSatiri(_ kaynak: String) -> some View {
        Group {
            if let baglanti = guvenliBaglanti(kaynak) {
                Link(destination: baglanti) { Text(verbatim: kaynak) }
                    .foregroundStyle(Tema.parlak)
            } else {
                Text(verbatim: kaynak)
                    .foregroundStyle(Tema.ortaGumus)
                    .textSelection(.enabled)
            }
        }
        .font(Tema.Yazi.ikincil)
    }

    private var devamBolgesi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            KonuHatalari(oturum: oturum)
            Text(verbatim: "Kaynaklar indirilir; üretim metin onayından sonra başlar.")
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                .lineLimit(1)
            devamDugmesi
        }
        .padding(Tema.Bosluk.l)
        .overlay(alignment: .top) { Rectangle().fill(Tema.cizgi).frame(height: 1) }
    }
}

private struct KonuHatalari: View {
    let oturum: KesifOturumu
    var pay = EdgeInsets()

    var body: some View {
        let hatalar = [oturum.konuIstegi.hata, oturum.kayip].compactMap { $0 }
        if !hatalar.isEmpty {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                ForEach(hatalar.indices, id: \.self) { i in
                    HataKutusu(ileti: hatalar[i])
                }
            }
            .padding(pay)
        }
    }
}
