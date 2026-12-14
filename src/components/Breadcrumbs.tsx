import { NavArrowRight } from "iconoir-react";
import Link from "next/link";

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

type BreadcrumbsProps = {
  items: BreadcrumbItem[];
};

/**
 * Breadcrumbs for subpages. The last item is the current page and carries
 * `aria-current="page"`.
 */
export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav className="breadcrumbs" aria-label="Brødsmulesti">
      <div className="container">
        <ol className="breadcrumbs__list">
          <li className="breadcrumbs__item">
            <Link href="/">Forside</Link>
            <NavArrowRight
              className="breadcrumbs__separator"
              width={14}
              height={14}
              aria-hidden="true"
            />
          </li>
          {items.map((item, index) => {
            const isLast = index === items.length - 1;

            return (
              <li className="breadcrumbs__item" key={`${item.label}-${index}`}>
                {isLast || !item.href ? (
                  <span aria-current={isLast ? "page" : undefined}>
                    {item.label}
                  </span>
                ) : (
                  <>
                    <Link href={item.href}>{item.label}</Link>
                    <NavArrowRight
                      className="breadcrumbs__separator"
                      width={14}
                      height={14}
                      aria-hidden="true"
                    />
                  </>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
