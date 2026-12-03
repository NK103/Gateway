"use client";
/**
 * On-device barcode helpers. Images never leave the device: decoding runs in
 * the browser (native BarcodeDetector where available, ZXing otherwise).
 */
import type { IScannerControls } from "@zxing/browser";

const FORMATS = ["pdf417", "aztec", "qr_code", "data_matrix"];

type NativeDetector = { detect(src: ImageBitmapSource): Promise<{ rawValue: string; format: string }[]> };
type NativeCtor = { new (o: { formats: string[] }): NativeDetector; getSupportedFormats(): Promise<string[]> };

async function nativeDetector(): Promise<NativeDetector | null> {
  const Ctor = (globalThis as unknown as { BarcodeDetector?: NativeCtor }).BarcodeDetector;
  if (!Ctor) return null;
  try {
    const supported = await Ctor.getSupportedFormats();
    const formats = FORMATS.filter((f) => supported.includes(f));
    return formats.length ? new Ctor({ formats }) : null;
  } catch {
    return null;
  }
}

async function zxingReader() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.PDF_417, BarcodeFormat.AZTEC, BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

/** Decode a boarding-pass barcode from an image file (photo or screenshot). */
export async function decodeImageFile(file: File): Promise<string> {
  const native = await nativeDetector();
  if (native) {
    try {
      const bmp = await createImageBitmap(file);
      const found = await native.detect(bmp);
      if (found[0]?.rawValue) return found[0].rawValue;
    } catch {
      /* fall through to ZXing */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const reader = await zxingReader();
    // Try the image as-is, then a downscaled copy (large photos often decode better smaller).
    try {
      return (await reader.decodeFromImageUrl(url)).getText();
    } catch {
      const scaled = await downscale(url, 1400);
      return (await reader.decodeFromImageUrl(scaled)).getText();
    }
  } catch {
    throw new Error("No boarding-pass barcode found in that image. Try a sharper photo or a screenshot of the pass.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function downscale(url: string, max: number): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

/** Continuous camera scanning. Returns a stop function. */
export async function scanFromCamera(video: HTMLVideoElement, onResult: (text: string) => void): Promise<() => void> {
  const native = await nativeDetector();
  if (native) {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    video.srcObject = stream;
    await video.play();
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      try {
        const r = await native.detect(video);
        if (r[0]?.rawValue) {
          onResult(r[0].rawValue);
          return;
        }
      } catch {
        /* keep scanning */
      }
      setTimeout(tick, 180);
    };
    tick();
    return () => {
      stopped = true;
      stream.getTracks().forEach((t) => t.stop());
    };
  }
  const reader = await zxingReader();
  let controls: IScannerControls | null = null;
  controls = await reader.decodeFromConstraints({ video: { facingMode: "environment" }, audio: false }, video, (result) => {
    if (result) onResult(result.getText());
  });
  return () => controls?.stop();
}

/** Render a BCBP string as a PDF417 barcode onto a canvas. */
export async function drawPdf417(canvas: HTMLCanvasElement, text: string, scale = 2) {
  const bwip = (await import("bwip-js/browser")).default;
  // `columns` is a BWIPP PDF417 option passed straight through; it isn't in bwip-js's typings.
  const opts = { bcid: "pdf417", text, scale, height: 10, columns: 6, paddingwidth: 8, paddingheight: 8, backgroundcolor: "FFFFFF" };
  bwip.toCanvas(canvas, opts as unknown as Parameters<typeof bwip.toCanvas>[1]);
}
