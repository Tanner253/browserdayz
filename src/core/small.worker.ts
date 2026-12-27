// Pictures made smaller off the page's own thread (see small.ts).
const page = self as unknown as { onmessage: ((e: MessageEvent<{ n: number; img: ImageBitmap; w: number; h: number }>) => void) | null; postMessage(m: unknown, t?: Transferable[]): void };
page.onmessage = async (e) => {
  const { n, img, w, h } = e.data;
  let out = img;
  try {
    out = await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    img.close();
  } catch {
    out = img;
  }
  page.postMessage({ n, img: out }, [out]);
};
page.postMessage({ up: true });
