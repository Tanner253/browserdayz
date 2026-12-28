/**
 * One kind of ground's three pictures made into its layer of the ground's arrays (src/world/ground-pictures.ts), on a
 * thread of its own (ground-pictures.worker.ts) or, where a browser has no canvas there, on the page.
 */
export type Asked = { diff: ArrayBuffer; arm: ArrayBuffer; nor: ArrayBuffer; /** the side of its colour, and of its relief */ colour: number; relief: number };
export type Layer = {
  /** its colour, and in the fourth place how proud of the ground each point stands (the shade map: bright on what is open to the sky, dark in the cracks) */
  colour: Uint8Array;
  /** the two slopes of its normal, and its roughness */
  relief: Uint8Array;
  /** its mean colour, as light and not as the file's numbers; its mean roughness and its mean height */
  mean: [number, number, number];
  flat: [number, number];
};
type Canvas = Pick<CanvasRenderingContext2D, 'clearRect' | 'drawImage' | 'getImageData'>;

const asLight = new Float32Array(256);
for (let v = 0; v < 256; v++) asLight[v] = v / 255 <= 0.04045 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4);

/** @param canvas one of that many points a side, to unpack a picture on: kept by whoever asks, one of each size */
export async function layerOf(a: Asked, canvas: (side: number) => Canvas): Promise<Layer> {
  const unpack = (file: ArrayBuffer) => createImageBitmap(new Blob([file]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const [diffImg, armImg, norImg] = await Promise.all([unpack(a.diff), unpack(a.arm), unpack(a.nor)]);
  const draw = (img: ImageBitmap, side: number) => {
    const ctx = canvas(side);
    ctx.clearRect(0, 0, side, side);
    ctx.drawImage(img, 0, 0, side, side);
    return ctx.getImageData(0, 0, side, side).data;
  };
  const S = a.colour, R = a.relief, px = S * S;
  const diff = draw(diffImg, S), arm = draw(armImg, S), colour = new Uint8Array(diff);
  let r = 0, g = 0, b = 0, rough = 0, high = 0;
  for (let i = 0; i < px * 4; i += 4) {
    colour[i + 3] = arm[i];
    r += asLight[diff[i]];
    g += asLight[diff[i + 1]];
    b += asLight[diff[i + 2]];
    rough += arm[i + 1];
    high += arm[i];
  }
  const own = R === S ? arm : draw(armImg, R), relief = new Uint8Array(draw(norImg, R));
  for (let i = 0; i < R * R * 4; i += 4) {
    relief[i + 2] = own[i + 1];
    relief[i + 3] = 255;
  }
  for (const img of [diffImg, armImg, norImg]) img.close();
  return { colour, relief, mean: [r / px, g / px, b / px], flat: [rough / px / 255, high / px / 255] };
}
