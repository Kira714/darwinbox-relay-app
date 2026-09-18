import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Clock3,
  Database,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Layers3,
  LayoutDashboard,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { fields, type Run, type ReviewCase, type RecordRow } from '../server/types';

type View = 'overview' | 'review' | 'records' | 'mappings' | 'activity';
type History = { id: string; name: string; status: string; records: number }[];
type Model = { status: string; model: string; detail: string };
const label = (s: string) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const statusLabel: Record<string, string> = {
  queued: 'Queued',
  mapping: 'Mapping columns',
  processing: 'Validating data',
  review: 'Needs your input',
  delivering: 'Delivering records',
  completed: 'Migration complete',
  partial: 'Delivery needs attention',
  rolling_back: 'Rolling back',
  rolled_back: 'Rolled back',
  rollback_conflict: 'Rollback needs attention',
  error: 'Agent paused',
};
const busyStatuses = ['queued', 'mapping', 'processing', 'delivering', 'rolling_back'];
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
  return body as T;
}
function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
function Empty({
  icon = <CheckCheck size={25} />,
  title,
  children,
}: {
  icon?: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function time(v: string) {
  return new Date(v).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function App() {
  const [run, setRun] = useState<Run | null>(null);
  const [runId, setRunId] = useState<string | null>(() => localStorage.getItem('relay-run'));
  const [view, setView] = useState<View>('overview');
  const [history, setHistory] = useState<History>([]);
  const [model, setModel] = useState<Model | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [schema, setSchema] = useState(false);
  const [confirmRollback, setConfirmRollback] = useState(false);
  const [detail, setDetail] = useState<RecordRow | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const [h, health, r] = await Promise.all([
          request<History>('/api/runs'),
          request<{ model: Model }>('/api/health'),
          runId ? request<Run>(`/api/runs/${runId}`) : Promise.resolve(null),
        ]);
        if (alive) {
          setHistory(h);
          setModel(health.model);
          setRun(r);
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    };
    void poll();
    const interval = setInterval(poll, 1500);
    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [runId]);
  function select(id: string | null) {
    setRunId(id);
    setRun(null);
    setView('overview');
    setError('');
    if (id) localStorage.setItem('relay-run', id);
    else localStorage.removeItem('relay-run');
  }
  async function start(demo: boolean) {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      files.forEach((file) => form.append('files', file));
      const created = await request<Run>(demo ? '/api/demo' : '/api/runs', {
        method: 'POST',
        ...(demo ? {} : { body: form }),
      });
      select(created.id);
      setRun(created);
      setFiles([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function action(name: 'retry' | 'rollback' | 'resume') {
    if (!run) return;
    setBusy(true);
    setError('');
    try {
      await request(`/api/runs/${run.id}/${name}`, { method: 'POST' });
      setConfirmRollback(false);
      setRun({ ...run, status: name === 'rollback' ? 'rolling_back' : 'delivering' });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function resolve(item: ReviewCase, action: string, value?: string) {
    if (!run) return;
    const updated = await request<Run>(`/api/runs/${run.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        caseId: item.id,
        decision: { action, ...(value === undefined ? {} : { value }) },
      }),
    });
    setRun(updated);
  }
  const processing = run && busyStatuses.includes(run.status);
  const rows = run?.records || [];
  const ready = rows.filter((r) => !['review', 'excluded'].includes(r.state)).length;
  const delivered = rows.filter((r) => r.state === 'delivered').length;
  const reviewCount = run?.cases.length || 0;
  const totalRows = run?.sources.reduce((n, s) => n + s.rows.length, 0) || 0;
  const tabs: { id: View; name: string; icon: ReactNode }[] = [
    { id: 'overview', name: 'Overview', icon: <LayoutDashboard size={16} /> },
    { id: 'review', name: 'Review queue', icon: <CircleAlert size={16} /> },
    { id: 'records', name: 'Records', icon: <Users size={16} /> },
    { id: 'mappings', name: 'Field mappings', icon: <GitBranch size={16} /> },
    { id: 'activity', name: 'Audit trail', icon: <Activity size={16} /> },
  ];
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => select(null)} aria-label="Relay home">
          <span className="brand-icon">
            <Layers3 size={24} />
          </span>
          relay<span className="brand-dot">.</span>
        </button>
        <div className="workspace-card">
          <span className="company-avatar">A</span>
          <div>
            <strong>Acme workspace</strong>
            <small>Implementation team</small>
          </div>
          <ChevronDown size={14} />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <button className="nav-item active" onClick={() => setView('overview')}>
          <Layers3 size={18} /> Migrations <span className="nav-count">{history.length}</span>
        </button>
        <button className="nav-item" onClick={() => setSchema(true)}>
          <Database size={18} /> Target schema <ArrowUpRight size={14} />
        </button>
        <div className="recent-heading">
          <p className="nav-label">RECENT MIGRATIONS</p>
          <button className="icon-btn" aria-label="New migration" onClick={() => select(null)}>
            <Plus size={16} />
          </button>
        </div>
        <div className="history">
          {history.slice(0, 6).map((h) => (
            <button
              key={h.id}
              className={`history-item ${runId === h.id ? 'selected' : ''}`}
              onClick={() => select(h.id)}
            >
              <span className={`status-dot ${h.status}`} />
              <span>
                {h.name}
                <small>{h.records ? `${h.records} employees` : 'Profiling sources'}</small>
              </span>
            </button>
          ))}
          {!history.length && (
            <p className="muted small sidebar-hint">Your migrations will appear here.</p>
          )}
        </div>
        <div className="sidebar-bottom">
          <div className="local-note">
            <ShieldCheck size={18} />
            <div>
              <strong>Local by design</strong>
              <small>Your records stay here.</small>
            </div>
          </div>
          <div className="profile">
            <span className="avatar">IC</span>
            <div>
              <strong>Implementation consultant</strong>
              <small>Local workspace</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <div className="breadcrumbs">
            Workspace <ChevronRight size={14} /> <span>Migrations</span>
            {run && (
              <>
                <ChevronRight size={14} />
                <span className="breadcrumb-current">{run.id.slice(0, 8)}</span>
              </>
            )}
          </div>
          <span className="environment">
            <span className="status-dot completed" /> Sandbox environment
          </span>
        </header>
        <main>
          {error && (
            <div className="error-banner" role="alert">
              <CircleAlert size={18} />
              <span>{error}</span>
              <button className="icon-btn" aria-label="Dismiss error" onClick={() => setError('')}>
                <X size={16} />
              </button>
            </div>
          )}
          {!run && runId ? (
            <Empty icon={<Loader2 className="spin" />} title="Opening migration">
              Loading the saved workspace…
            </Empty>
          ) : !run ? (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">
                    <span /> DATA MIGRATION, WITH A HUMAN TOUCH
                  </div>
                  <h1>Good data. A smoother move.</h1>
                  <p>Let the agent handle the busywork. Bring your judgment where it matters.</p>
                </div>
                <Badge tone="purple">
                  <Sparkles size={13} /> AI-assisted workspace
                </Badge>
              </div>
              <div className="start-grid">
                <section className="panel upload-panel">
                  <div className="section-heading">
                    <span className="icon-tile">
                      <Upload size={20} />
                    </span>
                    <div>
                      <h2>Start a migration</h2>
                      <p>Bring your employee exports together.</p>
                    </div>
                  </div>
                  <input
                    ref={fileInput}
                    type="file"
                    accept=".csv,.xlsx"
                    multiple
                    className="sr-only"
                    aria-label="Choose source files"
                    onChange={(e) => setFiles(Array.from(e.target.files || []))}
                  />
                  <button
                    className={`dropzone ${dragging ? 'dragging' : ''}`}
                    onClick={() => fileInput.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      setFiles(Array.from(e.dataTransfer.files));
                    }}
                  >
                    <span className="upload-glyph">
                      <FileSpreadsheet size={28} />
                      <span>
                        <Plus size={12} />
                      </span>
                    </span>
                    <strong>
                      {files.length
                        ? `${files.length} source file${files.length > 1 ? 's' : ''} selected`
                        : 'Drop your files here'}
                    </strong>
                    <span>
                      or <em>browse files</em> to get started
                    </span>
                    <small>CSV or Excel (.xlsx) · 2 MB per file · 5,000 rows total</small>
                  </button>
                  {!!files.length && (
                    <div className="selected-files">
                      {files.map((file, i) => (
                        <div key={`${file.name}-${i}`}>
                          <FileText size={14} />
                          <span>{file.name}</span>
                          <small>{(file.size / 1024).toFixed(1)} KB</small>
                          <button
                            className="icon-btn"
                            aria-label={`Remove ${file.name}`}
                            onClick={() => setFiles(files.filter((_, j) => j !== i))}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="destination">
                    <div className="target-icon">
                      <Database size={18} />
                    </div>
                    <div>
                      <small>DESTINATION</small>
                      <strong>
                        Employee directory <Badge>Mock API</Badge>
                      </strong>
                    </div>
                    <button className="text-button" onClick={() => setSchema(true)}>
                      View schema <ArrowUpRight size={13} />
                    </button>
                  </div>
                  <button
                    className="button primary wide"
                    disabled={!files.length || busy}
                    onClick={() => void start(false)}
                  >
                    {busy ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />} Start
                    migration <ArrowRight size={16} />
                  </button>
                  <p className="upload-note">
                    <ShieldCheck size={13} /> Valid records are delivered automatically after
                    review.
                  </p>
                </section>
                <section className="demo-panel">
                  <div className="eyebrow">TAKE IT FOR A SPIN</div>
                  <h2>
                    Meet your new
                    <br />
                    migration teammate.
                  </h2>
                  <p>
                    Two messy exports. One clean employee directory. See what the agent handles—and
                    where it asks for your help.
                  </p>
                  <div className="demo-preview">
                    <div className="preview-top">
                      <span className="bot-avatar">
                        <Bot size={18} />
                      </span>
                      <div>
                        <strong>Relay agent</strong>
                        <small>Working through your exports</small>
                      </div>
                      <span className="live-dot" />
                    </div>
                    <div className="preview-line">
                      <Check size={15} />
                      <span>Column names reconciled</span>
                      <span className="mini-tag">Auto</span>
                    </div>
                    <div className="preview-line">
                      <Check size={15} />
                      <span>Duplicate records combined</span>
                      <span className="mini-tag">Auto</span>
                    </div>
                    <div className="preview-review">
                      <CircleAlert size={17} />
                      <div>
                        <strong>One date. Two possibilities.</strong>
                        <small>03/04/2024 → 3 Apr or 4 Mar?</small>
                      </div>
                      <span className="mini-tag amber">You decide</span>
                    </div>
                  </div>
                  <button
                    className="button demo-button"
                    disabled={busy}
                    onClick={() => void start(true)}
                  >
                    Load sample migration <ArrowRight size={16} />
                  </button>
                  <small className="demo-caption">
                    Synthetic data · 14 source rows · No setup needed
                  </small>
                </section>
              </div>
              <div className="feature-grid">
                <Feature number="01" icon={<GitBranch size={20} />} title="Connect the dots">
                  Different column names and formats, reconciled into one employee schema.
                </Feature>
                <Feature
                  number="02"
                  icon={<ShieldCheck size={20} />}
                  title="Keep the important calls"
                >
                  Safe fixes happen automatically. Ambiguous meaning comes back to you.
                </Feature>
                <Feature number="03" icon={<RotateCcw size={20} />} title="Move with a safety net">
                  Every change has a reason, a source, and a path to retry or roll back.
                </Feature>
              </div>
              <div className="model-footer">
                <span
                  className={`status-dot ${model?.status === 'ready' ? 'completed' : 'review'}`}
                />
                <strong>
                  {model?.status === 'ready'
                    ? 'Local MiniLM is ready'
                    : model?.status === 'loading'
                      ? 'Preparing local AI model…'
                      : 'Conservative mapping rules available'}
                </strong>
                <span>
                  {model?.status === 'ready'
                    ? 'Open-source semantic mapping · data stays on your machine'
                    : model?.detail || 'Connecting to the local agent'}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="page-heading run-heading">
                <div>
                  <div className="eyebrow">MIGRATION / EMPLOYEES</div>
                  <h1>{run.name}</h1>
                  <p>
                    {run.sources.length} source files <span className="dot-separator">·</span>{' '}
                    Employee directory <span className="dot-separator">·</span> Started{' '}
                    {new Date(run.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </p>
                </div>
                <div className="heading-actions">
                  <button className="button" onClick={() => select(null)}>
                    <Plus size={15} /> New migration
                  </button>
                  <a className="button" href={`/api/runs/${run.id}/audit`}>
                    <ArrowDownToLine size={15} /> Export audit
                  </a>
                </div>
              </div>
              <div
                className={`status-banner ${run.status === 'review' || run.status === 'partial' || run.status === 'rollback_conflict' ? 'attention' : run.status === 'error' ? 'danger' : ''}`}
              >
                <span className="banner-icon">
                  {processing ? (
                    <Loader2 size={21} className="spin" />
                  ) : run.status === 'completed' || run.status === 'rolled_back' ? (
                    <CheckCheck size={21} />
                  ) : (
                    <Bot size={22} />
                  )}
                </span>
                <div>
                  <strong>{statusLabel[run.status]}</strong>
                  <p>
                    {run.status === 'review'
                      ? run.cases.some((c) => c.kind === 'mapping')
                        ? 'Confirm the uncertain columns so the agent can clean and reconcile the records.'
                        : `${reviewCount} decision${reviewCount !== 1 ? 's' : ''} need your context. Everything the agent can safely handle is already done.`
                      : run.status === 'partial'
                        ? 'Some target requests failed. Successful writes are preserved; retry only the failed records.'
                        : run.status === 'completed'
                          ? 'All eligible employees reached the target. Source lineage and every decision are saved.'
                          : run.status === 'rolled_back'
                            ? 'This migration’s target writes have been undone. The full audit trail remains available.'
                            : run.status === 'error'
                              ? run.error
                              : run.status === 'rollback_conflict'
                                ? 'Some target changes could not be restored. Inspect record errors; retry after resolving conflicts.'
                                : 'The agent is profiling, validating, and moving your records. You can follow every step below.'}
                  </p>
                </div>
                {run.status === 'review' && (
                  <button className="button banner-button" onClick={() => setView('review')}>
                    Review decisions <ArrowRight size={15} />
                  </button>
                )}
                {run.status === 'partial' && (
                  <button
                    className="button banner-button"
                    disabled={busy}
                    onClick={() => void action('retry')}
                  >
                    <RotateCcw size={15} /> Retry failed records
                  </button>
                )}
                {run.status === 'error' && (
                  <button className="button" onClick={() => void action('resume')}>
                    Resume migration
                  </button>
                )}
              </div>
              <div className="stats-grid">
                <Stat
                  title="Source rows"
                  value={totalRows}
                  icon={<FileSpreadsheet size={18} />}
                  note={`Across ${run.sources.length} source files`}
                />
                <Stat
                  title="Reconciled employees"
                  value={rows.length}
                  icon={<Users size={18} />}
                  note={
                    rows.length
                      ? `${Math.max(0, totalRows - rows.length)} overlapping rows combined`
                      : 'Waiting for field mappings'
                  }
                />
                <Stat
                  title="Needs your input"
                  value={reviewCount}
                  icon={<CircleAlert size={18} />}
                  note={reviewCount ? 'Only the uncertain decisions' : 'No pending decisions'}
                  tone={reviewCount ? 'amber' : ''}
                />
                <Stat
                  title="Delivered to target"
                  value={delivered}
                  icon={<CheckCheck size={18} />}
                  note={`${ready} records passed validation`}
                  tone="green"
                />
              </div>
              <div className="tabs" role="tablist" aria-label="Migration views">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={view === tab.id}
                    className={view === tab.id ? 'selected' : ''}
                    onClick={() => setView(tab.id)}
                  >
                    {tab.icon}
                    {tab.name}
                    {tab.id === 'review' && reviewCount > 0 && (
                      <span className="tab-count">{reviewCount}</span>
                    )}
                  </button>
                ))}
              </div>
              <div
                className={`content-grid ${view === 'records' || view === 'mappings' || view === 'activity' ? 'full' : ''}`}
              >
                <div className="primary-content">
                  {view === 'overview' && (
                    <>
                      <section className="panel">
                        <div className="panel-heading">
                          <div>
                            <h2>The migration journey</h2>
                            <p>Autonomous where it’s safe. Supervised where it matters.</p>
                          </div>
                          <Badge tone="purple">
                            <Bot size={12} /> Agent-led
                          </Badge>
                        </div>
                        <div className="journey">
                          {[
                            { name: 'Ingest', text: `${run.sources.length} sources`, done: true },
                            {
                              name: 'Map & clean',
                              text: `${run.mappings.filter((m) => m.target).length} mapped fields`,
                              done: !['queued', 'mapping'].includes(run.status),
                            },
                            {
                              name: 'Review',
                              text: reviewCount ? `${reviewCount} decisions` : 'All clear',
                              done: !reviewCount && rows.length > 0,
                            },
                            {
                              name: 'Deliver',
                              text: `${delivered} employees`,
                              done: run.status === 'completed',
                            },
                          ].map((s, i) => (
                            <div
                              key={s.name}
                              className={`journey-step ${s.done ? 'done' : ''} ${i === 2 && reviewCount ? 'current' : ''}`}
                            >
                              <div className="step-circle">
                                {s.done ? <Check size={15} /> : i + 1}
                              </div>
                              <strong>{s.name}</strong>
                              <small>{s.text}</small>
                            </div>
                          ))}
                        </div>
                      </section>
                      <section className="panel">
                        <div className="panel-heading">
                          <div>
                            <h2>
                              Connected sources{' '}
                              <span className="subtle-count">{run.sources.length}</span>
                            </h2>
                            <p>Original data is preserved with row-level lineage.</p>
                          </div>
                          <FileSpreadsheet size={18} className="muted" />
                        </div>
                        <div className="source-list">
                          {run.sources.map((s) => (
                            <div className="source-row" key={s.id}>
                              <span className="file-icon">
                                <FileSpreadsheet size={21} />
                              </span>
                              <div>
                                <strong>{s.name}</strong>
                                <small>
                                  {s.rows.length} rows <span>·</span> {s.headers.length} columns
                                </small>
                              </div>
                              <Badge tone="green">
                                <Check size={11} /> Ingested
                              </Badge>
                            </div>
                          ))}
                        </div>
                        <button className="panel-footer-button" onClick={() => setView('mappings')}>
                          Inspect field mappings <ArrowRight size={14} />
                        </button>
                      </section>
                      <section className="panel destination-panel">
                        <div className="target-icon">
                          <Database size={21} />
                        </div>
                        <div>
                          <h2>Employee directory</h2>
                          <p>Mock REST API · idempotent upserts · reversible writes</p>
                        </div>
                        <Badge tone="green">Connected</Badge>
                      </section>
                      {['completed', 'partial', 'rollback_conflict'].includes(run.status) && (
                        <div className="rollback-box">
                          <div>
                            <strong>Need to undo this migration?</strong>
                            <p>
                              Restore previous target values without changing your source files.
                            </p>
                          </div>
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() => setConfirmRollback(true)}
                          >
                            <RotateCcw size={14} />{' '}
                            {run.status === 'rollback_conflict' ? 'Retry rollback' : 'Roll back'}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                  {view === 'review' && <ReviewQueue run={run} resolve={resolve} />}
                  {view === 'records' && <Records run={run} open={setDetail} />}
                  {view === 'mappings' && (
                    <section className="panel">
                      <div className="panel-heading">
                        <div>
                          <h2>Source-to-target mappings</h2>
                          <p>
                            {run.modelMode}. Semantic similarity is a score, not a confidence
                            probability.
                          </p>
                        </div>
                        <Badge>{run.mappings.length} columns</Badge>
                      </div>
                      <div className="table-scroll">
                        <table>
                          <thead>
                            <tr>
                              <th>Source column</th>
                              <th>Target field</th>
                              <th>Decision</th>
                              <th>Evidence</th>
                            </tr>
                          </thead>
                          <tbody>
                            {run.mappings.map((m) => (
                              <tr key={m.id}>
                                <td>
                                  <strong>{m.column}</strong>
                                  <small>
                                    {run.sources.find((s) => s.id === m.sourceId)?.name}
                                  </small>
                                </td>
                                <td>
                                  {m.target ? (
                                    <code>{m.target}</code>
                                  ) : (
                                    <span className="muted">
                                      {m.method === 'ignored'
                                        ? 'Explicitly ignored'
                                        : 'Awaiting decision'}
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <Badge
                                    tone={
                                      m.method === 'pending'
                                        ? 'amber'
                                        : m.method === 'model'
                                          ? 'purple'
                                          : 'green'
                                    }
                                  >
                                    {m.method === 'alias' ? 'Known alias' : label(m.method)}
                                  </Badge>
                                </td>
                                <td className="evidence">
                                  {m.reason}
                                  {m.candidates.length > 0 && (
                                    <small>
                                      Model:{' '}
                                      {m.candidates
                                        .slice(0, 2)
                                        .map((c) => `${c.field} ${c.score.toFixed(2)}`)
                                        .join(' · ')}
                                    </small>
                                  )}
                                  {m.method === 'pending' && (
                                    <button
                                      className="text-button"
                                      onClick={() => setView('review')}
                                    >
                                      Resolve mapping <ArrowRight size={12} />
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  )}
                  {view === 'activity' && (
                    <section className="panel">
                      <div className="panel-heading">
                        <div>
                          <h2>A clear record of every decision</h2>
                          <p>Persisted events with reasons, changes, and consultant decisions.</p>
                        </div>
                        <Badge>{run.events.length} events</Badge>
                      </div>
                      <div className="full-events">
                        {[...run.events].reverse().map((e) => (
                          <div className="full-event" key={e.id}>
                            <span className={`event-icon ${e.kind}`}>
                              {e.kind === 'human' ? (
                                <Users size={15} />
                              ) : e.kind === 'integration' ? (
                                <Database size={15} />
                              ) : (
                                <Bot size={15} />
                              )}
                            </span>
                            <div>
                              <div className="event-title">
                                <strong>{e.title}</strong>
                                <Badge>{label(e.kind)}</Badge>
                                <time>{time(e.at)}</time>
                              </div>
                              <p>{e.detail}</p>
                              {(e.before !== undefined || e.after !== undefined) && (
                                <details>
                                  <summary>View change details</summary>
                                  <pre>
                                    {JSON.stringify({ before: e.before, after: e.after }, null, 2)}
                                  </pre>
                                </details>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </div>
                {(view === 'overview' || view === 'review') && (
                  <aside className="activity-rail">
                    <section className="panel agent-panel">
                      <div className="agent-title">
                        <span className="bot-avatar">
                          <Bot size={20} />
                        </span>
                        <div>
                          <strong>Your migration agent</strong>
                          <small>
                            <span
                              className={`status-dot ${processing ? 'mapping' : 'completed'}`}
                            />
                            {processing
                              ? 'Working on your data'
                              : reviewCount
                                ? 'Waiting for your context'
                                : 'Work saved'}
                          </small>
                        </div>
                      </div>
                      <div className="agent-policy">
                        <ShieldCheck size={17} />
                        <p>
                          <strong>Safe changes, made for you.</strong> Unclear dates, conflicting
                          values, and missing data always come back to you.
                        </p>
                      </div>
                      <div className="agent-model">
                        <span className="model-symbol">✧</span>
                        <span>{run.modelMode}</span>
                      </div>
                    </section>
                    <section className="panel activity-panel">
                      <div className="panel-heading">
                        <h2>Agent activity</h2>
                        <span className="live-label">
                          <span className="live-dot" /> Live
                        </span>
                      </div>
                      <div className="event-list">
                        {[...run.events]
                          .reverse()
                          .slice(0, 4)
                          .map((e) => (
                            <div className="event" key={e.id}>
                              <span className={`event-dot ${e.kind}`} />
                              <div>
                                <strong>{e.title}</strong>
                                <p>{e.detail}</p>
                                <time>{time(e.at)}</time>
                              </div>
                            </div>
                          ))}
                      </div>
                      <button className="panel-footer-button" onClick={() => setView('activity')}>
                        View full audit trail <ArrowRight size={14} />
                      </button>
                    </section>
                  </aside>
                )}
              </div>
              <footer className="run-footer">
                <ShieldCheck size={13} /> Every source. Every decision. Always traceable.
                <span>RELAY / MIGRATION WORKSPACE</span>
              </footer>
            </>
          )}
        </main>
      </div>
      {schema && (
        <Modal title="Employee target schema" close={() => setSchema(false)}>
          <p className="muted">
            One documented destination for all your exports. Required fields must pass validation
            before delivery.
          </p>
          <div className="schema-fields">
            {fields.map((f) => (
              <div key={f}>
                <code>{f}</code>
                <span>
                  {['employee_id', 'full_name', 'email'].includes(f) ? (
                    <Badge tone="purple">Required</Badge>
                  ) : (
                    <Badge>Optional</Badge>
                  )}
                </span>
                <small>
                  {f === 'start_date'
                    ? 'Real date · YYYY-MM-DD · 1900–2100'
                    : f === 'employment_status'
                      ? 'active / inactive / on_leave'
                      : f === 'email'
                        ? 'Valid, unique email address'
                        : f === 'employee_id'
                          ? 'Unique · letters, digits, hyphens, underscores'
                          : 'Text · trimmed, original name casing preserved'}
                </small>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {confirmRollback && (
        <Modal title="Roll back this migration?" close={() => setConfirmRollback(false)}>
          <p className="muted">
            This restores the target values from before this migration, or removes employees created
            by this run. If another migration changed an employee afterward, Relay preserves that
            later work and reports a conflict.
          </p>
          <p className="muted">
            Your source files, review decisions, and audit trail remain available.
          </p>
          <div className="modal-actions">
            <button className="button" onClick={() => setConfirmRollback(false)}>
              Keep migration
            </button>
            <button
              className="button danger-button"
              disabled={busy}
              onClick={() => void action('rollback')}
            >
              <RotateCcw size={15} /> Confirm rollback
            </button>
          </div>
        </Modal>
      )}
      {detail && (
        <Modal title={detail.data.full_name || 'Record details'} close={() => setDetail(null)}>
          <Badge tone={detail.state === 'failed' ? 'amber' : 'green'}>{label(detail.state)}</Badge>
          {detail.error && <div className="inline-error">{detail.error}</div>}
          <h3 className="detail-heading">Consolidated values</h3>
          <div className="record-values">
            {fields.map((f) => (
              <div key={f}>
                <span>{label(f)}</span>
                <strong>{detail.data[f] || '—'}</strong>
              </div>
            ))}
          </div>
          <h3 className="detail-heading">Original source lineage</h3>
          {detail.lineage.map((l, i) => (
            <details className="lineage" open key={i}>
              <summary>
                {l.source} · row {l.line}
              </summary>
              <pre>{JSON.stringify(l.raw, null, 2)}</pre>
            </details>
          ))}
        </Modal>
      )}
    </div>
  );
}
function Feature({
  number,
  icon,
  title,
  children,
}: {
  number: string;
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="feature">
      <div>
        {icon}
        <span>{number}</span>
      </div>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function Stat({
  title,
  value,
  icon,
  note,
  tone = '',
}: {
  title: string;
  value: number;
  icon: ReactNode;
  note: string;
  tone?: string;
}) {
  return (
    <div className={`stat ${tone}`}>
      <div>
        <span>{title}</span>
        {icon}
      </div>
      <strong>{value.toString().padStart(2, '0')}</strong>
      <small>{note}</small>
    </div>
  );
}
function ReviewQueue({
  run,
  resolve,
}: {
  run: Run;
  resolve: (item: ReviewCase, action: string, value?: string) => Promise<void>;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const item = run.cases.find((c) => c.id === selected) || run.cases[0];
  return (
    <section className="panel review-panel">
      <div className="panel-heading">
        <div>
          <h2>A little context goes a long way</h2>
          <p>Make the decisions only your team can make.</p>
        </div>
        <Badge tone={run.cases.length ? 'amber' : 'green'}>{run.cases.length} pending</Badge>
      </div>
      {!item ? (
        <Empty title="You’re all caught up">
          {busyStatuses.includes(run.status)
            ? 'Your decisions are saved. The agent is continuing the migration.'
            : 'No unresolved decisions. See the overview for delivery results.'}
        </Empty>
      ) : (
        <>
          <div className="review-selector">
            {run.cases.map((c, i) => (
              <button
                key={c.id}
                onClick={() => setSelected(c.id)}
                className={c.id === item.id ? 'selected' : ''}
              >
                {String(i + 1).padStart(2, '0')}{' '}
                <span>
                  {c.kind === 'mapping'
                    ? c.value
                    : run.records.find((r) => r.id === c.recordId)?.data.full_name || label(c.kind)}
                </span>
              </button>
            ))}
          </div>
          <ReviewForm key={item.id} item={item} run={run} resolve={resolve} />
        </>
      )}
    </section>
  );
}
function ReviewForm({
  item,
  run,
  resolve,
}: {
  item: ReviewCase;
  run: Run;
  resolve: (item: ReviewCase, action: string, value?: string) => Promise<void>;
}) {
  const [value, setValue] = useState(item.options[0] || '');
  const [custom, setCustom] = useState(!item.options.length);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [exclude, setExclude] = useState(false);
  const row = run.records.find((r) => r.id === item.recordId);
  async function submit(action: string) {
    setSaving(true);
    setError('');
    try {
      await resolve(item, action, ['ignore', 'exclude'].includes(action) ? undefined : value);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="review-form">
      <div className="review-meta">
        <Badge tone="amber">{item.kind === 'date' ? 'Ambiguous date' : label(item.kind)}</Badge>
        <span>{item.validationAttempts ? '2 validation attempts' : 'Human context required'}</span>
      </div>
      <h3>{item.title}</h3>
      <p className="case-reason">{item.reason}</p>
      <div className="record-context">
        <span className="avatar purple-avatar">
          {(row?.data.full_name || 'SC')
            .split(' ')
            .map((s) => s[0])
            .slice(0, 2)
            .join('')}
        </span>
        <div>
          <strong>
            {row?.data.full_name || 'Source column'} <small>{row?.data.employee_id}</small>
          </strong>
          <p>{item.context}</p>
        </div>
      </div>
      <div className="source-value">
        <span>VALUE IN SOURCE</span>
        <code>{item.value || '(empty)'}</code>
      </div>
      <label
        className="input-label"
        htmlFor={item.kind === 'mapping' || custom ? 'resolution-value' : undefined}
      >
        {item.kind === 'mapping' ? 'Choose the target field' : 'What should the target value be?'}
      </label>
      {item.kind === 'mapping' ? (
        <select id="resolution-value" value={value} onChange={(e) => setValue(e.target.value)}>
          <option value="">Select a target field…</option>
          {fields.map((f) => (
            <option key={f} value={f}>
              {label(f)}
            </option>
          ))}
        </select>
      ) : (
        <>
          {!!item.options.length && (
            <div className="option-grid">
              {item.options.map((option) => (
                <button
                  key={option}
                  aria-pressed={!custom && value === option}
                  className={`value-option ${!custom && value === option ? 'selected' : ''}`}
                  onClick={() => {
                    setValue(option);
                    setCustom(false);
                  }}
                >
                  <span className="radio-dot" />
                  <strong>
                    {item.field === 'start_date'
                      ? new Date(option + 'T00:00:00Z').toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          timeZone: 'UTC',
                        })
                      : option}
                  </strong>
                  <small>{option}</small>
                </button>
              ))}
            </div>
          )}
          {!!item.options.length && (
            <button
              className="text-button custom-toggle"
              onClick={() => {
                setCustom(!custom);
                setValue(custom ? item.options[0] : '');
              }}
            >
              {custom ? 'Choose a source value instead' : 'Enter a different value'}
            </button>
          )}
          {custom && (
            <input
              id="resolution-value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={
                item.field === 'email'
                  ? 'employee@example.com'
                  : item.field === 'start_date'
                    ? 'YYYY-MM-DD'
                    : 'Enter the confirmed value'
              }
              autoComplete="off"
            />
          )}
        </>
      )}
      {error && (
        <div className="inline-error" role="alert">
          <CircleAlert size={15} />
          {error}
        </div>
      )}
      <div className="decision-note">
        <ShieldCheck size={16} />
        <p>
          Your decision is validated and saved to the audit trail.{' '}
          {item.kind === 'mapping' ? (
            'Next, the agent will clean and validate the records, and ask for any missing record-level context.'
          ) : run.cases.length === 1 ? (
            <strong>This is the last case. Resolving it starts delivery automatically.</strong>
          ) : (
            'Delivery starts automatically once all cases are resolved.'
          )}
        </p>
      </div>
      {exclude ? (
        <div className="exclude-confirm">
          <p>Exclude this employee and all linked source rows from this migration?</p>
          <button className="button" onClick={() => setExclude(false)}>
            Keep record
          </button>
          <button
            className="button danger-button"
            disabled={saving}
            onClick={() => void submit('exclude')}
          >
            Confirm exclusion
          </button>
        </div>
      ) : (
        <div className="review-actions">
          <button
            className="button primary"
            disabled={
              saving ||
              (!value && ['employee_id', 'email', 'full_name'].includes(item.field || '')) ||
              (item.kind === 'mapping' && !value)
            }
            onClick={() => void submit(custom || item.kind === 'mapping' ? 'correct' : 'approve')}
          >
            {saving ? <Loader2 className="spin" size={16} /> : <Check size={16} />}{' '}
            {item.kind === 'mapping' ? 'Apply mapping' : 'Confirm decision'}
          </button>
          <button
            className="text-button muted"
            disabled={saving}
            onClick={() => (item.kind === 'mapping' ? void submit('ignore') : setExclude(true))}
          >
            {item.kind === 'mapping' ? 'Ignore this column' : 'Exclude record'}
          </button>
        </div>
      )}
      {row && (
        <details className="lineage">
          <summary>
            Inspect original source rows <ChevronDown size={13} />
          </summary>
          {row.lineage.map((l, i) => (
            <div key={i}>
              <p>
                {l.source} · row {l.line}
              </p>
              <pre>{JSON.stringify(l.raw, null, 2)}</pre>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
function Records({ run, open }: { run: Run; open: (row: RecordRow) => void }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const rows = run.records.filter(
    (r) =>
      (filter === 'all' || r.state === filter) &&
      Object.values(r.data).some((v) => v.toLowerCase().includes(search.toLowerCase())),
  );
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>The reconciled directory</h2>
          <p>Select an employee to inspect source lineage and delivery details.</p>
        </div>
        <a className="button" href={`/api/runs/${run.id}/export`}>
          <ArrowDownToLine size={14} /> Export clean CSV
        </a>
      </div>
      <div className="table-toolbar">
        <div className="search-input">
          <Search size={16} />
          <input
            aria-label="Search employees"
            placeholder="Search name, email, or employee ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          aria-label="Filter record status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          {[
            'ready',
            'review',
            'delivered',
            'failed',
            'excluded',
            'rolled_back',
            'rollback_conflict',
          ].map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Department / title</th>
              <th>Start date</th>
              <th>Sources</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <button className="employee-button" onClick={() => open(r)}>
                    <span className="avatar">
                      {(r.data.full_name || '?')
                        .split(' ')
                        .map((s) => s[0])
                        .slice(0, 2)
                        .join('')}
                    </span>
                    <span>
                      <strong>{r.data.full_name || 'Unnamed employee'}</strong>
                      <small>{r.data.email || 'Email missing'}</small>
                      <small className="employee-id">{r.data.employee_id || 'ID missing'}</small>
                    </span>
                  </button>
                </td>
                <td>
                  {r.data.department || '—'}
                  <small>{r.data.job_title || '—'}</small>
                </td>
                <td className="nowrap">{r.data.start_date || '—'}</td>
                <td>
                  <Badge>
                    {r.lineage.length} {r.lineage.length === 1 ? 'row' : 'rows'}
                  </Badge>
                </td>
                <td>
                  <Badge
                    tone={
                      ['review', 'failed', 'rollback_conflict'].includes(r.state)
                        ? 'amber'
                        : ['delivered', 'ready'].includes(r.state)
                          ? 'green'
                          : 'neutral'
                    }
                  >
                    <span className="tiny-dot" />
                    {label(r.state)}
                  </Badge>
                </td>
                <td>
                  <button
                    className="icon-btn"
                    aria-label={`View ${r.data.full_name || 'record'}`}
                    onClick={() => open(r)}
                  >
                    <ArrowUpRight size={17} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <Empty icon={<Search size={22} />} title="No matching employees">
          {run.records.length
            ? 'Try another name or status filter.'
            : 'Records appear after field mappings are resolved.'}
        </Empty>
      )}
      <div className="table-caption">
        {rows.length} of {run.records.length} employees <span>Original source values retained</span>
      </div>
    </section>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const first = ref.current?.querySelector<HTMLElement>(
      'button, input, select, summary, a[href]',
    );
    first?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab') {
        const elements = ref.current?.querySelectorAll<HTMLElement>(
          'button, input, select, summary, a[href]',
        );
        if (!elements?.length) return;
        const first = elements[0],
          last = elements[elements.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('keydown', handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div ref={ref} className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-heading">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Close dialog" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
