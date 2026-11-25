import SwiftUI

/// `bilesenler`: tasarım sisteminin bileşenleri beş hâlde (olağan, hover, basılı, odak, devre dışı).
struct BilesenKatalogu: View {
    private let haller: [(ad: String, hal: ZorlananHal?, kapali: Bool)] = [
        ("Olağan", nil, false), ("Hover", .hover, false), ("Basılı", .basili, false), ("Odak", .odak, false), ("Devre dışı", nil, true),
    ]
    private let kolon: CGFloat = 150
    @Environment(\.zorlaHal) private var genelHal

    var body: some View {
        SayfaDuzeni {
            VStack(alignment: .leading, spacing: Tema.Bosluk.l + 2) {
                Text(verbatim: "Tasarım sistemi").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                HStack(alignment: .top, spacing: Tema.Bosluk.xl) {
                    dugmeler
                    VStack(alignment: .leading, spacing: Tema.Bosluk.l + 2) { bildirimler; kutular }
                }
                arama
                gorseller
                kartlar
                HStack(alignment: .top, spacing: Tema.Bosluk.xxl) { kucukler; ilerleme }
                durumlar
            }
            .padding(.vertical, Tema.Bosluk.l + 2)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(Tema.tuval)
    }

    // MARK: ızgara yardımcıları
    private func baslikSatiri() -> some View {
        HStack(spacing: Tema.Bosluk.m) {
            Color.clear.frame(width: 96, height: 1)
            ForEach(haller.indices, id: \.self) { i in
                Text(verbatim: haller[i].ad).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).frame(width: kolon, alignment: .leading)
            }
        }
    }

    private func satir<C: View>(_ ad: String, @ViewBuilder hucre: @escaping () -> C) -> some View {
        HStack(alignment: .center, spacing: Tema.Bosluk.m) {
            Text(verbatim: ad).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).frame(width: 96, alignment: .leading)
            ForEach(haller.indices, id: \.self) { i in
                hucre().environment(\.zorlaHal, haller[i].hal ?? genelHal).disabled(haller[i].kapali).frame(width: kolon, alignment: .leading)
            }
        }
    }

    private func bolum<C: View>(_ ad: String, @ViewBuilder icerik: () -> C) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
            BolumBasligi(metin: ad)
            icerik()
        }
    }

    // MARK: bölümler
    private var dugmeler: some View {
        bolum("Düğmeler") {
            baslikSatiri()
            satir("Birincil, orta") { Button { } label: { Text(verbatim: "Devam et") }.dugme(.birincil, .orta) }
            satir("İkincil, orta") { Button { } label: { Text(verbatim: "Önizle") }.dugme(.ikincil, .orta) }
            satir("Sessiz, orta") { Button { } label: { Text(verbatim: "Vazgeç") }.dugme(.sessiz, .orta) }
            satir("Tehlike, orta") { Button { } label: { Text(verbatim: "Sil") }.dugme(.tehlike, .orta) }
            satir("Simge, orta") { Button { } label: { Image(systemName: "ellipsis") }.dugme(.simge, .orta).accessibilityLabel(Text(verbatim: "Diğer")) }
            satir("Birincil, büyük") { Button { } label: { Text(verbatim: "Devam et") }.dugme(.birincil, .buyuk) }
            satir("İkincil, küçük") { Button { } label: { Text(verbatim: "Kopyala") }.dugme(.ikincil, .kucuk) }
            HStack(spacing: Tema.Bosluk.m) {
                Text(verbatim: "Yükleniyor").font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus).frame(width: 96, alignment: .leading)
                Button { } label: { Text(verbatim: "Hazırlanıyor") }.dugme(.birincil, .orta, yukleniyor: true).frame(width: kolon, alignment: .leading)
                Button { } label: { Text(verbatim: "Hazırlanıyor") }.dugme(.ikincil, .orta, yukleniyor: true).frame(width: kolon, alignment: .leading)
            }
        }
    }

    private var arama: some View {
        bolum("Arama alanı") {
            HStack(alignment: .top, spacing: Tema.Bosluk.xl) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    Hucre("Kahraman, olağan") { AramaOrnegi(boy: .kahraman, baslangic: "", eylem: "Bul") }
                    Hucre("Kahraman, odak ve yazılı") { AramaOrnegi(boy: .kahraman, baslangic: "Red Dead Redemption 2", eylem: "Bul").environment(\.zorlaHal, .odak) }
                    Hucre("Kahraman, yükleniyor") { AramaOrnegi(boy: .kahraman, baslangic: "Zelda", eylem: "Bul", yukleniyor: true) }
                    Hucre("Kahraman, hata") { AramaOrnegi(boy: .kahraman, baslangic: "gta", eylem: "Bul", hata: "Bu ada uyan oyun bulunamadı") }
                }
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    Hucre("Orta, olağan") { AramaOrnegi(boy: .orta, baslangic: "") }
                    Hucre("Orta, hover") { AramaOrnegi(boy: .orta, baslangic: "").environment(\.zorlaHal, .hover) }
                    Hucre("Orta, odak ve yazılı, eylemli") { AramaOrnegi(boy: .orta, baslangic: "Bigfoot", eylem: "Ara").environment(\.zorlaHal, .odak) }
                    Hucre("Küçük, olağan") { AramaOrnegi(boy: .kucuk, baslangic: "") }
                    Hucre("Küçük, devre dışı") { AramaOrnegi(boy: .kucuk, baslangic: "Komut ara").disabled(true) }
                }
            }
        }
    }

    private var gorseller: some View {
        bolum("Kare görseli") {
            let g = gorsel("dag-gol", 16.0 / 9.0), d = gorsel("neon", 9.0 / 16.0)
            HStack(alignment: .top, spacing: Tema.Bosluk.xxl) {
                ForEach(0..<4, id: \.self) { i in
                    VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                        KareGorsel(oran: .dikey, durum: [.hazir(d), .yukleniyor, .bos, .hata("Yüklenemedi")][i]).frame(width: 68)
                        Text(verbatim: ["Hazır", "Yükleniyor", "Boş", "Hata"][i]).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                }
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                        ForEach(0..<4, id: \.self) { i in
                            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                                KareGorsel(oran: .yatay, durum: [.hazir(g), .yukleniyor, .bos, .hata("Kare yüklenemedi")][i]).frame(width: 120)
                                Text(verbatim: ["Hazır", "Yükleniyor", "Boş", "Hata"][i]).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                            }
                        }
                    }
                }
            }
        }
    }

    private var kartlar: some View {
        bolum("Görsel kart") {
            HStack(spacing: Tema.Bosluk.m) {
                Color.clear.frame(width: 96, height: 1)
                ForEach(["Olağan", "Hover", "Basılı", "Odak", "Seçili"], id: \.self) { ad in
                    Text(verbatim: ad).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus).frame(width: kolon, alignment: .leading)
                }
            }
            HStack(alignment: .top, spacing: Tema.Bosluk.m) {
                Color.clear.frame(width: 96, height: 1)
                kart(.none, secili: false); kart(.hover, secili: false); kart(.basili, secili: false); kart(.odak, secili: false); kart(.none, secili: true)
            }
        }
    }

    private func kart(_ hal: ZorlananHal?, secili: Bool) -> some View {
        Button { } label: {
            VStack(alignment: .leading, spacing: 0) {
                KareGorsel(oran: .yatay, durum: .hazir(gorsel("dag-gol", 16.0 / 9.0)), kose: 0, etiket: "Sisli kabin karesi")
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    Text(verbatim: "Sisli kabin").font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.parlak).lineLimit(1)
                    Rozet(metin: "2 kaynak")
                }
                .padding(Tema.Bosluk.m)
            }
            .frame(width: kolon, alignment: .leading)
        }
        .gorselKart(secili: secili)
        .environment(\.zorlaHal, hal ?? genelHal)
    }

    private var kucukler: some View {
        bolum("Rozet, çip, segment, kısayol") {
            VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                HStack(spacing: Tema.Bosluk.s) {
                    Rozet(metin: "Kanıtlı"); Rozet(metin: "Önerilen", tur: .parlak); Rozet(metin: "Süre", tur: .bilinmiyor)
                    Rozet(metin: "Doğrulanamadı", tur: .hata, simge: "exclamationmark.triangle.fill"); Rozet(metin: "11:42", simge: "clock")
                }
                HStack(spacing: Tema.Bosluk.s) {
                    KisayolRozeti(metin: "⌘K"); KisayolRozeti(metin: "⌘N"); KisayolRozeti(metin: "Esc")
                    Spacer().frame(width: Tema.Bosluk.s)
                    Cip(metin: "Zelda") { }; Cip(metin: "Hepsi", secili: true) { }
                    Cip(metin: "Kilitli") { }.environment(\.zorlaHal, .hover); Cip(metin: "Odak") { }.environment(\.zorlaHal, .odak)
                }
                HStack(spacing: Tema.Bosluk.l) {
                    SegmentOrnegi()
                    SegmentOrnegi(basla: 1).environment(\.zorlaHal, .hover)
                    SegmentOrnegi().environment(\.zorlaHal, .odak)
                    SegmentOrnegi().disabled(true)
                }
            }
        }
    }

    private var ilerleme: some View {
        bolum("İlerleme ve oynatma çizgisi") {
            HStack(alignment: .top, spacing: Tema.Bosluk.xl) {
                VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                    ForEach([0.0, 0.35, 0.8, 1.0], id: \.self) { v in
                        HStack(spacing: Tema.Bosluk.m) {
                            IlerlemeCizgisi(deger: v).frame(width: 150)
                            Text(verbatim: "%\(Int(v * 100))").font(Tema.Yazi.kucuk.monospacedDigit()).foregroundStyle(Tema.solukGumus)
                        }
                    }
                    HStack(spacing: Tema.Bosluk.m) {
                        IlerlemeCizgisi(deger: nil).frame(width: 150)
                        Text(verbatim: "Belirsiz").font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
                    }
                }
                OynatmaOrnegi()
            }
        }
    }

    private var bildirimler: some View {
        bolum("Bildirim") {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
                ToastGorunumu(mesaj: ToastMesaji(metin: "Metin kopyalandı", tur: .basari))
                ToastGorunumu(mesaj: ToastMesaji(metin: "Sunucu yeniden başlatıldı"))
                ToastGorunumu(mesaj: ToastMesaji(metin: "Kare kaydedilemedi", tur: .hata)) { }
            }
        }
    }

    private var kutular: some View {
        bolum("Kutular") {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
                HataKutusu(ileti: "Ajan 120 sn içinde yanıt vermedi")
                UyariSatiri(metin: "Diskte 1,2 GB kaldı")
                BilgiKutusu(metin: "Keşif iptal edildi")
            }
            .frame(width: 286)
        }
    }

    private var durumlar: some View {
        HStack(alignment: .top, spacing: Tema.Bosluk.xxl) {
            bolum("Başlıklar") {
            VStack(alignment: .leading, spacing: Tema.Bosluk.s + 2) {
                SayfaBolumu(metin: "Senden bekleyen")
                BolumBasligi(metin: "Önceki videolar")
                KenarBasligi(metin: "Keşifler")
            }
            .frame(width: 150, alignment: .leading)
        }
        bolum("Boş durum") {
                BosDurum(simge: "film", baslik: "Henüz video yok", aciklama: "Bir oyun seç, Shorts için konular burada çıksın.",
                         eylem: AramaEylemi(baslik: "Yeni video") { })
                    .frame(width: 340)
                    .background(Tema.yuzey1, in: RoundedRectangle(cornerRadius: Tema.Kose.kart))
                    .overlay { RoundedRectangle(cornerRadius: Tema.Kose.kart).strokeBorder(Tema.cizgi, lineWidth: 1) }
            }
            bolum("Yükleniyor durumu") {
                YukleniyorDurumu(satir: 4, kareli: true).frame(width: 340)
            }
        }
    }

    private func gorsel(_ anahtar: String, _ oran: CGFloat) -> Image {
        OnizlemeGorselleri.resim(anahtar: anahtar, oran: oran).map { Image(nsImage: $0) } ?? Image(systemName: "photo")
    }
}

private struct Hucre<C: View>: View {
    let ad: String
    @ViewBuilder let icerik: () -> C
    init(_ ad: String, @ViewBuilder _ icerik: @escaping () -> C) { self.ad = ad; self.icerik = icerik }
    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs + 2) {
            Text(verbatim: ad).font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            icerik()
        }
    }
}

private struct AramaOrnegi: View {
    let boy: AramaAlani.Boy
    @State var baslangic: String
    var eylem: String?
    var yukleniyor = false
    var hata: String?
    init(boy: AramaAlani.Boy, baslangic: String, eylem: String? = nil, yukleniyor: Bool = false, hata: String? = nil) {
        self.boy = boy; _baslangic = State(initialValue: baslangic); self.eylem = eylem; self.yukleniyor = yukleniyor; self.hata = hata
    }
    var body: some View {
        AramaAlani(metin: $baslangic, yerTutucu: boy == .kahraman ? "Hangi oyunun videosu?" : "Ara ya da komut yaz", boy: boy,
                   yukleniyor: yukleniyor, hata: hata, eylem: eylem.map { AramaEylemi(baslik: $0) { } })
            .frame(width: boy == .kahraman ? 560 : 400)
    }
}

private struct SegmentOrnegi: View {
    @State var secim: Int
    init(basla: Int = 0) { _secim = State(initialValue: basla) }
    var body: some View {
        Segment(secenekler: [(0, "Hepsi"), (1, "Seçilebilir")], secim: $secim, etiket: "Konu süzgeci")
    }
}

private struct OynatmaOrnegi: View {
    @State private var secili = 0
    @Namespace private var alan
    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            ForEach(0..<3, id: \.self) { i in
                Button { secili = i } label: {
                    Text(verbatim: ["Konu seç", "Metni onayla", "Üretim"][i]).font(Tema.Yazi.ikincil)
                        .foregroundStyle(secili == i ? Tema.parlak : Tema.ortaGumus)
                        .padding(.leading, Tema.Bosluk.m).frame(width: 130, height: 28, alignment: .leading)
                        .oynatmaKenari(aktif: secili == i, alan: alan)
                }
                .dugme(.sessiz, .kucuk)
            }
        }
    }
}
