import { createHash, randomUUID } from "node:crypto";
import { mkdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const hostName = "com.hiyishui.markdown_viewer";
const [articlesDirectory, explicitId] = process.argv.slice(2);

try {
  if (process.platform !== "darwin" || !articlesDirectory || process.argv.length > 4) {
    throw new Error("Usage on macOS: node native/install.mjs <articles-directory> [extension-id]");
  }

  const root = await realpath(articlesDirectory);
  if (root === "/" || root === await realpath(homedir()) || !(await stat(root)).isDirectory()) {
    throw new Error("Specify the articles folder you want the extension to access.");
  }
  const hostScript = fileURLToPath(new URL("host.mjs", import.meta.url));
  const extensionDirectory = dirname(dirname(hostScript));
  const extensionId = explicitId || unpackedId(extensionDirectory);
  if (!/^[a-p]{32}$/.test(extensionId)) throw new Error("Invalid Chrome extension ID.");
  const origin = `chrome-extension://${extensionId}/`;

  const appSupport = join(homedir(), "Library", "Application Support");
  const assistantDirectory = join(appSupport, "Markdown Viewer");
  const manifestDirectory = join(appSupport, "Google", "Chrome", "NativeMessagingHosts");
  await mkdir(assistantDirectory, { recursive: true, mode: 0o700 });
  await mkdir(manifestDirectory, { recursive: true });

  const launcher = join(assistantDirectory, "markdown-viewer-host");
  const args = [process.execPath, hostScript, root, origin].map(shellQuote).join(" ");
  await installFile(launcher, `#!/bin/sh\nexec ${args} "$@"\n`, 0o700);

  const manifest = {
    name: hostName,
    description: "Save Markdown under the configured articles folder.",
    path: launcher,
    type: "stdio",
    allowed_origins: [origin]
  };
  await installFile(join(manifestDirectory, hostName + ".json"), JSON.stringify(manifest, null, 2) + "\n", 0o600);
  console.log(`Registered Markdown Viewer for Chrome extension ${extensionId}.\nAllowed folder: ${root}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

function unpackedId(directory) {
  const digest = createHash("sha256").update(directory).digest("hex").slice(0, 32);
  return Array.from(digest, (digit) => "abcdefghijklmnop"[parseInt(digit, 16)]).join("");
}

function shellQuote(value) {
  return "'" + value.replaceAll("'", "'\\''") + "'";
}

async function installFile(path, contents, mode) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, contents, { flag: "wx", mode });
  try {
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}
