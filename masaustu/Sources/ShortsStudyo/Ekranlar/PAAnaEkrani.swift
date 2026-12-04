import SwiftUI
import StudyoCekirdek
import UniformTypeIdentifiers

struct PAAnaEkrani: View {
    static let sesDosyasiBilgisi = "Ses dosyası yalnız bu bilgisayarda vuruş haritası ve şarkılı önizleme için kullanılır; hiçbir yere yüklenmez. Instagram'daki kayıtla aynı sürüm olmalı. Korsan ya da dönüştürücü sitelerden indirilmiş dosya kullanma."

    let kanalAdi: String
    let bolumler: [PABolumSatiri]
    let listeHatasi: String?
    let bolumAcildi: (PAAnaOturumu.AcilanBolum) -> Void
    let bolumuGoster: (PABolumSatiri) -> Void

    @State private var oturum: PAAnaOturumu
    @State private var sarkiAdi: String
    @State private var sanatci: String
    @State private var yil: String
    @State private var dosya: URL?
    @State private var dosyaSeciliyor = false
    @State private var dosyaHatasi: String?

    init(kanalAdi: String, oturum: PAAnaOturumu, bolumler: [PABolumSatiri], listeHatasi: String? = nil,
         ilkSarki: PASarki? = nil, ilkDosya: URL? = nil, bolumAcildi: @escaping (PAAnaOturumu.AcilanBolum) -> Void,
         bolumuGoster: @escaping (PABolumSatiri) -> Void) {
        self.kanalAdi = kanalAdi
        self.bolumler = bolumler
        self.listeHatasi = listeHatasi
        self.bolumAcildi = bolumAcildi
        self.bolumuGoster = bolumuGoster
        _oturum = State(initialValue: oturum)
        _sarkiAdi = State(initialValue: ilkSarki?.ad ?? "")
        _sanatci = State(initialValue: ilkSarki?.sanatci ?? "")
        _yil = State(initialValue: ilkSarki.map { String($0.yil) } ?? "")
        _dosya = State(initialValue: ilkDosya)
    }

    private var sarkiYili: Int? { Int(yil.trimmingCharacters(in: .whitespacesAndNewlines)) }

    private var bolumAcilabilir: Bool {
        guard let sarkiYili else { return false }
        return oturum.yazilabilir && PASarki.girisGecerli(ad: sarkiAdi, sanatci: sanatci, yil: sarkiYili)
    }

    var body: some View {
        AnimasyonSayfa {
            AnimasyonBaslik(ad: "Yeni bölüm", aciklama: kanalAdi)
            AnimasyonPanel {
                SayfaBolumu(metin: "Şarkı bilgileri")
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 210), spacing: Tema.Bosluk.m)], spacing: Tema.Bosluk.m) {
                    alan("Şarkı adı", metin: $sarkiAdi, ornek: "Örnek Şarkı")
                    alan("Sanatçı", metin: $sanatci, ornek: "Örnek Sanatçı")
                    alan("Yıl", metin: $yil, ornek: "1976")
                }.frame(maxWidth: 740, alignment: .leading)
                Divider().padding(.vertical, Tema.Bosluk.xs)
                dosyaSatiri
                BilgiKutusu(metin: Self.sesDosyasiBilgisi)
                if let hata = dosyaHatasi ?? oturum.hata { HataKutusu(ileti: hata) }
                Button {
                    guard let sarkiYili else { return }
                    let ad = sarkiAdi, sanatci = sanatci, dosya = dosya
                    Task {
                        if let bolum = await oturum.bolumAc(sarkiAdi: ad, sanatci: sanatci, yil: sarkiYili, dosya: dosya) {
                            bolumAcildi(bolum)
                        }
                    }
                } label: { Text(verbatim: "Bölümü aç") }
                .dugme(.birincil, .orta).disabled(!bolumAcilabilir)
                if oturum.bekliyor { IlerlemeCizgisi(deger: nil, etiket: "Bölüm açılıyor") }
            }
            bolumListesi
        }
        .fileImporter(isPresented: $dosyaSeciliyor, allowedContentTypes: Self.sesTurleri) { sonuc in
            switch sonuc {
            case .success(let url): dosya = url; dosyaHatasi = nil
            case .failure: dosyaHatasi = "Ses dosyası seçilemedi."
            }
        }
    }

    static var sesTurleri: [UTType] {
        ["mp3", "m4a", "aac", "wav", "flac"].compactMap { UTType(filenameExtension: $0, conformingTo: .audio) }
    }

    private func alan(_ ad: String, metin: Binding<String>, ornek: String) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
            Text(verbatim: ad).font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.acik)
            TextField("", text: metin)
                .textFieldStyle(.plain)
                .alan(yerTutucu: ornek, bos: metin.wrappedValue.isEmpty)
                .accessibilityLabel(Text(verbatim: ad))
                .disabled(!oturum.yazilabilir)
        }
    }

    private var dosyaSatiri: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Tema.Bosluk.m) {
                dosyaDugmesi
                dosyaAdi.fixedSize(horizontal: true, vertical: false)
                dosyaKaldir
            }
            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                dosyaDugmesi
                dosyaAdi
                dosyaKaldir
            }
        }
    }

    @ViewBuilder private var dosyaKaldir: some View {
        if dosya != nil {
            Button { dosya = nil; dosyaHatasi = nil } label: { Text(verbatim: "Seçimi kaldır") }
                .dugme(.sessiz, .kucuk).disabled(!oturum.yazilabilir)
        }
    }

    private var dosyaDugmesi: some View {
        Button { dosyaSeciliyor = true } label: { Text(verbatim: "Ses dosyası seç…") }
            .dugme(.ikincil, .orta).disabled(!oturum.yazilabilir)
    }

    private var dosyaAdi: some View {
        let metin = dosya?.lastPathComponent ?? "Ses dosyası seçilmedi"
        return Text(verbatim: metin).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
            .lineLimit(1).truncationMode(.middle)
            .help(Text(verbatim: metin))
    }

    private var bolumListesi: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
            SayfaBolumu(metin: "Mevcut bölümler")
            if let listeHatasi { HataKutusu(ileti: listeHatasi) }
            else if bolumler.isEmpty { BilgiKutusu(metin: "Henüz bölüm yok.") }
            else {
                ViewThatFits(in: .horizontal) {
                    bolumTablosu.frame(minWidth: 560)
                    ScrollView(.horizontal) { bolumTablosu.frame(width: 560) }
                }
            }
        }
    }

    private var bolumTablosu: some View {
        AnimasyonPanel {
            bolumSatiri("No.", "Şarkı", "Aşama", "Durum")
                .font(Tema.Yazi.ikincilKalin).foregroundStyle(Tema.ortaGumus)
                .accessibilityAddTraits(.isHeader)
            ForEach(bolumler) { bolum in
                Divider()
                Button { bolumuGoster(bolum) } label: {
                    bolumSatiri(bolum.kunyeMetni, bolum.baslik, PAAsamasi(rawValue: bolum.asama)?.ad ?? "bilinmiyor",
                                PADurumMetni.bolum(bolum.durum), altBaslik: bolum.altBaslik, eski: bolum.eski)
                        .font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        .padding(.vertical, Tema.Bosluk.xs).contentShape(Rectangle())
                }.dugme(.sessiz, .kucuk).disabled(oturum.bekliyor)
            }
        }
    }

    private func bolumSatiri(_ no: String, _ sarki: String, _ asama: String, _ durum: String,
                             altBaslik: String? = nil, eski: Bool = false) -> some View {
        HStack(spacing: Tema.Bosluk.m) {
            Text(verbatim: no).monospacedDigit().frame(width: 70, alignment: .leading)
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                Text(verbatim: sarki)
                if let altBaslik {
                    Text(verbatim: altBaslik).font(Tema.Yazi.kucuk).foregroundStyle(Tema.ortaGumus)
                }
                if eski { PAEskiRozeti() }
            }.frame(minWidth: 170, maxWidth: .infinity, alignment: .leading)
            Text(verbatim: asama).frame(width: 120, alignment: .leading)
            Text(verbatim: durum).frame(width: 155, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }
}
