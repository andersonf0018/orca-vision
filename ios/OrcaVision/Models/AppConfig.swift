import Foundation

/// The language the app listens and speaks in, and reports to the bridge.
/// Empty setting = follow the phone (iOS Settings > General > Language & Region).
enum SpeechLanguage {
    static let storageKey = "speechLanguage"
    static let choices: [(tag: String, name: String)] = [("", "Same as iPhone"), ("en-US", "English"), ("pt-BR", "Português (Brasil)")]

    static var current: String {
        let chosen = UserDefaults.standard.string(forKey: storageKey) ?? ""
        return chosen.isEmpty ? (Locale.preferredLanguages.first ?? "en-US") : chosen
    }
}

/// Where the bridge is, and how the app captures and speaks.
struct AppConfig: Codable {
    var bridgeHost: String = "localhost"
    var bridgePort: Int = 18790
    var bridgeToken: String = ""
    var videoFrameInterval: TimeInterval = 1.0
    var videoJPEGQuality: Double = 0.85
    var speechPauseThreshold: TimeInterval = 1.5
    var elevenLabsAPIKey: String = ""
    var elevenLabsVoiceId: String = "21m00Tcm4TlvDq8ikWAM" // Rachel (default)

    var baseURL: URL {
        URL(string: "http://\(bridgeHost):\(bridgePort)") ?? URL(string: "http://localhost:18790")!
    }

    var wsURL: URL {
        var comps = URLComponents()
        comps.scheme = "ws"
        comps.host = bridgeHost
        comps.port = bridgePort
        comps.path = "/ws"
        if !bridgeToken.isEmpty {
            comps.queryItems = [URLQueryItem(name: "token", value: bridgeToken)]
        }
        return comps.url ?? URL(string: "ws://localhost:18790/ws")!
    }

    var healthURL: URL { baseURL.appendingPathComponent("health") }

    // MARK: - Persistence

    private static let storageKey = "OrcaVisionConfig"

    func save() {
        if let data = try? JSONEncoder().encode(self) {
            UserDefaults.standard.set(data, forKey: Self.storageKey)
        }
    }

    static func load() -> AppConfig {
        guard let data = UserDefaults.standard.data(forKey: storageKey),
              let config = try? JSONDecoder().decode(AppConfig.self, from: data) else {
            return AppConfig()
        }
        return config
    }
}
