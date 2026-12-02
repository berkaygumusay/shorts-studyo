import SwiftUI
import StudyoCekirdek

struct YapilacaklarEkrani: View {
    let model: StudyoModeli
    let oturum: TodoOturumu
    let bolumler: KenarBolumleri
    let git: (Rota) -> Void

    @State private var secim: String?

    var body: some View {
        KaydirmaAlani {
            SayfaDuzeni {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                    HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.m) {
                        Text("Yapılacaklar").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                            .accessibilityAddTraits(.isHeader)
                        if oturum.okuma.deger != nil {
                            Text("\(oturum.acikSayisi) açık").font(Tema.Yazi.ikincil).monospacedDigit()
                                .foregroundStyle(Tema.ortaGumus)
                        }
                    }
                    if model.yetenek("todolar") { eklemeCubugu }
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
    }

    private var eklemeCubugu: some View {
        let isler = todoIsleriEnYeniOnce(model.durum?.isler ?? [])
        let secili = isler.first { $0.ad == secim }
        return TodoEklemeAlani(oturum: oturum, isAdi: secili?.ad, yerTutucu: "Yeni yapılacak…") {
            Menu {
                Button("Videoya bağlama") { secim = nil }
                ForEach(isler, id: \.ad) { kayit in
                    Button { secim = kayit.ad } label: { Text(verbatim: kayit.baslik) }
                }
            } label: {
                HStack(spacing: Tema.Bosluk.s) {
                    Image(systemName: "film")
                    Text(verbatim: secili?.baslik ?? "Videoya bağlama").lineLimit(1)
                    Image(systemName: "chevron.down").font(Tema.Yazi.simge13)
                }
                .font(Tema.Yazi.ikincilKalin)
                .foregroundStyle(Tema.acik)
                .padding(.horizontal, Tema.Bosluk.s)
                .frame(maxWidth: Tema.Boy.todoBagEnCok)
                .frame(height: Tema.Boy.dugmeOrta)
                .background(Tema.yuzey2, in: RoundedRectangle(cornerRadius: Tema.Kose.kontrol))
            }
            .menuStyle(.borderlessButton)
            .menuIndicator(.hidden)
            .fixedSize()
            .accessibilityLabel(Text(verbatim: "Video bağlantısı"))
            .accessibilityValue(Text(verbatim: secili?.baslik ?? "Bağsız"))
            .help(Text(verbatim: secili?.baslik ?? "Yapılacağı bir videoya bağla"))
        }
        .padding(Tema.Bosluk.m)
        .yukseltiKabi()
    }

    @ViewBuilder private func icerik(_ liste: TodoListesi) -> some View {
        let gruplar = todoGruplari(liste: liste, isler: model.durum?.isler ?? [])
        let siraliAciklar = liste.ogeler.filter { !$0.bitti }.sorted { $0.sira < $1.sira }
        let tamamlananSayisi = gruplar.reduce(0) { $0 + $1.tamamlananlar.count }

        if gruplar.isEmpty {
            Text("Henüz yapılacak yok; üstteki alandan ekleyebilirsin.")
                .font(Tema.Yazi.govde).foregroundStyle(Tema.ortaGumus)
                .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            ForEach(gruplar.filter { $0.acikSayisi > 0 }) { grup in
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    grupBasligi(grup)
                    ForEach(grup.aciklar, id: \.kimlik) { todo in
                        TodoSatiri(todo: todo, oturum: oturum,
                                   yukariEtkin: todo.kimlik != siraliAciklar.first?.kimlik,
                                   asagiEtkin: todo.kimlik != siraliAciklar.last?.kimlik)
                    }
                    TodoOneriSatirlari(oneriler: grup.oneriler, oturum: oturum)
                }
            }
            if tamamlananSayisi > 0 {
                DisclosureGroup("Tamamlananlar (\(tamamlananSayisi))") {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.m) {
                        ForEach(gruplar.filter { !$0.tamamlananlar.isEmpty }) { grup in
                            VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                                grupBasligi(grup)
                                ForEach(grup.tamamlananlar, id: \.kimlik) { todo in
                                    TodoSatiri(todo: todo, oturum: oturum)
                                }
                            }
                        }
                    }
                }
                .disclosureGroupStyle(TemaAcilirStili())
            }
        }
    }

    @ViewBuilder private func grupBasligi(_ grup: TodoGrubu) -> some View {
        if let ad = grup.isAdi {
            let baslik = grup.kayit?.baslik ?? ad
            Button { git(.isKaydi(ad)) } label: {
                HStack(spacing: Tema.Bosluk.m) {
                    if let kare = bolumler.tumu.first(where: { $0.rota == .isKaydi(ad) })?.kare {
                        AnaKare(model: model, kaynak: kare, etiket: baslik, oran: 1)
                            .frame(width: Tema.Boy.todoKapak, height: Tema.Boy.todoKapak)
                            .accessibilityHidden(true)
                    } else {
                        Image(systemName: "film").foregroundStyle(Tema.ortaGumus)
                            .frame(width: Tema.Boy.todoKapak, height: Tema.Boy.todoKapak)
                            .accessibilityHidden(true)
                    }
                    Text(verbatim: baslik).font(Tema.Yazi.govdeKalin).foregroundStyle(Tema.parlak)
                        .lineLimit(1)
                    if let kayit = grup.kayit {
                        Text(verbatim: asamaBasligi(kayit.asama))
                            .font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus).lineLimit(1)
                            .fixedSize()
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.right").font(Tema.Yazi.simge13).foregroundStyle(Tema.acik)
                        .accessibilityHidden(true)
                }
                .padding(.horizontal, Tema.Bosluk.s)
                .contentShape(Rectangle())
            }
            .buttonStyle(KartDugmeStili()).focusEffectDisabled()
            .accessibilityAddTraits(.isHeader)
            .help(Text(verbatim: "\(baslik) videosunu aç"))
        } else {
            SayfaBolumu(metin: "Genel")
        }
    }

    private func asamaBasligi(_ asama: Asama) -> String {
        switch asama {
        case .hazirlik: "Hazırlık"
        case .metinOnayi: "Metin onayı"
        case .uretim: "Üretim"
        case .bitti: "Bitti"
        }
    }
}

struct TodoEklemeAlani<Secici: View>: View {
    let oturum: TodoOturumu
    let isAdi: String?
    let yerTutucu: String
    @ViewBuilder let secici: () -> Secici

    @State private var yeni = ""
    @FocusState private var alanda: Bool

    private var eklenebilir: Bool {
        !oturum.yaziyor && !yeni.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    var body: some View {
        let metin = Binding(get: { yeni }, set: { yeni = String($0.prefix(500)) })
        HStack(spacing: Tema.Bosluk.s) {
            TextField("", text: metin)
                .alan(yerTutucu: yerTutucu, bos: yeni.isEmpty, yukseklik: Tema.Boy.dugmeOrta, odak: $alanda)
                .frame(maxWidth: .infinity)
                .accessibilityLabel(Text(verbatim: yerTutucu))
                .onSubmit(ekle)
            secici()
            Button(action: ekle) { Label("Ekle", systemImage: "plus") }
                .dugme(.birincil, .orta)
                .disabled(!eklenebilir)
        }
    }

    private func ekle() {
        guard eklenebilir else { return }
        oturum.ekle(metin: yeni, is: isAdi)
        yeni = ""
        alanda = true
    }
}

struct TodoOneriSatirlari: View {
    let oneriler: [TodoOnerisi]
    let oturum: TodoOturumu

    var body: some View {
        ForEach(Array(oneriler.enumerated()), id: \.offset) { _, oneri in
            VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                HStack(spacing: Tema.Bosluk.s) {
                    Rozet(metin: "Öneri", simge: "lightbulb")
                        .help(Text(verbatim: "Durumdan türetilir; listeye eklenince kalıcı olur."))
                    Text(verbatim: oneri.metin).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    Button("Listeye ekle") { oturum.oneriyiTodoYap(oneri) }
                        .dugme(.ikincil, .kucuk)
                        .fixedSize()
                        .disabled(oturum.yaziyor)
                }
                if let aciklama = todoOneriAciklamasi(oneri.tur) {
                    Text(verbatim: aciklama).font(Tema.Yazi.ikincil).foregroundStyle(Tema.ortaGumus)
                        .lineLimit(1)
                        .help(Text(verbatim: aciklama))
                }
            }
            .padding(Tema.Bosluk.m)
            .yukseltiKabi()
        }
    }
}

struct TodoSatiri: View {
    private enum Kip { case normal, duzenleme, silme }
    private enum Odak: Hashable { case onay, duzenle, sil, vazgec }

    let todo: Todo
    let oturum: TodoOturumu
    var yukariEtkin = false
    var asagiEtkin = false
    var panel = false

    @Environment(\.zorlaHal) private var zorla
    @FocusState private var odak: Odak?
    @FocusState private var metinOdakta: Bool
    @State private var uzerinde = false
    @State private var kip = Kip.normal
    @State private var taslak = ""

    private var duzenlenenMetin: String { taslak.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var eylemlerGorunur: Bool { panel || uzerinde || odak != nil || zorla == .hover || zorla == .odak }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.m) {
                onayKutusu
                if kip == .duzenleme {
                    duzenleyici
                } else {
                    Text(verbatim: todo.metin).font(Tema.Yazi.govde)
                        .foregroundStyle(todo.bitti ? Tema.ortaGumus : Tema.acik)
                        .strikethrough(todo.bitti)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                if kip == .normal { eylemler }
            }
            if kip == .silme { silmeOnayi }
        }
        .padding(Tema.Bosluk.m)
        .yukseltiKabi()
        .onHover { uzerinde = $0 }
        .contextMenu { tasiEylemleri }
        .accessibilityActions {
            tasiEylemleri
            if !panel && !eylemlerGorunur && kip == .normal && !oturum.yaziyor {
                if !todo.bitti { Button("Düzenle", action: duzenlemeyiAc) }
                Button("Sil", action: silmeyiSor)
            }
        }
        .onChange(of: todo.metin) { _, metin in
            if kip == .duzenleme, metin == duzenlenenMetin { normaleDon() }
        }
    }

    private var onayKutusu: some View {
        let sekil = RoundedRectangle(cornerRadius: Tema.Kose.tus)
        return Button { oturum.bittiDegistir(todo) } label: {
            ZStack {
                if todo.bitti {
                    sekil.fill(Tema.metal)
                    Image(systemName: "checkmark").font(Tema.Yazi.onayIsareti).foregroundStyle(Tema.siyahMetin)
                        .accessibilityHidden(true)
                } else {
                    sekil.fill(Tema.yuzey2)
                    sekil.strokeBorder(Tema.cizgiBelirgin, lineWidth: Tema.Boy.alanCerceve)
                }
            }
            .frame(width: Tema.Boy.todoOnayKutusu, height: Tema.Boy.todoOnayKutusu)
            .contentShape(Rectangle())
        }
        .buttonStyle(KartDugmeStili()).focusEffectDisabled()
        .focused($odak, equals: .onay)
        .disabled(oturum.yaziyor || kip != .normal)
        .accessibilityLabel(Text(verbatim: todo.metin))
        .accessibilityValue(Text(verbatim: todo.bitti ? "tamamlandı" : "açık"))
        .accessibilityAddTraits(.isToggle)
    }

    private var duzenleyici: some View {
        let metin = Binding(get: { taslak }, set: { taslak = String($0.prefix(500)) })
        return HStack(spacing: Tema.Bosluk.s) {
            TextField("", text: metin)
                .modifier(AlanBicimi(odak: $metinOdakta)).disabled(oturum.metinKaydi.bekliyor)
                .accessibilityLabel(Text(verbatim: "Yapılacak metni"))
            Button("Kaydet") {
                if duzenlenenMetin == todo.metin {
                    normaleDon()
                } else {
                    oturum.metniDegistir(todo, duzenlenenMetin)
                }
            }
            .dugme(.ikincil, .kucuk)
            .disabled(oturum.yaziyor || duzenlenenMetin.isEmpty)
            Button("Vazgeç", action: normaleDon).dugme(.sessiz, .kucuk).disabled(oturum.metinKaydi.bekliyor)
        }
    }

    private var eylemler: some View {
        HStack(spacing: Tema.Bosluk.xs) {
            if !panel && !todo.bitti {
                Button(action: duzenlemeyiAc) { Label("Düzenle", systemImage: "pencil") }
                    .dugme(.sessiz, .kucuk)
                    .focused($odak, equals: .duzenle)
            }
            Button(action: silmeyiSor) { Label("Sil", systemImage: "trash") }
                .dugme(.tehlike, .kucuk)
                .focused($odak, equals: .sil)
        }
        .fixedSize()
        .disabled(oturum.yaziyor)
        .opacity(eylemlerGorunur ? 1 : 0)
        .allowsHitTesting(eylemlerGorunur)
        .accessibilityHidden(!eylemlerGorunur)
        .hareket(deger: eylemlerGorunur, azaltincaDurgun: true)
    }

    @ViewBuilder private var tasiEylemleri: some View {
        if !panel && !todo.bitti && kip == .normal && !oturum.yaziyor {
            if yukariEtkin { Button("Yukarı taşı") { oturum.tasi(todo, yukari: true) } }
            if asagiEtkin { Button("Aşağı taşı") { oturum.tasi(todo, yukari: false) } }
        }
    }

    private var silmeOnayi: some View {
        HStack(spacing: Tema.Bosluk.s) {
            Text("Bu yapılacak silinir.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
            Spacer(minLength: Tema.Bosluk.s)
            Button("Vazgeç", action: normaleDon).dugme(.sessiz, .kucuk)
                .focused($odak, equals: .vazgec)
            Button("Sil") {
                oturum.sil(todo)
                normaleDon()
            }
            .dugme(.tehlike, .kucuk)
            .disabled(oturum.yaziyor)
        }
        .padding(.top, Tema.Bosluk.s)
    }

    private func duzenlemeyiAc() {
        taslak = todo.metin
        kip = .duzenleme
        metinOdakta = true
    }

    private func silmeyiSor() {
        kip = .silme
        odak = .vazgec
    }

    private func normaleDon() {
        kip = .normal
        metinOdakta = false
        odak = .onay
    }
}
