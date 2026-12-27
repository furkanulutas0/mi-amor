// Fotoğrafı bu Mac'te, internete göndermeden çizgi roman görünümüne çevirir (macOS 14+).
// Kullanım: cizgi-roman <girdi> <cikti.jpg>
import Foundation
import Vision
import CoreImage

let arg = CommandLine.arguments
guard arg.count == 3, var img = CIImage(contentsOf: URL(fileURLWithPath: arg[1]), options: [.applyOrientationProperty: true]) else {
  print("Kullanım: cizgi-roman <girdi> <cikti.jpg>"); exit(1)
}
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CIContext(options: [.workingColorSpace: NSNull()])
let olcek = 1536 / max(img.extent.width, img.extent.height)
img = img.transformed(by: .init(translationX: -img.extent.minX, y: -img.extent.minY))
let W = Int(img.extent.width * olcek), H = Int(img.extent.height * olcek), N = W * H
// Kenarlar soluklaşmasın diye önce sınırlar uzatılır.
img = img.clampedToExtent().applyingFilter("CILanczosScaleTransform", parameters: ["inputScale": olcek, "inputAspectRatio": 1])
let kutu = CGRect(x: 0, y: 0, width: W, height: H)
guard let cg = ctx.createCGImage(img, from: kutu, format: .RGBA8, colorSpace: sRGB) else { exit(1) }

typealias V = SIMD3<Float>
func satirlar(_ f: @escaping (Int) -> Void) { DispatchQueue.concurrentPerform(iterations: H, execute: f) }
func tampon<T>(_ v: T, _ n: Int = N) -> UnsafeMutablePointer<T> { let p = UnsafeMutablePointer<T>.allocate(capacity: n); p.initialize(repeating: v, count: n); return p }
@inline(__always) func sx(_ v: Int) -> Int { min(W - 1, max(0, v)) }
@inline(__always) func sy(_ v: Int) -> Int { min(H - 1, max(0, v)) }
@inline(__always) func pay(_ a: Float, _ b: Float, _ x: Float) -> Float { let t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

var ham = [UInt8](repeating: 0, count: N * 4)
let g = CGContext(data: &ham, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4, space: sRGB, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
g.draw(cg, in: kutu)
var renk = tampon(V(0, 0, 0))
for i in 0..<N { renk[i] = V(Float(ham[i*4]), Float(ham[i*4+1]), Float(ham[i*4+2])) / 255 }
let lumaK = V(0.299, 0.587, 0.114)
@inline(__always) func luma(_ c: V) -> Float { (c * lumaK).sum() }

// ---- kişi maskesi ve yüzler ----
let maske = tampon(Float(0)), yuz = tampon(Float(0)), yuzCap = tampon(3) // yüz büyükse fırça da büyür
let isleyici = VNImageRequestHandler(cgImage: cg)
let mIstek = VNGeneratePersonSegmentationRequest(); mIstek.qualityLevel = .accurate; mIstek.outputPixelFormat = kCVPixelFormatType_OneComponent8
let yIstek = VNDetectFaceRectanglesRequest()
try? isleyici.perform([mIstek, yIstek])
if let b = mIstek.results?.first?.pixelBuffer {
  var c = CIImage(cvPixelBuffer: b, options: [.colorSpace: NSNull()])
  c = c.transformed(by: .init(scaleX: CGFloat(W) / c.extent.width, y: CGFloat(H) / c.extent.height))
  var m = [Float](repeating: 0, count: N)
  ctx.render(c, toBitmap: &m, rowBytes: W * 4, bounds: kutu, format: .Rf, colorSpace: nil)
  for i in 0..<N { maske[i] = m[i] }
}
for y in yIstek.results ?? [] {
  let r = y.boundingBox, cx = Float(r.midX) * Float(W), cy = Float(1 - r.midY) * Float(H), a = Float(r.width) * Float(W) * 0.72, b = Float(r.height) * Float(H) * 0.8
  for j in 0..<H { for i in 0..<W { let d = hypotf((Float(i) - cx) / a, (Float(j) - cy) / b); let v = 1 - pay(0.75, 1.15, d); if v > yuz[j*W+i] { yuz[j*W+i] = v; yuzCap[j*W+i] = min(7, max(2, Int(Float(r.width) * Float(W) / 62))) } } }
}

// ---- ayrılabilir gauss ----
func bulanik(_ s: UnsafeMutablePointer<V>, _ sigma: Float) {
  let r = Int(ceil(sigma * 2.5)); let k = (-r...r).map { expf(-Float($0 * $0) / (2 * sigma * sigma)) }; let t = k.reduce(0, +), ara = tampon(V(0, 0, 0))
  satirlar { y in for x in 0..<W { var c = V(0,0,0); for d in -r...r { c += s[y*W + sx(x+d)] * k[d+r] }; ara[y*W+x] = c / t } }
  satirlar { y in for x in 0..<W { var c = V(0,0,0); for d in -r...r { c += ara[sy(y+d)*W + x] * k[d+r] }; s[y*W+x] = c / t } }
  ara.deallocate()
}
// ---- kenarları koruyan yumuşatma ----
func ikili(_ r: Int, _ ss: Float, _ sr: Float) {
  let h = tampon(V(0, 0, 0)), s = renk
  satirlar { y in for x in 0..<W {
    let o = s[y*W+x]; var c = V(0,0,0), t: Float = 0
    for j in stride(from: -r, through: r, by: 1) { for i in stride(from: -r, through: r, by: 1) {
      let q = s[sy(y+j)*W + sx(x+i)], d = q - o, w = expf(-Float(i*i + j*j) / (2*ss*ss) - (d*d).sum() / (2*sr*sr)); c += q * w; t += w
    } }
    h[y*W+x] = c / t
  } }
  s.deallocate(); renk = h
}
ikili(4, 2.6, 0.10); ikili(4, 2.6, 0.08); ikili(4, 2.6, 0.06)

// ---- çizgi akışı: yapı tensörü ----
let tens = tampon(V(0, 0, 0)), L = tampon(Float(0))
for i in 0..<N { L[i] = luma(renk[i]) }
satirlar { y in for x in 0..<W {
  func l(_ a: Int, _ b: Int) -> Float { L[sy(y+b)*W + sx(x+a)] }
  let gx = (l(1,-1) + 2*l(1,0) + l(1,1) - l(-1,-1) - 2*l(-1,0) - l(-1,1)) / 4, gy = (l(-1,1) + 2*l(0,1) + l(1,1) - l(-1,-1) - 2*l(0,-1) - l(1,-1)) / 4
  tens[y*W+x] = V(gx*gx, gx*gy, gy*gy)
} }
bulanik(tens, 3)
@inline(__always) func teget(_ i: Int) -> (Float, Float) {
  let t = tens[i], e = (t.x + t.z + sqrtf((t.x - t.z)*(t.x - t.z) + 4*t.y*t.y)) / 2
  let a = e - t.x, b = -t.y, n = hypotf(a, b)
  return n < 1e-7 ? (t.x >= t.z ? (0, 1) : (1, 0)) : (a / n, b / n)
}
@inline(__always) func ornek(_ p: UnsafeMutablePointer<Float>, _ x: Float, _ y: Float) -> Float {
  let x0 = Int(floorf(x)), y0 = Int(floorf(y)), a = x - Float(x0), b = y - Float(y0)
  return (p[sy(y0)*W+sx(x0)]*(1-a) + p[sy(y0)*W+sx(x0+1)]*a)*(1-b) + (p[sy(y0+1)*W+sx(x0)]*(1-a) + p[sy(y0+1)*W+sx(x0+1)]*a)*b
}

// ---- düz boya alanları: 8 dilimli Kuwahara, yüzde daha ince ----
let boya = tampon(V(0, 0, 0))
satirlar { y in for x in 0..<W {
  let i0 = y*W+x, f = yuz[i0], r = f > 0.5 ? yuzCap[i0] : (maske[i0] > 0.5 ? 6 : 8)
  var top = [V](repeating: V(0,0,0), count: 8), kare = [Float](repeating: 0, count: 8), say = [Float](repeating: 0, count: 8), ton = [Float](repeating: 0, count: 8)
  for j in -r...r { for i in -r...r where i*i + j*j <= r*r {
    let q = renk[sy(y+j)*W + sx(x+i)], l = luma(q)
    let d = Int((atan2f(Float(j), Float(i)) + .pi) / (2 * .pi) * 8) & 7
    top[d] += q; ton[d] += l; kare[d] += l*l; say[d] += 1
  } }
  var c = V(0,0,0), t: Float = 0
  for d in 0..<8 where say[d] > 0 {
    let o = ton[d] / say[d], v = max(0, kare[d] / say[d] - o*o), w = powf(1 / (1 + sqrtf(v) * 90), 8) + 1e-12
    c += top[d] / say[d] * w; t += w
  }
  boya[i0] = c / t
} }

// ---- akışa uyan mürekkep çizgisi (FDoG) ----
let dog = tampon(Float(0)), cizgi = tampon(Float(1))
satirlar { y in for x in 0..<W {
  let i = y*W+x, (tx, ty) = teget(i), s1: Float = 1.15, s2: Float = 1.84
  var a: Float = 0, b: Float = 0, ta: Float = 0, tb: Float = 0
  for k in -5...5 { let d = Float(k), v = ornek(L, Float(x) - ty*d, Float(y) + tx*d), w1 = expf(-d*d/(2*s1*s1)), w2 = expf(-d*d/(2*s2*s2)); a += v*w1; ta += w1; b += v*w2; tb += w2 }
  dog[i] = a/ta - 0.985 * b/tb
} }
satirlar { y in for x in 0..<W {
  var c = dog[y*W+x], t: Float = 1
  for yon in [Float(1), -1] {
    var px = Float(x), py = Float(y), ox: Float = 0, oy: Float = 0
    for k in 1...7 {
      var (tx, ty) = teget(sy(Int(py.rounded()))*W + sx(Int(px.rounded())))
      if k == 1 { tx *= yon; ty *= yon } else if tx*ox + ty*oy < 0 { tx = -tx; ty = -ty }
      px += tx; py += ty; ox = tx; oy = ty
      let w = expf(-Float(k*k) / 18); c += ornek(dog, px, py) * w; t += w
    }
  }
  // Arka planda yalnızca güçlü çizgiler kalsın, kişiler öne çıksın.
  let i = y*W+x, esik: Float = maske[i] > 0.5 ? 0.002 : -0.010
  cizgi[i] = pay(esik - 0.011, esik + 0.001, c / t)
} }

// ---- renk, tonlama, kontür ----
let kenar = tampon(V(0, 0, 0)); for i in 0..<N { kenar[i] = V(repeating: maske[i] > 0.5 ? 1 : 0) }
bulanik(kenar, 2.2)
satirlar { y in for x in 0..<W {
  let i = y*W+x; var c = boya[i]; var l = luma(c)
  let duzey: Float = yuz[i] > 0.5 ? 9 : 8, q = l * duzey, taban = floorf(q), k = q - taban
  let yeni = (taban + 0.5 + tanhf((k - 0.5) * (yuz[i] > 0.5 ? 5 : 6)) * 0.5) / duzey
  c *= (l > 0.001 ? (l + (yeni - l) * 0.75) / l : 1); l = luma(c)
  c = V(repeating: l) + (c - V(repeating: l)) * 1.38
  c = c * V(1.035, 1.0, 0.955)
  c.clamp(lowerBound: V(0,0,0), upperBound: V(1,1,1))
  c = V(powf(c.x, 0.9), powf(c.y, 0.9), powf(c.z, 0.9))
  let kontur = 1 - pay(0.10, 0.36, 0.5 - abs(kenar[i].x - 0.5)) * 0.95
  let m = min(cizgi[i] * 0.94 + 0.06, kontur), murekkep = V(0.078, 0.055, 0.05)
  c = murekkep + (c - murekkep) * m
  c.clamp(lowerBound: V(0,0,0), upperBound: V(1,1,1))
  ham[i*4] = UInt8(c.x*255); ham[i*4+1] = UInt8(c.y*255); ham[i*4+2] = UInt8(c.z*255); ham[i*4+3] = 255
} }
let son = CIImage(cgImage: g.makeImage()!)
try CIContext().writeJPEGRepresentation(of: son, to: URL(fileURLWithPath: arg[2]), colorSpace: sRGB, options: [CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String): 0.92])
