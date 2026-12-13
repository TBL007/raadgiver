"use client";

import {
  Button,
  Heading,
  Paragraph,
  Switch,
  Textfield,
} from "@digdir/designsystemet-react";
import { CheckCircle, EditPencil, Plus, WarningTriangle } from "iconoir-react";
import { useState, type FormEvent } from "react";
import type { LocationRecord } from "@/lib/locationService";

type AdvisorLocationsProps = {
  initialLocations: LocationRecord[];
};

type LocationForm = {
  name: string;
  address: string;
  onlineUrl: string;
  active: boolean;
};

function emptyForm(): LocationForm {
  return { name: "", address: "", onlineUrl: "", active: true };
}

function formFrom(location: LocationRecord): LocationForm {
  return {
    name: location.name,
    address: location.address,
    onlineUrl: location.onlineUrl ?? "",
    active: location.active,
  };
}

function issueMessages(data: {
  issues?: Array<{ message: string }>;
  error?: string;
  usageCount?: number;
}): string {
  if (data.issues?.length) {
    return data.issues.map((issue) => issue.message).join(" ");
  }

  switch (data.error) {
    case "duplicate":
      return "Det finnes allerede et sted med dette navnet.";
    case "inUse":
      return `Stedet kan ikke deaktiveres fordi det brukes av ${
        data.usageCount === 1
          ? "1 aktiv regel eller unntak"
          : `${data.usageCount ?? "flere"} aktive regler eller unntak`
      }. Fjern dem først.`;
    case "notFound":
      return "Fant ikke stedet. Oppdater siden.";
    default:
      return "Noe gikk galt. Prøv igjen om et øyeblikk.";
  }
}

export function AdvisorLocations({
  initialLocations,
}: AdvisorLocationsProps) {
  const [locations, setLocations] = useState(initialLocations);
  const [form, setForm] = useState<LocationForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  function startEdit(location: LocationRecord) {
    setEditingId(location.id);
    setForm(formFrom(location));
    setErrorMessage(null);
    setStatusMessage(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm());
    setErrorMessage(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch(
        editingId ? `/api/locations/${editingId}` : "/api/locations",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            address: form.address,
            onlineUrl: form.onlineUrl.trim() || null,
            ...(editingId ? { active: form.active } : {}),
          }),
        },
      );

      const data = (await response.json().catch(() => ({}))) as {
        location?: LocationRecord;
        issues?: Array<{ message: string }>;
        error?: string;
        usageCount?: number;
      };

      if (!response.ok || !data.location) {
        setErrorMessage(issueMessages(data));
        return;
      }

      const saved = data.location;
      setLocations((current) =>
        editingId
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved].sort((a, b) =>
              a.name.localeCompare(b.name, "nb"),
            ),
      );
      setStatusMessage(
        editingId ? "Endringene er lagret." : `Stedet «${saved.name}» er lagt til.`,
      );
      setEditingId(null);
      setForm(emptyForm());
    } catch {
      setErrorMessage("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Heading level={1} data-size="xl">
        Steder
      </Heading>
      <Paragraph data-size="lg">
        Steder der veiledning kan foregå. Du knytter dem til faste tider og
        unntak.
      </Paragraph>

      <div className="notice notice--info" role="note">
        <p className="notice__title">Steder er felles for alle</p>
        <p>
          Når du endrer navn, adresse eller lenke, gjelder det alle rådgivere som
          bruker stedet. Fremtidige timer som flyttes, får nytt sted.
        </p>
      </div>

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

      <section className="availability-section" aria-labelledby="location-form-heading">
        <Heading level={2} data-size="md" id="location-form-heading">
          {editingId ? "Endre sted" : "Nytt sted"}
        </Heading>

        <form className="availability-form" onSubmit={submit} noValidate>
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
              label="Adresse"
              value={form.address}
              maxLength={255}
              required
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  address: event.target.value,
                }))
              }
            />
            <Textfield
              label="Lenke til videomøte (valgfritt)"
              value={form.onlineUrl}
              maxLength={500}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  onlineUrl: event.target.value,
                }))
              }
            />
          </div>

          {editingId ? (
            <Switch
              label="Stedet er aktivt"
              checked={form.active}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  active: event.target.checked,
                }))
              }
            />
          ) : null}

          <div className="button-row">
            <Button type="submit" loading={submitting} disabled={submitting}>
              {editingId ? (
                <>
                  <CheckCircle width={18} height={18} aria-hidden="true" />
                  Lagre endringer
                </>
              ) : (
                <>
                  <Plus width={18} height={18} aria-hidden="true" />
                  Legg til sted
                </>
              )}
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

      <section className="availability-section" aria-labelledby="location-list-heading">
        <Heading level={2} data-size="md" id="location-list-heading">
          Alle steder
        </Heading>

        {locations.length === 0 ? (
          <div className="notice">
            <p className="notice__title">Ingen steder ennå</p>
            <p>Legg inn det første stedet i skjemaet over.</p>
          </div>
        ) : (
          <ul className="availability-group">
            {locations.map((location) => (
              <li key={location.id}>
                <div className="availability-item__text">
                  <strong>{location.name}</strong>
                  <span>{location.address}</span>
                  <span>
                    {location.active ? "Aktiv" : "Inaktiv"}
                  {location.usageCount !== undefined
                    ? ` · ${location.usageCount} aktive regler eller unntak`
                    : ""}
                    {location.onlineUrl ? " · Har videolenke" : ""}
                  </span>
                </div>
                <div className="row-actions">
                  <Button
                    type="button"
                    variant="tertiary"
                    data-size="sm"
                    onClick={() => startEdit(location)}
                  >
                    <EditPencil width={16} height={16} aria-hidden="true" />
                    Rediger
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <Paragraph data-size="sm">
          <WarningTriangle width={16} height={16} aria-hidden="true" /> Et sted
          som brukes av en aktiv regel eller et unntak kan ikke deaktiveres.
        </Paragraph>
      </section>
    </>
  );
}
