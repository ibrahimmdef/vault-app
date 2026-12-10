# Vault

A desktop password manager built with **React, Tailwind CSS and Electron**. Your logins are kept in one encrypted file on your computer, protected by a master password that is never stored.

Vault grew out of [password-generator](https://github.com/ibrahimmdef/password-generator), a small vanilla JavaScript app I built in 2025. This version rebuilds it in React and turns a one-off generator into a full password manager.

![Vault in light mode](docs/screenshots/vault-light.png)

## Try it

**[Open the web demo →](https://vault-app-4zo.pages.dev)** Click "Add Sample Logins" to explore with example data. In the browser, the vault is saved, encrypted, in that browser only. The layout is made for desktop screens.

## Download

Get the latest version from the [Releases page](https://github.com/ibrahimmdef/vault-app/releases/latest):

| System | File | How to run |
| --- | --- | --- |
| Windows | `Vault-1.0.0-windows-x64.zip` | Unzip and open `Vault.exe` |
| Linux | `Vault-1.0.0-linux-x64.zip` | Unzip and run `Vault` |

The app isn't code-signed yet, so Windows may show a SmartScreen warning. Choose **More info → Run anyway**.

Your vault is saved in `%APPDATA%\Vault` on Windows and `~/.config/Vault` on Linux.

## Features

- **Encrypted vault.** AES-256-GCM, with a key derived from your master password using PBKDF2-SHA256 at 600,000 iterations. The master password and decrypted data never touch the disk.
- **Logins with categories and favorites**, plus search across titles, usernames and websites.
- **Ready-made services.** Pick Instagram, ChatGPT, GitHub and 29 more from a searchable catalog, and the title, website and category are filled in for you.
- **2FA codes.** Add a site's setup key (or `otpauth://` link) and the app shows the live 6-digit code with a countdown, like an authenticator app.
- **Password health.** Finds weak passwords, passwords reused across sites, and passwords not changed for over a year.
- **Password generator** built into the login form, using `crypto.getRandomValues` with rejection sampling so every character is equally likely.
- **Safe by default.** Auto-locks after 5 minutes without activity, and clears copied passwords from the clipboard after 30 seconds.
- **Desktop-first design.** Three-pane layout, keyboard shortcuts, light and dark mode, screen reader labels.

| Password health | Ready-made services |
| --- | --- |
| ![Password health](docs/screenshots/health.png) | ![Ready-made services](docs/screenshots/services.png) |
| **Dark mode** | **Lock screen** |
| ![Dark mode](docs/screenshots/vault-dark.png) | ![Lock screen](docs/screenshots/lock.png) |

## Chrome extension

The `extension/` folder holds a Chrome extension that fills your Vault logins in the browser. The passwords never leave the desktop app until you fill one, and the extension stores nothing.

- **Fill from the toolbar.** Click the Vault icon on a sign-in page and pick a login.
- **Fill on its own.** Open a login's website from Vault and that login is filled in. On any sign-in page with exactly one saved login, it is filled when the page opens.
- **Safe by default.** A login is only given to its own website (`github.com` never goes to `evilgithub.com`), automatic filling only happens on `https` pages, hidden boxes are never filled, and anything you already typed is never overwritten.

**Set it up (Linux):**

1. Run `sh extension/host/install-linux.sh` once. It tells Chrome where the bridge program is.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `extension` folder.
3. Open Vault and unlock it.

**How it talks to Vault:** the extension can't reach desktop apps directly, so Chrome starts a small bridge program ([Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)). The bridge passes small JSON messages to Vault over a local socket that only your user account can open.

```
extension/popup.js or background.js
  → Chrome starts extension/host/vault-host.cjs
  → local socket → electron/bridge.cjs (in the Vault app)
  → React answers; src/lib/site.js decides which logins belong to the site
```

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + F` | Search |
| `Ctrl/Cmd + N` | New login |
| `Ctrl/Cmd + L` | Lock the vault |
| `↑` `↓` | Move through the list |
| `Esc` | Close the generator or cancel editing |

## Tech stack

| Area | Tools |
| --- | --- |
| UI | React 19, Tailwind CSS 4 |
| State | `useReducer` + Context |
| Crypto | Web Crypto API (PBKDF2, AES-GCM, HMAC-SHA1 for TOTP) |
| Desktop | Electron (sandboxed renderer, `contextBridge` IPC) |
| Build and tests | Vite, Vitest |

## Getting started

```bash
git clone https://github.com/ibrahimmdef/vault-app.git
cd vault-app
npm install
npm run electron        # build and open the desktop app
```

For development in the browser (the vault is kept in `localStorage` there):

```bash
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server in the browser |
| `npm run electron` | Build and open the desktop app |
| `npm run electron:dev` | Open Electron against the running dev server |
| `npm test` | Run the unit tests |
| `npm run package:linux` | Package a Linux app into `release/` |
| `npm run package:win` | Package a Windows app into `release/` |

## How it's built

```
src/
├── lib/          Pure logic, no React: crypto, TOTP, password generation,
│                 health checks, filtering, services catalog. Each file has its own tests.
├── state/        vaultReducer (every change to the vault), VaultContext
│                 (useVault hook), storage (file in Electron, localStorage in the browser)
├── hooks/        useNow, useIdle, useShortcuts
├── components/   LockScreen, Vault, Sidebar, LoginList, LoginDetail,
│                 LoginForm, ServicePicker, PasswordGenerator, TotpCode,
│                 ui.jsx (shared pieces)
└── App.jsx       Picks the screen from the vault status
electron/
├── main.cjs      Window, the two file operations (load, save), and the extension relay
├── preload.cjs   Exposes only window.vaultFile and window.vaultBridge to the page
└── bridge.cjs    The local socket the Chrome extension talks to
extension/        Chrome extension: popup, background filler, and the Native Messaging bridge
```

The encryption happens in React. Electron's main process only ever receives the already encrypted file, so it never sees a password. Saves are written to a temporary file and then renamed, so a crash can't leave a half-written vault.

## License

ISC
