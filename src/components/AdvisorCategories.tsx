"use client";

import {
  Button,
  Checkbox,
  Heading,
  Paragraph,
  Textfield,
} from "@digdir/designsystemet-react";
import { CheckCircle, Plus } from "iconoir-react";
import { useState, type FormEvent } from "react";
import type { AdvisorCategoryOption } from "@/lib/advisorCategoryService";

type AdvisorCategoriesProps = {
  initialCategories: AdvisorCategoryOption[];
};

function issueMessage(data: { issues?: Array<{ message: string }> }): string {
  if (data.issues?.length) {
    return data.issues.map((issue) => issue.message).join(" ");
  }

  return "Noe gikk galt. Prøv igjen om et øyeblikk.";
}

export function AdvisorCategories({ initialCategories }: AdvisorCategoriesProps) {
  const [categories, setCategories] = useState(initialCategories);
  const [selected, setSelected] = useState<number[]>(() =>
    initialCategories.filter((item) => item.selected).map((item) => item.id),
  );
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  function toggle(id: number, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, id] : current.filter((item) => item !== id),
    );
    setErrorMessage(null);
    setStatusMessage(null);
  }

  async function saveSelection() {
    if (selected.length === 0) {
      setErrorMessage("Du må velge minst én kategori.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch("/api/advisor/categories", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryIds: selected }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          issues?: Array<{ message: string }>;
          error?: string;
        };
        setErrorMessage(
          data.error === "invalidSelection"
            ? "Velg minst én kategori som fortsatt er aktiv."
            : issueMessage(data),
        );
        return;
      }

      const data = (await response.json()) as {
        categories: AdvisorCategoryOption[];
      };
      setCategories(data.categories);
      setSelected(
        data.categories.filter((item) => item.selected).map((item) => item.id),
      );
      setStatusMessage("Kategoriene er lagret.");
    } catch {
      setErrorMessage("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description.trim() || null,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        category?: AdvisorCategoryOption;
        issues?: Array<{ message: string }>;
        error?: string;
      };

      if (!response.ok || !data.category) {
        if (data.error === "duplicate") {
          setErrorMessage("Det finnes allerede en kategori med dette navnet.");
        } else {
          setErrorMessage(issueMessage(data));
        }
        return;
      }

      const created = data.category;
      setCategories((current) =>
        [...current, created].sort((a, b) => a.name.localeCompare(b.name, "nb")),
      );
      setSelected((current) => [...current, created.id]);
      setName("");
      setDescription("");
      setStatusMessage(`Kategorien «${created.name}» er opprettet.`);
    } catch {
      setErrorMessage("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <>
      <Heading level={1} data-size="xl">
        Kategorier
      </Heading>
      <Paragraph data-size="lg">
        Velg hvilke temaer du tar imot timer for. Elevene ser bare kategoriene
        du har valgt.
      </Paragraph>

      {errorMessage ? (
        <div className="notice notice--error" role="alert">
          <p className="notice__title">{errorMessage}</p>
        </div>
      ) : null}

      {statusMessage ? (
        <div className="notice notice--success" role="status">
          <p className="notice__title">{statusMessage}</p>
        </div>
      ) : null}

      <section className="availability-section" aria-labelledby="select-heading">
        <Heading level={2} data-size="md" id="select-heading">
          Dine kategorier
        </Heading>
        <Paragraph>
          Du må ha minst én kategori. Endringer gjelder med en gang for nye
          bestillinger.
        </Paragraph>

        <fieldset className="category-list">
          <legend className="visually-hidden">Velg kategorier</legend>
          {categories.length === 0 ? (
            <Paragraph>Det finnes ingen kategorier ennå.</Paragraph>
          ) : (
            categories.map((item) => (
              <div className="category-option" key={item.id}>
                <Checkbox
                  label={item.name}
                  description={item.description ?? undefined}
                  checked={selected.includes(item.id)}
                  onChange={(event) => toggle(item.id, event.target.checked)}
                />
              </div>
            ))
          )}
        </fieldset>

        <div className="button-row">
          <Button
            type="button"
            onClick={saveSelection}
            loading={submitting}
            disabled={submitting || categories.length === 0}
          >
            <CheckCircle width={18} height={18} aria-hidden="true" />
            Lagre kategorier
          </Button>
        </div>
      </section>

      <section className="availability-section" aria-labelledby="create-heading">
        <Heading level={2} data-size="md" id="create-heading">
          Legg til en ny kategori
        </Heading>
        <Paragraph>
          Kategorier er felles for alle rådgivere. Du kan legge til nye, men det
          er administratoren som kan endre navn eller fjerne dem.
        </Paragraph>

        <form className="availability-form" onSubmit={createCategory} noValidate>
          <div className="availability-form__grid">
            <Textfield
              label="Navn"
              value={name}
              maxLength={120}
              required
              onChange={(event) => setName(event.target.value)}
            />
            <Textfield
              label="Beskrivelse (valgfritt)"
              value={description}
              maxLength={500}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>

          <div className="button-row">
            <Button
              type="submit"
              variant="secondary"
              loading={creating}
              disabled={creating || name.trim().length < 2}
            >
              <Plus width={18} height={18} aria-hidden="true" />
              Opprett kategori
            </Button>
          </div>
        </form>
      </section>
    </>
  );
}
