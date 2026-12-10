// Runs in the background, without the popup. Fills logins on its own:
//
// 1. You open a login's website from the Vault app: that exact login is filled.
// 2. You open any sign-in page yourself: if Vault has exactly one login for
//    that site, it is filled. With two or more, click the Vault icon to choose.
//
// It only asks Vault once a password box is on the page, only on https pages,
// and never overwrites what you already typed.

importScripts("site.js", "fill.js");

const HOST = "com.vault.host";
const WATCH_FOR = 60_000; // same minute the app waits

// Links from other apps (like Vault) open as a new tab with no "opener" tab
const openedFromApp = new Map(); // tab id -> watch until (time)

chrome.tabs.onCreated.addListener((tab) => {
  if (tab.openerTabId === undefined) openedFromApp.set(tab.id, Date.now() + WATCH_FOR);
});

chrome.tabs.onRemoved.addListener((tabId) => openedFromApp.delete(tabId));

function ask(question) {
  return chrome.runtime.sendNativeMessage(HOST, question);
}

/** 1. The login whose website was opened from Vault, if this tab is that site. */
async function loginOpenedFromApp(tabId, site) {
  const until = openedFromApp.get(tabId);
  if (!until) return null;
  if (Date.now() > until) {
    openedFromApp.delete(tabId);
    return null;
  }
  const reply = await ask({ type: "takePendingFill", site });
  if (reply.type !== "password") return null;
  openedFromApp.delete(tabId);
  return reply;
}

/** 2. The only login saved for this site, or null when there are none or several. */
async function onlyLoginForSite(site) {
  const reply = await ask({ type: "getLogins", site });
  if (reply.type !== "logins" || reply.logins.length !== 1) return null; // locked, closed, none, or several
  const password = await ask({ type: "getPassword", site, id: reply.logins[0].id });
  return password.type === "password" ? password : null;
}

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== "complete") return;
  const site = tab.url ? siteOf(tab.url) : null;
  if (!site) return;
  // Never fill on its own on a page without https: others on the network could read it
  if (!tab.url.startsWith("https://")) return;

  try {
    // Is there a sign-in form? Most pages have none: then we stop here, without asking Vault.
    const [check] = await chrome.scripting.executeScript({ target: { tabId }, func: waitForPasswordBox });
    if (!check.result) return;

    const login = (await loginOpenedFromApp(tabId, site)) ?? (await onlyLoginForSite(site));
    if (!login) return;

    await chrome.scripting.executeScript({
      target: { tabId },
      func: fillLogin,
      args: [site, login.username, login.password, true], // true: only if the boxes are empty
    });
  } catch {
    // Vault closed, or a page we may not touch (like the Chrome Web Store): do nothing
  }
});
