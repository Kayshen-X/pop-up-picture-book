import { open, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const argumentsList = process.argv.slice(2);
const externalAudio = argumentsList.includes("--external-audio");
const [directory, count, extra] = argumentsList.filter(value => value !== "--external-audio");
const expectedBooks = count === undefined ? undefined : Number(count);
if (!directory || extra || (count !== undefined && (!/^\d+$/.test(count) || !Number.isSafeInteger(expectedBooks) || expectedBooks < 1))) {
  console.error("Usage: node check-site.mjs STATIC_DIRECTORY [EXPECTED_BOOKS] [--external-audio]");
  process.exit(2);
}

const root = resolve(directory);
const issues = [];
const bookIds = new Set();
const assetIds = new Map();
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const readable = value => typeof value === "string" && value.trim().length > 0;
let spreadCount = 0;

async function inspectAsset(location, file, type) {
  let handle;
  try {
    handle = await open(join(root, file), "r");
    const header = Buffer.alloc(12);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const valid = type === "WebP"
      ? bytesRead === 12 && header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WEBP"
      : bytesRead >= 3 && (header.toString("ascii", 0, 3) === "ID3" || (header[0] === 0xff && (header[1] & 0xe0) === 0xe0));
    if (!valid) issues.push(`${location}: ${file} is not a ${type} file`);
  } catch (error) {
    issues.push(`${location}: cannot read ${file} (${error.code ?? error.message})`);
  } finally {
    await handle?.close();
  }
}

try {
  const entry = await stat(join(root, "index.html"));
  if (!entry.isFile() || entry.size === 0) issues.push("index.html is missing or empty");
  const { books } = await import(pathToFileURL(join(root, "books.js")));
  if (!Array.isArray(books) || books.length === 0) throw new Error("books.js must export a nonempty books array");
  if (expectedBooks !== undefined && books.length !== expectedBooks) {
    issues.push(`Expected ${expectedBooks} books; found ${books.length}`);
  }

  for (const [bookIndex, book] of books.entries()) {
    if (!book || !readable(book.id) || !idPattern.test(book.id)) {
      issues.push(`Book ${bookIndex + 1}: invalid book id`);
      continue;
    }
    if (bookIds.has(book.id)) issues.push(`Duplicate book id: ${book.id}`);
    bookIds.add(book.id);
    if (!readable(book.title) || !readable(book.description)) issues.push(`${book.id}: missing title or summary`);
    if (!Array.isArray(book.pages) || book.pages[0]?.id !== "cover") {
      issues.push(`${book.id}: the first spread must have id "cover"`);
      continue;
    }
    const pageIds = new Set();
    for (const page of book.pages) {
      spreadCount++;
      if (!page || !readable(page.id) || !idPattern.test(page.id)) {
        issues.push(`${book.id}: invalid spread id`);
        continue;
      }
      const location = `${book.id}/${page.id}`;
      if (pageIds.has(page.id)) issues.push(`${location}: duplicate spread id`);
      pageIds.add(page.id);
      if (!readable(page.text) || !readable(page.alt) || !readable(page.label) || !readable(page.name) ||
          !Array.isArray(page.title) || !page.title.length || !page.title.every(readable)) {
        issues.push(`${location}: missing copy, alternative text, or heading`);
      }
      if (!Array.isArray(page.star) || page.star.length !== 2 || !page.star.every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
        issues.push(`${location}: scene highlight must use two percentages from 0 to 100`);
      }
      const asset = page.asset ?? page.id;
      if (!readable(asset) || !idPattern.test(asset)) {
        issues.push(`${location}: invalid asset name`);
        continue;
      }
      if (assetIds.has(asset)) {
        issues.push(`${location}: asset name ${asset} is also used by ${assetIds.get(asset)}`);
      }
      assetIds.set(asset, location);
      await Promise.all([
        inspectAsset(location, `assets/${asset}.webp`, "WebP"),
        ...(externalAudio ? [] : [inspectAsset(location, `assets/voice/${asset}.mp3`, "MP3")]),
      ]);
    }
  }

  if (issues.length) {
    for (const issue of issues) console.error(issue);
    process.exitCode = 1;
  } else {
    console.log(`${books.length} books · ${spreadCount} spreads · matching ${externalAudio ? "WebP assets with external audio" : "WebP and MP3 assets"}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
