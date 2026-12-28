import sharp from "sharp";
import { mkdir } from "node:fs/promises";
await mkdir("public/icon", { recursive: true });
for (const size of [16, 32, 48, 128])
  await sharp("public/logo.svg", { density: 512 })
    .resize(size)
    .png()
    .toFile("public/icon/" + size + ".png");
