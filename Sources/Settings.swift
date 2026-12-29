import AppKit

/// The one setting: whose clock decides which hour and day a text belongs to.
enum Clock {
    private static let key = "timeZone"
    static let cities = ["Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Denver", "America/Phoenix", "America/Chicago", "America/Mexico_City",
        "America/New_York", "America/Toronto", "America/Bogota", "America/Halifax", "America/Sao_Paulo", "America/Argentina/Buenos_Aires", "Atlantic/Reykjavik", "Europe/London",
        "Europe/Lisbon", "Africa/Lagos", "Europe/Madrid", "Europe/Paris", "Europe/Berlin", "Europe/Prague", "Europe/Rome", "Europe/Stockholm", "Europe/Athens", "Europe/Kyiv",
        "Africa/Cairo", "Africa/Johannesburg", "Asia/Jerusalem", "Europe/Istanbul", "Africa/Nairobi", "Europe/Moscow", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka",
        "Asia/Bangkok", "Asia/Jakarta", "Asia/Singapore", "Asia/Hong_Kong", "Asia/Shanghai", "Asia/Taipei", "Asia/Manila", "Australia/Perth", "Asia/Seoul", "Asia/Tokyo",
        "Australia/Brisbane", "Australia/Sydney", "Pacific/Auckland"]
    /// nil means the Mac's own.
    static var chosen: String? {
        get { UserDefaults.standard.string(forKey: key).flatMap { TimeZone(identifier: $0) == nil ? nil : $0 } }
        set { UserDefaults.standard.set(newValue, forKey: key) }
    }
    static var zone: TimeZone { chosen.flatMap(TimeZone.init(identifier:)) ?? .current }
    static func city(_ id: String) -> String {
        id == "Asia/Kolkata" ? "Delhi" : (id.split(separator: "/").last.map(String.init) ?? id).replacingOccurrences(of: "_", with: " ")
    }
}

final class SettingsWindow: NSWindow {
    private let picker = NSPopUpButton()
    private let changed: () -> Void

    init(changed: @escaping () -> Void) {
        self.changed = changed
        super.init(contentRect: NSRect(x: 0, y: 0, width: 400, height: 84), styleMask: [.titled, .closable], backing: .buffered, defer: false)
        title = "Settings"
        isReleasedWhenClosed = false
        picker.addItem(withTitle: "This Mac's (\(Clock.city(TimeZone.current.identifier)))")
        picker.menu?.addItem(.separator())
        for id in Clock.cities { picker.addItem(withTitle: Clock.city(id)); picker.lastItem?.representedObject = id }
        // A zone set some other way still has to show up.
        if let id = Clock.chosen, !Clock.cities.contains(id) { picker.addItem(withTitle: Clock.city(id)); picker.lastItem?.representedObject = id }
        picker.select(picker.itemArray.first { $0.representedObject as? String == Clock.chosen })
        picker.target = self; picker.action = #selector(pick)
        let label = NSTextField(labelWithString: "Time zone:")
        let row = NSStackView(views: [label, picker])
        row.translatesAutoresizingMaskIntoConstraints = false
        contentView?.addSubview(row)
        if let c = contentView { NSLayoutConstraint.activate([row.centerXAnchor.constraint(equalTo: c.centerXAnchor), row.centerYAnchor.constraint(equalTo: c.centerYAnchor)]) }
        center()
    }

    @objc private func pick() {
        let id = picker.selectedItem?.representedObject as? String
        guard id != Clock.chosen else { return }
        Clock.chosen = id
        changed()
    }
}
