// Draws the app icon: a dot-matrix play button on dark glass. Usage: icon <out.iconset>
import Cocoa
let out = CommandLine.arguments[1]
func draw(_ px: Int) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let k = CGFloat(px) / 1024
    func c(_ h: Int, _ a: CGFloat = 1) -> NSColor { NSColor(srgbRed: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: a) }
    let box = NSRect(x: 100 * k, y: 100 * k, width: 824 * k, height: 824 * k), shape = NSBezierPath(roundedRect: box, xRadius: 186 * k, yRadius: 186 * k)
    NSGradient(colors: [c(0x3a5a8f), c(0x1d2636), c(0x14161c)])!.draw(in: shape, angle: 60)
    NSGraphicsContext.saveGraphicsState()
    shape.addClip()
    shape.lineWidth = 14 * k
    c(0xc9dcff, 0.45).setStroke()
    shape.stroke()
    NSGraphicsContext.restoreGraphicsState()
    let rows = ["1100000", "1111000", "1111110", "1111111", "1111110", "1111000", "1100000"], step = 74 * k, r = 27 * k
    for (y, row) in rows.enumerated() { for (x, on) in row.enumerated() where on == "1" {
        c(y == 3 ? 0x9cc2ff : 0xf0f4ff).setFill()
        let cx = 512 * k + (CGFloat(x) - 2.7) * step, cy = 512 * k + CGFloat(3 - y) * step
        NSBezierPath(ovalIn: NSRect(x: cx - r, y: cy - r, width: 2 * r, height: 2 * r)).fill()
    } }
    return rep.representation(using: .png, properties: [:])!
}
try! FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
for s in [16, 32, 128, 256, 512] { for f in [1, 2] { try! draw(s * f).write(to: URL(fileURLWithPath: "\(out)/icon_\(s)x\(s)\(f == 2 ? "@2x" : "").png")) } }
