"use client";

import { useState } from "react";

type Decision = {
  shouldPost: boolean;
  score: number;
  category: string;
  reason: string;
  angle: string;
  post: string | null;
  engine: string;
  warnings: string[];
};

const initialDecision: Decision = {
  shouldPost: true,
  score: 84,
  category: "feature",
  reason: "User-facing functionality changed",
  angle: "progress update",
  post: "Shipped smart commit filtering today. Committed now separates meaningful product progress from everyday repository noise, so build updates stay worth reading.",
  engine: "preview",
  warnings: [],
};

function CommitIcon() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.75 8h3.1a3.25 3.25 0 0 1 6.3 0h3.1M8 9.75A1.75 1.75 0 1 0 8 6.25a1.75 1.75 0 0 0 0 3.5Z" /></svg>;
}

function RepoIcon() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.75 2.25h7.5a1 1 0 0 1 1 1v10.5h-7.5a1 1 0 0 1-1-1V2.25Zm2 0v11.5M11.25 5.5h2v8.25h-2" /></svg>;
}

export default function Home() {
  const [repository, setRepository] = useState("committed-dev/committed");
  const [summary, setSummary] = useState("feat: add smart filtering for low-signal commits");
  const [minScore, setMinScore] = useState(75);
  const [tone, setTone] = useState("casual-builder");
  const [decision, setDecision] = useState<Decision>(initialDecision);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  async function analyze() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ repository, summary, minScore, tone }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Analysis failed");
      setDecision(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Analysis failed");
    } finally {
      setLoading(false);
    }
  }

  async function copyPost() {
    if (!decision.post) return;
    await navigator.clipboard.writeText(decision.post);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <a className="wordmark" href="#"><CommitIcon /><strong>Committed</strong></a>
        <nav><a href="#analyze">Analyze</a><a href="#setup">Setup</a><a href="https://github.com/committed-dev/committed">Documentation</a></nav>
        <a className="github-link" href="https://github.com/committed-dev/committed">View on GitHub ↗</a>
      </header>

      <div className="app-body">
        <aside className="sidebar">
          <div className="sidebar-group">
            <p>Workspace</p>
            <a className="selected" href="#analyze"><span>⌁</span> Analyze</a>
            <a href="#setup"><span>⌘</span> Setup</a>
          </div>
          <div className="sidebar-group">
            <p>Project</p>
            <a href="#rules"><span>≡</span> Posting rules</a>
            <a href="#integrations"><span>↗</span> Integrations</a>
          </div>
          <div className="sidebar-note">
            <strong>Dry-run is enabled</strong>
            <p>Committed will never publish unless auto-posting is explicitly enabled.</p>
          </div>
          <span className="version">Committed v0.1.0 · MIT</span>
        </aside>

        <main className="content">
          <div className="page-heading" id="analyze">
            <div><h1>Analyze repository activity</h1><p>Decide whether recent work is meaningful enough to share.</p></div>
            <span className="mode-badge">Dry run</span>
          </div>

          <section className="repo-context">
            <RepoIcon />
            <div><span>Repository</span><strong>{repository || "No repository selected"}</strong></div>
            <span className="connection">Local preview</span>
          </section>

          <div className="dashboard-grid">
            <div className="primary-column">
              <section className="panel input-panel">
                <div className="panel-heading"><div><h2>Run an analysis</h2><p>Paste a commit message, pull request title, or change summary.</p></div></div>
                <div className="form-body">
                  <label>Repository<input value={repository} onChange={(event) => setRepository(event.target.value)} placeholder="owner/repository" /></label>
                  <label>What changed?<textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={5} placeholder="feat: add team activity feed" /></label>
                </div>
                <div className="panel-actions">
                  <span>{error || "Secret scanning runs before AI analysis."}</span>
                  <button onClick={analyze} disabled={loading}>{loading ? "Analyzing…" : "Analyze changes"}</button>
                </div>
              </section>

              <section className="panel result-panel" aria-live="polite">
                <div className="panel-heading result-heading">
                  <div><h2>Decision</h2><p>Generated from the supplied repository activity.</p></div>
                  <span className={decision.shouldPost ? "decision-post" : "decision-hold"}>{decision.shouldPost ? "Post-worthy" : "Hold"}</span>
                </div>
                <div className="decision-summary">
                  <div className="score-block"><strong>{decision.score}</strong><span>/ 100 signal score</span></div>
                  <dl>
                    <div><dt>Category</dt><dd>{decision.category}</dd></div>
                    <div><dt>Angle</dt><dd>{decision.angle}</dd></div>
                    <div><dt>Engine</dt><dd>{decision.engine}</dd></div>
                  </dl>
                </div>
                <div className="reason-row"><strong>Why</strong><p>{decision.reason}</p></div>
                <div className="post-preview">
                  <div><strong>Post preview</strong><span>{decision.post?.length ?? 0} / 280</span></div>
                  <p>{decision.post || "No post was generated because this change did not clear the configured threshold."}</p>
                  <button onClick={copyPost} disabled={!decision.post}>{copied ? "Copied" : "Copy post"}</button>
                </div>
                {decision.warnings.map((warning) => <p className="warning" key={warning}>{warning}</p>)}
              </section>
            </div>

            <aside className="settings-column" id="rules">
              <section className="panel settings-panel">
                <div className="panel-heading"><div><h2>Analysis settings</h2><p>These apply to this preview.</p></div></div>
                <div className="settings-body">
                  <label>Tone<select value={tone} onChange={(event) => setTone(event.target.value)}><option value="casual-builder">Casual builder</option><option value="technical">Technical</option><option value="concise">Concise</option></select></label>
                  <label className="score-label"><span>Minimum score <strong>{minScore}</strong></span><input type="range" min="0" max="100" value={minScore} onChange={(event) => setMinScore(Number(event.target.value))} /></label>
                  <div className="read-only-setting"><div><strong>Auto-publish</strong><span>Disabled in dashboard preview</span></div><span className="off-label">Off</span></div>
                </div>
              </section>

              <section className="behavior" id="integrations">
                <h2>Default behavior</h2>
                <ul>
                  <li><span>✓</span> Ignore typo and formatting commits</li>
                  <li><span>✓</span> Block secrets before LLM calls</li>
                  <li><span>✓</span> Suppress repeated updates</li>
                  <li><span>✓</span> Require explicit publishing</li>
                </ul>
              </section>
            </aside>
          </div>

          <section className="setup-section" id="setup">
            <div><h2>Use Committed locally</h2><p>Clone the repository, add your OpenAI key, and run a dry analysis.</p></div>
            <pre><code>git clone https://github.com/committed-dev/committed.git{"\n"}cd committed{"\n"}npm install{"\n"}cp .env.example .env{"\n"}npm run committed -- dry-run</code></pre>
            <a href="https://github.com/committed-dev/committed#github-action">GitHub Action setup →</a>
          </section>
        </main>
      </div>
    </div>
  );
}
