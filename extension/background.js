// Runs in the background, without the popup.
// Job: when you open a login's website from the Vault app, fill that login in.
//
// Links from other apps open as a new tab with no "opener" tab. We watch only those
// tabs, for one minute, and only ask Vault once a password box is on the page.

importScripts("site.js", "fill.js");

const HOST = "com.vault.host";
const WATCH_FOR = 60_000; // same minute the app waits

const watched = new Map(); // tab id -> watch until (time)

chrome.tabs.onCreated.addListener((tab) => {
  if (tab.openerTabId === undefined) watched.set(tab.id, Date.now() + WATCH_FOR);
});

chrome.tabs.onRemoved.addListener((tabId) => watched.delete(tabId));

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== "complete" || !watched.has(tabId)) return;
  if (Date.now() > watched.get(tabId)) {
    watched.delete(tabId);
    return;
  }
  const site = tab.url ? siteOf(tab.url) : null;
  if (!site) return;

  try {
    // 1. Is there a login form? If not, the site may still redirect to one: keep watching.
    const [check] = await chrome.scripting.executeScript({ target: { tabId }, func: waitForPasswordBox });
    if (!check.result) return;

    // 2. Is a login waiting for this site? Vault answers once, and only for the right site.
    const reply = await chrome.runtime.sendNativeMessage(HOST, { type: "takePendingFill", site });
    if (reply.type !== "password") return;

    // 3. Fill it in.
    watched.delete(tabId);
    await chrome.scripting.executeScript({
      target: { tabId },
      func: fillLogin,
      args: [site, reply.username, reply.password],
    });
  } catch {
    // Vault closed, or a page we may not touch (like the Chrome Web Store): do nothing
  }
});
