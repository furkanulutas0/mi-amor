// Fotoğraftaki kişileri arka plandan ayırıp saydam PNG üretir (macOS 14+).
// Kullanım: swift araclar/kisileri-kes.swift fotograflar/03.webp fotograflar/03-kisiler.png
import Foundation
import Vision
import CoreImage

let a = CommandLine.arguments
guard a.count == 3, let img = CIImage(contentsOf: URL(fileURLWithPath: a[1])) else {
  print("Kullanım: swift kisileri-kes.swift <girdi> <cikti.png>"); exit(1)
}
let istek = VNGenerateForegroundInstanceMaskRequest()
let isleyici = VNImageRequestHandler(ciImage: img)
try isleyici.perform([istek])
guard let s = istek.results?.first else { print("Kişi bulunamadı"); exit(1) }

// Arka plandaki küçük figürleri ele: yalnızca alanı %8'den büyük olanlar kalsın.
let m = s.instanceMask
CVPixelBufferLockBaseAddress(m, .readOnly)
let w = CVPixelBufferGetWidth(m), h = CVPixelBufferGetHeight(m), r = CVPixelBufferGetBytesPerRow(m)
let p = CVPixelBufferGetBaseAddress(m)!.assumingMemoryBound(to: UInt8.self)
var alan = [Int: Int]()
for y in 0..<h { for x in 0..<w { alan[Int(p[y*r+x]), default: 0] += 1 } }
CVPixelBufferUnlockBaseAddress(m, .readOnly)
let secilen = IndexSet(s.allInstances.filter { Double(alan[$0] ?? 0) / Double(w*h) > 0.08 })
print("bulunan:", s.allInstances.count, "seçilen:", secilen.count)
let cikti = try s.generateMaskedImage(ofInstances: secilen.isEmpty ? s.allInstances : secilen, from: isleyici, croppedToInstancesExtent: false)
try CIContext().writePNGRepresentation(of: CIImage(cvPixelBuffer: cikti), to: URL(fileURLWithPath: a[2]), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
