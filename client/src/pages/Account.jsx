import { useState } from 'react';
import { api } from '../api';
import { Form, Page, useAuth } from '../ui';

export function Login({ signIn }) {
  const [register, setRegister] = useState(false);
  const fields = [
    ...(register ? [{ name: 'name', label: 'Full name', required: true }] : []),
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'password', label: 'Password', type: 'password', required: true, minLength: register ? 8 : undefined },
  ];
  return (
    <div className="mx-auto max-w-sm px-4 py-16 [&_form>div.grid]:grid-cols-1">
      <h1 className="text-3xl font-bold">StaffSync</h1>
      <p className="mb-6 text-slate-500">Human Resource Management System</p>
      <Form key={String(register)} fields={fields} submit={register ? 'Create account' : 'Log in'}
        onSubmit={async (body) => {
          const { token } = await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body });
          await signIn(token);
        }} />
      <button className="mt-4 cursor-pointer text-sm text-indigo-700 underline" onClick={() => setRegister(!register)}>
        {register ? 'I already have an account' : 'New employee? Register'}
      </button>
    </div>
  );
}

export function Profile() {
  const { user, setUser } = useAuth();
  const [saved, setSaved] = useState('');
  const save = async (body) => {
    await api('/auth/me', { method: 'PUT', body });
    setUser(await api('/auth/me'));
    setSaved('Saved.');
  };
  return (
    <Page title="My profile">
      <div className="card grid gap-2 text-sm sm:grid-cols-2">
        <p><b>Email:</b> {user.email}</p>
        <p><b>Designation:</b> {user.designation || '—'}</p>
        <p><b>Department:</b> {user.department?.name || '—'}</p>
        <p><b>Manager:</b> {user.manager?.name || '—'}</p>
      </div>
      {saved && <p className="text-sm text-green-700">{saved}</p>}
      <Form title="Edit details" onSubmit={save}
        initial={{ name: user.name, phone: user.phone ?? '', address: user.address ?? '' }}
        fields={[
          { name: 'name', label: 'Name', required: true },
          { name: 'phone', label: 'Phone' },
          { name: 'address', label: 'Address' },
        ]} />
      <Form title="Change password" submit="Change password" onSubmit={save}
        fields={[
          { name: 'currentPassword', label: 'Current password', type: 'password', required: true },
          { name: 'password', label: 'New password', type: 'password', required: true, minLength: 8 },
        ]} />
    </Page>
  );
}
