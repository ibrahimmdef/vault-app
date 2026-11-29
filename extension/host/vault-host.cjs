#!/usr/bin/env node
// The bridge. Chrome starts this program when the extension sends a message,
// and they talk through stdin/stdout.
//
// Every message is: 4 bytes saying how long the JSON is, then the JSON itself.
// Chrome reads that length first, so it knows where one message ends.

const net = require("node:net");
const os = require("node:os");
const path = require("node:path");

let buffer = Buffer.alloc(0);

process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  // A chunk can hold half a message or several: handle every complete one
  while (buffer.length >= 4) {
    const length = buffer.readUInt32LE(0);
    if (buffer.length < 4 + length) break; // wait for the rest
    const message = JSON.parse(buffer.subarray(4, 4 + length).toString("utf8"));
    buffer = buffer.subarray(4 + length);
    answer(message).then(send);
  }
});

/** Decides what to reply. "ping" is answered here, everything else by the Vault app. */
async function answer(message) {
  if (message.type === "ping") return { type: "pong" };
  try {
    return await askVault(message);
  } catch {
    // Nobody is listening on the socket: the app is closed
    if (message.type === "status") return { type: "status", status: "closed" };
    return { type: "error", error: "Vault isn't open." };
  }
}

/** The Vault app's door (electron/bridge.cjs uses the same address). */
function vaultAddress() {
  if (process.platform === "win32") return "\\\\.\\pipe\\vault-bridge";
  return path.join(os.homedir(), ".config", "Vault", "bridge.sock");
}

/** Sends one line of JSON to the Vault app and waits for its one-line reply. */
function askVault(message) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(vaultAddress());
    let text = "";
    socket.on("connect", () => socket.write(JSON.stringify(message) + "\n"));
    socket.on("data", (chunk) => (text += chunk.toString("utf8")));
    socket.on("end", () => resolve(JSON.parse(text)));
    socket.on("error", reject);
  });
}

function send(message) {
  const json = Buffer.from(JSON.stringify(message), "utf8");
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length, 0);
  process.stdout.write(Buffer.concat([length, json]));
}
