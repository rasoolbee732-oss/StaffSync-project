import { useState } from 'react';
import { api } from '../api';
import { Alert, Form, Page, Table, useAction, useAuth, useData } from '../ui';

const asOptions = (list = []) => list.map((x) => [x._id, x.name]);

export function Directory() {
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const { data: departments } = useData('/departments');
  const { data, error } = useData(`/users/directory?search=${encodeURIComponent(search)}&department=${department}`);
  return (
    <Page title="Employee directory">
      <Alert>{error}</Alert>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input aria-label="Search" placeholder="Search name, email or designation" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Department" value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option value="">All departments</option>
          {departments?.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
        </select>
      </div>
      <Table rows={data} columns={[
        ['Name', (u) => u.name],
        ['Designation', (u) => u.designation || '—'],
        ['Department', (u) => u.department?.name || '—'],
        ['Email', (u) => u.email],
        ['Phone', (u) => u.phone || '—'],
      ]} />
    </Page>
  );
}

export function Users() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const { data, error, reload } = useData('/users');
  const { data: departments } = useData('/departments');
  const [editing, setEditing] = useState(null);
  const managers = data?.filter((u) => u.role !== 'employee' && u.active && u._id !== editing?._id);

  const fields = [
    { name: 'name', label: 'Name', required: true },
    { name: 'email', label: 'Email', type: 'email', required: true },
    { name: 'designation', label: 'Designation' },
    { name: 'phone', label: 'Phone' },
    { name: 'department', label: 'Department', type: 'select', options: asOptions(departments ?? []) },
    { name: 'manager', label: 'Manager', type: 'select', options: asOptions(managers) },
    { name: 'joinDate', label: 'Join date', type: 'date' },
    ...(isAdmin ? [
      { name: 'role', label: 'Role', type: 'select', required: true, options: ['employee', 'manager', 'hr', 'admin'].map((r) => [r, r]) },
    ] : []),
    ...(isAdmin && editing?._id ? [
      { name: 'active', label: 'Account', type: 'select', required: true, options: [['true', 'Active'], ['false', 'Deactivated']] },
    ] : []),
    ...(!editing?._id || isAdmin ? [
      { name: 'password', label: editing?._id ? 'Reset password (optional)' : 'Initial password', type: 'password', minLength: 8, required: !editing?._id },
    ] : []),
  ];

  const initial = editing?._id
    ? {
        name: editing.name, email: editing.email, designation: editing.designation ?? '', phone: editing.phone ?? '',
        department: editing.department?._id ?? '', manager: editing.manager?._id ?? '',
        joinDate: editing.joinDate?.slice(0, 10) ?? '', role: editing.role, active: String(editing.active),
      }
    : { role: 'employee' };

  async function save(values) {
    const body = { ...values };
    if (body.active !== undefined) body.active = body.active === 'true';
    if (!body.password) delete body.password;
    if (!body.joinDate) delete body.joinDate;
    await api(editing._id ? `/users/${editing._id}` : '/users', { method: editing._id ? 'PUT' : 'POST', body });
    setEditing(null);
    reload();
  }

  return (
    <Page title="Employee management">
      <Alert>{error}</Alert>
      {editing ? (
        <Form key={editing._id ?? 'new'} title={editing._id ? `Edit ${editing.name}` : 'Add employee'}
          fields={fields} initial={initial} onSubmit={save} onCancel={() => setEditing(null)} />
      ) : <button className="btn" onClick={() => setEditing({})}>Add employee</button>}
      <Table rows={data} columns={[
        ['Name', (u) => u.name],
        ['Email', (u) => u.email],
        ['Role', (u) => <span className="capitalize">{u.role}</span>],
        ['Department', (u) => u.department?.name || '—'],
        ['Manager', (u) => u.manager?.name || '—'],
        ['Status', (u) => (u.active ? 'Active' : 'Deactivated')],
        ['', (u) => (isAdmin || !['admin', 'hr'].includes(u.role) || u._id === user._id) &&
          <button className="btn-light" onClick={() => setEditing(u)}>Edit</button>],
      ]} />
    </Page>
  );
}

export function Departments() {
  const { data, error, reload } = useData('/departments');
  const action = useAction(reload);
  const [editing, setEditing] = useState(null);
  return (
    <Page title="Departments">
      <Alert>{error || action.error}</Alert>
      <Form key={editing?._id ?? 'new'} title={editing ? 'Edit department' : 'Add department'}
        initial={editing ? { name: editing.name, description: editing.description ?? '' } : {}}
        onCancel={editing && (() => setEditing(null))}
        fields={[{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description' }]}
        onSubmit={async (body) => {
          await api(editing ? `/departments/${editing._id}` : '/departments', { method: editing ? 'PUT' : 'POST', body });
          setEditing(null);
          reload();
        }} />
      <Table rows={data} columns={[
        ['Name', (d) => d.name],
        ['Description', (d) => d.description || '—'],
        ['', (d) => (
          <div className="flex gap-2">
            <button className="btn-light" onClick={() => setEditing(d)}>Edit</button>
            <button className="btn-light" onClick={() => confirm(`Delete ${d.name}?`) && action.run(`/departments/${d._id}`, { method: 'DELETE' })}>Delete</button>
          </div>
        )],
      ]} />
    </Page>
  );
}
