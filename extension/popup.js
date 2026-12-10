// Runs every time you click the Vault icon in Chrome's toolbar.

// The name Chrome looks up to find the bridge program (see host/install-linux.sh)
const HOST = "com.vault.host";

// What to show when there is no list: a short title, and what to do about it
const NOTICES = {
  "no-site": ["Open a website first", "Vault fills logins on regular web pages."],
  locked: ["Vault is locked", "Unlock it in the app, then click here again."],
  setup: ["You don't have a vault yet", "Create one in the Vault app first."],
  closed: ["Vault isn't running", "Open the Vault app to fill your logins."],
  "wrong-site": ["The page changed", "Click the Vault icon again."],
  "no-form": ["No login form here", "Go to the site's sign-in page and try again."],
};

const siteLabel = document.getElementById("site");
const notice = document.getElementById("notice");
const noticeTitle = document.getElementById("notice-title");
const noticeHint = document.getElementById("notice-hint");
const section = document.getElementById("logins-section");
const list = document.getElementById("logins");

/** Sends one message to the Vault app through the bridge and returns the reply. */
function ask(question) {
  return chrome.runtime.sendNativeMessage(HOST, question);
}

/** Shows a message box in place of the list. */
function showNotice(title, hint = "") {
  noticeTitle.textContent = title;
  noticeHint.textContent = hint;
  notice.hidden = false;
  section.hidden = true;
}

/** Builds one card: first letter, title, username, and "Fill". */
function loginCard(login, onPick) {
  const button = document.createElement("button");
  button.type = "button";

  const letter = document.createElement("span");
  letter.className = "letter";
  letter.textContent = (login.title || "?").charAt(0).toUpperCase();

  const text = document.createElement("span");
  text.className = "text";
  const title = document.createElement("strong");
  title.textContent = login.title;
  const username = document.createElement("span");
  username.textContent = login.username || "No username";
  text.append(title, username);

  const fill = document.createElement("span");
  fill.className = "fill";
  fill.textContent = "Fill";

  button.append(letter, text, fill);
  button.addEventListener("click", () => onPick(login));

  const item = document.createElement("li");
  item.append(button);
  return item;
}

/** Gets the password from Vault and types it into the page. */
async function fill(tab, site, login) {
  const reply = await ask({ type: "getPassword", site, id: login.id });
  if (reply.type === "error") return showNotice("Can't fill this login", reply.error);
  const [result] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: fillLogin, // from fill.js
    args: [site, reply.username, reply.password],
  });
  if (result.result === "filled") window.close(); // done: close the popup
  else showNotice(...NOTICES[result.result]);
}

function showError(err) {
  showNotice("Can't connect to Vault", err.message);
}

async function main() {
  // 1. Which site is open? (the tab you are looking at, in this window)
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = tab?.url ? siteOf(tab.url) : null; // siteOf is in site.js
  if (!site) return showNotice(...NOTICES["no-site"]);
  siteLabel.textContent = site;
  siteLabel.hidden = false;

  // 2. Is Vault open and unlocked?
  const { status } = await ask({ type: "status" });
  if (status !== "unlocked") return showNotice(...(NOTICES[status] ?? ["Vault is starting…"]));

  // 3. Which logins are saved for this site?
  const reply = await ask({ type: "getLogins", site });
  if (reply.type === "error") return showNotice("Can't read your logins", reply.error);
  if (reply.logins.length === 0) {
    return showNotice(`No logins for ${site}`, "Add one in Vault and it shows up here.");
  }
  if (!tab.url.startsWith("https://")) {
    // Filling still works, but you should know the page isn't protected
    document.getElementById("logins-title").textContent = "This page isn't secure (no https). Fill only if you trust it.";
  }
  list.append(...reply.logins.map((login) => loginCard(login, (picked) => fill(tab, site, picked).catch(showError))));
  notice.hidden = true;
  section.hidden = false;
}

main().catch(showError);
