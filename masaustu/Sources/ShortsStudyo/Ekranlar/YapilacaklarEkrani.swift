import SwiftUI
import StudyoCekirdek

struct YapilacaklarEkrani: View {
    let model: StudyoModeli
    let git: (Rota) -> Void

    @State private var oturum: TodoOturumu
    @State private var yeni = ""

    init(model: StudyoModeli, git: @escaping (Rota) -> Void) {
        self.model = model
        self.git = git
        _oturum = State(initialValue: model.todoOturumu())
    }

    var body: some View {
        KaydirmaAlani {
            SayfaDuzeni {
                VStack(alignment: .leading, spacing: Tema.Bosluk.xl) {
                    HStack(alignment: .firstTextBaseline, spacing: Tema.Bosluk.s) {
                        Text("Yapılacaklar").font(Tema.Yazi.baslik1).foregroundStyle(Tema.parlak)
                            .accessibilityAddTraits(.isHeader)
                        Text("\(oturum.acikSayisi) açık").font(Tema.Yazi.kucuk).monospacedDigit()
                            .foregroundStyle(Tema.solukGumus)
                    }
                    if model.yetenek("todolar") { eklemeSatiri }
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
        .onChange(of: model.yetenek("todolar")) { oturum.okuma.baslat() }
        .onChange(of: model.durum) { oturum.okuma.yenile() }
    }

    private var eklenebilir: Bool {
        model.yetenek("todolar") && !oturum.yaziyor && !yeni.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var eklemeSatiri: some View {
        let metin = Binding(get: { yeni }, set: { yeni = String($0.prefix(500)) })
        return HStack(spacing: Tema.Bosluk.s) {
            TextField("", text: metin)
                .alan(yerTutucu: "örn. Kapak karesini seç", bos: yeni.isEmpty)
                .accessibilityLabel(Text(verbatim: "Yeni yapılacak"))
                .onSubmit { ekle() }
            Button("Ekle") { ekle() }
                .dugme(.birincil, .orta)
                .disabled(!eklenebilir)
        }
    }

    private func ekle() {
        guard eklenebilir else { return }
        oturum.ekle(metin: yeni, is: nil)
        yeni = ""
    }

    @ViewBuilder private func icerik(_ liste: TodoListesi) -> some View {
        let sirali = liste.ogeler.sorted { $0.sira < $1.sira }
        let aciklar = sirali.filter { !$0.bitti }
        let tamamlananlar = sirali.filter(\.bitti)

        if liste.ogeler.isEmpty && liste.oneriler.isEmpty {
            BosDurum(simge: "checklist", baslik: "Yapılacak yok", aciklama: "Üstteki alandan ekleyebilirsin.")
        } else {
            if !aciklar.isEmpty {
                VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                    SayfaBolumu(metin: "Açık işler")
                    ForEach(aciklar, id: \.kimlik) { todo in
                        TodoSatiri(todo: todo, oturum: oturum, git: git, isBasligi: isBasligi(todo),
                                   yukariEtkin: todo.kimlik != aciklar.first?.kimlik,
                                   asagiEtkin: todo.kimlik != aciklar.last?.kimlik)
                    }
                }
            }
            if !liste.oneriler.isEmpty { oneriler(liste.oneriler) }
            if !tamamlananlar.isEmpty {
                DisclosureGroup("Tamamlananlar") {
                    VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
                        ForEach(tamamlananlar, id: \.kimlik) { todo in
                            TodoSatiri(todo: todo, oturum: oturum, git: git, isBasligi: isBasligi(todo))
                        }
                    }
                }
                .disclosureGroupStyle(TemaAcilirStili())
            }
        }
    }

    private func isBasligi(_ todo: Todo) -> String? {
        guard let ad = todo.is else { return nil }
        return model.durum?.isler.first(where: { $0.ad == ad })?.baslik ?? ad
    }

    private func oneriler(_ oneriler: [TodoOnerisi]) -> some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            SayfaBolumu(metin: "Öneriler")
            Text("Durumdan türetilir; listeye eklenince kalıcı olur.")
                .font(Tema.Yazi.kucuk).foregroundStyle(Tema.solukGumus)
            ForEach(Array(oneriler.enumerated()), id: \.offset) { _, oneri in
                HStack(spacing: Tema.Bosluk.m) {
                    Image(systemName: oneriSimgesi(oneri.tur)).font(Tema.Yazi.simge14)
                        .foregroundStyle(Tema.acik).frame(width: Tema.Boy.simgeSutunu)
                        .accessibilityHidden(true)
                    Text(verbatim: oneri.metin).font(Tema.Yazi.govde).foregroundStyle(Tema.acik)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if let ad = oneri.is {
                        Button("İşi aç") { git(.isKaydi(ad)) }.dugme(.sessiz, .kucuk)
                    }
                    Button("Listeye ekle") { oturum.oneriyiTodoYap(oneri) }
                        .dugme(.ikincil, .kucuk)
                        .disabled(oturum.yaziyor)
                }
                .padding(Tema.Bosluk.m)
                .yukseltiKabi()
            }
        }
    }

    private func oneriSimgesi(_ tur: String) -> String {
        switch tur {
        case "metin_onayi": "text.badge.checkmark"
        case "gecici_muzik": "music.note"
        case "izin_istenmedi": "person.badge.key"
        case "kontrol_uyari": "exclamationmark.triangle"
        case "kare_uyarisi": "photo"
        default: "lightbulb"
        }
    }
}

private struct TodoSatiri: View {
    private enum Kip { case normal, duzenleme, silme }

    let todo: Todo
    let oturum: TodoOturumu
    let git: (Rota) -> Void
    let isBasligi: String?
    var yukariEtkin = false
    var asagiEtkin = false

    @State private var kip = Kip.normal
    @State private var taslak = ""

    private var duzenlenenMetin: String { taslak.trimmingCharacters(in: .whitespacesAndNewlines) }

    var body: some View {
        VStack(alignment: .leading, spacing: Tema.Bosluk.s) {
            HStack(spacing: Tema.Bosluk.m) {
                onayKutusu
                VStack(alignment: .leading, spacing: Tema.Bosluk.xs) {
                    if kip == .duzenleme {
                        duzenleyici
                    } else {
                        Text(verbatim: todo.metin).font(Tema.Yazi.govde)
                            .foregroundStyle(todo.bitti ? Tema.solukGumus : Tema.acik)
                            .strikethrough(todo.bitti)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    if let ad = todo.is, let isBasligi {
                        Button { git(.isKaydi(ad)) } label: {
                            Label(isBasligi, systemImage: "film").lineLimit(1)
                        }
                        .dugme(.sessiz, .kucuk)
                        .help(isBasligi)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if kip == .normal { eylemler }
            }
            if kip == .silme { silmeOnayi }
        }
        .padding(Tema.Bosluk.m)
        .yukseltiKabi()
        .onChange(of: todo.metin) { _, yeni in
            if kip == .duzenleme, yeni == duzenlenenMetin { kip = .normal }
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
            .frame(width: Tema.Boy.onayKutusu, height: Tema.Boy.onayKutusu)
            .contentShape(Rectangle())
        }
        .buttonStyle(KartDugmeStili()).focusEffectDisabled()
        .disabled(oturum.yaziyor || kip != .normal)
        .accessibilityLabel(Text(verbatim: todo.metin))
        .accessibilityValue(Text(verbatim: todo.bitti ? "tamamlandı" : "açık"))
        .accessibilityAddTraits(.isToggle)
    }

    private var duzenleyici: some View {
        let metin = Binding(get: { taslak }, set: { taslak = String($0.prefix(500)) })
        return HStack(spacing: Tema.Bosluk.s) {
            TextField("", text: metin)
                .alan().disabled(oturum.metinKaydi.bekliyor)
                .accessibilityLabel(Text(verbatim: "Yapılacak metni"))
            Button("Kaydet") {
                if duzenlenenMetin == todo.metin {
                    kip = .normal
                } else {
                    oturum.metniDegistir(todo, duzenlenenMetin)
                }
            }
            .dugme(.ikincil, .kucuk)
            .disabled(oturum.yaziyor || duzenlenenMetin.isEmpty)
            Button("Vazgeç") { kip = .normal }.dugme(.sessiz, .kucuk).disabled(oturum.metinKaydi.bekliyor)
        }
    }

    private var eylemler: some View {
        HStack(spacing: Tema.Bosluk.xs) {
            if !todo.bitti {
                tasiDugmesi(yukari: true, etkin: yukariEtkin)
                tasiDugmesi(yukari: false, etkin: asagiEtkin)
                Button("Düzenle") {
                    taslak = todo.metin
                    kip = .duzenleme
                }
                .dugme(.sessiz, .kucuk)
            }
            Button("Sil") { kip = .silme }.dugme(.tehlike, .kucuk)
        }
        .disabled(oturum.yaziyor)
    }

    private func tasiDugmesi(yukari: Bool, etkin: Bool) -> some View {
        let etiket = yukari ? "Yukarı taşı" : "Aşağı taşı"
        return Button { oturum.tasi(todo, yukari: yukari) } label: {
            Image(systemName: yukari ? "chevron.up" : "chevron.down")
        }
        .dugme(.simge, .kucuk)
        .disabled(!etkin)
        .accessibilityLabel(Text(verbatim: etiket))
        .help(etiket)
    }

    private var silmeOnayi: some View {
        HStack(spacing: Tema.Bosluk.s) {
            Text("Bu yapılacak silinir.").font(Tema.Yazi.ikincil).foregroundStyle(Tema.acik)
            Spacer(minLength: Tema.Bosluk.s)
            Button("Vazgeç") { kip = .normal }.dugme(.sessiz, .kucuk)
            Button("Sil") {
                oturum.sil(todo)
                kip = .normal
            }
            .dugme(.tehlike, .kucuk)
            .disabled(oturum.yaziyor)
        }
        .padding(.top, Tema.Bosluk.s)
    }
}
