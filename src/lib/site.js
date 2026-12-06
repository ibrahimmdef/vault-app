import { hostOf } from "./vault";

/**
 * The logins that belong to a website, for the Chrome extension.
 * "github.com" matches a login saved for github.com, and a page on
 * gist.github.com matches it too. A look-alike such as evilgithub.com never does.
 * Only the title and username leave the app here, never the password.
 */
export function loginsForSite(logins, site) {
  if (!site) return [];
  return logins
    .filter((login) => {
      const host = hostOf(login.url);
      return host !== "" && (site === host || site.endsWith(`.${host}`));
    })
    .map((login) => ({ id: login.id, title: login.title, username: login.username }));
}
