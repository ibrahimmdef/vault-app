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

/**
 * The username and password to fill on a site, or null.
 * The login must belong to that site: a page can never get the password
 * of a login saved for another website, even if it knows the login's id.
 */
export function loginForFill(logins, site, id) {
  const allowed = loginsForSite(logins, site).some((login) => login.id === id);
  if (!allowed) return null;
  const login = logins.find((l) => l.id === id);
  return { username: login.username, password: login.password };
}
