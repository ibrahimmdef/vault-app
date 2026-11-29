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

function setStatus(next) {
  status = next;
}

/** Where the socket lives. The bridge program uses the same address. */
function socketPath(userData) {
  if (process.platform === "win32") return "\\\\.\\pipe\\vault-bridge";
  return path.join(userData, "bridge.sock");
}

/** Decides what to reply. Only "status" for now. */
function answer(message) {
  if (message.type === "status") return { type: "status", status };
  return { type: "error", error: `Unknown message: ${message.type}` };
}

function start(userData) {
  const address = socketPath(userData);
  // A socket file left over from a crash would block the new one
  if (process.platform !== "win32") fs.rmSync(address, { force: true });

  const server = net.createServer((socket) => {
    let text = "";
    socket.on("data", (chunk) => {
      text += chunk.toString("utf8");
      const end = text.indexOf("\n");
      if (end === -1) return; // the line isn't complete yet
      let reply;
      try {
        reply = answer(JSON.parse(text.slice(0, end)));
      } catch {
        reply = { type: "error", error: "That message isn't valid JSON." };
      }
      socket.end(JSON.stringify(reply) + "\n");
    });
    socket.on("error", () => {}); // the other side hung up: nothing to do
  });

  server.listen(address);
  return server;
}

module.exports = { start, setStatus, socketPath };
