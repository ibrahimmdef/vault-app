import { describe, expect, it } from "vitest";
import { loginForFill, loginsForSite } from "./site";

const logins = [
  { id: "1", title: "GitHub", username: "ibo", password: "secret", url: "https://github.com" },
  { id: "2", title: "Gmail", username: "ibo@gmail.com", password: "secret", url: "mail.google.com" },
  { id: "3", title: "No website", username: "x", password: "secret", url: "" },
];

describe("loginsForSite", () => {
  it("finds the login saved for the same site", () => {
    expect(loginsForSite(logins, "github.com")).toEqual([{ id: "1", title: "GitHub", username: "ibo" }]);
  });

  it("matches a subdomain of the saved site", () => {
    expect(loginsForSite(logins, "gist.github.com").map((l) => l.id)).toEqual(["1"]);
  });

  it("never matches a look-alike site", () => {
    expect(loginsForSite(logins, "evilgithub.com")).toEqual([]);
    expect(loginsForSite(logins, "github.com.evil.io")).toEqual([]);
  });

  it("does not match the parent of a saved subdomain", () => {
    expect(loginsForSite(logins, "google.com")).toEqual([]);
  });

  it("never sends the password", () => {
    expect(loginsForSite(logins, "github.com")[0]).not.toHaveProperty("password");
  });

  it("returns nothing without a site", () => {
    expect(loginsForSite(logins, null)).toEqual([]);
  });
});

describe("loginForFill", () => {
  it("gives the username and password for a login of this site", () => {
    expect(loginForFill(logins, "github.com", "1")).toEqual({ username: "ibo", password: "secret" });
  });

  it("refuses a login saved for another site", () => {
    expect(loginForFill(logins, "evilgithub.com", "1")).toBeNull();
    expect(loginForFill(logins, "github.com", "2")).toBeNull();
  });

  it("refuses an id that doesn't exist", () => {
    expect(loginForFill(logins, "github.com", "99")).toBeNull();
  });
});
