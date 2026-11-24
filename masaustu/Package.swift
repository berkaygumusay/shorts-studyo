// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "ShortsStudyo",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "ShortsStudyo", targets: ["ShortsStudyo"]),
        .library(name: "StudyoCekirdek", targets: ["StudyoCekirdek"]),
    ],
    targets: [
        .target(name: "StudyoCekirdek"),
        .executableTarget(name: "ShortsStudyo", dependencies: ["StudyoCekirdek"]),
        .testTarget(name: "ShortsStudyoTests", dependencies: ["ShortsStudyo", "StudyoCekirdek"]),
        .testTarget(name: "StudyoCekirdekTests", dependencies: ["StudyoCekirdek"], exclude: ["Sahte"]),
    ],
    swiftLanguageModes: [.v5]
)
