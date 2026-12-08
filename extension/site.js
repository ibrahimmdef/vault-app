// Shared by the popup and the background worker.

/** Turns "https://www.github.com/login" into "github.com". */
function siteOf(url) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") return null; // chrome://, file:// ...
  return hostname.replace(/^www\./, "");
}
