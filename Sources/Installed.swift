import AppKit

/// Double-clicked in the download window, the app opens the copy in Applications, so nobody has to look for it there.
enum Installed {
    /// Opened from the disk image or Downloads, macOS may run a hidden copy, and permission given to that one would not last.
    static let outside = Bundle.main.bundlePath.hasPrefix("/Volumes/") || Bundle.main.bundlePath.contains("/AppTranslocation/")
    private static let place = URL(fileURLWithPath: "/Applications").appendingPathComponent(Bundle.main.bundleURL.lastPathComponent)
    private static let last = "openedInstalledCopy"
    private static var watching: Timer?

    /// The same version is in Applications, completely copied.
    private static var ready: Bool {
        guard let info = NSDictionary(contentsOf: place.appendingPathComponent("Contents/Info.plist")), let mine = Bundle.main.infoDictionary else { return false }
        return ["CFBundleIdentifier", "CFBundleVersion"].allSatisfy { info[$0] as? String == mine[$0] as? String }
            && FileManager.default.isExecutableFile(atPath: place.appendingPathComponent("Contents/MacOS/iMessage Wrapped").path)
            && FileManager.default.fileExists(atPath: place.appendingPathComponent("Contents/_CodeSignature/CodeResources").path)
    }

    /// Opens the installed copy and quits this one, or calls `otherwise`.
    static func open(otherwise: @escaping () -> Void) {
        // If macOS hides the installed copy too, it would open itself forever.
        let recent = Date().timeIntervalSince1970 - UserDefaults.standard.double(forKey: last) < 10
        guard outside, !recent, ready else { return otherwise() }
        UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: last)
        let how = NSWorkspace.OpenConfiguration()
        how.createsNewApplicationInstance = true
        #if TEST
        how.activates = false
        #endif
        NSWorkspace.shared.openApplication(at: place, configuration: how) { _, error in
            DispatchQueue.main.async { if error == nil { NSApp.terminate(nil) } else { otherwise() } }
        }
    }

    /// Waits for the drag, then opens the copy it made.
    static func watch() {
        guard watching == nil, !ready else { return }
        var seen = false
        watching = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { t in
            guard ready else { return }
            if !seen { seen = true; return }     // one more second for the copy to finish
            t.invalidate(); open {}
        }
    }
}
