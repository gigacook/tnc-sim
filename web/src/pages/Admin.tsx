import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { req } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago } from '../lib/format';
import { usePageName, words } from '../lib/page';
import { ServerError } from '../components/ErrorText';
import { Switch } from '../components/Switch';
import { pageWords } from '../lib/page-strings';
import type { AdminUserRow, User } from '../lib/types';

// The admin calls live here, not in lib/api.ts, so a build without this page (__TNC_ADMIN__ false) holds none of them.
const api = {
  adminUsers: () => req<AdminUserRow[]>('GET', '/admin/users'),
  adminCreateUser: (b: { email: string; name: string; password: string; admin: boolean }) => req<User>('POST', '/admin/users', b),
  adminUpdateUser: (id: string, b: { name?: string; role?: string; disabled?: boolean; password?: string }) =>
    req<AdminUserRow>('PATCH', `/admin/users/${id}`, b),
};

export function Admin() {
  const { user } = useAuth();
  const { t } = words();
  const { p } = pageWords();
  usePageName(t.users);
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['admin-users'], queryFn: api.adminUsers });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-users'] });
  const [f, setF] = useState({ email: '', name: '', password: '', admin: false });
  const create = useMutation({
    mutationFn: () => api.adminCreateUser(f),
    onSuccess: () => {
      setF({ email: '', name: '', password: '', admin: false });
      refresh();
    },
  });
  const update = useMutation({
    mutationFn: (a: { id: string; b: Parameters<typeof api.adminUpdateUser>[1] }) => api.adminUpdateUser(a.id, a.b),
    onSuccess: refresh,
  });

  return (
    <div className="page stack-l">
      <h1>{t.users}</h1>
      <ServerError error={users.error} />
      <ServerError error={update.error} />
      <table className="grid cards">
        <thead>
          <tr>
            <th>{p.name}</th>
            <th>{t.email}</th>
            <th>{p.role}</th>
            <th>{p.programs}</th>
            <th>{p.seen}</th>
            <th>
              <span className="sr-only">{t.actions}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.data?.map((u) => (
            <tr key={u.id} className={u.disabled ? 'dim' : ''}>
              <td>
                <b>{u.name}</b>
              </td>
              <td data-label={t.email}>{u.email}</td>
              <td data-label={p.role}>{u.role === 'admin' ? p.admin : p.user}</td>
              <td data-label={p.programs}>{u.programs}</td>
              <td data-label={p.seen}>{ago(u.last_seen)}</td>
              <td>
                <div className="acts">
                  {u.id !== user?.id && (
                    <>
                      <button type="button" className="small" onClick={() => update.mutate({ id: u.id, b: { role: u.role === 'admin' ? 'user' : 'admin' } })}>
                        {u.role === 'admin' ? p.makeUser : p.makeAdmin}
                      </button>
                      <button type="button" className="small" onClick={() => update.mutate({ id: u.id, b: { disabled: !u.disabled } })}>
                        {u.disabled ? p.enable : p.disable}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="small"
                    onClick={() => {
                      const next = prompt(p.askPassword(u.name));
                      if (next) update.mutate({ id: u.id, b: { password: next } });
                    }}
                  >
                    {p.setPassword}
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <form
        className="card stack narrow-card"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <h2>{p.addAccount}</h2>
        <label>
          {t.email}
          <input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </label>
        <label>
          {t.personName}
          <input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
        <label>
          {t.password}
          <input type="password" minLength={8} required autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </label>
        <Switch label={p.adminToo} on={f.admin} onChange={(admin) => setF({ ...f, admin })} />
        <button type="submit" className="primary" disabled={create.isPending}>
          {p.add}
        </button>
        <ServerError error={create.error} />
      </form>
    </div>
  );
}
