import SwiftUI
import MWDATCore

/// Whether Meta's toolkit started. `Wearables.shared` traps when it did not
/// (the simulator, for one), so everything that touches the glasses checks this.
enum GlassesSDK {
    static private(set) var isAvailable = false

    static func configure() {
        do {
            try Wearables.configure()
            isAvailable = true
            print("[App] DAT SDK configured")
        } catch {
            print("[App] DAT SDK configuration failed: \(error)")
        }
    }
}

@main
struct OrcaVisionApp: App {
    init() {
        GlassesSDK.configure()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .preferredColorScheme(.dark)
                .onOpenURL { url in
                    // Handle Meta AI callback after registration/permission
                    guard GlassesSDK.isAvailable,
                          let components = URLComponents(url: url, resolvingAgainstBaseURL: false),
                          components.queryItems?.contains(where: { $0.name == "metaWearablesAction" }) == true
                    else {
                        return // Not a DAT SDK callback
                    }

                    print("[App] Received DAT SDK callback: \(url)")
                    Task {
                        do {
                            _ = try await Wearables.shared.handleUrl(url)
                            print("[App] DAT SDK URL handled successfully")
                        } catch {
                            print("[App] DAT SDK URL error: \(error)")
                        }
                    }
                }
        }
    }
}
