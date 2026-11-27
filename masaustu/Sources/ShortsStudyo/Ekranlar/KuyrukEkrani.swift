import SwiftUI
import StudyoCekirdek

struct KuyrukEkrani: View {
    let model: StudyoModeli
    let git: (Rota) -> Void

    @State private var oturum: KuyrukOturumu

    init(model: StudyoModeli, git: @escaping (Rota) -> Void) {
        self.model = model
        self.git = git
        _oturum = State(initialValue: model.kuyrukOturumu())
    }

    var body: some View {
        KaydirmaAlani {
            SayfaDuzeni {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        Text("Kuyruk").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                            .accessibilityAddTraits(.isHeader)
                        Text("Kuyruk yalnız senin başlattığın işleri sırayla koşar. Sırayı değiştirmek hiçbir onay vermez.")
                            .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                    if let hata = oturum.hata { HataKutusu(ileti: hata) }
                    switch oturum.okuma.durum {
                    case .gizli: EmptyView()
                    case .yukleniyor: YukleniyorDurumu()
                    case .hata(let hata): HataKutusu(ileti: hata)
                    case .hazir(let liste): icerik(liste)
                    }
                }
                .padding(.vertical, Tema.Bosluk.xl)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Tema.tuval)
        .onAppear { oturum.okuma.baslat() }
        .onChange(of: model.yetenek("kuyruk")) { oturum.okuma.baslat() }
        .onChange(of: model.durum) { oturum.okuma.yenile() }
    }

    @ViewBuilder private func icerik(_ liste: KuyrukDurumu) -> some View {
        if liste.calisan == nil && liste.bekleyenler.isEmpty {
            BosDurum(simge: "list.number", baslik: "Kuyruk boş", aciklama: "Bir video ya da keşif başladığında burada görünür.")
        } else {
            if let calisan = liste.calisan {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    SayfaBolumu(metin: "Çalışan")
                    calisanKarti(calisan)
                }
            }
            siradakiler(liste.bekleyenler)
        }
    }

    private func calisanKarti(_ oge: KuyrukOgesi) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            HStack(spacing: Tema.Bosluk.m) {
                ogeBilgisi(oge, baslikFontu: Tema.Yazi.baslik2)
                acDugmesi(oge)
            }
            IlerlemeCizgisi(deger: nil, etiket: "Çalışıyor")
        }
        .padding(Tema.Bosluk.l)
        .yukseltiKabi()
    }

    private func siradakiler(_ bekleyenler: [KuyrukOgesi]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            SayfaBolumu(metin: "Sıradakiler")
            if bekleyenler.isEmpty {
                Text("Sırada bekleyen yok").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            } else {
                ForEach(bekleyenler, id: \.etiket) { oge in
                    HStack(spacing: Tema.Bosluk.m) {
                        Text("\(oge.sira)").font(Tema.gunlukKucuk).foregroundStyle(Tema.solukGumus)
                            .frame(minWidth: Tema.Boy.simgeSutunu, alignment: .trailing)
                            .accessibilityLabel(Text("Sıra \(oge.sira)"))
                        ogeBilgisi(oge, baslikFontu: Tema.Yazi.govdeKalin)
                        HStack(spacing: Tema.Bosluk.xs) {
                            tasiDugmesi(oge, yukari: true, etkin: oge.etiket != bekleyenler.first?.etiket)
                            tasiDugmesi(oge, yukari: false, etkin: oge.etiket != bekleyenler.last?.etiket)
                            acDugmesi(oge)
                        }
                    }
                    .padding(Tema.Bosluk.m)
                    .yukseltiKabi()
                }
            }
        }
    }

    private func ogeBilgisi(_ oge: KuyrukOgesi, baslikFontu: Font) -> some View {
        let asama = oge.tur == "is" ? oge.asama : nil
        return VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            HStack(spacing: Tema.Bosluk.s) {
                Rozet(metin: Self.turAdi(oge.tur))
                Text(verbatim: oge.baslik ?? oge.ad ?? oge.etiket).font(baslikFontu).foregroundStyle(Tema.parlak)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if asama != nil || oge.tahminMs != nil {
                HStack(spacing: Tema.Bosluk.m) {
                    if let asama {
                        Text(verbatim: asamaAdi(asama)).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                    if let tahmin = oge.tahminMs {
                        Text(verbatim: "yaklaşık \(sureBicimi(ms: tahmin))").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                            .monospacedDigit()
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func tasiDugmesi(_ oge: KuyrukOgesi, yukari: Bool, etkin: Bool) -> some View {
        let etiket = yukari ? "Yukarı taşı" : "Aşağı taşı"
        return Button { oturum.tasi(etiket: oge.etiket, yukari: yukari) } label: {
            Image(systemName: yukari ? "chevron.up" : "chevron.down")
        }
        .dugme(.simge, .kucuk)
        .disabled(!etkin || oturum.siralama.bekliyor)
        .accessibilityLabel(Text(verbatim: etiket))
        .help(etiket)
    }

    @ViewBuilder private func acDugmesi(_ oge: KuyrukOgesi) -> some View {
        if let rota = Self.acilacakRota(oge) {
            Button("Aç") { git(rota) }.dugme(.ikincil, .kucuk)
                .accessibilityLabel(Text(verbatim: "\(oge.baslik ?? oge.ad ?? oge.etiket) kaydını aç"))
        }
    }

    static func acilacakRota(_ oge: KuyrukOgesi) -> Rota? {
        if oge.tur == "varyant" {
            let parcalar = oge.etiket.split(separator: ":", omittingEmptySubsequences: false)
            if parcalar.count == 3, parcalar[0] == "varyant", !parcalar[1].isEmpty, !parcalar[2].isEmpty {
                return .isKaydi(String(parcalar[1]))
            }
        }
        guard let ad = oge.ad else { return nil }
        return switch oge.tur {
        case "is", "muzik-degisim", "cekim-yeniden": .isKaydi(ad)
        case "taslak", "varyant": ad.isEmpty ? nil : .isKaydi(ad)
        case "kesif": .kesif(ad)
        default: nil
        }
    }

    static func turAdi(_ tur: String) -> String {
        switch tur {
        case "is": "Video"
        case "kesif": "Keşif"
        case "taslak": "Taslak"
        case "muzik": "Müzik"
        case "muzik-degisim": "Müzik değişimi"
        case "cekim-yeniden": "Çekim yeniden"
        case "varyant": "Varyant"
        case "bakim": "Bakım temizliği"
        case "baslangic": "Başlangıç"
        default: tur
        }
    }

    private func asamaAdi(_ asama: String) -> String {
        switch Asama(rawValue: asama) {
        case .hazirlik: "Hazırlık"
        case .metinOnayi: "Metin onayı"
        case .uretim: "Üretim"
        case .bitti: "Bitti"
        case nil: asama
        }
    }
}
