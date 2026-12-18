"use strict";

const hostName = "com.hiyishui.markdown_viewer";
const markdownPath = /\.(?:md|markdown)$/i;
let pendingWrite = Promise.resolve();

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== "markdown-original") return;
  const url = sender.url ? new URL(sender.url) : null;
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.tab ||
      url?.protocol !== "file:" || url.hostname || !markdownPath.test(url.pathname)) {
    respond({ ok: false, error: "Original saving is only available for local Markdown tabs." });
    return;
  }
  if (!["inspect", "save"].includes(message.action) || typeof message.source !== "string" ||
      (message.action === "save" && !/^[a-f0-9]{64}$/.test(message.revision))) {
    respond({ ok: false, error: "Invalid save request." });
    return;
  }

  const request = { action: message.action, url: url.href, source: message.source };
  if (message.action === "save") request.revision = message.revision;
  const send = async () => {
    try {
      respond(await chrome.runtime.sendNativeMessage(hostName, request));
    } catch (error) {
      respond({ ok: false, error: `Could not reach the local helper. ${error.message}` });
    }
  };
  if (message.action === "save") pendingWrite = pendingWrite.then(send, send);
  else send();
  return true;
});
