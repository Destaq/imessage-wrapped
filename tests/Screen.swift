import AppKit

/// Compares the window as macOS puts it on screen with the picture the app saves. They are drawn in different ways,
/// and once the bubbles were missing on screen while every saved picture was fine.
enum Screen {
    private typealias Shot = @convention(c) (CGRect, UInt32, UInt32, UInt32) -> Unmanaged<CGImage>?

    static func differs(_ window: NSWindow, from png: Data) -> String? {
        guard let f = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage"),
              let live = unsafeBitCast(f, to: Shot.self)(.null, 8, UInt32(window.windowNumber), 1 | 16)?.takeRetainedValue(),
              let saved = NSBitmapImageRep(data: png)?.cgImage else { return "no picture" }
        // A small size on purpose: mascots and emoji still move a little between the two.
        let w = 64, h = 40
        func small(_ i: CGImage) -> [UInt8] {
            var px = [UInt8](repeating: 0, count: w * h * 4)
            let c = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
            c.interpolationQuality = .high; c.draw(i, in: CGRect(x: 0, y: 0, width: w, height: h)); return px
        }
        let a = small(live), b = small(saved)
        if let dir = option("--selftest") { try? NSBitmapImageRep(cgImage: live).representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: dir + "/screen-\(window.windowNumber)-\(Int(Date().timeIntervalSince1970)).png")) }
        // A spot is wrong when nothing next to it in the saved picture has its colour either.
        func same(_ p: Int, _ q: Int) -> Bool { (0..<3).allSatisfy { abs(Int(a[p * 4 + $0]) - Int(b[q * 4 + $0])) <= 40 } }
        let far = (0..<w * h).filter { p in
            !(-1...1).contains { dy in (-1...1).contains { dx in
                let x = p % w + dx, y = p / w + dy
                return x >= 0 && x < w && y >= 0 && y < h && same(p, y * w + x)
            } }
        }.count
        print("   screen differs by", far, "of", w * h)
        return far > 36 ? "\(far) of \(w * h) spots" : nil
    }
}
