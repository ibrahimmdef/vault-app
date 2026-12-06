// Runs every time you click the Vault icon in Chrome's toolbar.

// The name Chrome looks up to find the bridge program (see host/install-linux.sh)
const HOST = "com.vault.host";

const STATUS_TEXT = {
  locked: "Vault is locked. Unlock it in the app.",
  setup: "Create your vault in the app first.",
  closed: "Vault isn't open. Open the app to use it here.",
};

const message = document.getElementById("message");
const list = document.getElementById("logins");

/** Turns "https://www.github.com/login" into "github.com". */
function siteOf(url) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return null; // chrome://, file:// ...
  return hostname.replace(/^www\./, "");
}

/** Sends one message to the Vault app through the bridge and returns the reply. */
function ask(question) {
  return chrome.runtime.sendNativeMessage(HOST, question);
}

/** Builds one row: the login's title, and the username under it. */
function loginRow(login) {
  const item = document.createElement("li");
  const title = document.createElement("strong");
  title.textContent = login.title;
  const username = document.createElement("span");
  username.textContent = login.username || "No username";
  item.append(title, username);
  return item;
}

async function main() {
  // 1. Which site is open? (the tab you are looking at, in this window)
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = tab?.url ? siteOf(tab.url) : null;
  if (!site) {
    message.textContent = "Open a website to use Vault.";
    return;
  }

  try {
    // 2. Is Vault open and unlocked?
    const { status } = await ask({ type: "status" });
    if (status !== "unlocked") {
      message.textContent = STATUS_TEXT[status] ?? "Vault is starting…";
      return;
    }

    // 3. Which logins are saved for this site?
    const reply = await ask({ type: "getLogins", site });
    if (reply.type === "error") {
      message.textContent = reply.error;
      return;
    }
    if (reply.logins.length === 0) {
      message.textContent = `No logins saved for ${site}.`;
      return;
    }
    message.textContent = `Logins for ${site}`;
    list.append(...reply.logins.map(loginRow));
  } catch (err) {
    message.textContent = `Can't reach the bridge: ${err.message}`;
  }
}

main();
