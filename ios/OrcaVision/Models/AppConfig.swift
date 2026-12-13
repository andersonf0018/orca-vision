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

/// Finds the wake word at the start of what was heard.
enum WakeWord {
    private static let greetings: Set<String> = ["hey", "hei", "ei", "ey", "hi", "oi", "ola", "ok", "okay", "e", "rei", "ray", "hay", "ai", "ie"]

    private static func words(_ s: String) -> [String] {
        s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil)
            .lowercased()
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { !$0.isEmpty }
    }

    private static func distance(_ a: String, _ b: String) -> Int {
        let a = Array(a), b = Array(b)
        var row = Array(0...b.count)
        for i in 0..<a.count {
            var previous = row[0]
            row[0] = i + 1
            for j in 0..<b.count {
                let current = row[j + 1]
                row[j + 1] = min(row[j + 1] + 1, row[j] + 1, previous + (a[i] == b[j] ? 0 : 1))
                previous = current
            }
        }
        return row[b.count]
    }

    /// What was said after the last "hey <wake word>" in the text: "" when nothing followed yet,
    /// nil when the wake word is not there. At the very start the greeting is optional ("Orca, ...");
    /// in the middle of other speech it is required, so talking about orcas does not wake the app.
    /// One letter of slack, because speech recognition writes "Orca" as "orka" or "horca".
    static func request(after wakeWord: String, in text: String) -> String? {
        let wake = words(wakeWord)
        guard !wake.isEmpty else { return text }
        let original = text.split(whereSeparator: { $0.isWhitespace }).map(String.init)
        let flat = original.map { words($0).joined() }
        let wanted = wake.joined(separator: " ")
        guard flat.count >= wake.count else { return nil }
        for i in stride(from: flat.count - wake.count, through: 0, by: -1) {
            let heard = flat[i..<(i + wake.count)].joined(separator: " ")
            guard distance(heard, wanted) <= (wanted.count >= 4 ? 1 : 0) else { continue }
            guard i == 0 || greetings.contains(flat[i - 1]) else { continue }
            return original[(i + wake.count)...].joined(separator: " ")
        }
        return nil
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
    /// With this on, speech is acted on only when it starts with the wake word
    /// ("Hey Orca, ..."), or comes right after the app spoke or the mic was tapped.
    var wakeWordEnabled: Bool = true
    var wakeWord: String = "Orca"
    /// Off: in glasses mode the app uses only the glasses' microphone and speakers, and their
    /// camera stays free for photos and video. On: the app streams the glasses' camera.
    var glassesCameraEnabled: Bool = false

    init() {}

    /// Settings saved by an older build keep working when a field is added.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = AppConfig()
        bridgeHost = try c.decodeIfPresent(String.self, forKey: .bridgeHost) ?? d.bridgeHost
        bridgePort = try c.decodeIfPresent(Int.self, forKey: .bridgePort) ?? d.bridgePort
        bridgeToken = try c.decodeIfPresent(String.self, forKey: .bridgeToken) ?? d.bridgeToken
        videoFrameInterval = try c.decodeIfPresent(TimeInterval.self, forKey: .videoFrameInterval) ?? d.videoFrameInterval
        videoJPEGQuality = try c.decodeIfPresent(Double.self, forKey: .videoJPEGQuality) ?? d.videoJPEGQuality
        speechPauseThreshold = try c.decodeIfPresent(TimeInterval.self, forKey: .speechPauseThreshold) ?? d.speechPauseThreshold
        elevenLabsAPIKey = try c.decodeIfPresent(String.self, forKey: .elevenLabsAPIKey) ?? d.elevenLabsAPIKey
        elevenLabsVoiceId = try c.decodeIfPresent(String.self, forKey: .elevenLabsVoiceId) ?? d.elevenLabsVoiceId
        wakeWordEnabled = try c.decodeIfPresent(Bool.self, forKey: .wakeWordEnabled) ?? d.wakeWordEnabled
        wakeWord = try c.decodeIfPresent(String.self, forKey: .wakeWord) ?? d.wakeWord
        glassesCameraEnabled = try c.decodeIfPresent(Bool.self, forKey: .glassesCameraEnabled) ?? d.glassesCameraEnabled
    }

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
