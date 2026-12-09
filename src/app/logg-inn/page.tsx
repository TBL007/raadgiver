import type { Metadata } from "next";
import { LoginForm } from "@/components/LoginForm";

export const instant = false;

export const metadata: Metadata = {
  title: "Logg inn",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <section className="page-section">
      <div className="container">
        <LoginForm />
      </div>
    </section>
  );
}
