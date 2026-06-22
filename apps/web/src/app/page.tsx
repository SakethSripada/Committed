"use client";

import { useEffect, useMemo, useState } from "react";

type View = "repositories" | "automation" | "preview";
type Repo = { fullName: string; private: boolean; defaultBranch: string; pushedAt: string | null; description: string | null };
type ManagedRepo = { fullName: string; enabled: boolean; private: boolean; branch?: string };
type Settings = {
  autoPost: boolean;
  provider: "dry-run" | "x" | "bluesky";
  minScore: number;
  tone: string;
  repositories: ManagedRepo[];
  schedule: { enabled: boolean; kind: "interval" | "times"; intervalMinutes: number; times: string[]; timezone: string };
  integrations: { x: { connected: boolean; username?: string }; github: { connected: boolean; username?: string } };
};
type Decision = { shouldPost: boolean; score: number; category: string; reason: string; angle: string; post: string | null; engine: string; warnings: string[] };

const defaults: Settings = {
  autoPost: false, provider: "dry-run", minScore: 75, tone: "casual-builder", repositories: [],
  schedule: { enabled: false, kind: "interval", intervalMinutes: 1440, times: ["18:00"], timezone: "UTC" },
  integrations: { x: { connected: false }, github: { connected: false } },
};

function Icon({ name }: { name: "repo" | "automation" | "preview" | "commit" }) {
  const paths = {
    repo: "M3 2.5h7.5a1 1 0 0 1 1 1v10H4a1 1 0 0 1-1-1v-10Zm2 0v11m6.5-8h2v8h-2",
    automation: "M8 1.75v2.5m0 7.5v2.5M1.75 8h2.5m7.5 0h2.5M3.6 3.6l1.75 1.75m5.3 5.3 1.75 1.75m0-8.8-1.75 1.75m-5.3 5.3L3.6 12.4M10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    preview: "M2.25 3.25h11.5v9.5H2.25v-9.5Zm2.25 3 2 1.75-2 1.75M8 10h3",
    commit: "M1.5 8h3.25a3.25 3.25 0 0 1 6.5 0h3.25M8 9.75a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Z",
  };
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d={paths[name]} /></svg>;
}

export default function Home() {
  const [view, setView] = useState<View>("repositories");
  const [settings, setSettings] = useState<Settings>(defaults);
  const [savedSettings, setSavedSettings] = useState<Settings>(defaults);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [token, setToken] = useState("");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [repository, setRepository] = useState("committed-dev/committed");
  const [summary, setSummary] = useState("feat: add smart filtering for low-signal commits");
  const [decision, setDecision] = useState<Decision | null>(null);

  useEffect(() => {
    fetch("/api/settings").then((response) => response.json()).then((data) => {
      if (!data.error) { setSettings(data); setSavedSettings(data); if (data.integrations.github?.connected) loadRepos(); }
    });
  }, []);

  async function loadRepos() {
    const response = await fetch("/api/github/repos");
    const data = await response.json();
    if (response.ok) setRepos(data); else setNotice(data.error || "Could not load repositories.");
  }

  async function connectGithub() {
    setBusy(true); setNotice("");
    const response = await fetch("/api/integrations/github", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) { setNotice(data.error || "Could not connect GitHub."); return; }
    setToken(""); setRepos(data.repositories);
    const next = { ...settings, integrations: { ...settings.integrations, github: { connected: true, username: data.username } } };
    setSettings(next); setSavedSettings(next); setNotice("GitHub connected.");
  }

  async function disconnectGithub() {
    await fetch("/api/integrations/github", { method: "DELETE" });
    const next = { ...settings, repositories: [], integrations: { ...settings.integrations, github: { connected: false } } };
    setSettings(next); setSavedSettings(next); setRepos([]); setNotice("GitHub disconnected.");
  }

  async function save(next = settings) {
    setBusy(true); setNotice("");
    const response = await fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) { setNotice(data.error || "Could not save changes."); return false; }
    setSettings(data); setSavedSettings(data); setNotice("Changes saved."); return true;
  }

  async function toggleRepo(repo: Repo) {
    const selected = settings.repositories.some((item) => item.fullName === repo.fullName);
    const repositories = selected ? settings.repositories.filter((item) => item.fullName !== repo.fullName) : [...settings.repositories, { fullName: repo.fullName, enabled: true, private: repo.private, branch: repo.defaultBranch }];
    const next = { ...settings, repositories };
    setSettings(next); await save(next);
  }

  async function analyze() {
    setBusy(true); setNotice("");
    const response = await fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ repository, summary, minScore: settings.minScore, tone: settings.tone }) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) setNotice(data.error || "Analysis failed."); else setDecision(data);
  }

  async function runNow() {
    setBusy(true); setNotice("Running selected repositories…");
    const response = await fetch("/api/automation/run", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const data = await response.json(); setBusy(false);
    setNotice(response.ok ? `Finished ${data.length} ${data.length === 1 ? "repository" : "repositories"}.` : data.error || "Run failed.");
  }

  const filtered = useMemo(() => repos.filter((repo) => repo.fullName.toLowerCase().includes(search.toLowerCase())), [repos, search]);
  const dirty = JSON.stringify(settings) !== JSON.stringify(savedSettings);
  const setupCount = Number(settings.integrations.github.connected) + Number(settings.repositories.length > 0) + Number(settings.integrations.x.connected || settings.provider === "dry-run");

  return <div className="shell">
    <header className="topbar">
      <a className="logo" href="#"><Icon name="commit" /><strong>Committed</strong></a>
      <span className="project-state">{settings.autoPost ? `Automatic · ${settings.provider}` : "Dry run"}</span>
      <a className="docs-link" href="https://github.com/committed-dev/committed">Docs ↗</a>
    </header>

    <div className="layout">
      <aside className="navrail">
        <div className="setup-progress"><span>Setup</span><strong>{setupCount} of 3 complete</strong><i><b style={{ width: `${setupCount / 3 * 100}%` }} /></i></div>
        <nav>
          <button className={view === "repositories" ? "active" : ""} onClick={() => setView("repositories")}><Icon name="repo" /><span>Repositories<small>{settings.repositories.length} selected</small></span></button>
          <button className={view === "automation" ? "active" : ""} onClick={() => setView("automation")}><Icon name="automation" /><span>Automation<small>{settings.schedule.enabled ? "Schedule on" : "Schedule off"}</small></span></button>
          <button className={view === "preview" ? "active" : ""} onClick={() => setView("preview")}><Icon name="preview" /><span>Preview<small>Test a change</small></span></button>
        </nav>
        <div className="safety-note"><strong>Safe by default</strong><p>Nothing publishes until auto-post is explicitly enabled.</p></div>
      </aside>

      <main className="mainview">
        {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice("")}>×</button></div>}

        {view === "repositories" && <>
          <div className="view-title"><div><h1>Repositories</h1><p>Choose which repositories Committed is allowed to analyze.</p></div>{settings.integrations.github.connected && <button className="secondary" onClick={loadRepos}>Refresh</button>}</div>
          {!settings.integrations.github.connected ? <section className="connect-view">
            <div className="connect-copy"><span className="service-icon">GH</span><h2>Connect GitHub</h2><p>Use a fine-grained personal access token to load your repositories. Give it Metadata and Contents read access only to the repositories you want Committed to see.</p><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create a fine-grained token ↗</a></div>
            <div className="token-form"><label>Personal access token<input type="password" value={token} onChange={(event) => setToken(event.target.value)} placeholder="github_pat_…" autoComplete="off" /></label><button className="primary" onClick={connectGithub} disabled={busy || !token.trim()}>{busy ? "Checking token…" : "Connect GitHub"}</button><small>The token is sent only to this server and stored in the local user-only settings file. It is never returned to the browser.</small></div>
          </section> : <section className="repo-browser">
            <div className="account-row"><div><span className="avatar">{settings.integrations.github.username?.slice(0, 2).toUpperCase() || "GH"}</span><span><strong>{settings.integrations.github.username ? `@${settings.integrations.github.username}` : "GitHub connected"}</strong><small>Public and authorized private repositories</small></span></div><button className="text-danger" onClick={disconnectGithub}>Disconnect</button></div>
            <div className="repo-toolbar"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter repositories…" /><span>{settings.repositories.length} selected</span></div>
            <div className="repo-table">
              {filtered.map((repo) => { const selected = settings.repositories.some((item) => item.fullName === repo.fullName); return <label key={repo.fullName}><input type="checkbox" checked={selected} onChange={() => toggleRepo(repo)} /><span className="repo-name"><strong>{repo.fullName}</strong><small>{repo.description || `Default branch: ${repo.defaultBranch}`}</small></span>{repo.private && <span className="badge">Private</span>}<span className="updated">{repo.pushedAt ? new Date(repo.pushedAt).toLocaleDateString() : "—"}</span></label>; })}
              {!filtered.length && <div className="empty">No repositories match this filter.</div>}
            </div>
          </section>}
        </>}

        {view === "automation" && <>
          <div className="view-title"><div><h1>Automation</h1><p>Control when analysis runs and what can be published.</p></div><button className="secondary" onClick={runNow} disabled={busy || !settings.repositories.length}>{busy ? "Running…" : "Run now"}</button></div>
          <section className="settings-sheet">
            <div className="setting-section"><div className="section-copy"><h2>Schedule</h2><p>Choose when selected repositories are checked.</p></div><div className="section-controls"><label className="switch-row"><span><strong>Scheduled runs</strong><small>Requires the worker or cron endpoint.</small></span><input type="checkbox" checked={settings.schedule.enabled} onChange={(event) => setSettings({ ...settings, schedule: { ...settings.schedule, enabled: event.target.checked } })} /></label><div className="two-fields"><label>Cadence<select value={settings.schedule.kind} onChange={(event) => setSettings({ ...settings, schedule: { ...settings.schedule, kind: event.target.value as "interval" | "times" } })}><option value="interval">Every interval</option><option value="times">At specific times</option></select></label>{settings.schedule.kind === "interval" ? <label>Minutes<input type="number" min="5" value={settings.schedule.intervalMinutes} onChange={(event) => setSettings({ ...settings, schedule: { ...settings.schedule, intervalMinutes: Number(event.target.value) } })} /></label> : <label>Times<input value={settings.schedule.times.join(", ")} onChange={(event) => setSettings({ ...settings, schedule: { ...settings.schedule, times: event.target.value.split(",").map((time) => time.trim()) } })} placeholder="09:00, 18:00" /></label>}</div><label>Timezone<input value={settings.schedule.timezone} onChange={(event) => setSettings({ ...settings, schedule: { ...settings.schedule, timezone: event.target.value } })} placeholder="Asia/Kolkata" /></label></div></div>
            <div className="setting-section"><div className="section-copy"><h2>Publishing</h2><p>Connect a destination and keep final control.</p></div><div className="section-controls"><div className="integration-row"><span><strong>X</strong><small>{settings.integrations.x.connected ? `Connected${settings.integrations.x.username ? ` as @${settings.integrations.x.username}` : ""}` : "Not connected"}</small></span><a href="/api/auth/x/start">{settings.integrations.x.connected ? "Reconnect" : "Connect"}</a></div><label>Provider<select value={settings.provider} onChange={(event) => setSettings({ ...settings, provider: event.target.value as Settings["provider"] })}><option value="dry-run">Dry run only</option><option value="x">X</option><option value="bluesky">Bluesky</option></select></label><label className="switch-row"><span><strong>Auto-post approved changes</strong><small>Only posts above the minimum score.</small></span><input type="checkbox" checked={settings.autoPost} onChange={(event) => setSettings({ ...settings, autoPost: event.target.checked })} /></label></div></div>
            <div className="setting-section"><div className="section-copy"><h2>Decision rules</h2><p>Adjust how selective Committed should be.</p></div><div className="section-controls"><label>Writing tone<select value={settings.tone} onChange={(event) => setSettings({ ...settings, tone: event.target.value })}><option value="casual-builder">Casual builder</option><option value="technical">Technical</option><option value="concise">Concise</option></select></label><label>Minimum score <strong className="score-value">{settings.minScore}</strong><input type="range" min="0" max="100" value={settings.minScore} onChange={(event) => setSettings({ ...settings, minScore: Number(event.target.value) })} /></label></div></div>
            <div className="savebar"><span>{dirty ? "You have unsaved changes." : "All changes saved."}</span><button className="primary" onClick={() => save()} disabled={busy || !dirty}>{busy ? "Saving…" : "Save changes"}</button></div>
          </section>
        </>}

        {view === "preview" && <>
          <div className="view-title"><div><h1>Preview a decision</h1><p>Test the current rules without accessing or publishing to a repository.</p></div></div>
          <section className="preview-grid"><div className="preview-form"><label>Repository<input value={repository} onChange={(event) => setRepository(event.target.value)} /></label><label>What changed?<textarea rows={6} value={summary} onChange={(event) => setSummary(event.target.value)} /></label><button className="primary" onClick={analyze} disabled={busy}>{busy ? "Analyzing…" : "Analyze change"}</button></div><div className="decision-view">{decision ? <><div className="decision-top"><span className={decision.shouldPost ? "pass" : "hold"}>{decision.shouldPost ? "Post-worthy" : "Hold"}</span><strong>{decision.score}<small>/100</small></strong></div><dl><div><dt>Category</dt><dd>{decision.category}</dd></div><div><dt>Reason</dt><dd>{decision.reason}</dd></div></dl><div className="generated"><span>Generated post</span><p>{decision.post || "No post generated."}</p>{decision.post && <button className="secondary" onClick={() => navigator.clipboard.writeText(decision.post!)}>Copy</button>}</div></> : <div className="decision-empty"><Icon name="preview" /><strong>No analysis yet</strong><p>Enter a change summary to see how Committed would classify it.</p></div>}</div></section>
        </>}
      </main>
    </div>
  </div>;
}
