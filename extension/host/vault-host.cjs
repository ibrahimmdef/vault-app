#!/usr/bin/env node
// The bridge. Chrome starts this program when the extension sends a message,
// and they talk through stdin/stdout.
//
// Every message is: 4 bytes saying how long the JSON is, then the JSON itself.
// Chrome reads that length first, so it knows where one message ends.

let buffer = Buffer.alloc(0);

process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  // A chunk can hold half a message or several: handle every complete one
  while (buffer.length >= 4) {
    const length = buffer.readUInt32LE(0);
    if (buffer.length < 4 + length) break; // wait for the rest
    const message = JSON.parse(buffer.subarray(4, 4 + length).toString("utf8"));
    buffer = buffer.subarray(4 + length);
    send(answer(message));
  }
});

/** Decides what to reply. Only "ping" for now. */
function answer(message) {
  if (message.type === "ping") return { type: "pong" };
  return { type: "error", error: `Unknown message: ${message.type}` };
}

function send(message) {
  const json = Buffer.from(JSON.stringify(message), "utf8");
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length, 0);
  process.stdout.write(Buffer.concat([length, json]));
}
