"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { FaGithub, FaLinkedin, FaXTwitter } from "react-icons/fa6";
import { SiBluesky, SiOpenai } from "react-icons/si";

type View = "repositories" | "automation" | "preview";
type Repo = { fullName: string; private: boolean; defaultBranch: string; pushedAt: string | null; description: string | null };
type ManagedRepo = { fullName: string; enabled: boolean; private: boolean; branch?: string };
type Provider = "x" | "linkedin" | "bluesky";
type Schedule = { enabled: boolean; kind: "interval" | "times"; intervalMinutes: number; times: string[]; timezone: string };
type Destination = { enabled: boolean; timing: "shared" | "custom"; schedule: Schedule };
type Settings = {
  version: 2;
  minScore: number;
  tone: string;
  customInstructions: string;
  repositories: ManagedRepo[];
  schedule: Schedule;
  destinations: Record<Provider, Destination>;
  integrations: {
    x: { connected: boolean; username?: string };
    linkedin: { connected: boolean; name?: string; expiresAt?: string; daysRemaining?: number; status?: "connected" | "expiring" | "expired" };
  };
};
type Configuration = { openai: { configured: boolean }; github: { configured: boolean }; x: { configured: boolean; callbackUrl: string }; linkedin: { configured: boolean; callbackUrl: string }; bluesky: { configured: boolean } };
type Decision = { shouldPost: boolean; score: number; category: string; reason: string; angle: string; post: string | null; engine: string; warnings: string[] };

const defaults: Settings = {
  version: 2, minScore: 75, tone: "casual-builder", customInstructions: "", repositories: [],
  schedule: { enabled: false, kind: "interval", intervalMinutes: 1440, times: ["18:00"], timezone: "UTC" },
  destinations: {
    x: { enabled: false, timing: "shared", schedule: { enabled: true, kind: "interval", intervalMinutes: 1440, times: ["18:00"], timezone: "UTC" } },
    linkedin: { enabled: false, timing: "shared", schedule: { enabled: true, kind: "interval", intervalMinutes: 1440, times: ["18:00"], timezone: "UTC" } },
    bluesky: { enabled: false, timing: "shared", schedule: { enabled: true, kind: "interval", intervalMinutes: 1440, times: ["18:00"], timezone: "UTC" } },
  },
  integrations: { x: { connected: false }, linkedin: { connected: false } },
};

const providers: Provider[] = ["x", "linkedin", "bluesky"];

function normalizeSettings(value: unknown): Settings {
  const incoming = value && typeof value === "object" ? value as Partial<Settings> : {};
  const destinations = structuredClone(defaults.destinations);

  for (const provider of providers) {
    const destination = incoming.destinations?.[provider];
    if (destination) {
      destinations[provider] = {
        ...destinations[provider],
        ...destination,
        schedule: { ...destinations[provider].schedule, ...destination.schedule },
      };
    }
  }

  return {
    ...defaults,
    ...incoming,
    version: 2,
    repositories: Array.isArray(incoming.repositories) ? incoming.repositories : [],
    schedule: { ...defaults.schedule, ...incoming.schedule },
    destinations,
    integrations: {
      x: { ...defaults.integrations.x, ...incoming.integrations?.x },
      linkedin: { ...defaults.integrations.linkedin, ...incoming.integrations?.linkedin },
    },
  };
}

function ScheduleFields({ value, onChange }: { value: Schedule; onChange: (schedule: Schedule) => void }) {
  return <div className="schedule-fields"><div className="two-fields"><label>Cadence<select value={value.kind} onChange={(event) => onChange({ ...value, kind: event.target.value as Schedule["kind"] })}><option value="interval">Every interval</option><option value="times">At specific times</option></select></label>{value.kind === "interval" ? <label>Minutes<input type="number" min="5" value={value.intervalMinutes} onChange={(event) => onChange({ ...value, intervalMinutes: Number(event.target.value) })} /></label> : <label>Times<input value={value.times.join(", ")} onChange={(event) => onChange({ ...value, times: event.target.value.split(",").map((time) => time.trim()) })} placeholder="09:00, 18:00" /></label>}</div><label>Timezone<input value={value.timezone} onChange={(event) => onChange({ ...value, timezone: event.target.value })} placeholder="Asia/Kolkata" /></label></div>;
}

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
  const [configuration, setConfiguration] = useState<Configuration | null>(null);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [repository, setRepository] = useState("acme/product");
  const [summary, setSummary] = useState("feat: add an approval queue with edit and reject actions before publishing generated posts");
  const [decision, setDecision] = useState<Decision | null>(null);

  useEffect(() => {
    fetch("/api/settings").then((response) => response.json()).then((data) => {
      if (!data?.error) { const next = normalizeSettings(data); setSettings(next); setSavedSettings(next); }
    });
    fetch("/api/configuration").then((response) => response.json()).then((data) => {
      setConfiguration(data);
      if (data.github.configured) loadRepos();
      const query = new URLSearchParams(window.location.search);
      const missing = query.get("missing");
      const connected = query.get("connected");
      const linkedinError = query.get("linkedin_error");
      if (missing === "x") { setView("automation"); setNotice("X is not configured. Add X_CLIENT_ID to .env, then restart Committed."); }
      if (missing === "linkedin") { setView("automation"); setNotice("LinkedIn is not configured. Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET to .env, then restart Committed."); }
      if (connected === "linkedin") { setView("automation"); setNotice("LinkedIn connected. The dashboard will warn you before authorization expires."); }
      if (linkedinError) { setView("automation"); setNotice(`LinkedIn connection failed: ${linkedinError.replaceAll("_", " ")}.`); }
    });
  }, []);

  async function loadRepos() {
    const response = await fetch("/api/github/repos");
    const data = await response.json();
    if (response.ok) setRepos(data); else setNotice(data.error || "Could not load repositories.");
  }

  async function save(next = settings) {
    setBusy(true); setNotice("");
    const response = await fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) { setNotice(data.error || "Could not save changes."); return false; }
    const saved = normalizeSettings(data); setSettings(saved); setSavedSettings(saved); setNotice("Changes saved."); return true;
  }

  async function toggleRepo(repo: Repo) {
    const selected = settings.repositories.some((item) => item.fullName === repo.fullName);
    const repositories = selected ? settings.repositories.filter((item) => item.fullName !== repo.fullName) : [...settings.repositories, { fullName: repo.fullName, enabled: true, private: repo.private, branch: repo.defaultBranch }];
    const next = { ...settings, repositories };
    setSettings(next); await save(next);
  }

  async function analyze() {
    setBusy(true); setNotice("");
    const platform = (Object.keys(settings.destinations) as Provider[]).find((provider) => settings.destinations[provider].enabled) ?? "social";
    const response = await fetch("/api/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ repository, summary, minScore: settings.minScore, tone: settings.tone, customInstructions: settings.customInstructions, platform }) });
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
  const enabledProviders = (Object.keys(settings.destinations) as Provider[]).filter((provider) => settings.destinations[provider].enabled);
  const providerReady = !enabledProviders.length || enabledProviders.every((provider) => provider === "x" ? settings.integrations.x.connected : provider === "linkedin" ? settings.integrations.linkedin.connected && settings.integrations.linkedin.status !== "expired" : configuration?.bluesky.configured);
  const setupCount = Number(configuration?.github.configured) + Number(settings.repositories.length > 0) + Number(providerReady);
  const linkedin = settings.integrations.linkedin;
  const platformNames: Record<Provider, string> = { x: "X", linkedin: "LinkedIn", bluesky: "Bluesky" };

  function updateDestination(provider: Provider, update: Partial<Destination>) {
    setSettings({ ...settings, destinations: { ...settings.destinations, [provider]: { ...settings.destinations[provider], ...update } } });
  }

  function destinationControl(provider: Provider, icon: ReactNode, status: string, action: ReactNode, canEnable: boolean) {
    const destination = settings.destinations[provider];
    return <div className={`destination-config${destination.enabled ? " enabled" : ""}`} key={provider}>
      <div className="integration-row"><span className="integration-name">{icon}<span><strong>{platformNames[provider]}</strong><small>{status}</small></span></span>{action}</div>
      <div className="destination-controls">
        <label className="switch-row"><span><strong>Publish to {platformNames[provider]}</strong><small>{destination.enabled ? destination.timing === "shared" ? "Uses the shared timing above." : "Uses its own timing." : "No posts will be sent here."}</small></span><input type="checkbox" checked={destination.enabled} disabled={!canEnable && !destination.enabled} onChange={(event) => updateDestination(provider, { enabled: event.target.checked })} /></label>
        {destination.enabled && <label>Timing<select value={destination.timing} onChange={(event) => updateDestination(provider, { timing: event.target.value as Destination["timing"] })}><option value="shared">Together with other platforms</option><option value="custom">Separate schedule</option></select></label>}
        {destination.enabled && destination.timing === "custom" && <ScheduleFields value={destination.schedule} onChange={(schedule) => updateDestination(provider, { schedule })} />}
      </div>
    </div>;
  }

  return <div className="shell">
    <header className="topbar">
      <a className="logo" href="#"><Icon name="commit" /><strong>Committed</strong></a>
      <span className="project-state">{enabledProviders.length ? `Automatic · ${enabledProviders.map((provider) => platformNames[provider]).join(" + ")}` : "Dry run"}</span>
      <a className="docs-link" href="https://github.com/committed-dev/committed">Docs ↗</a>
    </header>

    <div className="layout">
      <aside className="navrail">
        <div className="setup-progress"><span>Setup</span><strong>{setupCount} of 3 complete</strong><i><b style={{ width: `${setupCount / 3 * 100}%` }} /></i></div>
        <nav>
          <button className={view === "repositories" ? "active" : ""} onClick={() => setView("repositories")}><Icon name="repo" /><span>Repositories<small>{settings.repositories.length} selected</small></span></button>
          <button className={view === "automation" ? "active" : ""} onClick={() => setView("automation")}><Icon name="automation" /><span>Automation<small>{enabledProviders.length ? `${enabledProviders.length} destination${enabledProviders.length === 1 ? "" : "s"}` : "Dry run"}</small></span></button>
          <button className={view === "preview" ? "active" : ""} onClick={() => setView("preview")}><Icon name="preview" /><span>Preview<small>Test a change</small></span></button>
        </nav>
        <div className="safety-note"><strong>Safe by default</strong><p>Nothing publishes until auto-post is explicitly enabled.</p></div>
      </aside>

      <main className="mainview">
        {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice("")}>×</button></div>}
        {linkedin.connected && linkedin.status === "expired" && <div className="linkedin-expiry expired"><span><strong>LinkedIn authorization expired</strong>Reconnect to resume LinkedIn publishing.</span><a href="/api/auth/linkedin/start">Reconnect</a></div>}
        {linkedin.connected && linkedin.status === "expiring" && <div className="linkedin-expiry"><span><strong>LinkedIn authorization expires in {linkedin.daysRemaining} {linkedin.daysRemaining === 1 ? "day" : "days"}</strong>Reconnect now to keep scheduled publishing uninterrupted.</span><a href="/api/auth/linkedin/start">Reconnect</a></div>}

        {view === "repositories" && <>
          <div className="view-title"><div><h1>Repositories</h1><p>Choose which repositories Committed is allowed to analyze.</p></div>{configuration?.github.configured && <button className="secondary" onClick={loadRepos}>Refresh</button>}</div>
          {!configuration?.github.configured ? <section className="connect-view">
            <div className="connect-copy"><span className="brand-icon github"><FaGithub /></span><h2>Configure GitHub</h2><p>Create a fine-grained personal access token with Metadata and Contents read access for only the repositories you want Committed to analyze.</p><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create a fine-grained token ↗</a></div>
            <div className="env-setup"><span>1</span><div><strong>Open the project’s .env file</strong><code>GITHUB_TOKEN=github_pat_...</code></div><span>2</span><div><strong>Restart Committed</strong><code>npm run dev</code></div><small>Secrets stay in the server environment and are never stored or transmitted by the dashboard.</small></div>
          </section> : <section className="repo-browser">
            <div className="account-row"><div><span className="brand-icon github"><FaGithub /></span><span><strong>GitHub configured</strong><small>Public and authorized private repositories</small></span></div><span className="env-badge">Environment</span></div>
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
            <div className="setting-section"><div className="section-copy"><h2>Shared timing</h2><p>Platforms set to Together publish during the same run.</p></div><div className="section-controls"><label className="switch-row"><span><strong>Scheduled runs</strong><small>Used by every destination set to Together.</small></span><input type="checkbox" checked={settings.schedule.enabled} onChange={(event) => setSettings({ ...settings, schedule: { ...settings.schedule, enabled: event.target.checked } })} /></label>{settings.schedule.enabled && <ScheduleFields value={settings.schedule} onChange={(schedule) => setSettings({ ...settings, schedule })} />}</div></div>
            <div className="setting-section"><div className="section-copy"><h2>Publishing</h2><p>Connect a destination and keep final control.</p></div><div className="section-controls">
              {destinationControl("x", <i className="brand-icon x"><FaXTwitter /></i>, !configuration?.x.configured ? "Missing X_CLIENT_ID in .env" : settings.integrations.x.connected ? `Connected${settings.integrations.x.username ? ` as @${settings.integrations.x.username}` : ""}` : "Ready to connect", configuration?.x.configured ? <a href="/api/auth/x/start">{settings.integrations.x.connected ? "Reconnect" : "Connect"}</a> : <span className="not-ready">Not configured</span>, settings.integrations.x.connected)}
              {destinationControl("linkedin", <i className="brand-icon linkedin"><FaLinkedin /></i>, !configuration?.linkedin.configured ? "Missing LinkedIn keys in .env" : linkedin.status === "expired" ? "Authorization expired" : linkedin.connected ? `${linkedin.name ? `Connected as ${linkedin.name}` : "Connected"}${linkedin.daysRemaining !== undefined ? ` · ${linkedin.daysRemaining} days remaining` : ""}` : "Ready to connect", configuration?.linkedin.configured ? <a href="/api/auth/linkedin/start">{linkedin.connected ? "Reconnect" : "Connect"}</a> : <span className="not-ready">Not configured</span>, linkedin.connected && linkedin.status !== "expired")}
              {destinationControl("bluesky", <i className="brand-icon bluesky"><SiBluesky /></i>, configuration?.bluesky.configured ? "Configured through environment" : "Missing Bluesky keys in .env", <span className={configuration?.bluesky.configured ? "ready" : "not-ready"}>{configuration?.bluesky.configured ? "Ready" : "Not configured"}</span>, Boolean(configuration?.bluesky.configured))}
              {settings.destinations.x.enabled && <div className="cost-warning"><strong>X API charges may apply</strong><span>Review your X Developer account pricing and spending limit before leaving automatic publishing enabled.</span></div>}
            </div></div>
            <div className="setting-section"><div className="section-copy"><h2>Decision and writing</h2><p>Set the threshold and give the writer clear direction.</p></div><div className="section-controls"><div className="model-status"><SiOpenai /><span><strong>{configuration?.openai.configured ? "OpenAI configured" : "Using local fallback"}</strong><small>{configuration?.openai.configured ? "Structured AI decisions and writing are enabled." : "Add OPENAI_API_KEY to .env for generated posts."}</small></span></div><label>Writing tone<select value={settings.tone} onChange={(event) => setSettings({ ...settings, tone: event.target.value })}><option value="casual-builder">Casual builder</option><option value="technical">Technical</option><option value="concise">Concise</option></select></label><label>Minimum score <strong className="score-value">{settings.minScore}</strong><input type="range" min="0" max="100" value={settings.minScore} onChange={(event) => setSettings({ ...settings, minScore: Number(event.target.value) })} /></label><label>Custom post instructions<textarea rows={4} value={settings.customInstructions} onChange={(event) => setSettings({ ...settings, customInstructions: event.target.value })} placeholder="Example: Keep posts direct. Never use emojis or hashtags. Focus on the technical decision and why it mattered." /><small>Applied to site, CLI, scheduled runs, and manual runs.</small></label></div></div>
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
