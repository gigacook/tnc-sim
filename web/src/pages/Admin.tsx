import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { req } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ago } from '../lib/format';
import { usePageName, words } from '../lib/page';
import { ErrorText } from '../components/ErrorText';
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
  const { t, lang } = words();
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
      <h1>Users</h1>
      {users.error && <ErrorText>{users.error.message}</ErrorText>}
      {update.error && <ErrorText>{update.error.message}</ErrorText>}
      <div className="table-box">
        <table className="grid">
          <thead>
            <tr>
              <th>Name</th>
              <th>E-mail</th>
              <th>Role</th>
              <th>Programs</th>
              <th>Last seen</th>
              <th>
                <span className="sr-only" lang={lang}>
                  {t.actions}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.data?.map((u) => (
              <tr key={u.id} className={u.disabled ? 'dim' : ''}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td>{u.role}</td>
                <td>{u.programs}</td>
                <td>{ago(u.last_seen)}</td>
                <td className="row gap-s">
                  {u.id !== user?.id && (
                    <>
                      <button type="button" className="small" onClick={() => update.mutate({ id: u.id, b: { role: u.role === 'admin' ? 'user' : 'admin' } })}>
                        {u.role === 'admin' ? 'Make user' : 'Make admin'}
                      </button>
                      <button type="button" className="small" onClick={() => update.mutate({ id: u.id, b: { disabled: !u.disabled } })}>
                        {u.disabled ? 'Enable' : 'Disable'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="small ghost"
                    onClick={() => {
                      const p = prompt(`New password for ${u.name} (8+ characters)`);
                      if (p) update.mutate({ id: u.id, b: { password: p } });
                    }}
                  >
                    Set password
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form
        className="card stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <h2>Add an account</h2>
        <div className="row gap-s wrap">
          <input type="email" aria-label={t.email} lang={lang} placeholder="E-mail" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          <input aria-label={t.personName} lang={lang} placeholder="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input
            type="password"
            aria-label={t.password}
            lang={lang}
            placeholder="Password (8+)"
            minLength={8}
            required
            autoComplete="new-password"
            value={f.password}
            onChange={(e) => setF({ ...f, password: e.target.value })}
          />
          <label className="check">
            <input type="checkbox" checked={f.admin} onChange={(e) => setF({ ...f, admin: e.target.checked })} /> admin
          </label>
          <button className="primary" disabled={create.isPending}>
            Add
          </button>
        </div>
        {create.error && <ErrorText>{create.error.message}</ErrorText>}
      </form>
    </div>
  );
}
