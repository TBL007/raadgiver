"use client";

import {
  Button,
  Dialog,
  Heading,
  Paragraph,
  Switch,
  Textfield,
} from "@digdir/designsystemet-react";
import { EditPencil, Trash } from "iconoir-react";
import { useRef, useState, type FormEvent } from "react";
import type { AdminCategoryRecord } from "@/lib/adminCategoryService";

type CategoryAdminProps = {
  initialCategories: AdminCategoryRecord[];
};

type CategoryForm = {
  name: string;
  description: string;
  sortOrder: string;
  active: boolean;
};

function emptyForm(): CategoryForm {
  return { name: "", description: "", sortOrder: "0", active: true };
}

function errorText(data: {
  error?: string;
  issues?: Array<{ message: string }>;
}): string {
  if (data.issues?.length) {
    return data.issues.map((issue) => issue.message).join(" ");
  }

  switch (data.error) {
    case "duplicate":
      return "Det finnes allerede en kategori med dette navnet.";
    case "invalidSelection":
      return "Kategorien er i bruk og kan ikke slettes. Deaktiver den i stedet.";
    case "notFound":
      return "Fant ikke kategorien. Oppdater siden.";
    default:
      return "Noe gikk galt. Prøv igjen om et øyeblikk.";
  }
}

export function CategoryAdmin({ initialCategories }: CategoryAdminProps) {
  const [categories, setCategories] = useState(initialCategories);
  const [form, setForm] = useState<CategoryForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminCategoryRecord | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  function startEdit(item: AdminCategoryRecord) {
    setEditingId(item.id);
    setForm({
      name: item.name,
      description: item.description ?? "",
      sortOrder: String(item.sortOrder),
      active: item.active,
    });
    setError(null);
    setMessage(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
    setError(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch(
        editingId ? `/api/admin/categories/${editingId}` : "/api/admin/categories",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            description: form.description.trim() || null,
            sortOrder: Number(form.sortOrder) || 0,
            active: form.active,
          }),
        },
      );

      const data = (await response.json().catch(() => ({}))) as {
        category?: AdminCategoryRecord;
        error?: string;
        issues?: Array<{ message: string }>;
      };

      if (!response.ok || !data.category) {
        setError(errorText(data));
        return;
      }

      const saved = data.category;
      setCategories((current) =>
        editingId
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved].sort(
              (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "nb"),
            ),
      );
      setMessage(editingId ? "Endringene er lagret." : "Kategorien er opprettet.");
      setEditingId(null);
      setForm(emptyForm());
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch(`/api/admin/categories/${deleteTarget.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          issues?: Array<{ message: string }>;
        };
        setError(errorText(data));
        return;
      }

      setCategories((current) =>
        current.filter((item) => item.id !== deleteTarget.id),
      );
      setMessage("Kategorien er slettet.");
      deleteDialogRef.current?.close();
      setDeleteTarget(null);
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Heading level={1} data-size="xl">
        Kategorier
      </Heading>
      <Paragraph data-size="lg">
        Felles kategorier for alle rådgivere. Deaktiverte kategorier skjules for
        nye bestillinger, men gamle timer beholder navnet.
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

      <section className="availability-section" aria-labelledby="category-form-heading">
        <Heading level={2} data-size="md" id="category-form-heading">
          {editingId ? "Endre kategori" : "Ny kategori"}
        </Heading>

        <form className="availability-form" onSubmit={save} noValidate>
          <div className="availability-form__grid">
            <Textfield
              label="Navn"
              value={form.name}
              maxLength={120}
              required
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
            />
            <Textfield
              label="Beskrivelse (valgfritt)"
              value={form.description}
              maxLength={500}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
            <Textfield
              label="Sortering"
              type="number"
              min={0}
              value={form.sortOrder}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  sortOrder: event.target.value,
                }))
              }
            />
          </div>

          <Switch
            label="Kategorien er aktiv"
            checked={form.active}
            onChange={(event) =>
              setForm((current) => ({ ...current, active: event.target.checked }))
            }
          />

          <div className="button-row">
            <Button type="submit" loading={submitting} disabled={submitting}>
              {editingId ? "Lagre endringer" : "Opprett kategori"}
            </Button>
            {editingId ? (
              <Button
                type="button"
                variant="secondary"
                onClick={cancelEdit}
                disabled={submitting}
              >
                Avbryt
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      <section className="availability-section" aria-labelledby="category-list-heading">
        <Heading level={2} data-size="md" id="category-list-heading">
          Alle kategorier
        </Heading>

        {categories.length === 0 ? (
          <div className="notice">
            <p className="notice__title">Ingen kategorier ennå</p>
            <p>Opprett den første i skjemaet over.</p>
          </div>
        ) : (
          <ul className="availability-group">
            {categories.map((item) => (
              <li key={item.id}>
                <div className="availability-item__text">
                  <strong>{item.name}</strong>
                  {item.description ? <span>{item.description}</span> : null}
                  <span>
                    {item.active ? "Aktiv" : "Deaktivert"}
                    {` · ${item.advisorCount} rådgivere · ${item.bookingCount} timer`}
                  </span>
                </div>
                <div className="row-actions">
                  <Button
                    type="button"
                    variant="tertiary"
                    data-size="sm"
                    onClick={() => startEdit(item)}
                  >
                    <EditPencil width={16} height={16} aria-hidden="true" />
                    Rediger
                  </Button>
                  <Button
                    type="button"
                    variant="tertiary"
                    data-size="sm"
                    data-color="danger"
                    onClick={() => {
                      setDeleteTarget(item);
                      setError(null);
                      deleteDialogRef.current?.showModal();
                    }}
                  >
                    <Trash width={16} height={16} aria-hidden="true" />
                    Slett
                  </Button>
                  {item.advisorCount > 0 || item.bookingCount > 0 ? (
                    <span className="muted">Brukt: deaktiver i stedet</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        ref={deleteDialogRef}
        id="category-delete-dialog"
        closeButton="Lukk"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="dialog-form">
          <Heading level={2} data-size="sm">
            Slette {deleteTarget?.name}?
          </Heading>
          <Paragraph>
            Bare kategorier som aldri har vært brukt kan slettes. Er den brukt,
            må du deaktivere den.
          </Paragraph>
          <div className="dialog-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => deleteDialogRef.current?.close()}
              disabled={submitting}
            >
              Avbryt
            </Button>
            <Button
              type="button"
              data-color="danger"
              onClick={confirmDelete}
              loading={submitting}
              disabled={submitting}
            >
              Slett
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
