import React, { useEffect, useId, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ROLE_LABEL } from "../../features/auth/auth";
import { findActiveMenuItem, getMenuForRole } from "../../features/auth/roleMenu";

/**
 * Menu navigasi sesuai peran. Di layar lebar tampil sebagai deretan tautan; di layar sempit
 * dilipat menjadi tombol "Menu" yang membuka daftar (aria-expanded, tutup dengan Escape/klik luar).
 */
export default function RoleNavMenu({ role }) {
  const location = useLocation();
  const items = getMenuForRole(role);
  const active = findActiveMenuItem(role, location.pathname);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const wrapRef = useRef(null);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onClick = (e) => wrapRef.current && !wrapRef.current.contains(e.target) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <nav ref={wrapRef} className="topbar-nav role-nav" aria-label={`Menu ${ROLE_LABEL[role] || "pengguna"}`}>
      <button
        type="button"
        className="role-nav-toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">☰</span> {active ? active.label : "Menu"}
      </button>
      <ul id={listId} className={`role-nav-list ${open ? "role-nav-list--open" : ""}`}>
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              title={item.description}
              className={() =>
                `topbar-nav-link ${active?.to === item.to ? "topbar-nav-link--active" : ""}`
              }
              aria-current={active?.to === item.to ? "page" : undefined}
            >
              {item.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
