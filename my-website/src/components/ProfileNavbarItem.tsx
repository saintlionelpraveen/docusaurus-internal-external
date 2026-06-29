import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '@site/src/contexts/AuthContext';
import styles from './ProfileNavbarItem.module.css';
import BrowserOnly from '@docusaurus/BrowserOnly';

function ProfileItem() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  if (!user) return null;

  const initials = (user.displayName || user.username)
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className={styles.profileContainer} ref={menuRef}>
      <button className={styles.profileButton} onClick={() => setOpen(!open)}>
        {user.avatarUrl ? (
          <img src={user.avatarUrl} alt={user.username} className={styles.avatar} />
        ) : (
          <div className={styles.avatarPlaceholder}>{initials}</div>
        )}
      </button>

      {open && (
        <div className={styles.dropdownMenu}>
          <div className={styles.dropdownHeader}>
            <div className={styles.dropdownName}>{user.displayName || user.username}</div>
            <div className={styles.dropdownRole}>{user.role} &middot; {user.provider}</div>
          </div>
          <div className={styles.dropdownDivider} />
          <button className={styles.dropdownItem} onClick={() => { setOpen(false); logout(); }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
              <polyline points="16 17 21 12 16 7"></polyline>
              <line x1="21" y1="12" x2="9" y2="12"></line>
            </svg>
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

export default function ProfileNavbarItem() {
  return (
    <BrowserOnly>
      {() => <ProfileItem />}
    </BrowserOnly>
  );
}
