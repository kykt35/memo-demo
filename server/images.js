import sharp from 'sharp';

const maxBytes = 2 * 1024 * 1024;
export const invalidImage = '2 MiB 以下の JPEG・PNG・WebP 画像を選んでください。';

export async function encodeImage(value, resize) {
  if (typeof value !== 'string') throw new Error(invalidImage);
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw new Error(invalidImage);
  const input = Buffer.from(match[2], 'base64');
  if (input.length > maxBytes) throw new Error(invalidImage);
  const image = sharp(input, { limitInputPixels: 25_000_000 });
  if ((await image.metadata()).format !== match[1]) throw new Error(invalidImage);
  return image.rotate().resize(resize).webp().toBuffer();
}
