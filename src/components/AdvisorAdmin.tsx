"use client";

import {
  Button,
  Dialog,
  Heading,
  Paragraph,
  Textfield,
} from "@digdir/designsystemet-react";
import {
  CheckCircle,
  EditPencil,
  NavArrowDown,
  NavArrowUp,
  Plus,
  UserXmark,
  XmarkCircle,
} from "iconoir-react";
import { useDeferredValue, useMemo, useRef, useState, type FormEvent } from "react";
import type { AdminAdvisorRecord } from "@/lib/adminAdvisorService";

type AdvisorAdminProps = {
  initialAdvisors: AdminAdvisorRecord[];
};

type StatusFilter = "active" | "inactive" | "all";

type AdvisorForm = {
  email: string;
  name: string;
  displayName: string;
  title: string;
  description: string;
  phone: string;
  publicEmail: string;
  photoUrl: string;
  sortOrder: string;
};

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; advisor: AdminAdvisorRecord }
  | { kind: "email"; advisor: AdminAdvisorRecord }
  | { kind: "disable"; advisor: AdminAdvisorRecord; count?: number }
  | null;

function emptyForm(): AdvisorForm {
  return {
    email: "",
    name: "",
    displayName: "",
    title: "Rådgiver",
    description: "",
    phone: "",
    publicEmail: "",
    photoUrl: "",
    sortOrder: "0",
  };
}

function formFrom(advisor: AdminAdvisorRecord): AdvisorForm {
  return {
    email: advisor.email,
    name: advisor.name,
    displayName: advisor.displayName ?? "",
    title: advisor.title,
    description: advisor.description ?? "",
    phone: advisor.phone ?? "",
    publicEmail: advisor.publicEmail ?? "",
    photoUrl: advisor.photoUrl ?? "",
    sortOrder: String(advisor.sortOrder),
  };
}

function errorText(data: {
  error?: string;
  issues?: Array<{ message: string }>;
}): string {
  if (data.issues?.length) {
    return data.issues.map((issue) => issue.message).join(" ");
  }

  switch (data.error) {
    case "duplicateEmail":
      return "E-postadressen tilhører allerede en konto.";
    case "selfAction":
      return "Du kan ikke deaktivere din egen konto.";
    case "lastAdmin":
      return "Minst én administrator må alltid finnes.";
    case "noNeighbour":
      return "Rådgiveren står allerede først eller sist.";
    case "notFound":
      return "Fant ikke rådgiveren. Oppdater siden.";
    default:
      return "Noe gikk galt. Prøv igjen om et øyeblikk.";
  }
}

export function AdvisorAdmin({ initialAdvisors }: AdvisorAdminProps) {
  const [advisors, setAdvisors] = useState(initialAdvisors);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [status, setStatus] = useState<StatusFilter>("active");
  const [dialog, setDialog] = useState<DialogState>(null);
  const [form, setForm] = useState<AdvisorForm>(emptyForm);
  const [emailInput, setEmailInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const visible = useMemo(() => {
    const needle = deferredQuery.trim().toLocaleLowerCase("nb-NO");

    return advisors.filter((advisor) => {
      if (status === "active" && !advisor.active) return false;
      if (status === "inactive" && advisor.active) return false;
      if (!needle) return true;

      return [advisor.name, advisor.email, advisor.displayName ?? "", advisor.title]
        .join(" ")
        .toLocaleLowerCase("nb-NO")
        .includes(needle);
    });
  }, [advisors, deferredQuery, status]);

  function openDialog(next: DialogState) {
    setDialog(next);
    setError(null);
    setMessage(null);

    if (next?.kind === "create") {
      setForm(emptyForm());
    } else if (next?.kind === "edit") {
      setForm(formFrom(next.advisor));
    } else if (next?.kind === "email") {
      setEmailInput(next.advisor.email);
    }

    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
    setDialog(null);
  }

  function replaceAdvisor(saved: AdminAdvisorRecord) {
    setAdvisors((current) =>
      current.some((item) => item.id === saved.id)
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [...current, saved],
    );
  }

  async function call(
    url: string,
    method: "POST" | "PATCH",
    body?: unknown,
  ): Promise<{ ok: boolean; data: Record<string, unknown> }> {
    const response = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    if (!response.ok) {
      if (data.error === "affectedBookings") {
        return { ok: false, data };
      }

      setError(errorText(data as { error?: string }));
      return { ok: false, data };
    }

    return { ok: true, data };
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        name: form.name,
        displayName: form.displayName.trim() || null,
        title: form.title.trim() || "Rådgiver",
        description: form.description.trim() || null,
        phone: form.phone.trim() || null,
        publicEmail: form.publicEmail.trim() || null,
        photoUrl: form.photoUrl.trim() || null,
        sortOrder: Number(form.sortOrder) || 0,
      };

      const editing = dialog?.kind === "edit" ? dialog.advisor : null;
      const result = editing
        ? await call(`/api/admin/advisors/${editing.id}`, "PATCH", payload)
        : await call("/api/admin/advisors", "POST", {
            ...payload,
            email: form.email,
          });

      if (!result.ok) return;

      let saved = result.data.advisor as AdminAdvisorRecord;

      if (editing && form.email.trim() && form.email !== editing.email) {
        const emailResult = await call(
          `/api/admin/advisors/${editing.id}/email`,
          "PATCH",
          { email: form.email },
        );

        if (!emailResult.ok) {
          replaceAdvisor(saved);
          return;
        }

        saved = emailResult.data.advisor as AdminAdvisorRecord;
      }

      replaceAdvisor(saved);
      setMessage(editing ? "Endringene er lagret." : "Rådgiveren er opprettet.");
      closeDialog();
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmEmail() {
    if (dialog?.kind !== "email") return;

    setSubmitting(true);
    setError(null);

    try {
      const result = await call(
        `/api/admin/advisors/${dialog.advisor.id}/email`,
        "PATCH",
        { email: emailInput },
      );

      if (!result.ok) return;

      replaceAdvisor(result.data.advisor as AdminAdvisorRecord);
      setMessage("Innloggingsadressen er endret.");
      closeDialog();
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function disable(affectedAction?: "keep" | "cancel") {
    if (dialog?.kind !== "disable") return;

    setSubmitting(true);
    setError(null);

    try {
      const result = await call(
        `/api/admin/advisors/${dialog.advisor.id}/disable`,
        "POST",
        affectedAction ? { affectedAction } : {},
      );

      if (!result.ok) {
        if (result.data.error === "affectedBookings") {
          setDialog({
            kind: "disable",
            advisor: dialog.advisor,
            count: Number(result.data.bookingCount ?? 0),
          });
        }
        return;
      }

      replaceAdvisor({
        ...dialog.advisor,
        active: false,
        disabledAt: new Date().toISOString(),
      });
      setMessage(
        affectedAction === "cancel"
          ? "Rådgiveren er deaktivert, og fremtidige timer er avbestilt."
          : "Rådgiveren er deaktivert. Timene er beholdt.",
      );
      closeDialog();
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function enable(advisor: AdminAdvisorRecord) {
    setError(null);

    const result = await call(
      `/api/admin/advisors/${advisor.id}/enable`,
      "POST",
    );

    if (!result.ok) return;

    replaceAdvisor({ ...advisor, active: true, disabledAt: null });
    setMessage("Rådgiveren er aktivert igjen.");
  }

  async function move(advisor: AdminAdvisorRecord, direction: "up" | "down") {
    setError(null);

    const result = await call(
      `/api/admin/advisors/${advisor.id}/move`,
      "POST",
      { direction },
    );

    if (!result.ok) return;

    const saved = result.data.advisor as AdminAdvisorRecord;
    setAdvisors((current) =>
      current
        .map((item) => (item.id === saved.id ? saved : item))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    );
  }

  return (
    <>
      <Heading level={1} data-size="xl">
        Rådgivere
      </Heading>
      <Paragraph data-size="lg">
        Opprett og rediger rådgivere. Rådgivere deaktiveres, men slettes aldri.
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

      <div className="advisor-toolbar">
        <div className="advisor-toolbar__row">
          <Textfield
            className="advisor-toolbar__search"
            label="Søk"
            placeholder="Navn, e-post eller tittel"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="period-chips" role="group" aria-label="Status">
            {(
              [
                { value: "active", label: "Aktive" },
                { value: "inactive", label: "Deaktiverte" },
                { value: "all", label: "Alle" },
              ] as Array<{ value: StatusFilter; label: string }>
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                className="period-chip"
                aria-pressed={status === option.value}
                onClick={() => setStatus(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="advisor-toolbar__summary">
          <p className="result-count" aria-live="polite">
            {visible.length === 1
              ? "1 rådgiver vises"
              : `${visible.length} rådgivere vises`}
          </p>
          <Button type="button" onClick={() => openDialog({ kind: "create" })}>
            <Plus width={18} height={18} aria-hidden="true" />
            Ny rådgiver
          </Button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="notice">
          <p className="notice__title">Ingen rådgivere passer</p>
          <p>Prøv et annet søk eller en annen status.</p>
        </div>
      ) : (
        <ul className="availability-group">
          {visible.map((advisor) => (
            <li key={advisor.id}>
              <div className="availability-item__text">
                <strong>
                  {advisor.displayName ?? advisor.name}
                  {advisor.displayName ? ` (${advisor.name})` : ""}
                </strong>
                <span>{advisor.title} · {advisor.email}</span>
                <span>
                  {advisor.active ? "Aktiv" : "Deaktivert"}
                  {` · ${advisor.upcomingBookings} kommende timer`}
                </span>
              </div>
              <div className="row-actions">
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  onClick={() => move(advisor, "up")}
                  aria-label={`Flytt ${advisor.name} opp`}
                >
                  <NavArrowUp width={16} height={16} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  onClick={() => move(advisor, "down")}
                  aria-label={`Flytt ${advisor.name} ned`}
                >
                  <NavArrowDown width={16} height={16} aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  onClick={() => openDialog({ kind: "edit", advisor })}
                >
                  <EditPencil width={16} height={16} aria-hidden="true" />
                  Rediger
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  onClick={() => openDialog({ kind: "email", advisor })}
                >
                  Endre e-post
                </Button>
                {advisor.active ? (
                  <Button
                    type="button"
                    variant="tertiary"
                    data-size="sm"
                    data-color="danger"
                    onClick={() => openDialog({ kind: "disable", advisor })}
                  >
                    <UserXmark width={16} height={16} aria-hidden="true" />
                    Deaktiver
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="tertiary"
                    data-size="sm"
                    onClick={() => enable(advisor)}
                  >
                    <CheckCircle width={16} height={16} aria-hidden="true" />
                    Aktiver
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        ref={dialogRef}
        id="advisor-admin-dialog"
        closeButton="Lukk"
        onClose={() => setDialog(null)}
      >
        {dialog?.kind === "create" || dialog?.kind === "edit" ? (
          <form className="dialog-form" onSubmit={save} noValidate>
            <Heading level={2} data-size="sm">
              {dialog.kind === "create" ? "Ny rådgiver" : `Rediger ${dialog.advisor.name}`}
            </Heading>

            <Textfield
              label="Navn"
              value={form.name}
              required
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
            />
            <Textfield
              label="Innloggingse-post"
              type="email"
              value={form.email}
              required
              onChange={(event) =>
                setForm((current) => ({ ...current, email: event.target.value }))
              }
            />
            <Textfield
              label="Visningsnavn (valgfritt)"
              value={form.displayName}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  displayName: event.target.value,
                }))
              }
            />
            <Textfield
              label="Tittel"
              value={form.title}
              onChange={(event) =>
                setForm((current) => ({ ...current, title: event.target.value }))
              }
            />
            <Textfield
              label="Beskrivelse"
              multiline
              value={form.description}
              maxLength={2000}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
            />
            <Textfield
              label="Telefon (valgfritt)"
              value={form.phone}
              onChange={(event) =>
                setForm((current) => ({ ...current, phone: event.target.value }))
              }
            />
            <Textfield
              label="Offentlig e-post (valgfritt)"
              type="email"
              value={form.publicEmail}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  publicEmail: event.target.value,
                }))
              }
            />
            <Textfield
              label="Bilde-URL (valgfritt)"
              value={form.photoUrl}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  photoUrl: event.target.value,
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

            {error ? (
              <div className="notice notice--error" role="alert">
                <p className="notice__title">{error}</p>
              </div>
            ) : null}

            <div className="dialog-actions">
              <Button type="button" variant="secondary" onClick={closeDialog} disabled={submitting}>
                Avbryt
              </Button>
              <Button type="submit" loading={submitting} disabled={submitting}>
                Lagre
              </Button>
            </div>
          </form>
        ) : null}

        {dialog?.kind === "email" ? (
          <div className="dialog-form">
            <Heading level={2} data-size="sm">
              Endre innloggingsadresse
            </Heading>
            <Paragraph>
              {dialog.advisor.name} logger inn med denne adressen. Engangskoden
              sendes til den nye adressen fra neste pålogging.
            </Paragraph>
            <Textfield
              label="Ny e-post"
              type="email"
              value={emailInput}
              onChange={(event) => setEmailInput(event.target.value)}
            />
            {error ? (
              <div className="notice notice--error" role="alert">
                <p className="notice__title">{error}</p>
              </div>
            ) : null}
            <div className="dialog-actions">
              <Button type="button" variant="secondary" onClick={closeDialog} disabled={submitting}>
                Avbryt
              </Button>
              <Button type="button" onClick={confirmEmail} loading={submitting} disabled={submitting}>
                Bekreft endring
              </Button>
            </div>
          </div>
        ) : null}

        {dialog?.kind === "disable" ? (
          <div className="dialog-form">
            <Heading level={2} data-size="sm">
              Deaktivere {dialog.advisor.name}?
            </Heading>

            {dialog.count === undefined ? (
              <Paragraph>
                Rådgiveren skjules fra offentlige lister og kan ikke få nye
                timer eller logge inn. Alle data beholdes.
              </Paragraph>
            ) : (
              <>
                <Paragraph>
                  {dialog.count === 1
                    ? "1 fremtidig time er booket."
                    : `${dialog.count} fremtidige timer er booket.`}{" "}
                  Du kan beholde dem eller avbestille dem med e-post til
                  elevene.
                </Paragraph>
              </>
            )}

            {error ? (
              <div className="notice notice--error" role="alert">
                <p className="notice__title">{error}</p>
              </div>
            ) : null}

            <div className="dialog-actions">
              <Button type="button" variant="secondary" onClick={closeDialog} disabled={submitting}>
                Avbryt
              </Button>
              {dialog.count === undefined ? (
                <Button
                  type="button"
                  data-color="danger"
                  onClick={() => disable()}
                  loading={submitting}
                  disabled={submitting}
                >
                  <XmarkCircle width={16} height={16} aria-hidden="true" />
                  Deaktiver
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => disable("keep")}
                    loading={submitting}
                    disabled={submitting}
                  >
                    Behold timene
                  </Button>
                  <Button
                    type="button"
                    data-color="danger"
                    onClick={() => disable("cancel")}
                    loading={submitting}
                    disabled={submitting}
                  >
                    Avbestill alle fremtidige
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
