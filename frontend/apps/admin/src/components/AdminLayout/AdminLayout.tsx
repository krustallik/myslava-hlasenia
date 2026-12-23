import { useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { adminPath } from '@admin/config/adminRoutes';
import { useAdminAuth } from '@admin/context/AdminAuthContext';
import { useAdminTheme } from '@admin/hooks/useAdminTheme';
import styles from './AdminLayout.module.css';

const links = [
  { to: adminPath(), label: 'Prehľad', end: true },
  { to: adminPath('reports'), label: 'Hlásenia' },
  { to: adminPath('street-lights'), label: 'Svetelné body' },
  { to: adminPath('statistics'), label: 'Štatistika', end: true },
  { to: adminPath('logs'), label: 'Záznamy', end: true },
  { to: adminPath('accounts'), label: 'Administrátori', end: true },
  { to: adminPath('settings'), label: 'Nastavenia', end: true },
];

export function AdminLayout() {
  const { admin, logout } = useAdminAuth();
  const [theme, chooseTheme] = useAdminTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname, search } = useLocation();

  const handleLogout = async () => {
    await logout();
    window.location.assign(adminPath('login'));
  };

  // Without its last slash the start page would not be marked in the navigation.
  if (`${pathname}/` === adminPath()) return <Navigate to={`${adminPath()}${search}`} replace />;

  return (
    <div className={styles.wrapper}>
      <header className={styles.topbar}>
        <h2 className={styles.brand}>Hlásenia Myslava</h2>
        <button
          type="button"
          className={styles.menuToggle}
          aria-controls="admin-primary-navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? 'Zavrieť' : 'Menu'}
        </button>
        <nav
          id="admin-primary-navigation"
          className={`${styles.nav} ${menuOpen ? styles.navOpen : ''}`}
          aria-label="Hlavná navigácia"
        >
          {links.map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => (isActive ? styles.navLinkActive : styles.navLink)}
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.tools}>
          {admin && (
            <span className={styles.identity} title={admin.fullName || admin.username}>
              {admin.fullName || admin.username}
            </span>
          )}
          <button
            type="button"
            className={styles.themeToggle}
            aria-label={theme === 'dark' ? 'Prepnúť na svetlý režim' : 'Prepnúť na tmavý režim'}
            title={theme === 'dark' ? 'Svetlý režim' : 'Tmavý režim'}
            onClick={() => chooseTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>
          <button type="button" className={styles.logout} onClick={handleLogout}>
            Odhlásiť sa
          </button>
        </div>
      </header>
      <main className={styles.content}>
        {/* The maps follow the chosen look. */}
        <Outlet context={theme} />
      </main>
    </div>
  );
}
