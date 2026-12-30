import AppKit
import ImageIO

/// Packs a photo small enough to travel inside a link.
enum Shrink {
    /// A square AVIF in base64, as good as fits into `most` bytes, or "" if this macOS can't write AVIF.
    static func photo(_ uri: String, size: Int, most: Int) -> String {
        guard let comma = uri.firstIndex(of: ","), let data = Data(base64Encoded: String(uri[uri.index(after: comma)...])),
              let source = CGImageSourceCreateWithData(data as CFData, nil) else { return "" }
        for side in [size, size * 3 / 4, size / 2] {
            guard let square = square(source, max(16, side)) else { return "" }
            for quality in [0.5, 0.4, 0.3, 0.24, 0.18, 0.12] {
                guard let small = avif(square, quality) else { return "" }
                if small.count <= most { return small.base64EncodedString() }
            }
        }
        return ""
    }

    private static func square(_ source: CGImageSource, _ side: Int) -> CGImage? {
        let how: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: side * 3]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, how as CFDictionary) else { return nil }
        let side = min(side, image.width, image.height)     // making a small photo bigger adds bytes, not detail
        guard
              let c = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        let n = CGFloat(side), scale = n / CGFloat(min(image.width, image.height)), w = CGFloat(image.width) * scale, h = CGFloat(image.height) * scale
        c.setFillColor(.white); c.fill(CGRect(x: 0, y: 0, width: n, height: n))
        c.interpolationQuality = .high
        c.draw(image, in: CGRect(x: (n - w) / 2, y: (n - h) / 2, width: w, height: h))
        return c.makeImage()
    }

    private static func avif(_ image: CGImage, _ quality: Double) -> Data? {
        let out = NSMutableData()
        guard let to = CGImageDestinationCreateWithData(out, "public.avif" as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(to, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
        return CGImageDestinationFinalize(to) ? out as Data : nil
    }
}
