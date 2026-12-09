import { OFFICIAL_SCHOOL_URL, PROTOTYPE_NOTICE } from "@/lib/site";

/**
 * Shown above the header on every page. It is informational, not dismissible,
 * and links to the official school site.
 */
export function PrototypeBanner() {
  return (
    <div className="prototype-banner">
      <div className="container prototype-banner__inner">
        <p className="prototype-banner__text">{PROTOTYPE_NOTICE}</p>
        <a
          className="prototype-banner__link"
          href={OFFICIAL_SCHOOL_URL}
          target="_blank"
          rel="noreferrer"
        >
          Gå til skolens offisielle nettside
          <span className="visually-hidden"> (åpnes i ny fane)</span>
        </a>
      </div>
    </div>
  );
}
