import AppKit
import WebKit

/// Presses the app's own buttons and checks what macOS is asked to do. Part of the test copy only.
/// Every window stays transparent, the save panel and share menu are answered instead of opened, and the real clipboard is left alone.
enum Clicks {
    static var shared: [Any] = [], saved: URL?, copied = "", started = false, bad = 0

    static func check(_ what: String, _ ok: Bool, _ more: Any = "") { print(ok ? "ok  " : "BAD ", what, more); if !ok { bad += 1 } }

    static func swap(_ c: AnyClass, _ a: Selector, _ b: Selector) {
        method_exchangeImplementations(class_getInstanceMethod(c, a)!, class_getInstanceMethod(c, b)!)
    }

    static func run(_ web: WebView) {
        if started { return }   // picking a city starts the story again
        started = true
        swap(NSWindow.self, #selector(setter: NSWindow.alphaValue), #selector(NSWindow.t_alpha(_:)))
        swap(NSWindow.self, #selector(NSWindow.makeKeyAndOrderFront(_:)), #selector(NSWindow.t_front(_:)))
        swap(NSSharingServicePicker.self, #selector(NSSharingServicePicker.show(relativeTo:of:preferredEdge:)), #selector(NSSharingServicePicker.t_show(_:of:edge:)))
        swap(NSSharingServicePicker.self, NSSelectorFromString("initWithItems:"), #selector(NSSharingServicePicker.t_items(_:)))
        swap(NSSavePanel.self, #selector(getter: NSSavePanel.url), #selector(NSSavePanel.t_url))
        swap(NSSavePanel.self, #selector(NSSavePanel.beginSheetModal(for:completionHandler:)), #selector(NSSavePanel.t_sheet(_:done:)))
        swap(NSPasteboard.self, #selector(NSPasteboard.clearContents), #selector(NSPasteboard.t_clear))
        swap(NSPasteboard.self, #selector(NSPasteboard.setString(_:forType:)), #selector(NSPasteboard.t_set(_:type:)))
        func js(_ s: String) -> String { web.stringByEvaluatingJavaScript(from: "'' + (\(s))") ?? "" }
        func press(_ sel: String) { _ = js("document.querySelector(`\(sel)`).click()") }
        func seen(_ a: Any?) -> [String] { NSSharingService.sharingServices(forItems: a.map { [$0] } ?? []).map(\.title) }
        var steps: [() -> Void] = []
        func then(_ f: @escaping () -> Void) { steps.append(f) }
        func next() { if steps.isEmpty { print(bad == 0 ? "clicks ok" : "\(bad) clicks failed"); exit(bad == 0 ? 0 : 1) }; let f = steps.removeFirst(); f(); DispatchQueue.main.asyncAfter(deadline: .now() + 1.6, execute: next) }

        then {
            let card = DragCard(), icon = card.contentView?.subviews.first as? DraggableIcon, view = card.contentView!
            let carried = (icon?.item().item as? NSURL) as URL?
            check("The card's icon carries the app", carried == Bundle.main.bundleURL, carried?.lastPathComponent ?? "nothing")
            if let r = view.bitmapImageRepForCachingDisplay(in: view.bounds) { view.cacheDisplay(in: view.bounds, to: r); try? r.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: option("--selftest")!).appendingPathComponent("card.png")) }
        }
        then { _ = js("go(deck.findIndex(s => s.id === 'dial'), true)") }
        then { press("#save") }
        then {
            let image = saved.flatMap(NSImage.init(contentsOf:))?.representations.first
            check("Save writes the picture", (image?.pixelsWide ?? 0) >= 2560, "\(image?.pixelsWide ?? 0) x \(image?.pixelsHigh ?? 0) \(saved?.lastPathComponent ?? "")")
        }
        then { press("#share"); check("Share opens the share box", js("document.querySelector('#sheet').hidden") == "false") }
        then { press("[data-pic=share]") }
        then {
            let file = shared.last as? URL, image = file.flatMap(NSImage.init(contentsOf:)), px = image?.representations.first
            check("Share picture makes a picture", (px?.pixelsWide ?? 0) >= 2560, "\(px?.pixelsWide ?? 0) x \(px?.pixelsHigh ?? 0) \(file?.lastPathComponent ?? "")")
            check("macOS offers places to send it", !seen(file).isEmpty, seen(file))
        }
        then { press("#share"); press("[data-link=copy]") }
        then { check("Copy link copies a story link", copied.hasPrefix("https://messages.simonilincev.com/s#"), "\(copied.count) characters"); check("Messages sees one whole link", (try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue))?.firstMatch(in: copied, range: NSRange(copied.startIndex..., in: copied))?.range.length == copied.utf16.count) }
        then { hours = copied; check("Friends in the link have letters, not photos", js("(p => p[0].letters.length > 0 && !p.some(x => x.photo))(Object.values(unpackStory(`\(copied.split(separator: "#").last ?? "")`).people))") == "true"); press("[data-hide]"); check("The share box hides names and stays open", js("document.querySelector('#seen').textContent").contains("Names are hidden") && js("document.querySelector('#sheet').hidden") == "false"); press("[data-link=copy]") }
        then { check("Hidden names stay out of the link", copied.count < 1700 && hours.count > copied.count && hours.count < 2200, "\(copied.count) characters, \(hours.count) with friends"); press("[data-close]"); press("#hide"); press("#share"); press("[data-link=copy]") }
        then { press("[data-link=share]") }
        then { let u = shared.last as? URL; check("Send link hands over the same link", u?.absoluteString == copied); check("macOS offers places to send it", !seen(u).isEmpty, seen(u)); press("[data-close]") }
        then { press(".zone button") }
        then {
            let w = NSApp.windows.first { $0 is SettingsWindow }, stack = w?.contentView?.subviews.first as? NSStackView, pick = stack?.views.last as? NSPopUpButton
            check("Change opens Settings", w?.isVisible == true); check("Settings starts on this Mac's time zone", pick?.titleOfSelectedItem?.hasPrefix("This Mac's") == true, pick?.titleOfSelectedItem ?? "")
            let before = js("state.data.hours")
            pick?.selectItem(withTitle: "Honolulu"); pick?.sendAction(pick?.action, to: pick?.target)
            hours = before
        }
        for _ in 0..<5 { then {} }   // reading a year again takes a moment on a busy Mac
        then {
            check("picking a city redoes the story", js("state.city") == "Honolulu" && js("state.data.hours") != hours, js("state.city")); check("and comes back to the same slide", js("deck[at] && deck[at].id") == "dial", js("deck[at] && deck[at].id")); Clock.chosen = nil
        }
        next()
    }
    static var hours = ""
}

extension NSWindow {
    @objc func t_alpha(_ v: CGFloat) { t_alpha(0) }
    @objc func t_front(_ s: Any?) { alphaValue = 0; ignoresMouseEvents = true; orderBack(nil) }
}
extension NSSavePanel {
    @objc func t_url() -> URL? { Clicks.saved }
    /// Says OK at once, in the test's own folder.
    @objc func t_sheet(_ w: NSWindow, done: @escaping (NSApplication.ModalResponse) -> Void) {
        Clicks.saved = URL(fileURLWithPath: option("--selftest")!).appendingPathComponent(nameFieldStringValue); done(.OK)
    }
}
extension NSSharingServicePicker {
    @objc func t_items(_ items: [Any]) -> NSSharingServicePicker { Clicks.shared += items; return t_items(items) }
    @objc func t_show(_ r: NSRect, of v: NSView, edge: NSRectEdge) {}
}
extension NSPasteboard {
    @objc func t_clear() -> Int { 0 }
    @objc func t_set(_ s: String, type: NSPasteboard.PasteboardType) -> Bool { Clicks.copied = s; return true }
}
