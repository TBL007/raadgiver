import { Button, Link as DesignLink } from "@digdir/designsystemet-react";
import Link from "next/link";
import { signOutAction } from "@/lib/actions";
import { getSession } from "@/lib/session";

export async function AuthNav() {
  const session = await getSession();

  if (!session) {
    return (
      <DesignLink asChild>
        <Link href="/logg-inn">Logg inn</Link>
      </DesignLink>
    );
  }

  const dashboard = session.user.role === "admin" ? "/admin" : "/radgiver";

  return (
    <div className="site-nav__user">
      <DesignLink asChild>
        <Link href={dashboard}>{session.user.name}</Link>
      </DesignLink>
      <form action={signOutAction}>
        <Button type="submit" variant="tertiary" data-size="sm">
          Logg ut
        </Button>
      </form>
    </div>
  );
}
