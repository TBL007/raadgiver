"use client";
import {
  Alert,
  Button,
  Heading,
  Paragraph,
  Textfield,
} from "@digdir/designsystemet-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/authClient";

type Step = "email" | "code";

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function requestCode(event?: FormEvent) {
    event?.preventDefault();
    setError(null);
    setPending(true);

    const { error: requestError } = await authClient.emailOtp.sendVerificationOtp({
      email: email.trim(),
      type: "sign-in",
    });

    setPending(false);

    if (requestError) {
      setError(
        "Vi kunne ikke sende påloggingskoden. Sjekk e-postadressen og prøv igjen.",
      );
      return;
    }

    setOtp("");
    setStep("code");
  }

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const { error: signInError } = await authClient.signIn.emailOtp({
      email: email.trim(),
      otp: otp.trim(),
    });

    if (signInError) {
      setPending(false);
      setError("Koden er ugyldig eller har utløpt. Be om en ny kode.");
      return;
    }

    const { data: session } = await authClient.getSession();
    const target = session?.user.role === "admin" ? "/admin" : "/radgiver";

    router.replace(target);
    router.refresh();
  }

  if (step === "code") {
    return (
      <div className="login-card">
        <Heading level={1} data-size="lg">
          Steg 2: Engangskode
        </Heading>
        <Paragraph>
          Vi har sendt en sekssifret kode til <strong>{email}</strong>. Koden er
          gyldig i 10 minutter.
        </Paragraph>

        <form className="login-form" onSubmit={signIn}>
          <Textfield
            label="Påloggingskode"
            description="Skriv inn de seks sifrene fra e-posten."
            value={otp}
            onChange={(event) => setOtp(event.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            autoFocus
            required
          />

          {error ? (
            <Alert data-color="danger" role="alert">
              {error}
            </Alert>
          ) : null}

          <div className="login-actions">
            <Button type="submit" loading={pending} disabled={pending}>
              Logg inn
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void requestCode()}
              disabled={pending}
            >
              Send ny kode
            </Button>
            <Button
              type="button"
              variant="tertiary"
              onClick={() => {
                setStep("email");
                setOtp("");
                setError(null);
              }}
              disabled={pending}
            >
              Bruk en annen e-post
            </Button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="login-card">
      <Heading level={1} data-size="lg">
        Steg 1: E-post
      </Heading>
      <Paragraph>
        Skriv inn e-postadressen din. Vi sender deg en engangskode på e-post, så
        slipper du å huske et passord.
      </Paragraph>

      <form className="login-form" onSubmit={requestCode}>
        <Textfield
          label="E-post"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        {error ? (
          <Alert data-color="danger" role="alert">
            {error}
          </Alert>
        ) : null}

        <div className="login-actions">
          <Button type="submit" loading={pending} disabled={pending}>
            Send påloggingskode
          </Button>
        </div>
      </form>

      <Paragraph data-size="sm">
        Tilgangen er begrenset til rådgivere og administratorer. Har du ikke en
        konto, må du kontakte en administrator.
      </Paragraph>
    </div>
  );
}
