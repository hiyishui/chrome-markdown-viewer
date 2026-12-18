import { createHash } from "node:crypto";
import { constants, readSync } from "node:fs";
import { lstat, mkdtemp, open, realpath, rename, rm } from "node:fs/promises";
import { endianness } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const [root, allowedOrigin, callerOrigin] = process.argv.slice(2);
const limit = 16 * 1024 * 1024;
const littleEndian = endianness() === "LE";
const markdownPath = /\.(?:md|markdown)$/i;
const normalize = (source) => source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
const revisionOf = (bytes) => createHash("sha256").update(bytes).digest("hex");

try {
  if (!allowedOrigin || (callerOrigin !== allowedOrigin && callerOrigin + "/" !== allowedOrigin)) {
    throw new Error("Unauthorized extension.");
  }
  respond({ ok: true, ...await handleRequest(readRequest()) });
} catch (error) {
  const message = {
    ENOENT: "The original file or its folder could not be found.",
    EACCES: "macOS denied access to the original file.",
    EPERM: "macOS denied access to the original file."
  }[error.code];
  respond({ ok: false, error: message || error.message });
}

function readRequest() {
  const header = readBytes(4);
  const length = littleEndian ? header.readUInt32LE() : header.readUInt32BE();
  if (length < 1 || length > limit) throw new Error("The save request is too large or invalid.");
  return JSON.parse(readBytes(length).toString("utf8"));
}

function readBytes(length) {
  const bytes = Buffer.alloc(length);
  let offset = 0;
  while (offset < length) {
    const count = readSync(0, bytes, offset, length - offset);
    if (count === 0) throw new Error("Incomplete request from Chrome.");
    offset += count;
  }
  return bytes;
}

function respond(result) {
  const bytes = Buffer.from(JSON.stringify(result), "utf8");
  const header = Buffer.alloc(4);
  if (littleEndian) header.writeUInt32LE(bytes.length);
  else header.writeUInt32BE(bytes.length);
  process.stdout.write(Buffer.concat([header, bytes]));
}

async function handleRequest(request) {
  if (!["inspect", "save"].includes(request?.action) || typeof request.source !== "string" ||
      typeof request.url !== "string") {
    throw new Error("Invalid request from the extension.");
  }
  const originalPath = fileURLToPath(request.url);
  const target = await resolveMarkdown(originalPath);
  const original = await readOriginal(target);
  const revision = revisionOf(original.bytes);

  if (request.action === "inspect") {
    if (normalize(original.text) !== request.source) {
      throw new Error("The file differs from the loaded page. Refresh to load the current version.");
    }
    return { revision };
  }

  if (revision !== request.revision) {
    throw new Error("The file changed on disk. Your draft is still open.");
  }

  const lineEnding = original.text.match(/\r\n?|\n/)?.[0] || "\n";
  const bom = original.text.startsWith("\uFEFF") ? "\uFEFF" : "";
  const updated = Buffer.from(bom + request.source.replace(/\r\n?|\n/g, lineEnding), "utf8");
  await replaceOriginal(originalPath, target, original, updated);
  return { revision: revisionOf(updated) };
}

function isInsideRoot(path) {
  const fromRoot = relative(root, path);
  return fromRoot && fromRoot !== ".." && !fromRoot.startsWith(".." + sep) && !isAbsolute(fromRoot);
}

async function resolveMarkdown(path) {
  if (!isInsideRoot(path) || !markdownPath.test(path)) {
    throw new Error("Saving is only enabled for Markdown files under the configured articles folder.");
  }
  const target = await realpath(path);
  if (!isInsideRoot(target) || !markdownPath.test(target)) {
    throw new Error("The file resolves outside the configured Markdown folder.");
  }
  if (!(await lstat(target)).isFile()) throw new Error("The target is not a regular file.");
  return target;
}

async function readOriginal(path) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > limit) throw new Error("The original is not a supported Markdown file.");
    const bytes = await file.readFile();
    try {
      const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      return { stat, bytes, text };
    } catch {
      throw new Error("The original file must use UTF-8.");
    }
  } finally {
    await file.close();
  }
}

async function replaceOriginal(originalPath, target, original, bytes) {
  const staging = await mkdtemp(join(dirname(target), ".markdown-viewer-"));
  try {
    const draft = join(staging, "draft");
    const file = await open(draft, "wx", 0o600);
    try {
      await file.writeFile(bytes);
      await file.chmod(original.stat.mode & 0o777);
      await file.sync();
    } finally {
      await file.close();
    }

    // Recheck after preparing the replacement, in case another app edited or moved the file.
    if (await resolveMarkdown(originalPath) !== target) {
      throw new Error("The file moved on disk. Your draft is still open.");
    }
    const current = await readOriginal(target);
    if (current.stat.dev !== original.stat.dev || current.stat.ino !== original.stat.ino ||
        !current.bytes.equals(original.bytes)) {
      throw new Error("The file changed on disk. Your draft is still open.");
    }
    await rename(draft, target);
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}
