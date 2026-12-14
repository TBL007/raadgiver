"use client";

import { Menu, Xmark } from "iconoir-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

export type AppNavItem = {
  label: string;
  href: string;
};

type AppSidebarProps = {
  heading: string;
  items: AppNavItem[];
  /** Optional server-rendered footer, such as a log-out form. */
  footer?: ReactNode;
};

export function AppSidebar({ heading, items, footer }: AppSidebarProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const listId = "app-sidebar-nav";

  return (
    <nav className="app-sidebar" aria-label={heading}>
      <button
        type="button"
        className="app-sidebar__toggle"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? (
          <Xmark width={20} height={20} aria-hidden="true" />
        ) : (
          <Menu width={20} height={20} aria-hidden="true" />
        )}
        <span>{open ? "Lukk meny" : "Meny"}</span>
      </button>

      <div
        id={listId}
        className="app-sidebar__body"
        data-open={open ? "true" : "false"}
      >
        <h2>{heading}</h2>
        <ul>
          {items.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/radgiver" &&
                item.href !== "/admin" &&
                pathname.startsWith(`${item.href}/`));

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
        {footer ? <div className="app-sidebar__footer">{footer}</div> : null}
      </div>
    </nav>
  );
}
