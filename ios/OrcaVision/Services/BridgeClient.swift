import Foundation

/// The WebSocket connection to the orca-vision bridge on the Mac.
///
/// Out:  {"id", "text", "source", "lang", "image"?}
/// In:   {"type": "status", "status": "connected"}
///       {"type": "reply", "text", "audio_url"?}
class BridgeClient: NSObject, ObservableObject, URLSessionWebSocketDelegate {
    @Published var isConnected: Bool = false

    var onReply: ((String, String?) -> Void)?    // (text, audio URL?)
    var onConnect: (() -> Void)?
    var onDisconnect: (() -> Void)?

    private var webSocket: URLSessionWebSocketTask?
    private var urlSession: URLSession?
    private var config: AppConfig
    private var reconnectAttempts = 0
    private var isManualDisconnect = false
    private var pingTimer: Timer?

    init(config: AppConfig) {
        self.config = config
        super.init()
    }

    func updateConfig(_ config: AppConfig) {
        self.config = config
    }

    // MARK: - Connection

    func connect() {
        isManualDisconnect = false
        reconnectAttempts = 0
        openSocket()
    }

    func disconnect() {
        isManualDisconnect = true
        closeSocket()
        isConnected = false
        onDisconnect?()
    }

    /// Only one socket is ever open: the previous one is closed first.
    private func openSocket() {
        closeSocket()
        print("[Bridge] Connecting to \(config.bridgeHost):\(config.bridgePort)")

        let session = URLSession(configuration: .default, delegate: self, delegateQueue: .main)
        var request = URLRequest(url: config.wsURL)
        if !config.bridgeToken.isEmpty {
            request.setValue("Bearer \(config.bridgeToken)", forHTTPHeaderField: "Authorization")
        }
        let task = session.webSocketTask(with: request)
        urlSession = session
        webSocket = task
        task.resume()
        receive(on: task)
    }

    private func closeSocket() {
        pingTimer?.invalidate()
        pingTimer = nil
        let old = webSocket
        webSocket = nil
        old?.cancel(with: .goingAway, reason: nil)
        urlSession?.invalidateAndCancel()
        urlSession = nil
    }

    private func receive(on task: URLSessionWebSocketTask) {
        task.receive { [weak self] result in
            DispatchQueue.main.async {
                // A socket we already replaced has nothing more to say.
                guard let self, task === self.webSocket else { return }
                switch result {
                case .success(.string(let text)):
                    self.handle(text)
                    self.receive(on: task)
                case .success(.data(let data)):
                    if let text = String(data: data, encoding: .utf8) { self.handle(text) }
                    self.receive(on: task)
                case .success:
                    self.receive(on: task)
                case .failure(let error):
                    print("[Bridge] Receive error: \(error.localizedDescription)")
                    self.connectionLost(task)
                }
            }
        }
    }

    private func handle(_ text: String) {
        guard let data = text.data(using: .utf8),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let type = json["type"] as? String else { return }

        switch type {
        case "status":
            guard json["status"] as? String == "connected" else { return }
            isConnected = true
            reconnectAttempts = 0
            startPingTimer()
            onConnect?()

        case "reply":
            let reply = json["text"] as? String ?? ""
            // The bridge sends a path; audio is fetched from the same host.
            let audio = (json["audio_url"] as? String).map { "http://\(config.bridgeHost):\(config.bridgePort)\($0)" }
            onReply?(reply, audio)

        default:
            break
        }
    }

    // MARK: - Sending

    /// Returns false when there is no open connection to send on.
    @discardableResult
    func send(text: String, image: Data? = nil, source: String) -> Bool {
        guard let webSocket, isConnected else { return false }

        var payload: [String: Any] = [
            "id": "ios-\(Date().timeIntervalSince1970)",
            "text": text,
            "source": source,
            // The bridge answers in this language.
            "lang": SpeechLanguage.current,
        ]
        if let image {
            payload["image"] = image.base64EncodedString()
        }

        guard let data = try? JSONSerialization.data(withJSONObject: payload),
              let string = String(data: data, encoding: .utf8) else { return false }

        webSocket.send(.string(string)) { error in
            if let error { print("[Bridge] Send error: \(error.localizedDescription)") }
        }
        return true
    }

    func checkHealth() async throws -> HealthResponse {
        var request = URLRequest(url: config.healthURL)
        request.timeoutInterval = 5
        let (data, _) = try await URLSession.shared.data(for: request)
        return try JSONDecoder().decode(HealthResponse.self, from: data)
    }

    // MARK: - Reconnection

    private func connectionLost(_ task: URLSessionWebSocketTask) {
        guard task === webSocket else { return }
        closeSocket()
        isConnected = false
        onDisconnect?()
        guard !isManualDisconnect else { return }

        reconnectAttempts += 1
        let delay = min(Double(reconnectAttempts) * 2.0, 10.0)
        print("[Bridge] Reconnecting in \(delay)s (attempt \(reconnectAttempts))")
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
            guard let self, !self.isManualDisconnect, self.webSocket == nil else { return }
            self.openSocket()
        }
    }

    private func startPingTimer() {
        pingTimer?.invalidate()
        pingTimer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
            self?.webSocket?.sendPing { error in
                if let error { print("[Bridge] Ping failed: \(error.localizedDescription)") }
            }
        }
    }

    // MARK: - URLSessionWebSocketDelegate (called on the main queue)

    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
        connectionLost(webSocketTask)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        guard error != nil, let task = task as? URLSessionWebSocketTask else { return }
        connectionLost(task)
    }
}
