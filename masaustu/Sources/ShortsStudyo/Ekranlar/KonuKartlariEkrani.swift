import SwiftUI
import StudyoCekirdek

/// Konu seçimi: iki sütunlu kartlar + altta tek birincil "Bu konuyla devam". Kart yalnız seçer; hiçbir kısayol devam ettirmez.
struct KonuKartlariEkrani: View {
    @Environment(\.sayfaPayi) private var sayfaPayi
    let oturum: KesifOturumu
    let kesif: Kesif
    @State private var acik: Set<String> = []
    @Environment(\.kaynaklarAcik) private var kaynaklarAcik

    private let sutunlar = [GridItem(.flexible(), spacing: 10, alignment: .top), GridItem(.flexible(), spacing: 10, alignment: .top)]

    var body: some View {
        VStack(spacing: 0) {
            KaydirmaAlani {
                VStack(alignment: .leading, spacing: 12) {
                    Text(verbatim: konuBasligi(kesif)).font(Tema.baslik).foregroundStyle(Tema.parlak)
                        .accessibilityAddTraits(.isHeader)
                    if !tiklanabilirKonuVar(kesif) {
                        VStack(alignment: .leading, spacing: 10) {
                            BilgiKutusu(metin: "İki kaynaklı konu bulunamadı.")
                            Button { oturum.yeniKesif(ayniOyunla: true) } label: { Text(verbatim: "Aynı oyunla yeni video") }
                                .buttonStyle(IkincilDugmeStili()).focusEffectDisabled()
                        }
                    }
                    LazyVGrid(columns: sutunlar, alignment: .leading, spacing: 10) {
                        ForEach(kesif.konular, id: \.aday) { k in
                            KonuKarti(konu: k, secili: oturum.seciliKonu == k.aday, acik: acik.contains(k.aday),
                                      sec: { oturum.konuIsaretle(k) }, kaynaklariAc: { degistir(k.aday) })
                        }
                    }
                    if !kesif.reddedilen.isEmpty { reddedilen }
                    if let h = oturum.konuIstegi.hata { HataKutusu(ileti: h) }
                    if let k = oturum.kayip { HataKutusu(ileti: k) }
                }
                .padding(.horizontal, sayfaPayi).padding(.top, 4).padding(.bottom, 16)
            }
            altCubuk
        }
        .onAppear { if kaynaklarAcik { acik = Set(kesif.konular.filter { !$0.ekKaynaklar.isEmpty }.map(\.aday)) } }
    }

    private func degistir(_ aday: String) {
        if acik.contains(aday) { acik.remove(aday) } else { acik.insert(aday) }
    }

    private var reddedilen: some View {
        DisclosureGroup {
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(kesif.reddedilen.enumerated()), id: \.offset) { _, r in
                    (Text(verbatim: r.baslik).fontWeight(.semibold).foregroundColor(Tema.orta) + Text(verbatim: " — \(r.neden)").foregroundColor(Tema.ikincil))
                        .font(.system(size: 12)).textSelection(.enabled)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(.leading, 16)
        } label: {
            Text(verbatim: "Reddedilen (\(kesif.reddedilen.count))")
        }
        .disclosureGroupStyle(TemaAcilirStili())
    }

    /// Tek birincil eylem; Return/varsayılan eylem kısayolu bağlı değildir (onay kapısı yalnız bu tıklamayla geçilir).
    private var altCubuk: some View {
        HStack(spacing: 12) {
            Text(verbatim: seciliBaslik).font(.system(size: 12)).foregroundStyle(Tema.ikincil).lineLimit(1)
                .frame(maxWidth: .infinity, alignment: .leading)
            Button { oturum.devamEt() } label: { Text(verbatim: "Bu konuyla devam") }
                .buttonStyle(BirincilDugmeStili()).focusEffectDisabled()
                .disabled(!oturum.devamEtkin)
        }
        .padding(.horizontal, sayfaPayi).padding(.vertical, 10)
        .background(Tema.zemin)
        .overlay(alignment: .top) { Rectangle().fill(Tema.ustCizgi).frame(height: 1) }
    }

    private var seciliBaslik: String {
        guard let s = oturum.seciliKonu, let k = kesif.konular.first(where: { $0.aday == s }) else { return "Bir konu seç" }
        return "Seçili: \(k.baslik)"
    }
}
