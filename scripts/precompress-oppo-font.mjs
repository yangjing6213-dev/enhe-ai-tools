import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

const directory = new URL("../public/fonts/oppo-sans-4/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("manifest.json", directory), "utf8"));
const original = readFileSync(new URL(manifest.file, directory));
if (createHash("sha256").update(original).digest("hex") !== manifest.sha256) {
  throw new Error("OPPO Sans source differs from the approved font.");
}

// HTTP transport only. Never rewrite, subset or convert the licensed TTF.
const encoded = brotliCompressSync(original, {
  params: {
    [constants.BROTLI_PARAM_QUALITY]: 11,
    [constants.BROTLI_PARAM_LGWIN]: 24,
    [constants.BROTLI_PARAM_SIZE_HINT]: original.length,
  },
});
if (!brotliDecompressSync(encoded).equals(original)) {
  throw new Error("OPPO Sans transport integrity check failed.");
}
writeFileSync(new URL(manifest.file + ".br", directory), encoded);
console.log(`OPPO Sans verified: ${original.length} bytes, ${encoded.length} bytes over Brotli.`);
