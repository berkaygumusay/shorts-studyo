import Foundation
import Testing
@testable import StudyoCekirdek

/// "freed pointer was not the last allocation" çöküşünün yeniden üretimi: gerçek Task.sleep ile zaman aşımı çocuğu iptal edilir.
struct ZamanAsimiStresTestleri {
    @Test func gercekUykuIleIptalCokmez() async {
        for _ in 0..<300 {
            let gorev = Task {
                await zamanAsimliOku(zamanAsimi: .seconds(10), uyu: { try? await Task.sleep(for: $0) }) {
                    try? await Task.sleep(for: .milliseconds(Int.random(in: 0...2)))
                    return ApiSonuc<Int>.tamam(durum: 200, veri: 1)
                }
            }
            if Bool.random() { gorev.cancel() }
            _ = await gorev.value
        }
    }

    @MainActor @Test func anaAktordenGercekUykuIleIptalCokmez() async {
        for _ in 0..<300 {
            let gorev = Task { @MainActor in
                await zamanAsimliOku(zamanAsimi: .seconds(10), uyu: { try? await Task.sleep(for: $0) }) {
                    try? await Task.sleep(for: .milliseconds(Int.random(in: 0...2)))
                    return ApiSonuc<Int>.tamam(durum: 200, veri: 1)
                }
            }
            if Bool.random() { gorev.cancel() }
            _ = await gorev.value
        }
    }
}
