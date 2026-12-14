import {
  ArrowUp,
  Facebook,
  Globe,
  Instagram,
  Mail,
  MapPin,
  Phone,
} from "iconoir-react";
import Link from "next/link";
import { BrandLogo } from "@/components/BrandLogo";
import {
  contact,
  footerLinks,
  innlandetSchools,
  socialLinks,
} from "@/lib/site";

const socialIcons = {
  facebook: Facebook,
  instagram: Instagram,
  county: Globe,
};

function SchoolList({ className }: { className: string }) {
  return (
    <ul className={className}>
      {innlandetSchools.map((school) => (
        <li key={school.url}>
          <a href={school.url} target="_blank" rel="noopener noreferrer">
            {school.name}
            <span className="visually-hidden"> (åpnes i ny fane)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container site-footer__top">
        <div className="site-footer__brand">
          <BrandLogo variant="footer" />
        </div>

        <div>
          <h2>Kontakt oss</h2>
          <ul className="footer-contact">
            <li>
              <Phone width={16} height={16} aria-hidden="true" />
              <span>
                Telefon{" "}
                <a href={contact.phoneHref}>{contact.phone}</a>
              </span>
            </li>
            <li>
              <Mail width={16} height={16} aria-hidden="true" />
              <a href={`mailto:${contact.email}`}>Send e-post</a>
            </li>
            <li>
              <MapPin width={16} height={16} aria-hidden="true" />
              <span>
                Besøksadresse {contact.address}
              </span>
            </li>
            <li>
              <MapPin width={16} height={16} aria-hidden="true" />
              <span>
                Postadresse {contact.postalAddress}{" "}
                <a
                  href={contact.postalAddressHref}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Se nærmere informasjon
                  <span className="visually-hidden"> (åpnes i ny fane)</span>
                </a>
              </span>
            </li>
          </ul>
        </div>

        <div className="site-footer__schools">
          <h2>Videregående skoler i Innlandet</h2>
          <details className="footer-schools footer-schools--mobile">
            <summary>Videregående skoler i Innlandet</summary>
            <SchoolList className="footer-schools__list" />
          </details>
          <SchoolList className="footer-schools__list footer-schools__list--desktop" />
        </div>

        <div>
          <h2>Følg oss</h2>
          <ul className="social-list">
            {socialLinks.map((social) => {
              const Icon = socialIcons[social.icon];

              return (
                <li key={social.href}>
                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${social.label} (åpnes i ny fane)`}
                  >
                    <Icon width={20} height={20} aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="container site-footer__bottom">
        <ul className="footer-links">
          {footerLinks.map((link) => {
            const external = link.href.startsWith("http");

            return (
              <li key={link.href}>
                {external ? (
                  <a href={link.href} target="_blank" rel="noopener noreferrer">
                    {link.label}
                    <span className="visually-hidden"> (åpnes i ny fane)</span>
                  </a>
                ) : (
                  <Link href={link.href}>{link.label}</Link>
                )}
              </li>
            );
          })}
        </ul>
        <a className="footer-top-link" href="#main-content">
          Til toppen
          <ArrowUp width={16} height={16} aria-hidden="true" />
        </a>
      </div>
    </footer>
  );
}
