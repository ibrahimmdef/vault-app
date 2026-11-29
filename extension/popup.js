// Runs every time you click the Vault icon in Chrome's toolbar.
const message = document.getElementById("message");

/** Turns "https://www.github.com/login" into "github.com". */
function siteOf(url) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return null; // chrome://, file:// ...
  return hostname.replace(/^www\./, "");
}

async function showSite() {
  // The tab you are looking at: active, in this window
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = tab?.url ? siteOf(tab.url) : null;
  message.textContent = site ? `You are on ${site}` : "Open a website to use Vault.";
}

showSite();

// The name Chrome looks up to find the bridge program (see host/install-linux.sh)
const HOST = "com.vault.host";

const STATUS_TEXT = {
  unlocked: "Vault is unlocked.",
  locked: "Vault is locked. Unlock it in the app.",
  setup: "Create your vault in the app first.",
  closed: "Vault isn't open. Open the app to use it here.",
};

const status = document.getElementById("status");

/** Asks the Vault app (through the bridge) whether it is locked. */
async function showStatus() {
  try {
    const reply = await chrome.runtime.sendNativeMessage(HOST, { type: "status" });
    status.textContent = STATUS_TEXT[reply.status] ?? "Vault is starting…";
  } catch (err) {
    status.textContent = `Can't reach the bridge: ${err.message}`;
  }
}

showStatus();
