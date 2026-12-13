"use client";

import { Button, Heading, Paragraph, Textfield } from "@digdir/designsystemet-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  SITE_CONTENT_DEFINITIONS,
  type SiteContentValues,
} from "@/lib/siteContent";

type ContentAdminProps = {
  initialValues: SiteContentValues;
};

export function ContentAdmin({ initialValues }: ContentAdminProps) {
  const [values, setValues] = useState(initialValues);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/admin/site-content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = (await response.json().catch(() => ({}))) as {
        values?: SiteContentValues;
        error?: string;
        issues?: Array<{ message: string }>;
      };

      if (!response.ok || !data.values) {
        setError(
          data.issues?.length
            ? data.issues.map((issue) => issue.message).join(" ")
            : "Noe gikk galt. Prøv igjen om et øyeblikk.",
        );
        return;
      }

      setValues(data.values);
      setMessage("Tekstene er lagret og vises på forsiden.");
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Heading level={1} data-size="xl">
        Innhold
      </Heading>
      <Paragraph data-size="lg">
        Tekster på forsiden. Tomt felt gir den innebygde standardteksten. Bare
        ren tekst, ingen HTML.
      </Paragraph>

      {message ? (
        <div className="notice notice--success" role="status">
          <p className="notice__title">{message}</p>
        </div>
      ) : null}

      {error ? (
        <div className="notice notice--error" role="alert">
          <p className="notice__title">{error}</p>
        </div>
      ) : null}

      <form className="availability-form" onSubmit={save} noValidate>
        {SITE_CONTENT_DEFINITIONS.map((definition) => (
          <Textfield
            key={definition.key}
            label={definition.label}
            description={definition.description}
            multiline={definition.key !== "contactNote"}
            maxLength={definition.maxLength}
            value={values[definition.key]}
            onChange={(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
              setValues((current) => ({
                ...current,
                [definition.key]: event.target.value,
              }))
            }
          />
        ))}

        <div className="button-row">
          <Button type="submit" loading={submitting} disabled={submitting}>
            Lagre tekster
          </Button>
        </div>
      </form>
    </>
  );
}
