// bun add -D sharp
import sharp from 'sharp';
import { mkdirSync } from 'fs';

const INPUT = './public/images/logo.png'; // seu logo original
const OUT   = './public/icons';
const SIZES = [72, 96, 128, 144, 152, 192, 384, 512];

mkdirSync(OUT, { recursive: true });

for (const size of SIZES) {
  await sharp(INPUT)
    .resize(size, size, { fit: 'contain', background: { r: 253, g: 242, b: 248, alpha: 1 } })
    .png()
    .toFile(`${OUT}/icon-${size}x${size}.png`);
  console.log(`✓ icon-${size}x${size}.png`);
}

console.log('Todos os ícones gerados em /public/icons/');