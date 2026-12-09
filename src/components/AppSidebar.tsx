"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type AppNavItem = {
  label: string;
  href: string;
};

type AppSidebarProps = {
  heading: string;
  items: AppNavItem[];
};

export function AppSidebar({ heading, items }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <nav className="app-sidebar" aria-label={heading}>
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
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
