// Runs INSIDE the web page (not in the popup), when you pick a login.
// Chrome copies this function into the page with chrome.scripting.executeScript,
// so it can only use what it gets as arguments: it can't see the popup's variables.

/**
 * True only for a box you can really see. A sneaky page can hide a box
 * (zero size, invisible, see-through) to catch a password you never meant to give it.
 */
function isVisible(input) {
  const box = input.getBoundingClientRect();
  const style = getComputedStyle(input);
  return (
    box.width > 0 &&
    box.height > 0 &&
    style.visibility !== "hidden" &&
    style.display !== "none" &&
    Number(style.opacity) > 0.1
  );
}

function fillLogin(site, username, password, onlyIfEmpty = false) {
  // The page may have changed since the popup opened: only fill the site we checked
  if (location.hostname.replace(/^www\./, "") !== site) return "wrong-site";

  const visible = (input) => isVisible(input) && !input.disabled && !input.readOnly;
  const passwordInput = [...document.querySelectorAll('input[type="password"]')].find(visible);
  if (!passwordInput) return "no-form";
  // Filling on its own (not from a click): never overwrite what you already typed
  if (onlyIfEmpty && passwordInput.value !== "") return "already-filled";

  // The username box: the visible text or email box that comes before the password box
  const textInputs = [...document.querySelectorAll('input[type="email"], input[type="text"], input:not([type])')]
    .filter(visible)
    .filter((input) => input.compareDocumentPosition(passwordInput) & Node.DOCUMENT_POSITION_FOLLOWING);
  const usernameInput = textInputs.at(-1);

  // Setting .value alone isn't enough on sites built with React or Vue:
  // they only notice a change when an "input" event fires.
  function type(input, value) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  if (usernameInput && username) type(usernameInput, username);
  type(passwordInput, password);
  passwordInput.focus();
  return "filled";
}

/**
 * Waits up to 5 seconds for a visible password box, because many sites
 * (Instagram, for example) draw their login form a moment after the page loads.
 * Runs inside the page, like fillLogin.
 */
async function waitForPasswordBox() {
  const found = () => [...document.querySelectorAll('input[type="password"]')].some(isVisible);
  for (let waited = 0; waited < 5000; waited += 250) {
    if (found()) return true;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}
