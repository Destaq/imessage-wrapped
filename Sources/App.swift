import AppKit
import UniformTypeIdentifiers
import WebKit

/// The window sits under a transparent title bar, so this strip is what you drag it by.
final class DragStrip: NSView {
    override func mouseDown(with event: NSEvent) {
        if event.clickCount == 2 { window?.performZoom(nil) } else { window?.performDrag(with: event) }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var library: Library?
    private var years: [Int] = []
    private var cache: [Int: String] = [:]
    private var waiting: Timer?
    private var problems: [String] = []
    private let work = DispatchQueue(label: "reading", qos: .userInitiated)
    private let selfTest = option("--selftest")      // renders every slide to files, never visibly

    func applicationDidFinishLaunching(_ note: Notification) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name: "app")
        let frame = NSRect(x: 0, y: 0, width: 1280, height: 800)
        web = WKWebView(frame: frame, configuration: config)
        web.navigationDelegate = self
        web.autoresizingMask = [.width, .height]
        if selfTest != nil {
            // WebKit pauses animation in a window nobody can see, which is exactly where the self-test runs.
            web.setValue(false, forKey: "windowOcclusionDetectionEnabled")
            NSApp.setActivationPolicy(.accessory)   // .prohibited would hide the window and stop animation
            window = NSWindow(contentRect: frame, styleMask: .borderless, backing: .buffered, defer: false)
            // Fully transparent and beneath the wallpaper: on a display, so animation runs, but never visible.
            window.alphaValue = 0
            window.ignoresMouseEvents = true
            window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)) - 1)
        } else {
            NSApp.setActivationPolicy(.regular)
            NSApp.mainMenu = menu()
            window = NSWindow(contentRect: frame, styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        }
        window.title = "iMessage Wrapped"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isReleasedWhenClosed = false
        window.contentMinSize = NSSize(width: 860, height: 540)
        window.backgroundColor = .white
        let content = NSView(frame: frame)
        content.addSubview(web)
        let strip = DragStrip(frame: NSRect(x: 0, y: frame.height - 30, width: frame.width, height: 30))
        strip.autoresizingMask = [.width, .minYMargin]
        content.addSubview(strip)
        window.contentView = content
        if selfTest == nil {
            window.center()
            window.setFrameAutosaveName("main")
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        } else { window.orderFrontRegardless() }
        window.makeFirstResponder(web)
        let folder = Bundle.main.resourceURL!.appendingPathComponent("web")
        web.loadFileURL(folder.appendingPathComponent("index.html"), allowingReadAccessTo: folder)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    /// The page only ever shows its own files.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.isFileURL == true ? .allow : .cancel)
    }

    // MARK: Messages from the page

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let m = message.body as? [String: Any], let cmd = m["cmd"] as? String else { return }
        switch cmd {
        case "ready", "retry": load()
        case "year": if let y = m["year"] as? Int { play(y) }
        case "demo": demo()
        case "settings":
            NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_AllFiles")!)
        case "reveal": NSWorkspace.shared.activateFileViewerSelecting([Bundle.main.bundleURL])
        case "shoot": shoot(m)
        case "oops":
            problems.append("\(m["where"] ?? ""): \(m["what"] ?? "")")
            diagnose()
        default: break
        }
    }

    private func js(_ code: String, _ args: [String: Any] = [:]) {
        web.callAsyncJavaScript(code, arguments: args, in: nil, in: .page) { _ in }
    }
    private func show(_ screen: String, _ more: String = "") { js("app.show(name, more)", ["name": screen, "more": more]) }

    // MARK: Reading

    private enum Access { case ok, denied, missing }
    private func access() -> Access {
        let fd = open(Paths.messages, O_RDONLY)
        if fd >= 0 { close(fd); return .ok }
        return errno == ENOENT ? .missing : .denied
    }

    private func load() {
        waiting?.invalidate(); waiting = nil
        switch access() {
        case .missing: show("empty")
        case .denied:
            show("locked")
            waiting = Timer.scheduledTimer(withTimeInterval: 1.5, repeats: true) { [weak self] _ in
                guard let self, self.access() == .ok else { return }
                self.show("loading"); self.load()
            }
        case .ok:
            work.async {
                do {
                    let t0 = Date()
                    let lib = try Library(messagesPath: Paths.messages, contactsPath: Paths.contacts, owner: ownerName())
                    lib.report["milliseconds to read"] = Int(Date().timeIntervalSince(t0) * 1000)
                    DispatchQueue.main.async {
                        self.library = lib; self.cache = [:]
                        self.years = lib.years.filter { (lib.report["year \($0)"] ?? 0) >= 40 }
                        self.diagnose()
                        guard var y = self.years.first else { self.show("empty"); return }
                        // In January, last year is the one worth wrapping.
                        let now = Calendar.current.dateComponents([.year, .month], from: Date())
                        if y == now.year, now.month == 1, self.years.count > 1 { y = self.years[1] }
                        self.play(y)
                    }
                } catch {
                    DispatchQueue.main.async { self.problems.append("read: \(error)"); self.diagnose(); self.show("error", "\(error)") }
                }
            }
        }
    }

    private func play(_ year: Int) {
        guard let library else { return }
        if let json = cache[year] { return start(json) }
        work.async {
            let t0 = Date()
            let data = try? JSONSerialization.data(withJSONObject: library.stats(year: year))
            let ms = Int(Date().timeIntervalSince(t0) * 1000)
            DispatchQueue.main.async {
                guard let data else { self.show("error", "The numbers for \(year) could not be prepared."); return }
                let json = String(decoding: data, as: UTF8.self)
                library.report["milliseconds to count \(year)"] = ms
                self.cache[year] = json
                self.diagnose()
                self.start(json)
            }
        }
    }
    private func start(_ json: String) {
        js("app.play(json, years)", ["json": json, "years": years])
        if let selfTest { DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.capture(URL(fileURLWithPath: selfTest)) } }
    }

    private func demo() {
        waiting?.invalidate(); waiting = nil
        guard let url = Bundle.main.url(forResource: "demo", withExtension: "js", subdirectory: "web"),
              let text = try? String(contentsOf: url, encoding: .utf8), let a = text.range(of: "window.DEMO = ")?.upperBound,
              let b = text.lastIndex(of: ";") else { return }
        js("app.play(json, [2026])", ["json": String(text[a..<b])])
    }

    /// Counts only. No names, numbers or message text ever go in here.
    private func diagnose() {
        let folder = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Logs/iMessage Wrapped")
        guard selfTest == nil else { return }
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let out: [String: Any] = ["counts": library?.report ?? [:], "problems": problems, "macOS": ProcessInfo.processInfo.operatingSystemVersionString]
        if let d = try? JSONSerialization.data(withJSONObject: out, options: [.prettyPrinted, .sortedKeys]) {
            try? d.write(to: folder.appendingPathComponent("diagnostics.json"), options: .atomic)
        }
    }

    // MARK: Pictures

    private func picture(_ rect: CGRect, _ done: @escaping (Data?) -> Void) {
        let c = WKSnapshotConfiguration()
        c.rect = rect
        c.snapshotWidth = NSNumber(value: max(Double(rect.width), 2560 / Double(window.backingScaleFactor)))
        web.takeSnapshot(with: c) { image, _ in
            done(image?.tiffRepresentation.flatMap(NSBitmapImageRep.init(data:))?.representation(using: .png, properties: [:]))
        }
    }

    private func shoot(_ m: [String: Any]) {
        func v(_ k: String) -> CGFloat { CGFloat((m[k] as? NSNumber)?.doubleValue ?? 0) }
        let name = (m["name"] as? String ?? "iMessage Wrapped") + ".png"
        picture(CGRect(x: v("x"), y: v("y"), width: v("w"), height: v("h"))) { data in
            self.js("app.shot()")
            guard let data else {
                let alert = NSAlert(); alert.messageText = "The picture couldn't be made. Try again."
                alert.beginSheetModal(for: self.window); return
            }
            if m["how"] as? String == "share" {
                let folder = FileManager.default.temporaryDirectory.appendingPathComponent("iMessage Wrapped")
                try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                let file = folder.appendingPathComponent(name)
                guard (try? data.write(to: file)) != nil else { return }
                let mouse = self.web.convert(self.window.mouseLocationOutsideOfEventStream, from: nil)
                NSSharingServicePicker(items: [file]).show(relativeTo: NSRect(x: mouse.x, y: mouse.y, width: 1, height: 1), of: self.web, preferredEdge: .minY)
            } else {
                let panel = NSSavePanel()
                panel.nameFieldStringValue = name
                panel.allowedContentTypes = [.png]
                panel.beginSheetModal(for: self.window) { if $0 == .OK, let url = panel.url { try? data.write(to: url) } }
            }
        }
    }

    private func capture(_ folder: URL) {
        // Blank pictures must not pass: count animation frames first, and check that entrances have finished below.
        let probe = """
            let n = 0, on = true; (function f() { n++; on && requestAnimationFrame(f) })();
            await new Promise(r => setTimeout(r, 1000)); on = false;
            return [deck.map(s => s.id), n, document.visibilityState];
            """
        web.callAsyncJavaScript(probe, arguments: [:], in: nil, in: .page) { result in
            let answer = (try? result.get()) as? [Any] ?? []
            let ids = answer.first as? [String] ?? []
            let frames = answer.count > 1 ? (answer[1] as? Int ?? 0) : 0
            print("frames in a second: \(frames), page \(answer.last ?? "gone"), window visible: \(self.window.isVisible), alpha \(self.window.alphaValue), level \(self.window.level.rawValue), detection \(self.web.value(forKey: "windowOcclusionDetectionEnabled") ?? "?")")
            if frames < 20 { self.problems.append("animation is not running") }
            // `--shard 0/3` takes every third slide, so several copies can share the work.
            let shard = (option("--shard") ?? "0/1").split(separator: "/").compactMap { Int($0) }
            let mine = ids.indices.filter { $0 % shard[1] == shard[0] }
            func next(_ i: Int) {
                guard i < mine.count else { print("captured \(mine.count) of \(ids.count), problems \(self.problems)"); exit(self.problems.isEmpty ? 0 : 1) }
                let id = ids[mine[i]]
                self.js("go(\(mine[i]), true); document.body.classList.add('shooting')")
                DispatchQueue.main.asyncAfter(deadline: .now() + (id == "emoji" ? 5 : 2.6)) {
                    self.picture(CGRect(x: 0, y: 0, width: 1280, height: 800)) { d in
                        try? d?.write(to: folder.appendingPathComponent(id + ".png")); next(i + 1)
                    }
                }
            }
            next(0)
        }
    }

    // MARK: Menu

    private func menu() -> NSMenu {
        let bar = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) {
            let top = NSMenuItem(), sub = NSMenu(title: title)
            items.forEach(sub.addItem); top.submenu = sub; bar.addItem(top)
        }
        let name = "iMessage Wrapped"
        add(name, [
            NSMenuItem(title: "About \(name)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: ""), .separator(),
            NSMenuItem(title: "Hide \(name)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h"),
            NSMenuItem(title: "Quit \(name)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")])
        let full = NSMenuItem(title: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        full.keyEquivalentModifierMask = [.command, .control]
        add("View", [full])
        add("Window", [NSMenuItem(title: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"),
                       NSMenuItem(title: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")])
        return bar
    }
}
