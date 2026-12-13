import Foundation
import Combine
import UIKit

enum SessionState: String {
    case disconnected = "Disconnected"
    case idle = "Ready"
    case listening = "Listening"
    case sending = "Sending"
    case speaking = "Speaking"
}

@MainActor
class SessionViewModel: ObservableObject {
    @Published var state: SessionState = .disconnected
    @Published var transcript: [TranscriptMessage] = []
    @Published var currentTranscription: String = ""
    @Published var isConnected: Bool = false
    @Published var errorMessage: String?
    @Published var isProcessing: Bool = false

    @Published var config: AppConfig {
        didSet {
            bridge.updateConfig(config)
            speechManager.configureElevenLabs(
                apiKey: config.elevenLabsAPIKey,
                voiceId: config.elevenLabsVoiceId
            )
            speechManager.setVoice(config.elevenLabsVoiceId)
            speechManager.setPauseThreshold(config.speechPauseThreshold)
            config.save()
            if oldValue.glassesCameraEnabled != config.glassesCameraEnabled, activeFrameSource == .rayBan {
                switchFrameSource()
            }
        }
    }

    // Frame sources
    @Published var activeFrameSource: FrameSourceType = .iPhone {
        didSet { switchFrameSource() }
    }
    @Published var frameSourceStatus: FrameSourceStatus = .disconnected
    @Published var rayBanFrame: UIImage?

    let bridge: BridgeClient
    let speechManager = SpeechManager()
    let cameraManager = CameraManager()
    let rayBanManager = RayBanManager()
    private var cancellables = Set<AnyCancellable>()

    // Wake word: after the app speaks or the mic is tapped, the next sentence needs no "Hey Orca".
    private var awakeUntil: Date = .distantPast
    private static let awakeWindow: TimeInterval = 20
    private func stayAwake() { awakeUntil = Date().addingTimeInterval(Self.awakeWindow) }

    init(config: AppConfig = AppConfig.load()) {
        self.config = config
        self.bridge = BridgeClient(config: config)
        setupBindings()
        setupBridgeCallbacks()
        rayBanManager.startMonitoringRegistration()
        speechManager.configureElevenLabs(
            apiKey: config.elevenLabsAPIKey,
            voiceId: config.elevenLabsVoiceId
        )

        // Forward Ray-Ban frames for SwiftUI reactivity
        rayBanManager.$latestImage
            .receive(on: RunLoop.main)
            .assign(to: &$rayBanFrame)

        // Forward Ray-Ban connection status
        rayBanManager.$connectionStatus
            .receive(on: RunLoop.main)
            .sink { [weak self] status in
                guard let self, self.activeFrameSource == .rayBan, self.config.glassesCameraEnabled else { return }
                self.frameSourceStatus = status
            }
            .store(in: &cancellables)

        // Forward bridge connection state
        bridge.$isConnected
            .receive(on: RunLoop.main)
            .assign(to: &$isConnected)
    }

    // MARK: - Bridge Callbacks

    private func setupBridgeCallbacks() {
        // The bridge answers right away (a read-back, a status), and again later when a bot replies.
        bridge.onReply = { [weak self] text, audioUrl in
            Task { @MainActor [weak self] in
                guard let self else { return }

                self.transcript.append(TranscriptMessage(role: .bridge, text: text))
                self.isProcessing = false

                if let audioUrl, let url = URL(string: audioUrl) {
                    // The bridge already rendered the audio on the Mac.
                    self.state = .speaking
                    self.speechManager.playRemoteAudio(url: url) { [weak self] in
                        Task { @MainActor in
                            guard let self, self.isConnected, self.state == .speaking else { return }
                            self.stayAwake()
                            self.startListening()
                        }
                    }
                } else {
                    self.state = .speaking
                    self.speechManager.speak(text)
                    self.observeSpeechCompletion()
                }
            }
        }

        bridge.onConnect = { [weak self] in
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.state = .idle
                self.errorMessage = nil
                try? AudioSessionManager.shared.configureForVoiceChat()
                self.startActiveFrameSource()
                // With a wake word the mic can stay open from the start: nothing is acted on
                // until "Hey Orca". Without one, listening starts only when the mic is tapped.
                if self.config.wakeWordEnabled {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in
                        guard let self, self.isConnected, self.state == .idle else { return }
                        self.startListening()
                    }
                }
            }
        }

        bridge.onDisconnect = { [weak self] in
            Task { @MainActor in
                self?.state = .disconnected
                self?.isProcessing = false
            }
        }
    }

    // MARK: - Connection

    func connect() {
        errorMessage = nil
        bridge.connect()
    }

    func disconnect() {
        speechManager.stopListening()
        speechManager.stopSpeaking()
        cameraManager.stop()
        rayBanManager.stop()
        bridge.disconnect()
        frameSourceStatus = .disconnected
        state = .disconnected
    }

    func connectGlasses() async {
        await rayBanManager.register()
    }

    // MARK: - Frame Source

    private func switchFrameSource() {
        cameraManager.stop()
        rayBanManager.stop()

        if activeFrameSource == .rayBan {
            // Reconfigure audio session for Bluetooth, then route mic
            try? AudioSessionManager.shared.configureForVoiceChat()
            // Retry mic routing after DAT SDK has had time to set up streaming
            // The SDK may reset the audio route when it starts
            for delay in [0.5, 1.5, 3.0] {
                DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
                    AudioSessionManager.shared.routeToBluetoothMicIfAvailable()
                }
            }
            if isConnected && !speechManager.isListening {
                DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) { [weak self] in
                    self?.startListening()
                }
            }
        }
        startActiveFrameSource()
    }

    private func startActiveFrameSource() {
        do {
            switch activeFrameSource {
            case .iPhone:
                cameraManager.configure(frameInterval: config.videoFrameInterval, jpegQuality: config.videoJPEGQuality)
                try cameraManager.start()
                frameSourceStatus = .connected
            case .rayBan where !config.glassesCameraEnabled:
                // Audio only: the glasses' camera is left alone.
                frameSourceStatus = .connected
            case .rayBan:
                rayBanManager.configure(frameInterval: config.videoFrameInterval, jpegQuality: config.videoJPEGQuality)
                try rayBanManager.start()
            }
            errorMessage = nil
        } catch {
            frameSourceStatus = .error(error.localizedDescription)
            errorMessage = error.localizedDescription
        }
    }

    // MARK: - Interrupt

    func interruptSpeaking() {
        speechManager.stopSpeaking()
        print("[Session] Speaking interrupted by user — resuming listening")
        stayAwake()
        // Brief delay for audio session to settle after stopping playback
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            self?.startListening()
        }
    }

    // MARK: - Voice

    func toggleListening() {
        if speechManager.isListening {
            speechManager.stopListening()
            state = .idle
        } else {
            stayAwake()
            startListening()
        }
    }

    func startListening() { startListening(attempt: 1) }

    /// The microphone can refuse to start for a moment while the audio route is changing
    /// (the glasses switching to their call microphone), so try a few times before giving up.
    private func startListening(attempt: Int) {
        if speechManager.isSpeaking {
            speechManager.stopSpeaking()
        }
        do {
            try speechManager.startListening()
            state = .listening
            errorMessage = nil
        } catch {
            guard attempt < 4 else {
                errorMessage = "Mic: \(error.localizedDescription)"
                if state == .listening { state = .idle }
                return
            }
            state = .listening
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6 * Double(attempt)) { [weak self] in
                guard let self, self.state == .listening, !self.speechManager.isListening else { return }
                self.startListening(attempt: attempt + 1)
            }
        }
    }

    private func setupBindings() {
        speechManager.$transcribedText
            .receive(on: RunLoop.main)
            .assign(to: &$currentTranscription)

        speechManager.onSpeechPause = { [weak self] text in
            Task { @MainActor in
                await self?.handleUserSpeech(text)
            }
        }

        // At each pause: is there a request for us in what was heard so far?
        speechManager.requestIn = { [weak self] heard in
            guard let self, self.config.wakeWordEnabled else { return heard }
            if let request = WakeWord.request(after: self.config.wakeWord, in: heard) {
                // Only "Hey Orca" so far: keep the mic open for the rest.
                return request.isEmpty ? nil : request
            }
            return Date() <= self.awakeUntil ? heard : nil
        }

        // Keep listening for the wake word when recognition ends by itself.
        speechManager.onListeningEnded = { [weak self] in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                guard let self, self.isConnected, self.state == .listening, !self.speechManager.isListening else { return }
                self.startListening()
            }
        }

        speechManager.setPauseThreshold(config.speechPauseThreshold)

        NotificationCenter.default.publisher(for: .audioInterruptionBegan)
            .sink { [weak self] _ in
                self?.speechManager.stopListening()
                self?.speechManager.stopSpeaking()
                self?.state = .idle
            }
            .store(in: &cancellables)
    }

    // MARK: - Send Message

    func sendText(_ text: String) async {
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        await handleUserSpeech(text.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    private func handleUserSpeech(_ text: String) async {
        guard !isProcessing else { return }
        isProcessing = true

        transcript.append(TranscriptMessage(role: .user, text: text))
        currentTranscription = ""
        state = .sending
        errorMessage = nil

        // The latest camera frame rides along; the bridge keeps it only when the
        // request talks about a picture ("look", "photo", "image").
        let image: Data?
        let source: String
        switch activeFrameSource {
        case .iPhone:
            image = cameraManager.consumeFrame()
            source = "iphone"
        case .rayBan:
            image = rayBanManager.consumeFrame()
            source = "rayban"
        }

        guard bridge.send(text: text, image: image, source: source) else {
            errorMessage = "Not connected to the bridge."
            isProcessing = false
            state = isConnected ? .idle : .disconnected
            return
        }

        // The reply arrives through onReply. If none comes, stop waiting.
        let sentCount = transcript.count
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
            guard let self, self.isProcessing, self.transcript.count == sentCount else { return }
            self.isProcessing = false
            self.errorMessage = "The bridge did not answer."
            if self.state == .sending {
                self.state = .idle
                if self.config.wakeWordEnabled {
                    self.startListening()
                    self.errorMessage = "The bridge did not answer."
                }
            }
        }
    }

    private func observeSpeechCompletion() {
        speechManager.$isSpeaking
            .dropFirst()
            .filter { !$0 }
            .first()
            .receive(on: RunLoop.main)
            .sink { [weak self] _ in
                guard let self, self.isConnected, self.state == .speaking else { return }
                self.stayAwake()
                self.startListening()
            }
            .store(in: &cancellables)
    }

    func clearTranscript() {
        transcript.removeAll()
        errorMessage = nil
    }
}
