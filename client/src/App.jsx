import { useEffect, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { api, getToken, setToken } from './api';
import { AuthContext } from './ui';
import { Login, Profile } from './pages/Account';
import Dashboard from './pages/Dashboard';
import { Directory, Users, Departments } from './pages/People';
import { Attendance, Leaves, Payroll, Shifts, Performance } from './pages/Work';
import { Announcements, Notifications, Reports } from './pages/Info';

const HR = ['admin', 'hr'];
const PAGES = [
  ['/', 'Dashboard', Dashboard],
  ['/attendance', 'Attendance', Attendance],
  ['/leaves', 'Leave', Leaves],
  ['/shifts', 'Shifts', Shifts],
  ['/payroll', 'Payroll', Payroll],
  ['/performance', 'Performance', Performance],
  ['/directory', 'Directory', Directory],
  ['/announcements', 'Announcements', Announcements],
  ['/notifications', 'Notifications', Notifications],
  ['/users', 'Employees', Users, HR],
  ['/departments', 'Departments', Departments, HR],
  ['/reports', 'Reports', Reports, HR],
  ['/profile', 'My profile', Profile],
];

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const navigate = useNavigate();

  useEffect(() => {
    if (getToken()) api('/auth/me').then(setUser).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const signIn = async (token) => {
    setToken(token);
    setUser(await api('/auth/me'));
    navigate('/');
  };
  const signOut = () => {
    setToken(null);
    setUser(null);
    navigate('/login');
  };

  if (loading) return <p className="p-8">Loading…</p>;
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login signIn={signIn} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const pages = PAGES.filter(([, , , roles]) => !roles || roles.includes(user.role));
  return (
    <AuthContext.Provider value={{ user, setUser }}>
      <div className="min-h-screen md:flex">
        <aside className="bg-slate-900 p-4 text-slate-200 md:w-56 md:shrink-0">
          <p className="mb-4 text-xl font-bold text-white">StaffSync</p>
          <nav className="flex flex-wrap gap-1 md:flex-col">
            {pages.map(([path, label]) => (
              <NavLink key={path} to={path} end
                className={({ isActive }) => `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800'}`}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-4 border-t border-slate-700 pt-3 text-sm">
            <p>{user.name}</p>
            <p className="mb-2 capitalize text-slate-400">{user.role}</p>
            <button className="cursor-pointer underline" onClick={signOut}>Log out</button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-8">
          <Routes>
            {pages.map(([path, , Component]) => <Route key={path} path={path} element={<Component />} />)}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </AuthContext.Provider>
  );
}
