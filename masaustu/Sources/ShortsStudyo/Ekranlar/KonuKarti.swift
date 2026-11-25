import SwiftUI
import StudyoCekirdek

/// Küçük resim: ekran dışı önizlemede ağa çıkılmaz (`gorselYukle` kapalı), nötr yer tutucu çizilir.
private struct KonuResmi: View {
    let url: URL
    let anahtar: String
    @Environment(\.gorselYukle) private var yukle
    @Environment(\.onizlemeGorseli) private var onizlemeGorseli

    var body: some View {
        ZStack {
            Rectangle().fill(Tema.yerTutucu)
            if let r = onizlemeGorseli?(anahtar, 16.0 / 9.0) {
                Image(nsImage: r).resizable().scaledToFill()
            } else if yukle {
                AsyncImage(url: url) { faz in
                    if let r = faz.image { r.resizable().scaledToFill() }
                }
            }
        }
        .frame(maxWidth: .infinity).frame(height: 72)
        .clipShape(RoundedRectangle(cornerRadius: 6))
        .accessibilityHidden(true)
    }
}

/// Kaynak listesi satırı: https ise `Link`, değilse düz metin (ajan metni, `Text(verbatim:)`).
private struct KaynakSatiriGorunumu: View {
    let satir: KaynakSatiri
    var body: some View {
        if let b = satir.baglanti {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Link(destination: b) { Text(verbatim: satir.ana).underline() }
                    .foregroundStyle(Tema.gumus)
                if let e = satir.ek { Text(verbatim: e).foregroundStyle(Tema.ikincil) }
            }
            .font(.system(size: 11.5)).frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Text(verbatim: satir.ana).font(.system(size: 11.5)).foregroundStyle(Tema.ikincil).textSelection(.enabled)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// Konu kartı: üst bölge (resim, başlık, açıklama) tek düğmedir ve seçer; altta rozetler ve açılır kaynak listesi.
/// Tıklanamayan kart soluk ve seçilemez; nedeni rozetle görünür.
struct KonuKarti: View {
    let konu: Konu
    let secili: Bool
    let acik: Bool
    let sec: () -> Void
    let kaynaklariAc: () -> Void

    var body: some View {
        let m = konuKartMetni(konu)
        VStack(alignment: .leading, spacing: 8) {
            Button(action: sec) {
                VStack(alignment: .leading, spacing: 6) {
                    if let u = konuKucukResmi(konu), let v = konu.videolar.first(where: { kucukResim($0.id) != nil }) { KonuResmi(url: u, anahtar: v.id) }
                    Text(verbatim: konu.baslik).font(Tema.govdeKalin).foregroundStyle(Tema.parlak)
                        .frame(maxWidth: .infinity, alignment: .leading).fixedSize(horizontal: false, vertical: true)
                    Text(verbatim: konu.aciklama).font(.system(size: 12)).foregroundStyle(Tema.ikincil)
                        .frame(maxWidth: .infinity, alignment: .leading).fixedSize(horizontal: false, vertical: true)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(KartDugmeStili(soluklastir: false, secili: secili)).focusEffectDisabled()   // soluklaştırma kart düzeyinde
            .disabled(!konu.tiklanabilir)
            // `.ignore` düğmenin basma eylemini de düşürürdü: yalnız etiket verilir, eylem korunur.
            .accessibilityLabel(Text(verbatim: erisilebilirEtiket(m)))
            .accessibilityAddTraits(secili ? [.isButton, .isSelected] : .isButton)

            AkisDuzeni(aralik: 6) {
                Etiket(metin: m.videoSayisi)
                if let neden = m.neden { Etiket(metin: neden) }
                kanalDugmesi(m)   // tıklanamayan konunun kaynakları da görünür: neden seçilemediği anlaşılsın
                if let ek = m.ekKaynak { Etiket(metin: ek) }
                Etiket(metin: m.sureEtiketi)
                if m.onerilen { Etiket(metin: "önerilen") }
                if m.surprizbozan { Etiket(metin: "sürprizbozan") }
            }

            if acik {
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(Array(kaynakSatirlari(konu).enumerated()), id: \.offset) { _, s in KaynakSatiriGorunumu(satir: s) }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .kart(secili: secili)
        .overlay { if secili { RoundedRectangle(cornerRadius: 10).strokeBorder(Tema.gumus.opacity(0.12), lineWidth: 4).padding(-2) } }
        .opacity(konu.tiklanabilir ? 1 : 0.6)
        .contentShape(Rectangle())
        .onTapGesture { if konu.tiklanabilir { sec() } }
    }

    private func kanalDugmesi(_ m: KonuKartMetni) -> some View {
        Button(action: kaynaklariAc) {
            HStack(spacing: 4) {
                Text(verbatim: m.kanal)
                Image(systemName: acik ? "chevron.down" : "chevron.right").font(.system(size: 7, weight: .bold)).accessibilityHidden(true)
            }
            .font(Tema.Yazi.kucukKalin).foregroundStyle(Tema.acik)
            .padding(.horizontal, Tema.Bosluk.s)
            .frame(height: Tema.Boy.rozet)
            .background(Tema.yuzey2, in: RoundedRectangle(cornerRadius: Tema.Boy.rozet / 2))
            .overlay { RoundedRectangle(cornerRadius: Tema.Boy.rozet / 2).strokeBorder(Tema.cizgiBelirgin, lineWidth: 1) }
        }
        .buttonStyle(KartDugmeStili()).focusEffectDisabled()
        .accessibilityLabel(Text(verbatim: "\(m.kanal), kaynakları göster"))
        .accessibilityValue(Text(verbatim: acik ? "açık" : "kapalı"))
    }

    private func erisilebilirEtiket(_ m: KonuKartMetni) -> String {
        var p = [konu.baslik, konu.aciklama]
        if let n = m.neden { p.append("seçilemez: \(n)") }
        if m.onerilen { p.append("önerilen") }
        if m.surprizbozan { p.append("sürprizbozan") }
        return p.joined(separator: ". ")
    }
}
