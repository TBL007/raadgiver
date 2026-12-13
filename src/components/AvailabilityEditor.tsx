"use client";

import {
  Button,
  Checkbox,
  Dialog,
  Field,
  Heading,
  Label,
  Paragraph,
  Select,
  Switch,
  Textfield,
} from "@digdir/designsystemet-react";
import {
  CheckCircle,
  Trash,
  WarningTriangle,
  XmarkCircle,
} from "iconoir-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { AvailabilityExceptionType } from "@/db/schema";
import type {
  AdvisorAvailabilityException,
  AdvisorAvailabilityRule,
  AffectedBooking,
  AvailabilityPreviewDay,
} from "@/lib/advisorAvailabilityService";
import type { LocationRecord } from "@/lib/locationService";
import { formatDate, formatDateLabel, formatTime } from "@/lib/time";

type AvailabilityEditorProps = {
  initialRules: AdvisorAvailabilityRule[];
  initialExceptions: AdvisorAvailabilityException[];
  initialPreview: AvailabilityPreviewDay[];
  locations: LocationRecord[];
  today: string;
};

type ChangeRequest = {
  method: "POST" | "PATCH" | "DELETE";
  url: string;
  body?: Record<string, unknown>;
  mode: "body" | "query";
};

type PendingImpact = ChangeRequest & { bookings: AffectedBooking[] };

type DeleteTarget =
  | { kind: "rule"; rule: AdvisorAvailabilityRule }
  | { kind: "exception"; exception: AdvisorAvailabilityException };

type RuleForm = {
  weekday: string;
  startTime: string;
  endTime: string;
  validFrom: string;
  validTo: string;
  locationId: string;
  active: boolean;
};

type ExceptionForm = {
  date: string;
  type: AvailabilityExceptionType;
  wholeDay: boolean;
  startTime: string;
  endTime: string;
  locationId: string;
  note: string;
};

const WEEKDAYS = [
  { value: 1, label: "Mandag" },
  { value: 2, label: "Tirsdag" },
  { value: 3, label: "Onsdag" },
  { value: 4, label: "Torsdag" },
  { value: 5, label: "Fredag" },
  { value: 6, label: "Lørdag" },
  { value: 7, label: "Søndag" },
];

const EXCEPTION_TYPES: Array<{
  value: AvailabilityExceptionType;
  label: string;
}> = [
  { value: "blocked", label: "Stengt" },
  { value: "extra", label: "Ekstra tid" },
  { value: "locationOverride", label: "Annet sted hele dagen" },
];

/** `09:00` to minutes, or null when the value is not a time. */
function timeToMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);

  if (!match) {
    return null;
  }

  return Number(match[1]) * 60 + Number(match[2]);
}

function startMinutes(value: string): number | null {
  return timeToMinutes(value);
}

/** `00:00` in the end field means midnight at the end of the day. */
function endMinutes(value: string): number | null {
  const minutes = timeToMinutes(value);

  if (minutes === null) {
    return null;
  }

  return minutes === 0 ? 24 * 60 : minutes;
}

function formatMinutes(minutes: number): string {
  if (minutes === 24 * 60) {
    return "24:00";
  }

  const hour = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minute = String(minutes % 60).padStart(2, "0");

  return `${hour}:${minute}`;
}

function defaultRuleForm(locations: LocationRecord[]): RuleForm {
  return {
    weekday: "1",
    startTime: "09:00",
    endTime: "15:00",
    validFrom: "",
    validTo: "",
    locationId: locations[0] ? String(locations[0].id) : "",
    active: true,
  };
}

function defaultExceptionForm(today: string): ExceptionForm {
  return {
    date: today,
    type: "blocked",
    wholeDay: true,
    startTime: "09:00",
    endTime: "15:00",
    locationId: "",
    note: "",
  };
}

function exceptionLabel(exception: AdvisorAvailabilityException): string {
  switch (exception.type) {
    case "extra":
      return `Ekstra tid ${formatMinutes(exception.startMinute ?? 0)}–${formatMinutes(
        exception.endMinute ?? 0,
      )}`;
    case "locationOverride":
      return "Annet sted hele dagen";
    default:
      if (exception.startMinute === null || exception.endMinute === null) {
        return "Stengt hele dagen";
      }

      return `Stengt ${formatMinutes(exception.startMinute)}–${formatMinutes(
        exception.endMinute,
      )}`;
  }
}

function issueMessages(data: {
  issues?: Array<{ message: string }>;
  error?: string;
}): string {
  if (data.issues?.length) {
    return data.issues.map((issue) => issue.message).join(" ");
  }

  switch (data.error) {
    case "duplicate":
      return "En helt lik regel finnes allerede.";
    case "invalidLocation":
      return "Stedet finnes ikke eller er ikke aktivt. Velg et annet sted.";
    case "notFound":
      return "Fant ikke det du prøvde å endre. Oppdater siden.";
    default:
      return "Noe gikk galt. Prøv igjen om et øyeblikk.";
  }
}

export function AvailabilityEditor({
  initialRules,
  initialExceptions,
  initialPreview,
  locations,
  today,
}: AvailabilityEditorProps) {
  const [rules, setRules] = useState(initialRules);
  const [exceptions, setExceptions] = useState(initialExceptions);
  const [preview, setPreview] = useState(initialPreview);

  const [ruleForm, setRuleForm] = useState<RuleForm>(() =>
    defaultRuleForm(locations),
  );
  const [exceptionForm, setExceptionForm] = useState<ExceptionForm>(() =>
    defaultExceptionForm(today),
  );
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [editingExceptionId, setEditingExceptionId] = useState<number | null>(
    null,
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingImpact, setPendingImpact] = useState<PendingImpact | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const impactDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (pendingImpact) {
      impactDialogRef.current?.showModal();
    }
  }, [pendingImpact]);

  useEffect(() => {
    if (deleteTarget) {
      deleteDialogRef.current?.showModal();
    }
  }, [deleteTarget]);

  const rulesByWeekday = useMemo(() => {
    return WEEKDAYS.map((weekday) => ({
      ...weekday,
      items: rules.filter((rule) => rule.weekday === weekday.value),
    })).filter((group) => group.items.length > 0);
  }, [rules]);

  const exceptionsByDate = useMemo(() => {
    const groups = new Map<string, AdvisorAvailabilityException[]>();

    for (const exception of exceptions) {
      const list = groups.get(exception.date) ?? [];
      list.push(exception);
      groups.set(exception.date, list);
    }

    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [exceptions]);

  async function refresh() {
    const [rulesResponse, exceptionsResponse, previewResponse] =
      await Promise.all([
        fetch("/api/advisor/availability-rules", { cache: "no-store" }),
        fetch("/api/advisor/availability-exceptions", { cache: "no-store" }),
        fetch("/api/advisor/availability-preview", { cache: "no-store" }),
      ]);

    if (rulesResponse.ok) {
      const data = (await rulesResponse.json()) as {
        rules: AdvisorAvailabilityRule[];
      };
      setRules(data.rules);
    }

    if (exceptionsResponse.ok) {
      const data = (await exceptionsResponse.json()) as {
        exceptions: AdvisorAvailabilityException[];
      };
      setExceptions(data.exceptions);
    }

    if (previewResponse.ok) {
      const data = (await previewResponse.json()) as {
        days: AvailabilityPreviewDay[];
      };
      setPreview(data.days);
    }
  }

  async function sendChange(
    change: ChangeRequest,
    affectedAction?: "keep" | "cancel",
  ): Promise<boolean> {
    let url = change.url;
    let body = change.body;

    if (affectedAction) {
      if (change.mode === "query") {
        url = `${url}?affectedAction=${affectedAction}`;
      } else {
        body = { ...body, affectedAction };
      }
    }

    const response = await fetch(url, {
      method: change.method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (response.status === 409) {
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        bookings?: AffectedBooking[];
      };

      if (data.error === "affectedBookings" && data.bookings) {
        setPendingImpact({ ...change, bookings: data.bookings });
        return false;
      }

      setErrorMessage(issueMessages(data));
      return false;
    }

    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as {
        issues?: Array<{ message: string }>;
        error?: string;
      };
      setErrorMessage(issueMessages(data));
      return false;
    }

    await refresh();
    setErrorMessage(null);
    setStatusMessage("Endringen er lagret.");
    return true;
  }

  async function submitRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const start = startMinutes(ruleForm.startTime);
      const end = endMinutes(ruleForm.endTime);

      if (start === null || end === null || end <= start) {
        setErrorMessage("Sluttiden må være etter starttiden.");
        return;
      }

      const body: Record<string, unknown> = {
        weekday: Number(ruleForm.weekday),
        startMinute: start,
        endMinute: end,
        locationId: Number(ruleForm.locationId),
        validFrom: ruleForm.validFrom || null,
        validTo: ruleForm.validTo || null,
        active: ruleForm.active,
      };

      const change: ChangeRequest = {
        method: editingRuleId ? "PATCH" : "POST",
        url: editingRuleId
          ? `/api/advisor/availability-rules/${editingRuleId}`
          : "/api/advisor/availability-rules",
        body,
        mode: "body",
      };

      const ok = await sendChange(change);

      if (ok) {
        setRuleForm(defaultRuleForm(locations));
        setEditingRuleId(null);
      }
    } catch {
      setErrorMessage("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitException(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const useRange =
        exceptionForm.type === "extra" ||
        (exceptionForm.type === "blocked" && !exceptionForm.wholeDay);

      const start = useRange ? startMinutes(exceptionForm.startTime) : null;
      const end = useRange ? endMinutes(exceptionForm.endTime) : null;

      if (useRange && (start === null || end === null || end <= start)) {
        setErrorMessage("Sluttiden må være etter starttiden.");
        return;
      }

      const body: Record<string, unknown> = {
        date: exceptionForm.date,
        type: exceptionForm.type,
        startMinute: useRange ? start : null,
        endMinute: useRange ? end : null,
        locationId:
          exceptionForm.type === "blocked" || !exceptionForm.locationId
            ? null
            : Number(exceptionForm.locationId),
        note: exceptionForm.note.trim() || null,
      };

      const change: ChangeRequest = {
        method: editingExceptionId ? "PATCH" : "POST",
        url: editingExceptionId
          ? `/api/advisor/availability-exceptions/${editingExceptionId}`
          : "/api/advisor/availability-exceptions",
        body,
        mode: "body",
      };

      const ok = await sendChange(change);

      if (ok) {
        setExceptionForm(defaultExceptionForm(today));
        setEditingExceptionId(null);
      }
    } catch {
      setErrorMessage("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  function editRule(rule: AdvisorAvailabilityRule) {
    setEditingRuleId(rule.id);
    setRuleForm({
      weekday: String(rule.weekday),
      startTime: formatMinutes(rule.startMinute).replace("24:00", "00:00"),
      endTime: formatMinutes(rule.endMinute).replace("24:00", "00:00"),
      validFrom: rule.validFrom ?? "",
      validTo: rule.validTo ?? "",
      locationId: String(rule.locationId),
      active: rule.active,
    });
    setErrorMessage(null);
    setStatusMessage(null);
  }

  function editException(exception: AdvisorAvailabilityException) {
    setEditingExceptionId(exception.id);
    setExceptionForm({
      date: exception.date,
      type: exception.type,
      wholeDay:
        exception.type === "blocked" &&
        (exception.startMinute === null || exception.endMinute === null),
      startTime:
        exception.startMinute !== null
          ? formatMinutes(exception.startMinute).replace("24:00", "00:00")
          : "09:00",
      endTime:
        exception.endMinute !== null
          ? formatMinutes(exception.endMinute).replace("24:00", "00:00")
          : "15:00",
      locationId: exception.locationId ? String(exception.locationId) : "",
      note: exception.note ?? "",
    });
    setErrorMessage(null);
    setStatusMessage(null);
  }

  async function confirmDelete() {
    if (!deleteTarget) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const change: ChangeRequest =
        deleteTarget.kind === "rule"
          ? {
              method: "DELETE",
              url: `/api/advisor/availability-rules/${deleteTarget.rule.id}`,
              mode: "query",
            }
          : {
              method: "DELETE",
              url: `/api/advisor/availability-exceptions/${deleteTarget.exception.id}`,
              mode: "query",
            };

      const ok = await sendChange(change);

      if (ok) {
        setDeleteTarget(null);
        deleteDialogRef.current?.close();
      }
    } catch {
      setErrorMessage("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function resolveImpact(affectedAction: "keep" | "cancel") {
    if (!pendingImpact) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const change: ChangeRequest = {
        method: pendingImpact.method,
        url: pendingImpact.url,
        body: pendingImpact.body,
        mode: pendingImpact.mode,
      };
      const ok = await sendChange(change, affectedAction);

      if (ok) {
        setPendingImpact(null);
        setDeleteTarget(null);
        impactDialogRef.current?.close();
        deleteDialogRef.current?.close();
        setStatusMessage(
          affectedAction === "cancel"
            ? "Endringen er lagret, og de berørte timene er avbestilt. Elevene får beskjed på e-post."
            : "Endringen er lagret. Timene som lå utenfor er beholdt.",
        );
      }
    } catch {
      setErrorMessage("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Heading level={1} data-size="xl">
        Tilgjengelighet
      </Heading>
      <Paragraph data-size="lg">
        Sett opp når elevene kan bestille time hos deg. Faste tider gjentar seg
        hver uke, og unntak gjelder en enkelt dag.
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

      <section className="availability-section" aria-labelledby="rules-heading">
        <Heading level={2} data-size="md" id="rules-heading">
          Faste tider
        </Heading>
        <Paragraph>
          Tider som gjentar seg hver uke. Du kan ha flere økter samme dag.
        </Paragraph>

        <form className="availability-form" onSubmit={submitRule} noValidate>
          <div className="availability-form__grid">
            <Field>
              <Label>Ukedag</Label>
              <Select
                value={ruleForm.weekday}
                onChange={(event) =>
                  setRuleForm((form) => ({
                    ...form,
                    weekday: event.target.value,
                  }))
                }
              >
                {WEEKDAYS.map((weekday) => (
                  <Select.Option value={String(weekday.value)} key={weekday.value}>
                    {weekday.label}
                  </Select.Option>
                ))}
              </Select>
            </Field>

            <Textfield
              label="Fra"
              type="time"
              step={900}
              value={ruleForm.startTime}
              onChange={(event) =>
                setRuleForm((form) => ({
                  ...form,
                  startTime: event.target.value,
                }))
              }
            />

            <Textfield
              label="Til"
              type="time"
              step={900}
              value={ruleForm.endTime}
              onChange={(event) =>
                setRuleForm((form) => ({
                  ...form,
                  endTime: event.target.value,
                }))
              }
            />

            <Field>
              <Label>Sted</Label>
              <Select
                value={ruleForm.locationId}
                onChange={(event) =>
                  setRuleForm((form) => ({
                    ...form,
                    locationId: event.target.value,
                  }))
                }
                disabled={locations.length === 0}
              >
                {locations.map((place) => (
                  <Select.Option value={String(place.id)} key={place.id}>
                    {place.name}
                  </Select.Option>
                ))}
              </Select>
            </Field>

            <Textfield
              label="Gyldig fra (valgfritt)"
              type="date"
              value={ruleForm.validFrom}
              onChange={(event) =>
                setRuleForm((form) => ({
                  ...form,
                  validFrom: event.target.value,
                }))
              }
            />

            <Textfield
              label="Gyldig til (valgfritt)"
              type="date"
              value={ruleForm.validTo}
              onChange={(event) =>
                setRuleForm((form) => ({
                  ...form,
                  validTo: event.target.value,
                }))
              }
            />
          </div>

          <Switch
            label="Regelen er aktiv"
            checked={ruleForm.active}
            onChange={(event) =>
              setRuleForm((form) => ({
                ...form,
                active: event.target.checked,
              }))
            }
          />

          <div className="button-row">
            <Button type="submit" loading={submitting} disabled={submitting}>
              {editingRuleId ? "Lagre endringer" : "Legg til fast tid"}
            </Button>
            {editingRuleId ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditingRuleId(null);
                  setRuleForm(defaultRuleForm(locations));
                }}
              >
                Avbryt redigering
              </Button>
            ) : null}
          </div>

          {locations.length === 0 ? (
            <Paragraph data-size="sm" data-color="danger">
              Du må legge inn et sted før du kan sette opp faste tider.
            </Paragraph>
          ) : null}
        </form>

        <div className="availability-groups">
          {rulesByWeekday.length === 0 ? (
            <div className="notice">
              <p className="notice__title">Ingen faste tider ennå</p>
              <p>Legg til din første faste tid i skjemaet over.</p>
            </div>
          ) : (
            rulesByWeekday.map((group) => (
              <div className="availability-group" key={group.value}>
                <h3>{group.label}</h3>
                <ul>
                  {group.items.map((rule) => (
                    <li key={rule.id}>
                      <div className="availability-item__text">
                        <strong>
                          {formatMinutes(rule.startMinute)}–
                          {formatMinutes(rule.endMinute)}
                        </strong>
                        <span>{rule.locationName}</span>
                        <span>
                          {rule.active ? "Aktiv" : "Inaktiv"}
                          {rule.validFrom || rule.validTo
                            ? ` · ${rule.validFrom ?? "nå"} til ${
                                rule.validTo ?? "videre"
                              }`
                            : ""}
                        </span>
                      </div>
                      <div className="row-actions">
                        <Button
                          type="button"
                          variant="tertiary"
                          data-size="sm"
                          onClick={() => editRule(rule)}
                        >
                          Rediger
                        </Button>
                        <Button
                          type="button"
                          variant="tertiary"
                          data-size="sm"
                          data-color="danger"
                          onClick={() =>
                            setDeleteTarget({ kind: "rule", rule })
                          }
                        >
                          <Trash width={16} height={16} aria-hidden="true" />
                          Slett
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </section>

      <section
        className="availability-section"
        aria-labelledby="exceptions-heading"
      >
        <Heading level={2} data-size="md" id="exceptions-heading">
          Unntak
        </Heading>
        <Paragraph>
          Steng en dag, legg inn ekstra tid eller flytt alle timene en dag til et
          annet sted.
        </Paragraph>

        <form className="availability-form" onSubmit={submitException} noValidate>
          <div className="availability-form__grid">
            <Field>
              <Label>Type</Label>
              <Select
                value={exceptionForm.type}
                onChange={(event) =>
                  setExceptionForm((form) => ({
                    ...form,
                    type: event.target.value as AvailabilityExceptionType,
                  }))
                }
              >
                {EXCEPTION_TYPES.map((option) => (
                  <Select.Option value={option.value} key={option.value}>
                    {option.label}
                  </Select.Option>
                ))}
              </Select>
            </Field>

            <Textfield
              label="Dato"
              type="date"
              value={exceptionForm.date}
              onChange={(event) =>
                setExceptionForm((form) => ({
                  ...form,
                  date: event.target.value,
                }))
              }
            />

            {exceptionForm.type === "blocked" ? (
              <Checkbox
                label="Hele dagen"
                checked={exceptionForm.wholeDay}
                onChange={(event) =>
                  setExceptionForm((form) => ({
                    ...form,
                    wholeDay: event.target.checked,
                  }))
                }
              />
            ) : null}

            {exceptionForm.type !== "locationOverride" &&
            !(exceptionForm.type === "blocked" && exceptionForm.wholeDay) ? (
              <>
                <Textfield
                  label="Fra"
                  type="time"
                  step={900}
                  value={exceptionForm.startTime}
                  onChange={(event) =>
                    setExceptionForm((form) => ({
                      ...form,
                      startTime: event.target.value,
                    }))
                  }
                />
                <Textfield
                  label="Til"
                  type="time"
                  step={900}
                  value={exceptionForm.endTime}
                  onChange={(event) =>
                    setExceptionForm((form) => ({
                      ...form,
                      endTime: event.target.value,
                    }))
                  }
                />
              </>
            ) : null}

            {exceptionForm.type !== "blocked" ? (
              <Field>
                <Label>
                  {exceptionForm.type === "locationOverride"
                    ? "Nytt sted"
                    : "Sted"}
                </Label>
                <Select
                  value={exceptionForm.locationId}
                  onChange={(event) =>
                    setExceptionForm((form) => ({
                      ...form,
                      locationId: event.target.value,
                    }))
                  }
                  disabled={locations.length === 0}
                >
                  <Select.Option value="">Velg sted</Select.Option>
                  {locations.map((place) => (
                    <Select.Option value={String(place.id)} key={place.id}>
                      {place.name}
                    </Select.Option>
                  ))}
                </Select>
              </Field>
            ) : null}

            <Textfield
              label="Notat (valgfritt)"
              value={exceptionForm.note}
              maxLength={255}
              onChange={(event) =>
                setExceptionForm((form) => ({
                  ...form,
                  note: event.target.value,
                }))
              }
            />
          </div>

          <div className="button-row">
            <Button type="submit" loading={submitting} disabled={submitting}>
              {editingExceptionId ? "Lagre endringer" : "Legg til unntak"}
            </Button>
            {editingExceptionId ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setEditingExceptionId(null);
                  setExceptionForm(defaultExceptionForm(today));
                }}
              >
                Avbryt redigering
              </Button>
            ) : null}
          </div>
        </form>

        {exceptionsByDate.length === 0 ? (
          <div className="notice">
            <p className="notice__title">Ingen unntak</p>
            <p>Faste tider gjelder til du legger inn et unntak.</p>
          </div>
        ) : (
          <div className="availability-groups">
            {exceptionsByDate.map(([date, items]) => (
              <div className="availability-group" key={date}>
                <h3>{formatDateLabel(date)}</h3>
                <ul>
                  {items.map((exception) => (
                    <li key={exception.id}>
                      <div className="availability-item__text">
                        <strong>{exceptionLabel(exception)}</strong>
                        {exception.locationName ? (
                          <span>{exception.locationName}</span>
                        ) : null}
                        {exception.note ? <span>{exception.note}</span> : null}
                      </div>
                      <div className="row-actions">
                        <Button
                          type="button"
                          variant="tertiary"
                          data-size="sm"
                          onClick={() => editException(exception)}
                        >
                          Rediger
                        </Button>
                        <Button
                          type="button"
                          variant="tertiary"
                          data-size="sm"
                          data-color="danger"
                          onClick={() =>
                            setDeleteTarget({ kind: "exception", exception })
                          }
                        >
                          <Trash width={16} height={16} aria-hidden="true" />
                          Slett
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="availability-section" aria-labelledby="preview-heading">
        <Heading level={2} data-size="md" id="preview-heading">
          Neste 14 dager
        </Heading>
        <Paragraph>
          Slik ser ledige tider ut for elevene. Bookede timer er trukket fra.
        </Paragraph>

        <div className="preview-grid">
          {preview.map((day) => (
            <article className="preview-day" key={day.date}>
              <h3>{formatDateLabel(day.date)}</h3>
              <p className="preview-day__count">
                {day.bookedCount === 1
                  ? "1 time booket"
                  : `${day.bookedCount} timer booket`}
              </p>
              {day.windows.length === 0 ? (
                <p>Ingen ledige tider</p>
              ) : (
                <ul>
                  {day.windows.map((window) => (
                    <li
                      key={`${window.startMinute}-${window.endMinute}-${window.locationId ?? "none"}`}
                    >
                      {formatMinutes(window.startMinute)}–
                      {formatMinutes(window.endMinute)}
                      {window.locationName ? ` · ${window.locationName}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </section>

      <Dialog
        ref={impactDialogRef}
        id="availability-impact-dialog"
        closeButton="Lukk"
        onClose={() => setPendingImpact(null)}
      >
        {pendingImpact ? (
          <div className="dialog-form">
            <WarningTriangle
              width={28}
              height={28}
              aria-hidden="true"
              className="dialog-icon"
            />
            <Heading level={2} data-size="sm">
              {pendingImpact.bookings.length === 1
                ? "1 time ligger i dette tidsrommet"
                : `${pendingImpact.bookings.length} timer ligger i dette tidsrommet`}
            </Heading>
            <Paragraph>
              Endringen gjør at disse timene ikke lenger passer med
              tilgjengeligheten din. De blir ikke endret automatisk.
            </Paragraph>

            <ul className="affected-list">
              {pendingImpact.bookings.map((booking) => {
                const start = new Date(booking.startAt);

                return (
                  <li key={booking.id}>
                    <strong>{booking.studentName}</strong>
                    <span>
                      {formatDate(start)} kl. {formatTime(start)} ·{" "}
                      {booking.durationMinutes} min
                    </span>
                    <span>{booking.categoryName ?? "Ikke angitt"}</span>
                    <a className="text-link" href={`mailto:${booking.studentEmail}`}>
                      {booking.studentEmail}
                    </a>
                  </li>
                );
              })}
            </ul>

            <div className="dialog-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() => resolveImpact("keep")}
                loading={submitting}
                disabled={submitting}
              >
                <CheckCircle width={18} height={18} aria-hidden="true" />
                Behold timene
              </Button>
              <Button
                type="button"
                data-color="danger"
                onClick={() => resolveImpact("cancel")}
                loading={submitting}
                disabled={submitting}
              >
                <XmarkCircle width={18} height={18} aria-hidden="true" />
                Avbestill berørte timer
              </Button>
            </div>
            <Paragraph data-size="sm">
              Avbestilling sender e-post til elevene og rådgiveren, og gjør
              tiden ledig for andre.
            </Paragraph>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        ref={deleteDialogRef}
        id="availability-delete-dialog"
        closeButton="Lukk"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="dialog-form">
          <Heading level={2} data-size="sm">
            Slette?
          </Heading>
          <Paragraph>
            {deleteTarget?.kind === "rule"
              ? "Den faste tiden fjernes. Timer som allerede er booket blir ikke endret automatisk."
              : "Unntaket fjernes. Timer som allerede er booket blir ikke endret automatisk."}
          </Paragraph>

          <div className="dialog-actions">
            <Button
              type="button"
              variant="secondary"
              command="close"
              commandfor="availability-delete-dialog"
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
