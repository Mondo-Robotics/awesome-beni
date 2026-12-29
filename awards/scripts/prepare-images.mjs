// Optional asset refresh. Builds and CI only read the checked-in WebP files.
import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import projects from "../app/projects.json" with { type: "json" };

const hash = (value) => createHash("sha256").update(value).digest("hex");
const media = new Map();
for (const item of projects) {
  for (const url of [
    item.image,
    item.altImage,
    ...item.variants.map((v) => v.image),
  ]) {
    if (url) media.set(url, "cover");
  }
  if (item.avatar) media.set(item.avatar, "avatar");
}

async function download(url) {
  const hosts = [
    "makerworld.bblmw.com",
    "public-cdn.bblmw.com",
    "raw.githubusercontent.com",
    "avatars.githubusercontent.com",
  ];
  const source = new URL(url);
  if (source.protocol !== "https:" || !hosts.includes(source.hostname))
    throw Error("Unexpected media origin");
  const response = await fetch(url, {
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });
  if (!response.ok)
    throw Error(`Failed to download ${url} (${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}

await mkdir("public/images", { recursive: true });
const manifest = {};
for (const [url, kind] of media) {
  const bytes = process.env.ABAS_SOURCE_CACHE
    ? await readFile(process.env.ABAS_SOURCE_CACHE + "/" + hash(url))
    : await download(url);
  const info = await sharp(bytes, { animated: true }).metadata();
  const animated = info.pages > 1;
  async function encode(width, quality) {
    let image = sharp(bytes, { animated });
    if (!animated) image = image.autoOrient();
    const result = await image
      .resize({ width, withoutEnlargement: true })
      .webp({ quality, effort: 5 })
      .toBuffer();
    const id = hash(result).slice(0, 16);
    await writeFile("public/images/" + id + ".webp", result);
    return id;
  }
  manifest[url] =
    kind === "avatar"
      ? [await encode(96, 82)]
      : [
          animated ? await encode(300, 70) : await encode(480, 82),
          await encode(1200, 88),
        ];
}
await writeFile("app/images.json", JSON.stringify(manifest, null, 2) + "\n");
console.log("Prepared " + media.size + " source images.");
