import AppKit
import JavaScriptCore
import UniformTypeIdentifiers
import WebKit

/// The window sits under a transparent title bar, so this strip is what you drag it by.
final class DragStrip: NSView {
    override func mouseDown(with event: NSEvent) {
        if event.clickCount == 2 { window?.performZoom(nil) } else { window?.performDrag(with: event) }
    }
}

/// The slides are web pages, shown in WebKit's older in-process view. The newer WKWebView refuses to start in an app
/// that has no network permission, and having none is the point: see app.entitlements.
final class AppDelegate: NSObject, NSApplicationDelegate, WebFrameLoadDelegate, WebPolicyDelegate, WebUIDelegate {
    private var window: NSWindow!
    private var web: WebView!
    private var library: Library?
    private var years: [Int] = []
    private var year: Int?           // the one on screen
    private var settings: SettingsWindow?
    private var cache: [Int: String] = [:]
    private var waiting: Timer?
    private var slow: DispatchWorkItem?     // says "reading" when a new time zone takes a while
    private var card: DragCard?      // up while System Settings is open
    private var problems: [String] = []
    private let work = DispatchQueue(label: "reading", qos: .userInitiated)
    private let selfTest = option("--selftest")      // renders every slide to files, never visibly

    func applicationDidFinishLaunching(_ note: Notification) {
        #if TEST
        if selfTest == nil {     // tests/open.sh reads this instead of looking at a window
            try? "runs \(Bundle.main.bundlePath)\ncard \(DraggableIcon.app.path)\n".write(toFile: NSTemporaryDirectory() + "opened.txt", atomically: true, encoding: .utf8)
            exit(0)
        }
        #endif
        let frame = NSRect(x: 0, y: 0, width: 1280, height: 800)
        let style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView]
        web = WebView(frame: frame)
        web.wantsLayer = true
        web.setMaintainsBackForwardList(false)
        web.frameLoadDelegate = self
        web.policyDelegate = self
        web.uiDelegate = self
        web.autoresizingMask = [.width, .height]
        web.preferences.usesPageCache = false
        // Draw canvases on the graphics chip, as Safari does. acceleratedDrawingEnabled has to be switched off, since it is on
        // by default and filled shapes then go missing on screen, though never in saved pictures.
        for (key, on) in [("canvasUsesAcceleratedDrawing", true), ("acceleratedCompositingEnabled", true), ("acceleratedDrawingEnabled", false)]
        where web.preferences.responds(to: Selector(("set" + key.prefix(1).uppercased() + key.dropFirst() + ":"))) {
            web.preferences.setValue(on, forKey: key)
        }
        if selfTest != nil {
            // WebKit pauses animation in a window nobody can see, which is exactly where the self-test runs.
            web.setValue(false, forKey: "windowOcclusionDetectionEnabled")
            NSApp.setActivationPolicy(.accessory)   // .prohibited would hide the window and stop animation
            window = NSWindow(contentRect: frame, styleMask: style, backing: .buffered, defer: false)
            // Beneath the wallpaper: on a display, so animation runs, but never visible.
            window.ignoresMouseEvents = true
            window.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
            window.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopWindow)) - 1)
        } else {
            NSApp.setActivationPolicy(.regular)
            NSApp.mainMenu = menu()
            window = NSWindow(contentRect: frame, styleMask: style, backing: .buffered, defer: false)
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
        // Or macOS moves the page down to make room for the title bar, which leaves a white strip, in saved pictures too.
        func fill(_ v: NSView) { if let s = v as? NSScrollView { s.automaticallyAdjustsContentInsets = false; s.contentInsets = NSEdgeInsetsZero }; v.subviews.forEach(fill) }
        fill(web)
        if selfTest == nil {
            window.center()
            window.setFrameAutosaveName("main")
            window.makeKeyAndOrderFront(nil)
            NSApp.activate(ignoringOtherApps: true)
        } else { window.orderFrontRegardless() }
        window.makeFirstResponder(web)
        NotificationCenter.default.addObserver(forName: NSWindow.willCloseNotification, object: window, queue: .main) { [weak self] _ in self?.card?.close() }
        let folder = Bundle.main.resourceURL!.appendingPathComponent("web")
        web.mainFrame.load(URLRequest(url: folder.appendingPathComponent("index.html")))
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    /// The page only ever shows its own files.
    func webView(_ webView: WebView!, decidePolicyForNavigationAction info: [AnyHashable: Any]!, request: URLRequest!, frame: WebFrame!, decisionListener listener: WebPolicyDecisionListener!) {
        if request.url?.isFileURL == true { listener.use() } else { listener.ignore() }
    }
    func webView(_ sender: WebView!, contextMenuItemsForElement element: [AnyHashable: Any]!, defaultMenuItems: [Any]!) -> [Any]! { [] }

    // MARK: Messages from the page

    func webView(_ webView: WebView!, didCreateJavaScriptContext context: JSContext!, for frame: WebFrame!) {
        let tell: @convention(block) (String) -> Void = { [weak self] text in
            guard let m = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any], let cmd = m["cmd"] as? String else { return }
            DispatchQueue.main.async { self?.handle(cmd, m) }
        }
        context.setObject(tell, forKeyedSubscript: "tellApp" as NSString)
    }

    private func handle(_ cmd: String, _ m: [String: Any]) {
        switch cmd {
        case "ready", "retry": load()
        case "year": if let y = m["year"] as? Int { play(y) }
        case "demo": demo()
        case "settings":
            NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_AllFiles")!)
            card = card ?? DragCard()
            card?.show(on: window.screen)
        case "clock": openSettings()
        case "shoot": shoot(m)
        case "link": link(m)
        case "oops": problems.append("\(m["where"] ?? ""): \(m["what"] ?? "")")
        default: break
        }
    }

    /// Calls a function in the page. Arguments travel as JSON, so text from Messages is never run as code.
    private func call(_ function: String, _ args: Any...) {
        guard let d = try? JSONSerialization.data(withJSONObject: args) else { return }
        web.stringByEvaluatingJavaScript(from: "\(function)(...\(String(decoding: d, as: UTF8.self)))")
    }
    private func ask(_ expression: String) -> String { web.stringByEvaluatingJavaScript(from: "'' + (\(expression))") ?? "" }
    private func show(_ screen: String, _ more: String = "") { call("app.show", screen, more) }

    // MARK: Reading

    private enum Access { case ok, denied, missing }
    private func access() -> Access {
        let fd = open(Paths.messages, O_RDONLY)
        if fd >= 0 { close(fd); return .ok }
        return errno == ENOENT ? .missing : .denied
    }

    private func load() {
        waiting?.invalidate(); waiting = nil
        card?.close(); card = nil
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
                    let years = lib.wrappable
                    DispatchQueue.main.async { self.library = lib; self.begin(years) }
                } catch {
                    DispatchQueue.main.async { self.problems.append("read: \(error)"); self.show("error", "\(error)") }
                }
            }
        }
    }

    private func begin(_ years: [Int]) {
        cache = [:]
        self.years = years
        guard var y = years.first else { slow?.cancel(); show("empty"); return }
        // In January, last year is the one worth wrapping.
        let now = Calendar(identifier: .gregorian).dateComponents([.year, .month], from: Date())
        if y == now.year, now.month == 1, years.count > 1 { y = years[1] }
        play(year.flatMap { years.contains($0) ? $0 : nil } ?? y)
    }

    /// A new time zone keeps everything already read, so the slide usually just changes its numbers.
    func retime() {
        guard let library else { return }
        slow?.cancel()
        let wait = DispatchWorkItem { [weak self] in self?.show("loading") }
        slow = wait
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6, execute: wait)
        work.async {
            library.retime()
            let years = library.wrappable
            DispatchQueue.main.async { self.begin(years) }
        }
    }

    private func play(_ year: Int) {
        guard let library else { return }
        self.year = year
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
                self.start(json)
            }
        }
    }
    private func start(_ json: String) {
        slow?.cancel(); slow = nil
        call("app.play", json, years, Clock.city(Clock.zone.identifier))
        if let selfTest { DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
            #if TEST
            if args.contains("--clicks") { return Clicks.run(self.web) }
            #endif
            self.capture(URL(fileURLWithPath: selfTest))
        } }
    }

    private func demo() {
        card?.close(); card = nil     // the check for permission goes on, and takes over once it is given
        guard let url = Bundle.main.url(forResource: "demo", withExtension: "js", subdirectory: "web"),
              let text = try? String(contentsOf: url, encoding: .utf8), let a = text.range(of: "window.DEMO = ")?.upperBound,
              let b = text.lastIndex(of: ";") else { return }
        call("app.play", String(text[a..<b]), [2026], "", true)
    }

    // MARK: Pictures

    /// Draws part of the page into a PNG, at least 2560 pixels wide for a full slide.
    private func picture(_ rect: CGRect) -> Data? {
        let scale = max(window.backingScaleFactor, 2560 / web.bounds.width)
        let flipped = web.isFlipped ? rect : CGRect(x: rect.minX, y: web.bounds.height - rect.maxY, width: rect.width, height: rect.height)
        guard let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(rect.width * scale), pixelsHigh: Int(rect.height * scale), bitsPerSample: 8,
                                           samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return nil }
        image.size = rect.size
        web.cacheDisplay(in: flipped, to: image)
        return image.representation(using: .png, properties: [:])
    }

    /// The page builds the link; here it is only copied or handed to the share menu. Nothing goes online.
    private func link(_ m: [String: Any]) {
        guard let text = m["url"] as? String, let url = URL(string: text), url.host == "messages.simonilincev.com" else { return }
        if m["how"] as? String == "copy" {
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(text, forType: .string)
        } else { picker(url) }
    }

    private func picker(_ item: Any) {
        let mouse = web.convert(window.mouseLocationOutsideOfEventStream, from: nil)
        NSSharingServicePicker(items: [item]).show(relativeTo: NSRect(x: mouse.x, y: mouse.y, width: 1, height: 1), of: web, preferredEdge: .minY)
    }

    private func shoot(_ m: [String: Any]) {
        func v(_ k: String) -> CGFloat { CGFloat((m[k] as? NSNumber)?.doubleValue ?? 0) }
        let name = (m["name"] as? String ?? "iMessage Wrapped") + ".png"
        let picked = picture(CGRect(x: v("x"), y: v("y"), width: v("w"), height: v("h")))
        call("app.shot")
        guard let data = picked else {
            let alert = NSAlert(); alert.messageText = "The picture couldn't be made. Try again."
            alert.beginSheetModal(for: window); return
        }
        if m["how"] as? String == "share" {
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent("iMessage Wrapped")
            try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let file = folder.appendingPathComponent(name)
            guard (try? data.write(to: file)) != nil else { return }
            picker(file)
        } else {
            let panel = NSSavePanel()
            panel.nameFieldStringValue = name
            panel.allowedContentTypes = [.png]
            panel.beginSheetModal(for: window) { if $0 == .OK, let url = panel.url { try? data.write(to: url) } }
        }
    }

    /// `--selftest FOLDER` saves every slide as the app really draws it. `--shard 0/3` takes every third one, so copies can share the work.
    private func capture(_ folder: URL) {
        let ids = ask("deck.map(s => s.id)").split(separator: ",").map(String.init)
        let shard = (option("--shard") ?? "0/1").split(separator: "/").compactMap { Int($0) }
        let mine = ids.indices.filter { $0 % shard[1] == shard[0] }
        // Blank pictures must not pass, so count how many frames each slide animated.
        _ = ask("(window.frames_ = 0, (function f() { frames_++; requestAnimationFrame(f) })())")
        func next(_ i: Int) {
            guard i < mine.count else { print("captured \(mine.count) of \(ids.count), problems \(problems)"); exit(problems.isEmpty ? 0 : 1) }
            let id = ids[mine[i]], wait = id == "emoji" ? 5 : 2.6
            _ = ask("(frames_ = 0, go(\(mine[i]), true), document.body.classList.add('shooting'))")
            DispatchQueue.main.asyncAfter(deadline: .now() + wait) {
                let rate = (Double(self.ask("frames_")) ?? 0) / wait
                print(id, "\(Int(rate)) frames a second")
                if rate < 20 { self.problems.append("\(id) is not animating") }
                let png = self.picture(CGRect(x: 0, y: 0, width: 1280, height: 800))
                try? png?.write(to: folder.appendingPathComponent(id + ".png"))
                #if TEST
                if let png, let bad = Screen.differs(self.window, from: png) { self.problems.append("\(id) looks different on screen, \(bad)") }
                #endif
                let top = png.flatMap(NSBitmapImageRep.init(data:))?.colorAt(x: 1280, y: 2)?.usingColorSpace(.deviceRGB)
                let white = top.map { min($0.redComponent, $0.greenComponent, $0.blueComponent) > 0.995 } ?? true
                if white, self.ask("getComputedStyle(current).backgroundColor") != "rgb(255, 255, 255)" { self.problems.append("\(id) has a white strip on top") }
                next(i + 1)
            }
        }
        next(0)
    }

    // MARK: Menu

    @objc private func openSettings() {
        if settings == nil {
            settings = SettingsWindow { [weak self] in self?.retime() }
        }
        settings?.makeKeyAndOrderFront(nil)
    }

    @objc private func about() {
        let center = NSMutableParagraphStyle(); center.alignment = .center
        let plain: [NSAttributedString.Key: Any] = [.font: NSFont.systemFont(ofSize: 12), .foregroundColor: NSColor.labelColor, .paragraphStyle: center]
        let words = NSMutableAttributedString(string: "Made with ❤️ in Prague by ", attributes: plain)
        words.append(NSAttributedString(string: "Simon Ilincev", attributes: plain.merging([.link: URL(string: "https://simonilincev.com")!]) { $1 }))
        NSApp.orderFrontStandardAboutPanel(options: [.credits: words])
    }

    private func menu() -> NSMenu {
        let bar = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) {
            let top = NSMenuItem(), sub = NSMenu(title: title)
            items.forEach(sub.addItem); top.submenu = sub; bar.addItem(top)
        }
        let name = "iMessage Wrapped"
        add(name, [
            NSMenuItem(title: "About \(name)", action: #selector(about), keyEquivalent: ""), .separator(),
            NSMenuItem(title: "Settings…", action: #selector(openSettings), keyEquivalent: ","), .separator(),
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
