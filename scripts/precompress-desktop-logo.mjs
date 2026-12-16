import { readFileSync, writeFileSync } from "node:fs";
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";

const logo = new URL("../public/images/brand/enhe-standard-black-preview.gif", import.meta.url);
const original = readFileSync(logo);
const encoded = brotliCompressSync(original, {
  params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
});
if (!brotliDecompressSync(encoded).equals(original)) {
  throw new Error("Desktop logo transport integrity check failed.");
}
writeFileSync(new URL(logo.href + ".br"), encoded);
console.log(`Desktop logo verified: ${original.length} bytes, ${encoded.length} bytes over Brotli.`);
