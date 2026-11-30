import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { api, currentSession, saveSession } from './api';

interface UserRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  disabled: boolean;
  plan: string | null;
  credits: { balance: number; reserved: number };
}

interface Plan {
  id: string;
  code: string;
  name: string;
  description: string;
  monthlyCredits: number;
  maxImageSizeMb: number;
  allowedQualities: string[];
  maxConcurrentGenerations: number;
  maxVariations: number;
  priceCents: number;
  active: boolean;
}

function Shell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  if (!currentSession()) return <Navigate to="/login" replace />;
  const links = [
    ['/', 'Overview'],
    ['/users', 'Users'],
    ['/plans', 'Plans'],
    ['/generations', 'Generations'],
    ['/payments', 'Payments'],
    ['/ai', 'AI settings'],
    ['/settings', 'System'],
    ['/audit', 'Audit log'],
  ];
  return (
    <div className="app">
      <aside className="side">
        <strong>Atelier</strong>
        <span>Virtual staging admin</span>
        {links.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === '/'}>
            {label}
          </NavLink>
        ))}
        <button
          className="ghost"
          style={{ marginTop: 24, color: 'white', borderColor: 'transparent' }}
          onClick={() => {
            const session = currentSession();
            if (session) void api('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: session.refreshToken }) }).catch(() => undefined);
            saveSession(null);
            navigate('/login');
          }}
        >
          Log out
        </button>
      </aside>
      <main>{children}</main>
    </div>
  );
}

function LoginPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError('');
    try {
      const data = await api<{ user: { role: string }; tokens: { accessToken: string; refreshToken: string } }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      if (data.user.role !== 'ADMIN') {
        setError('This console is for admin accounts.');
        return;
      }
      saveSession(data.tokens);
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    }
  }
  if (!import.meta.env.VITE_API_URL) {
    return (
      <div className="login">
        <div className="card">
          <h1>Admin sign in</h1>
          <p className="error">Set VITE_API_URL in apps/admin/.env to the API base, for example http://localhost:5000/api/v1, then restart the admin server.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="login">
      <form className="card" style={{ width: 380 }} onSubmit={onSubmit}>
        <h1>Admin sign in</h1>
        <p className="muted">Use the seeded dev admin only on a machine you control, then change the password.</p>
        {error ? <p className="error">{error}</p> : null}
        <label>Email<input name="email" type="email" required defaultValue="admin@virtualstaging.local" /></label>
        <label>Password<input name="password" type="password" required /></label>
        <button type="submit">Enter console</button>
      </form>
    </div>
  );
}

function OverviewPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<any>('/admin/analytics').then(setData).catch((err) => setError(err.message));
  }, []);
  if (error) return <Shell><p className="error">{error}</p></Shell>;
  if (!data) return <Shell><p className="muted">Loading analytics…</p></Shell>;
  return (
    <Shell>
      <h1>Studio overview</h1>
      <div className="grid">
        <div className="panel stat"><span className="muted">Users</span><b>{data.users.total}</b></div>
        <div className="panel stat"><span className="muted">New in 30 days</span><b>{data.users.new30d}</b></div>
        <div className="panel stat"><span className="muted">Generations</span><b>{data.generations.total}</b></div>
        <div className="panel stat"><span className="muted">Failures</span><b>{data.generations.failed}</b></div>
        <div className="panel stat"><span className="muted">AI calls, 30 days</span><b>{data.ai.calls30d}</b></div>
        <div className="panel stat"><span className="muted">AI failures, 30 days</span><b>{data.ai.failures30d}</b></div>
      </div>
      <div className="panel" style={{ marginTop: 16 }}>
        <h2>Active subscriptions</h2>
        {data.subscriptions.length === 0 ? <p className="muted">No active subscriptions yet.</p> : data.subscriptions.map((row: { plan: string; count: number }) => <p key={row.plan}>{row.plan}: {row.count}</p>)}
      </div>
    </Shell>
  );
}

function UsersPage() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<UserRow[]>([]);
  const [error, setError] = useState('');
  function load(next = query) {
    api<{ items: UserRow[] }>(`/admin/users?query=${encodeURIComponent(next)}`).then((data) => setItems(data.items)).catch((err) => setError(err.message));
  }
  useEffect(() => { load(''); }, []);
  return (
    <Shell>
      <h1>Users</h1>
      <form className="row" onSubmit={(event) => { event.preventDefault(); load(); }}>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search email or name" />
        <button type="submit">Search</button>
      </form>
      {error ? <p className="error">{error}</p> : null}
      <div className="panel" style={{ marginTop: 16 }}>
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Plan</th><th>Credits</th><th></th></tr></thead>
          <tbody>
            {items.map((user) => (
              <tr key={user.id}>
                <td>{user.firstName} {user.lastName}{user.disabled ? ' (disabled)' : ''}</td>
                <td>{user.email}<div className="muted">{user.role}</div></td>
                <td>{user.plan || '—'}</td>
                <td>{user.credits.balance} free / {user.credits.reserved} held</td>
                <td><a href={`/users/${user.id}`}>Open</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}

function UserDetailPage() {
  const { id = '' } = useParams();
  const [user, setUser] = useState<any>(null);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('10');
  const [reason, setReason] = useState('Manual adjustment');
  function load() {
    api<any>(`/admin/users/${id}`).then(setUser).catch((err) => setError(err.message));
  }
  useEffect(() => { load(); }, [id]);
  if (!user) return <Shell>{error ? <p className="error">{error}</p> : <p className="muted">Loading user…</p>}</Shell>;
  return (
    <Shell>
      <h1>{user.firstName} {user.lastName}</h1>
      <p className="muted">{user.email} · {user.role.name} · balance {user.wallet?.balance ?? 0}</p>
      {error ? <p className="error">{error}</p> : null}
      <div className="row">
        <button onClick={() => api(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify({ disabled: !user.deletedAt }) }).then(load).catch((err) => setError(err.message))}>
          {user.deletedAt ? 'Enable account' : 'Disable account'}
        </button>
        <button className="ghost" onClick={() => api(`/admin/users/${id}/plan`, { method: 'POST', body: JSON.stringify({ planCode: 'PROFESSIONAL' }) }).then(load).catch((err) => setError(err.message))}>
          Assign Professional
        </button>
      </div>
      <form className="panel" style={{ marginTop: 16 }} onSubmit={(event) => {
        event.preventDefault();
        api(`/admin/users/${id}/credits`, {
          method: 'POST',
          body: JSON.stringify({ amount: Number(amount), reason, idempotencyKey: `admin-${id}-${Date.now()}` }),
        }).then(load).catch((err) => setError(err.message));
      }}>
        <h2>Adjust credits</h2>
        <label>Amount (negative removes available credits)<input value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
        <label>Reason<input value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        <button type="submit">Apply adjustment</button>
      </form>
    </Shell>
  );
}

function PlansPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [error, setError] = useState('');
  function load() { api<Plan[]>('/admin/plans').then(setPlans).catch((err) => setError(err.message)); }
  useEffect(() => { load(); }, []);
  return (
    <Shell>
      <h1>Plans</h1>
      {error ? <p className="error">{error}</p> : null}
      <div className="stack">
        {plans.map((plan) => (
          <form key={plan.id} className="panel" onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            api(`/admin/plans/${plan.id}`, {
              method: 'PATCH',
              body: JSON.stringify({
                name: form.get('name'),
                monthlyCredits: Number(form.get('monthlyCredits')),
                maxImageSizeMb: Number(form.get('maxImageSizeMb')),
                maxConcurrentGenerations: Number(form.get('maxConcurrentGenerations')),
                priceCents: Number(form.get('priceCents')),
                active: form.get('active') === 'on',
              }),
            }).then(load).catch((err) => setError(err.message));
          }}>
            <h2>{plan.code}</h2>
            <div className="grid">
              <label>Name<input name="name" defaultValue={plan.name} /></label>
              <label>Monthly credits<input name="monthlyCredits" type="number" defaultValue={plan.monthlyCredits} /></label>
              <label>Max image MB<input name="maxImageSizeMb" type="number" defaultValue={plan.maxImageSizeMb} /></label>
              <label>Concurrent jobs<input name="maxConcurrentGenerations" type="number" defaultValue={plan.maxConcurrentGenerations} /></label>
              <label>Price cents<input name="priceCents" type="number" defaultValue={plan.priceCents} /></label>
            </div>
            <label><input name="active" type="checkbox" defaultChecked={plan.active} /> Active</label>
            <p className="muted">Qualities: {plan.allowedQualities.join(', ')} · variations {plan.maxVariations}</p>
            <button type="submit">Save plan</button>
          </form>
        ))}
      </div>
    </Shell>
  );
}

function GenerationsPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { api<any>('/admin/generations').then(setData).catch((err) => setError(err.message)); }, []);
  return (
    <Shell>
      <h1>Generation history</h1>
      {error ? <p className="error">{error}</p> : null}
      <div className="panel">
        <table>
          <thead><tr><th>When</th><th>User</th><th>Project</th><th>Status</th><th>Model</th></tr></thead>
          <tbody>
            {(data?.items || []).map((job: any) => (
              <tr key={job.id}><td>{new Date(job.createdAt).toLocaleString()}</td><td>{job.user.email}</td><td>{job.project.name}</td><td>{job.status}</td><td>{job.model}</td></tr>
            ))}
          </tbody>
        </table>
        {data && data.items.length === 0 ? <p className="muted">No generations yet.</p> : null}
      </div>
    </Shell>
  );
}

function PaymentsPage() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => { api<any[]>('/admin/payments').then(setItems).catch(() => setItems([])); }, []);
  return (
    <Shell>
      <h1>Payments</h1>
      <p className="muted">Rows are recorded for a future Stripe integration. Pending manual rows have not collected funds.</p>
      <div className="panel">
        <table>
          <thead><tr><th>When</th><th>User</th><th>Amount</th><th>Status</th><th>Provider</th></tr></thead>
          <tbody>
            {items.map((payment) => (
              <tr key={payment.id}><td>{new Date(payment.createdAt).toLocaleString()}</td><td>{payment.user.email}</td><td>{(payment.amountCents / 100).toFixed(2)} {payment.currency}</td><td>{payment.status}</td><td>{payment.provider || '—'}</td></tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 ? <p className="muted">No payment rows yet.</p> : null}
      </div>
    </Shell>
  );
}

function AiPage() {
  const [model, setModel] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    api<Record<string, unknown>>('/admin/settings').then((settings) => setModel(String(settings.geminiImageModel || ''))).catch((err) => setMessage(err.message));
  }, []);
  return (
    <Shell>
      <h1>AI provider</h1>
      <p className="muted">The Gemini API key stays on the server. An empty override uses GEMINI_IMAGE_MODEL from the API environment. Text-only models are rejected.</p>
      {message ? <p className={message.includes('Saved') ? 'muted' : 'error'}>{message}</p> : null}
      <form className="panel" onSubmit={(event) => {
        event.preventDefault();
        api('/admin/settings', { method: 'PATCH', body: JSON.stringify({ geminiImageModel: model }) })
          .then(() => setMessage('Saved. The next generation uses this image model.'))
          .catch((err) => setMessage(err.message));
      }}>
        <label>Image model override<input value={model} onChange={(event) => setModel(event.target.value)} placeholder="gemini-2.5-flash-image" /></label>
        <button type="submit">Save model</button>
      </form>
    </Shell>
  );
}

function SettingsPage() {
  const [maintenance, setMaintenance] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    api<Record<string, unknown>>('/admin/settings').then((settings) => setMaintenance(Boolean(settings.maintenanceMode))).catch((err) => setMessage(err.message));
  }, []);
  return (
    <Shell>
      <h1>System settings</h1>
      {message ? <p className="error">{message}</p> : null}
      <form className="panel" onSubmit={(event) => {
        event.preventDefault();
        api('/admin/settings', { method: 'PATCH', body: JSON.stringify({ maintenanceMode: maintenance }) })
          .then(() => setMessage(''))
          .catch((err) => setMessage(err.message));
      }}>
        <label><input type="checkbox" checked={maintenance} onChange={(event) => setMaintenance(event.target.checked)} /> Pause new generations</label>
        <button type="submit">Save settings</button>
      </form>
    </Shell>
  );
}

function AuditPage() {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => { api<any[]>('/admin/audit-logs').then(setItems).catch(() => setItems([])); }, []);
  return (
    <Shell>
      <h1>Audit log</h1>
      <div className="panel">
        <table>
          <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th></tr></thead>
          <tbody>
            {items.map((row) => (
              <tr key={row.id}><td>{new Date(row.createdAt).toLocaleString()}</td><td>{row.actor?.email || '—'}</td><td>{row.action}</td><td>{row.entityType} {row.entityId || ''}</td></tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 ? <p className="muted">No admin actions recorded yet.</p> : null}
      </div>
    </Shell>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<OverviewPage />} />
      <Route path="/users" element={<UsersPage />} />
      <Route path="/users/:id" element={<UserDetailPage />} />
      <Route path="/plans" element={<PlansPage />} />
      <Route path="/generations" element={<GenerationsPage />} />
      <Route path="/payments" element={<PaymentsPage />} />
      <Route path="/ai" element={<AiPage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/audit" element={<AuditPage />} />
    </Routes>
  );
}
