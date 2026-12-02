import Testing
import StudyoCekirdek

struct MuzikKitapligiYardimcilariTestleri {
    @Test func dalgaTepeleriniKovalaraAyirirVeNormalizeEder() {
        let ornekler: [(ornekler: [Float], kova: Int, beklenen: [Float])] = [
            ([], 120, []),
            ([1, -4, 2], 1, [1]),
            ([1, 2, 3, 4], 2, [0.5, 1]),
            ([-2, -4, -8, -1], 2, [0.5, 1]),
            ([0, 0], 2, [0, 0]),
            ([1], 0, [])
        ]
        for ornek in ornekler {
            #expect(tepeDegerleri(ornek.ornekler, kova: ornek.kova) == ornek.beklenen)
        }
    }

    @Test func gelenDosyaAdiIlkBosEkiSecer() {
        let ornekler: [(istenen: String, mevcut: Set<String>, beklenen: String)] = [
            ("ses.wav", [], "ses.wav"),
            ("ses.wav", ["ses.wav"], "ses-2.wav"),
            ("ses.mp3", ["ses.mp3", "ses-2.mp3"], "ses-3.mp3"),
            ("ses", ["ses"], "ses-2"),
            ("Ses.M4A", ["ses.m4a"], "Ses-2.M4A"),
            ("tema.v2.flac", ["tema.v2.flac"], "tema.v2-2.flac")
        ]
        for ornek in ornekler {
            #expect(gelenDosyaAdi(ornek.istenen, mevcut: ornek.mevcut) == ornek.beklenen)
        }
    }

    @Test func muzikDosyasiSunucuylaAyniUzantiVeBoyutSiniriniKullanir() {
        let uygun = ["wav", "mp3", "m4a", "aiff", "flac"]
        for uzanti in uygun + uygun.map({ $0.uppercased() }) {
            #expect(muzikDosyasiUygunMu(uzanti: uzanti, boyut: 100_000_000))
            #expect(!muzikDosyasiUygunMu(uzanti: uzanti, boyut: 100_000_001))
        }
        for uzanti in ["mp4", "exe", ""] {
            #expect(!muzikDosyasiUygunMu(uzanti: uzanti, boyut: 1))
        }
        #expect(!muzikDosyasiUygunMu(uzanti: "wav", boyut: -1))
    }
}
