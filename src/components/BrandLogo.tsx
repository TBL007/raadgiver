import Image from "next/image";
import { SCHOOL_NAME } from "@/lib/site";

type BrandLogoProps = {
  variant?: "header" | "footer";
};

/**
 * The only component that references the school logo files. The header uses
 * the green SVG lockup on the light surface; the footer uses the PNG lockup
 * whose wordmark is white and therefore needs the dark green surface.
 *
 * The logo is never recoloured, stretched or cropped, and the surrounding
 * layout keeps clear space of at least the height of the letter "I".
 */
export function BrandLogo({ variant = "header" }: BrandLogoProps) {
  if (variant === "footer") {
    return (
      <Image
        src="/brand/hamar-katedralskole.png"
        alt={SCHOOL_NAME}
        width={177}
        height={63}
        className="site-footer__logo"
      />
    );
  }

  return (
    <Image
      src="/brand/hamar-katedralskole.svg"
      alt={SCHOOL_NAME}
      width={176}
      height={62}
      className="site-brand__logo"
      priority
    />
  );
}
