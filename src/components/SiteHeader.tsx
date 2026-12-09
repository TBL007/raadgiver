"use client";

import { Menu, Xmark } from "iconoir-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { mainNav, utilityLinks } from "@/lib/site";

type SiteHeaderProps = {
  /** Server-rendered login/logout control, streamed behind Suspense. */
  authSlot: ReactNode;
};

function isActivePath(pathname: string, href: string) {
  const path = href.split("#")[0];

  if (!path || path === "/") {
    return pathname === "/";
  }

  return pathname === path || pathname.startsWith(`${path}/`);
}

export function SiteHeader({ authSlot }: SiteHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="site-header">
      <div className="skip-links">
        <a className="skip-link" href="#main-content">
          Hopp til innhold
        </a>
        <a className="skip-link" href="#site-nav">
          Hopp til meny
        </a>
      </div>

      <div className="site-header__utility">
        <div className="container site-header__utility-inner">
          <ul className="utility-list">
            {utilityLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href}>{link.label}</Link>
              </li>
            ))}
            <li className="utility-list__auth">{authSlot}</li>
          </ul>
        </div>
      </div>

      <div className="container site-header__main">
        <Link href="/" className="site-brand">
          <BrandLogo />
        </Link>

        <button
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <Xmark width={20} height={20} aria-hidden="true" />
          ) : (
            <Menu width={20} height={20} aria-hidden="true" />
          )}
          <span>{open ? "Lukk" : "Meny"}</span>
        </button>

        <nav
          id="site-nav"
          className="site-nav"
          aria-label="Hovedmeny"
          data-open={open ? "true" : "false"}
        >
          <ul className="site-nav__list">
            {mainNav.map((item) => {
              const active = !item.cta && isActivePath(pathname, item.href);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={item.cta ? "site-nav__cta" : "site-nav__link"}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
