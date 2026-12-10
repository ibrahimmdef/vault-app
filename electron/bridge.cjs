// The door for the Chrome extension.
// The extension's bridge program (extension/host/vault-host.cjs) knocks here
// through a local socket: a private line that only works on this computer,
// never over the internet.
//
// Each message is one line of JSON, and each reply is one line of JSON.

const net = require("node:net");
const fs = require("node:fs");
const path = require("node:path");

let status = "loading"; // updated by the app: "setup" | "locked" | "unlocked"
let askPage = null; // set by main.cjs: passes a question to the React page and returns its reply
let pendingFill = null; // { id, until }: the login whose website was just opened from the app

const PENDING_FOR = 60_000; // the site has one minute to open
const MAX_MESSAGE = 64 * 1024; // real messages are tiny: anything bigger is refused

function setStatus(next) {
  status = next;
  if (next !== "unlocked") pendingFill = null; // locking forgets it
}

/** Called when you open a login's website from the app. */
function setPendingFill(id) {
  pendingFill = { id, until: Date.now() + PENDING_FOR };
}

/**
 * The extension asks this when a new tab shows a login form.
 * Answers with the waiting login's password, once, and only if the page is that login's site.
 */
async function takePendingFill(site) {
  if (!pendingFill || Date.now() > pendingFill.until) {
    pendingFill = null;
    return { type: "none" };
  }
  const reply = await askPage({ type: "getPassword", site, id: pendingFill.id });
  if (reply.type !== "password") return { type: "none" }; // another site: keep waiting
  pendingFill = null; // used once
  return reply;
}

function setPageHandler(handler) {
  askPage = handler;
}

/** Where the socket lives. The bridge program uses the same address. */
function socketPath(userData) {
  if (process.platform === "win32") return "\\\\.\\pipe\\vault-bridge";
  return path.join(userData, "bridge.sock");
}

/**
 * Decides what to reply. "status" is answered here.
 * Everything else needs the logins, and only the React page can read them
 * (the vault is decrypted there), so it is passed on, and only while unlocked.
 */
async function answer(message) {
  if (message.type === "status") return { type: "status", status };
  if (status !== "unlocked") return { type: "error", error: "Vault is locked." };
  if (message.type === "takePendingFill") return takePendingFill(message.site);
  return askPage(message);
}

function start(userData) {
  const address = socketPath(userData);
  // A socket file left over from a crash would block the new one
  if (process.platform !== "win32") fs.rmSync(address, { force: true });

  const server = net.createServer((socket) => {
    let text = "";
    socket.on("data", (chunk) => {
      text += chunk.toString("utf8");
      if (text.length > MAX_MESSAGE) return socket.destroy();
      const end = text.indexOf("\n");
      if (end === -1) return; // the line isn't complete yet
      let message;
      try {
        message = JSON.parse(text.slice(0, end));
      } catch {
        socket.end(JSON.stringify({ type: "error", error: "That message isn't valid JSON." }) + "\n");
        return;
      }
      answer(message)
        .catch((err) => ({ type: "error", error: err.message }))
        .then((reply) => socket.end(JSON.stringify(reply) + "\n"));
    });
    socket.on("error", () => {}); // the other side hung up: nothing to do
  });

  server.listen(address, () => {
    // Only you can use the door: no other user on this computer can connect
    if (process.platform !== "win32") fs.chmodSync(address, 0o600);
  });
  return server;
}

module.exports = { start, setStatus, setPageHandler, setPendingFill, socketPath };
