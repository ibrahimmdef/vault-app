// Runs every time you click the Vault icon in Chrome's toolbar.

// The name Chrome looks up to find the bridge program (see host/install-linux.sh)
const HOST = "com.vault.host";

const STATUS_TEXT = {
  locked: "Vault is locked. Unlock it in the app.",
  setup: "Create your vault in the app first.",
  closed: "Vault isn't open. Open the app to use it here.",
};

const FILL_PROBLEMS = {
  "wrong-site": "The page changed. Open Vault again.",
  "no-form": "There's no password box on this page.",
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

/** Builds one row: a button with the login's title, and the username under it. */
function loginRow(login, onPick) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  const title = document.createElement("strong");
  title.textContent = login.title;
  const username = document.createElement("span");
  username.textContent = login.username || "No username";
  button.append(title, username);
  button.addEventListener("click", () => onPick(login));
  item.append(button);
  return item;
}

/** Gets the password from Vault and types it into the page. */
async function fill(tab, site, login) {
  message.textContent = "Filling…";
  const reply = await ask({ type: "getPassword", site, id: login.id });
  if (reply.type === "error") {
    message.textContent = reply.error;
    return;
  }
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: fillLogin, // from fill.js
    args: [site, reply.username, reply.password],
  });
  if (result.result === "filled") window.close(); // done: close the popup
  else message.textContent = FILL_PROBLEMS[result.result];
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
    message.textContent = `Pick a login to fill it in on ${site}.`;
    list.append(...reply.logins.map((login) => loginRow(login, (picked) => fill(tab, site, picked).catch(showError))));
  } catch (err) {
    showError(err);
  }
}

function showError(err) {
  message.textContent = `Something went wrong: ${err.message}`;
}

main();
