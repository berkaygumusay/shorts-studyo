import Foundation
import Testing
@testable import StudyoCekirdek

struct EtiketTestleri {
    @Test func boyut_bicimi() {
        #expect(boyutBicimi(5_583_457_484) == "5,6 GB")
        #expect(boyutBicimi(1_000_000_000) == "1,0 GB")
        #expect(boyutBicimi(480_000_000) == "480 MB")
        #expect(boyutBicimi(12_000) == "12 KB")
        #expect(boyutBicimi(500) == "500 B")
        #expect(boyutBicimi(-1) == "0 B")
    }

    @Test func kesifEtiketleri() {
        #expect(kesifEtiketi(.calisiyor) == "çalışıyor")
        #expect(kesifEtiketi(.oyunBekliyor) == "oyun seçimi")
        #expect(kesifEtiketi(.turBekliyor) == "tür seçimi")
        #expect(kesifEtiketi(.taraniyor) == "taranıyor")
        #expect(kesifEtiketi(.konuBekliyor) == "konu seçimi")
        #expect(kesifEtiketi(.hata) == "hata")
    }

    @Test func isEtiketleri() {
        #expect(isEtiketi(durum: .bitti, asama: .bitti) == "paketlendi")
        #expect(isEtiketi(durum: .sirada, asama: .uretim) == "sırada")
        #expect(isEtiketi(durum: .bekliyor, asama: .metinOnayi) == "metin onayı")
        #expect(isEtiketi(durum: .bekliyor, asama: .hazirlik) == "bekliyor")
        #expect(isEtiketi(durum: .calisiyor, asama: .uretim) == "üretimde")
        #expect(isEtiketi(durum: .calisiyor, asama: .hazirlik) == "hazırlıkta")
        #expect(isEtiketi(durum: .calisiyor, asama: .metinOnayi) == "hazırlıkta")
        #expect(isEtiketi(durum: .hata, asama: .uretim) == "hata")
        #expect(isEtiketi(durum: .goruntuYetersiz, asama: .hazirlik) == "görüntü yetersiz")
        #expect(isEtiketi(durum: .durduruldu, asama: .uretim) == "durduruldu")
        #expect(isEtiketi(durum: .yarida, asama: .uretim) == "yarıda")
    }

    @Test func isaretEslemeleri() {
        #expect(kesifIsareti(.calisiyor) == .suruyor)
        #expect(kesifIsareti(.taraniyor) == .suruyor)
        for d in [KesifDurumu.oyunBekliyor, .turBekliyor, .konuBekliyor] { #expect(kesifIsareti(d) == .bekliyor && kesifIsareti(d).sembol == "◌") }
        #expect(kesifIsareti(.hata) == .hata)

        #expect(isIsareti(.calisiyor).sembol == "◐")
        for d in [IsDurumu.sirada, .bekliyor, .durduruldu, .yarida] { #expect(isIsareti(d) == .bekliyor && isIsareti(d).sembol == "◌") }
        #expect(isIsareti(.bitti) == .bitti && isIsareti(.bitti).sembol == "●")
        #expect(isIsareti(.hata).sembol == "✕")
        #expect(isIsareti(.goruntuYetersiz).sembol == "✕")

        #expect(adimIsareti(.bitti, hatali: false).sembol == "✓")
        #expect(adimIsareti(.suruyor, hatali: false).sembol == "◐")
        #expect(adimIsareti(.bekliyor, hatali: false).sembol == "○")
        #expect(adimIsareti(.hata, hatali: false).sembol == "✕")
        #expect(adimIsareti(.bitti, hatali: true).sembol == "✕")
        #expect(adimIsareti(.bekliyor, hatali: true) == .hata)

        #expect(iddiaIsareti(.kanit).sembol == "●")
        #expect(iddiaIsareti(.bilinmiyor).sembol == "◌")
    }

    @Test func sembolVeErisilebilirlik() {
        let beklenen: [(DurumIsareti, String, String)] = [
            (.kanit, "●", "kanıt var"), (.bilinmiyor, "◌", "bilinmiyor"), (.suruyor, "◐", "sürüyor"),
            (.bekliyor, "◌", "bekliyor"), (.bitti, "●", "bitti"), (.tamam, "✓", "tamam"), (.henuzDegil, "○", "henüz değil"), (.hata, "✕", "hata"),
        ]
        for (i, s, e) in beklenen {
            #expect(i.sembol == s)
            #expect(i.erisilebilirlik == e)
            #expect(i.kirmizi == (i == .hata))
        }
    }

    @Test func adim_adlari_2c() {
        let beklenen: [Adim: String] = [
            .onay: "Konu onayı", .topla: "İndirme ve döküm", .metin: "Metin", .seslendir: "Seslendirme", .sik: "Sessizlik kırpma",
            .zaman: "Zamanlama", .muzik: "Geçici müzik", .kurgu: "Kurgu", .kur: "Render", .kontrol: "Kontrol", .paket: "Paket",
            .temizlik: "Temizlik",
        ]
        #expect(ADIM_SIRASI == [.onay, .topla, .metin, .seslendir, .sik, .zaman, .muzik, .kurgu, .kur, .kontrol, .paket, .temizlik])
        for a in ADIM_SIRASI { #expect(adimAdi(a) == beklenen[a]) }
        #expect(DISK_ESIGI_GB == 2.0)
    }

    @Test func kilit_iletisi_yeniden_baslat_demez() {
        #expect(KILIT_PERDESI_ILETISI == "kanallar/easter-egg-lab/isler/.arayuz.kilitli dosyasını incele, sil, sonra aç")
        #expect(!KILIT_PERDESI_ILETISI.lowercased().contains("yeniden"))
        #expect(!KILIT_PERDESI_ILETISI.lowercased().contains("başlat"))
        #expect(CIKIS_SORUSU == "Üretim sürüyor; çıkarsan iş yarıda kalır. Yine de çık?")
    }

    @Test func iso_tarih_kesirli_ve_kesirsiz() {
        #expect(isoTarih("2026-11-05T06:05:03.250Z") != nil)
        #expect(isoTarih("2026-11-05T06:05:03Z") != nil)
        #expect(isoTarih("dün") == nil)
    }

    @Test func tarihBicimiYerelSaatTurkce() {
        let utc = TimeZone(identifier: "UTC")!
        let ist = TimeZone(identifier: "Europe/Istanbul")!
        #expect(tarihBicimi("2026-11-05T06:05:03.000Z", saatDilimi: utc) == "05.11.2026 06:05:03")
        #expect(tarihBicimi("2026-11-05T06:05:03.000Z", saatDilimi: ist) == "05.11.2026 09:05:03")
        #expect(tarihBicimi("2026-11-05T06:05:03Z", saatDilimi: ist) == "05.11.2026 09:05:03")
        #expect(tarihBicimi("dün") == "dün")
    }

    @Test func baslikBolAnaVeAltBasligiAyirir() {
        let isBasligi = baslikBol("RDR2 gizemi · RDR2 · Gizem")
        #expect(isBasligi.ana == "RDR2 gizemi")
        #expect(isBasligi.alt == "RDR2, Gizem")

        let paketBasligi = baslikBol("bigfoot · 21.11.2026")
        #expect(paketBasligi.ana == "bigfoot")
        #expect(paketBasligi.alt == "21.11.2026")

        let tekBaslik = baslikBol("tek")
        #expect(tekBaslik.ana == "tek")
        #expect(tekBaslik.alt == nil)
    }
}
