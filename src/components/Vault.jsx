import { useEffect, useMemo, useRef, useState } from "react";
import { useVault } from "../state/VaultContext";
import { isDesktop } from "../state/storage";
import { analyzeHealth } from "../lib/health";
import { filterLogins } from "../lib/filter";
import { hostOf } from "../lib/vault";
import { sampleLogins } from "../lib/sample";
import { loginForFill, loginsForSite } from "../lib/site";
import { useIdle } from "../hooks/useIdle";
import { useShortcuts } from "../hooks/useShortcuts";
import { Sidebar } from "./Sidebar";
import { LoginList } from "./LoginList";
import { LoginDetail } from "./LoginDetail";
import { LoginForm } from "./LoginForm";
import { ServicePicker } from "./ServicePicker";
import { Button, EmptyState, pane } from "./ui";

const AUTO_LOCK_AFTER = 5 * 60_000; // 5 minutes without activity

const TITLES = { all: "All Logins", favorites: "Favorites", totp: "2FA Codes", health: "Password Health" };

/** The unlocked app: sidebar, list and detail. Owns the "what is on screen" state. */
export function Vault() {
  const { vault, actions } = useVault();

  // UI state: only matters for what is on screen, so it lives here, not in the vault
  const [filter, setFilter] = useState({ kind: "all" });
  const [issue, setIssue] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState("view"); // "view" | "pick" | "new" | "edit"
  const [template, setTemplate] = useState(null); // the service picked for a new login
  const searchRef = useRef(null);

  // Derived data: recalculated only when what it depends on changes
  const health = useMemo(() => analyzeHealth(vault.logins), [vault.logins]);
  const visible = useMemo(
    () => filterLogins(vault.logins, { filter, query, health, issue }),
    [vault.logins, filter, query, health, issue],
  );
  const selected = vault.logins.find((l) => l.id === selectedId) ?? null;
  const addedHosts = useMemo(() => new Set(vault.logins.map((l) => hostOf(l.url))), [vault.logins]);

  // Answer the Chrome extension while the vault is open.
  // A ref always holds the newest logins, so we register the answer function once
  // instead of again after every change.
  const loginsRef = useRef(vault.logins);
  useEffect(() => {
    loginsRef.current = vault.logins;
  }, [vault.logins]);
  useEffect(() => {
    // window.vaultBridge only exists in the desktop app
    return window.vaultBridge?.onRequest((message) => {
      if (message.type === "getLogins") {
        return { type: "logins", logins: loginsForSite(loginsRef.current, message.site) };
      }
      if (message.type === "getPassword") {
        const fill = loginForFill(loginsRef.current, message.site, message.id);
        if (!fill) return { type: "error", error: "That login isn't saved for this site." };
        return { type: "password", ...fill };
      }
      return { type: "error", error: `Unknown message: ${message.type}` };
    }); // returning the "stop listening" function: React calls it when the vault locks
  }, []);

  useIdle(actions.lock, AUTO_LOCK_AFTER);
  useShortcuts({
    f: () => searchRef.current?.focus(),
    n: () => setMode("pick"),
    l: actions.lock,
  });

  function changeFilter(next) {
    setFilter(next);
    setIssue("all");
    setMode("view");
  }

  function select(id) {
    setSelectedId(id);
    setMode("view");
  }

  function pickService(service) {
    setTemplate(service);
    setMode("new");
  }

  function save(draft) {
    // A picked service may use a category this vault doesn't have yet
    if (draft.category && !vault.categories.includes(draft.category)) actions.addCategory(draft.category);
    if (mode === "new") {
      const login = actions.addLogin(draft);
      setSelectedId(login.id);
    } else {
      actions.updateLogin(selectedId, draft);
    }
    setMode("view");
  }

  function remove() {
    actions.removeLogin(selectedId);
    setSelectedId(null);
    setMode("view");
  }

  const title = filter.kind === "category" ? filter.name : TITLES[filter.kind];
  const formProps = {
    categories: vault.categories,
    onAddCategory: actions.addCategory,
    onSave: save,
    onCancel: () => setMode("view"),
  };

  let detail;
  if (mode === "pick") {
    detail = <ServicePicker addedHosts={addedHosts} onPick={pickService} onCancel={() => setMode("view")} />;
  } else if (mode === "new") {
    detail = (
      <LoginForm
        key={`new-${template?.name ?? ""}`}
        login={null}
        template={template}
        defaultCategory={filter.kind === "category" ? filter.name : null}
        {...formProps}
        onCancel={() => setMode("pick")}
      />
    );
  } else if (mode === "edit" && selected) {
    detail = <LoginForm key={selected.id} login={selected} onDelete={remove} {...formProps} />;
  } else if (selected) {
    detail = (
      // key: switching logins starts a fresh detail view (password hidden again)
      <LoginDetail
        key={selected.id}
        login={selected}
        issues={health.issues.get(selected.id)}
        sharedWith={health.sharedWith.get(selected.id)}
        onEdit={() => setMode("edit")}
        onToggleFavorite={() => actions.toggleFavorite(selected.id)}
        onSelect={select}
      />
    );
  } else if (vault.logins.length === 0) {
    detail = (
      <EmptyState
        title="No logins yet"
        actions={
          <>
            <Button variant="primary" onClick={() => setMode("pick")}>
              New Login
            </Button>
            {(import.meta.env.DEV || !isDesktop) && (
              <Button onClick={() => actions.importLogins(sampleLogins())}>Add Sample Logins</Button>
            )}
          </>
        }
      >
        Add the accounts you use, and their passwords stay encrypted {isDesktop ? "on this computer" : "in this browser"}.
      </EmptyState>
    );
  } else {
    detail = <EmptyState>Select a login to see its details.</EmptyState>;
  }

  return (
    // Sidebar and list grow with the window (clamp: min, preferred, max)
    <div className="grid h-full grid-cols-[clamp(190px,15vw,270px)_clamp(270px,23vw,400px)_minmax(0,1fr)] divide-x divide-line">
      <Sidebar
        logins={vault.logins}
        categories={vault.categories}
        health={health}
        filter={filter}
        onFilter={changeFilter}
        onAddCategory={actions.addCategory}
        onLock={actions.lock}
      />
      <LoginList
        title={title}
        logins={visible}
        selectedId={selectedId}
        onSelect={select}
        query={query}
        onQuery={setQuery}
        searchRef={searchRef}
        onNew={() => setMode("pick")}
        health={health}
        issue={issue}
        onIssue={setIssue}
        showIssues={filter.kind === "health"}
      />
      <div className={pane}>{detail}</div>
    </div>
  );
}
