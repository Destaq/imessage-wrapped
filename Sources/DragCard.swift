import AppKit

/// A small card that floats above System Settings and holds the app's icon, ready to be dragged onto the Full Disk Access list.
final class DragCard: NSPanel {
    init() {
        super.init(contentRect: NSRect(x: 0, y: 0, width: 352, height: 116), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        isReleasedWhenClosed = false
        level = .floating
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        backgroundColor = .clear; isOpaque = false; hasShadow = true
        isMovableByWindowBackground = true
        let back = NSView(frame: NSRect(x: 0, y: 0, width: 352, height: 116))
        back.wantsLayer = true
        back.layer?.backgroundColor = NSColor(red: 0.04, green: 0.49, blue: 1, alpha: 1).cgColor
        back.layer?.cornerRadius = 34
        let icon = DraggableIcon(frame: NSRect(x: 20, y: 16, width: 84, height: 84))
        icon.image = NSWorkspace.shared.icon(forFile: Bundle.main.bundlePath)
        icon.imageScaling = .scaleProportionallyUpOrDown
        icon.setAccessibilityLabel("iMessage Wrapped, drag onto the list")
        let label = NSTextField(labelWithString: "Drag this icon\nonto the list")
        let bold = NSFont.systemFont(ofSize: 25, weight: .heavy)
        label.font = bold.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: 25) } ?? bold
        label.textColor = .white; label.maximumNumberOfLines = 2
        label.sizeToFit()
        label.setFrameOrigin(NSPoint(x: 122, y: (116 - label.frame.height) / 2))
        back.addSubview(icon); back.addSubview(label)
        contentView = back
    }

    /// Near the bottom of the screen, where it covers as little of System Settings as it can.
    func show(on screen: NSScreen?) {
        if let r = (screen ?? .main)?.visibleFrame { setFrameOrigin(NSPoint(x: r.midX - frame.width / 2, y: r.minY + 28)) }
        orderFrontRegardless()
    }
}

final class DraggableIcon: NSImageView, NSDraggingSource {
    /// macOS runs a downloaded app from a hidden copy that disappears later, so hand over the one in the download window.
    static let app: URL = {
        guard Bundle.main.bundlePath.contains("/AppTranslocation/") else { return Bundle.main.bundleURL }
        #if TEST
        let disks = ["iMessage Wrapped Test"]
        #else
        let disks = ["iMessage Wrapped", "iMessage Wrapped 1", "iMessage Wrapped 2"]     // numbered when it was downloaded twice
        #endif
        let shown = disks.map { URL(fileURLWithPath: "/Volumes/\($0)/\(Bundle.main.bundleURL.lastPathComponent)") }
        return shown.last { FileManager.default.fileExists(atPath: $0.path) } ?? Bundle.main.bundleURL
    }()
    /// What System Settings receives: the app itself.
    func item() -> NSDraggingItem {
        let item = NSDraggingItem(pasteboardWriter: Self.app as NSURL)
        item.setDraggingFrame(bounds, contents: image)
        return item
    }
    override func mouseDown(with event: NSEvent) { beginDraggingSession(with: [item()], event: event, source: self) }
    override var mouseDownCanMoveWindow: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func resetCursorRects() { addCursorRect(bounds, cursor: .openHand) }
    func draggingSession(_ session: NSDraggingSession, sourceOperationMaskFor context: NSDraggingContext) -> NSDragOperation { [.copy, .link, .generic] }
}
