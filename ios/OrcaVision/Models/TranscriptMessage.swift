import Foundation

/// The bridge's answer to GET /health.
struct HealthResponse: Decodable {
    let status: String
    let clients: Int?
    let tts: Bool?
}

struct TranscriptMessage: Identifiable {
    let id = UUID()
    let role: Role
    let text: String
    let timestamp = Date()

    enum Role {
        case user
        case bridge
    }
}
