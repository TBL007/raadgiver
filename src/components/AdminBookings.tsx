"use client";

import {
  Button,
  Dialog,
  Field,
  Heading,
  Label,
  Paragraph,
  Select,
  Textfield,
} from "@digdir/designsystemet-react";
import {
  Bell,
  CalendarXmark,
  CheckCircle,
  Download,
  NavArrowDown,
  NavArrowUp,
  Trash,
  WarningTriangle,
  XmarkCircle,
} from "iconoir-react";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import {
  DEFAULT_ADMIN_BOOKING_QUERY,
  adminAdvisorOptions,
  adminBookingsToCsv,
  canCancelAdminBooking,
  canDeleteAdminBooking,
  canMarkAdminStatus,
  filterAdminBookings,
  sortAdminBookings,
  type AdminBookingQueryState,
  type AdminBookingRecord,
} from "@/lib/adminBookings";
import {
  bookingStatusLabel,
  type BookingSortKey,
} from "@/lib/advisorBookings";
import type { BookingStatus } from "@/db/schema";
import { formatDate, formatTime } from "@/lib/time";

type AdminBookingsProps = {
  initialBookings: AdminBookingRecord[];
  initialHasMore: boolean;
  from: string;
  to: string;
};

type PendingAction =
  | { kind: "cancel"; booking: AdminBookingRecord }
  | { kind: "status"; booking: AdminBookingRecord; status: "completed" | "noShow" }
  | { kind: "delete"; booking: AdminBookingRecord };

const STATUS_OPTIONS: Array<{ value: BookingStatus | "all"; label: string }> = [
  { value: "all", label: "Alle statuser" },
  { value: "booked", label: "Booket" },
  { value: "completed", label: "Gjennomført" },
  { value: "noShow", label: "Ikke møtt" },
  { value: "cancelledByStudent", label: "Avbestilt av elev" },
  { value: "cancelledByAdvisor", label: "Avbestilt av rådgiver" },
];

const PERIODS: Array<{ value: AdminBookingQueryState["period"]; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "upcoming", label: "Kommende" },
  { value: "previous", label: "Tidligere" },
];

function statusIcon(status: BookingStatus) {
  const props = { width: 16, height: 16, "aria-hidden": true } as const;

  switch (status) {
    case "booked":
      return <Bell {...props} />;
    case "completed":
      return <CheckCircle {...props} />;
    case "noShow":
      return <XmarkCircle {...props} />;
    default:
      return <CalendarXmark {...props} />;
  }
}

function errorMessage(data: { error?: string; issues?: Array<{ message: string }> }) {
  if (data.issues?.length) {
    return data.issues.map((issue) => issue.message).join(" ");
  }

  switch (data.error) {
    case "notCancellable":
      return "Timen kan ikke avbestilles eller slettes slik den står nå.";
    case "notStarted":
      return "Timen har ikke startet ennå.";
    case "notBooked":
      return "Bare bookede timer kan merkes.";
    case "notFound":
      return "Fant ikke timen. Oppdater siden.";
    default:
      return "Noe gikk galt. Prøv igjen om et øyeblikk.";
  }
}

export function AdminBookings({
  initialBookings,
  initialHasMore,
  from,
  to,
}: AdminBookingsProps) {
  const [bookings, setBookings] = useState(initialBookings);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [state, setState] = useState(DEFAULT_ADMIN_BOOKING_QUERY);
  const deferredQuery = useDeferredValue(state.query);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const now = useMemo(() => new Date(), []);

  const visible = useMemo(() => {
    const filtered = filterAdminBookings(
      bookings,
      { ...state, query: deferredQuery },
      now,
    );

    return sortAdminBookings(filtered, state.sortKey, state.direction);
  }, [bookings, state, deferredQuery, now]);

  const advisors = useMemo(() => adminAdvisorOptions(bookings), [bookings]);
  const categories = useMemo(
    () =>
      [...new Set(bookings.map((item) => item.categoryName ?? ""))]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, "nb-NO")),
    [bookings],
  );

  function openDialog(action: PendingAction) {
    setPending(action);
    setCancelReason("");
    setDeleteConfirm("");
    setError(null);
    setMessage(null);
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
    setPending(null);
  }

  function toggleSort(key: BookingSortKey) {
    setState((current) =>
      current.sortKey === key
        ? {
            ...current,
            direction:
              current.direction === "ascending" ? "descending" : "ascending",
          }
        : { ...current, sortKey: key, direction: "ascending" },
    );
  }

  function ariaSort(key: BookingSortKey): "ascending" | "descending" | "none" {
    if (state.sortKey !== key) {
      return "none";
    }

    return state.direction;
  }

  async function loadMore() {
    setLoadingMore(true);

    try {
      const response = await fetch(
        `/api/admin/bookings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(
          to,
        )}&offset=${bookings.length}`,
        { cache: "no-store" },
      );

      if (!response.ok) {
        setError("Kunne ikke laste flere timer. Prøv igjen.");
        return;
      }

      const data = (await response.json()) as {
        bookings: AdminBookingRecord[];
        hasMore: boolean;
      };

      setBookings((current) => [...current, ...data.bookings]);
      setHasMore(data.hasMore);
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function runAction() {
    if (!pending) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const url =
        pending.kind === "cancel"
          ? `/api/admin/bookings/${pending.booking.id}/cancel`
          : pending.kind === "status"
            ? `/api/admin/bookings/${pending.booking.id}/status`
            : `/api/admin/bookings/${pending.booking.id}`;

      const response = await fetch(url, {
        method: pending.kind === "delete" ? "DELETE" : "POST",
        headers:
          pending.kind === "delete"
            ? undefined
            : { "Content-Type": "application/json" },
        body:
          pending.kind === "cancel"
            ? JSON.stringify({ reason: cancelReason })
            : pending.kind === "status"
              ? JSON.stringify({ status: pending.status })
              : undefined,
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
          issues?: Array<{ message: string }>;
        };
        setError(errorMessage(data));
        return;
      }

      const id = pending.booking.id;

      if (pending.kind === "delete") {
        setBookings((current) => current.filter((item) => item.id !== id));
        setMessage("Timen er slettet permanent.");
      } else {
        const nextStatus: BookingStatus =
          pending.kind === "cancel" ? "cancelledByAdvisor" : pending.status;
        setBookings((current) =>
          current.map((item) =>
            item.id === id ? { ...item, status: nextStatus } : item,
          ),
        );
        setMessage(
          pending.kind === "cancel"
            ? "Timen er avbestilt. Elev og rådgiver får e-post."
            : "Statusen er oppdatert.",
        );
      }

      closeDialog();
    } catch {
      setError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  function exportCsv() {
    const csv = adminBookingsToCsv(visible);
    const blob = new Blob([`\uFEFF${csv}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "timer.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const sortableHeader = (key: BookingSortKey, label: string) => (
    <th scope="col" aria-sort={ariaSort(key)}>
      <button type="button" className="sort-button" onClick={() => toggleSort(key)}>
        {label}
        {ariaSort(key) === "ascending" ? (
          <NavArrowUp width={14} height={14} aria-hidden="true" />
        ) : (
          <NavArrowDown width={14} height={14} aria-hidden="true" />
        )}
      </button>
    </th>
  );

  return (
    <>
      <Heading level={1} data-size="xl">
        Alle timer
      </Heading>
      <Paragraph data-size="lg">
        Alle bestillinger. Søk, filtrer og sorter i nettleseren, uten at
        adressen endres.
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
            placeholder="Navn, e-post eller grunn"
            value={state.query}
            onChange={(event) =>
              setState((current) => ({ ...current, query: event.target.value }))
            }
          />

          <Field>
            <Label>Rådgiver</Label>
            <Select
              value={state.advisor}
              onChange={(event) =>
                setState((current) => ({ ...current, advisor: event.target.value }))
              }
            >
              <Select.Option value="all">Alle rådgivere</Select.Option>
              {advisors.map((item) => (
                <Select.Option value={item.id} key={item.id}>
                  {item.name}
                </Select.Option>
              ))}
            </Select>
          </Field>

          <Field>
            <Label>Kategori</Label>
            <Select
              value={state.category}
              onChange={(event) =>
                setState((current) => ({ ...current, category: event.target.value }))
              }
            >
              <Select.Option value="all">Alle kategorier</Select.Option>
              {categories.map((name) => (
                <Select.Option value={name} key={name}>
                  {name}
                </Select.Option>
              ))}
            </Select>
          </Field>

          <Field>
            <Label>Status</Label>
            <Select
              value={state.status}
              onChange={(event) =>
                setState((current) => ({
                  ...current,
                  status: event.target.value as BookingStatus | "all",
                }))
              }
            >
              {STATUS_OPTIONS.map((option) => (
                <Select.Option value={option.value} key={option.value}>
                  {option.label}
                </Select.Option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="advisor-toolbar__row">
          <div className="period-chips" role="group" aria-label="Periode">
            {PERIODS.map((period) => (
              <button
                key={period.value}
                type="button"
                className="period-chip"
                aria-pressed={state.period === period.value}
                onClick={() =>
                  setState((current) => ({ ...current, period: period.value }))
                }
              >
                {period.label}
              </button>
            ))}
          </div>

          <div className="advisor-toolbar__summary">
            <p className="result-count" aria-live="polite">
              {visible.length === 1
                ? "1 time vises"
                : `${visible.length} timer vises`}
            </p>
            <Button
              type="button"
              variant="secondary"
              data-size="sm"
              onClick={exportCsv}
              disabled={visible.length === 0}
            >
              <Download width={16} height={16} aria-hidden="true" />
              Eksporter CSV
            </Button>
          </div>
        </div>

        <Paragraph data-size="sm">
          CSV-filen inneholder personopplysninger. Behandle den deretter.
        </Paragraph>
      </div>

      {visible.length === 0 ? (
        <div className="notice">
          <p className="notice__title">Ingen timer passer</p>
          <p>Prøv et annet søk eller fjern et filter.</p>
        </div>
      ) : (
        <div className="table-wrapper advisor-table">
          <table>
            <caption className="visually-hidden">
              Alle timer, filtrert og sortert
            </caption>
            <thead>
              <tr>
                {sortableHeader("startAt", "Tid")}
                <th scope="col">Rådgiver</th>
                {sortableHeader("categoryName", "Kategori")}
                {sortableHeader("studentName", "Navn")}
                <th scope="col">E-post</th>
                <th scope="col">Sted</th>
                <th scope="col">Status</th>
                <th scope="col">Handlinger</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const start = new Date(item.startAt);
                const expanded = expandedId === item.id;

                return (
                  <FragmentRow
                    key={item.id}
                    item={item}
                    start={start}
                    expanded={expanded}
                    now={now}
                    onToggle={() => setExpandedId(expanded ? null : item.id)}
                    onAction={openDialog}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {hasMore ? (
        <div className="advisor-load-more">
          <Button
            type="button"
            variant="secondary"
            onClick={loadMore}
            loading={loadingMore}
            disabled={loadingMore}
          >
            Last inn flere
          </Button>
        </div>
      ) : null}

      <Dialog
        ref={dialogRef}
        id="admin-booking-dialog"
        closeButton="Lukk"
        onClose={() => setPending(null)}
      >
        {pending ? (
          <div className="dialog-form">
            <Heading level={2} data-size="sm">
              {pending.kind === "cancel"
                ? "Avbestille timen?"
                : pending.kind === "status"
                  ? pending.status === "completed"
                    ? "Merke som gjennomført?"
                    : "Merke som ikke møtt?"
                  : "Slette timen permanent?"}
            </Heading>

            <Paragraph>
              {pending.booking.studentName} · {formatDate(new Date(pending.booking.startAt))}{" "}
              kl. {formatTime(new Date(pending.booking.startAt))}
            </Paragraph>

            {pending.kind === "cancel" ? (
              <Textfield
                label="Årsak (valgfritt)"
                value={cancelReason}
                maxLength={500}
                onChange={(event) => setCancelReason(event.target.value)}
              />
            ) : null}

            {pending.kind === "delete" ? (
              <>
                <Paragraph>
                  Dette kan ikke angres. Slots og e-post i køen slettes også.
                  Skriv «slett» for å bekrefte.
                </Paragraph>
                <Textfield
                  label="Bekreft"
                  value={deleteConfirm}
                  onChange={(event) => setDeleteConfirm(event.target.value)}
                />
              </>
            ) : null}

            {error ? (
              <div className="notice notice--error" role="alert">
                <p className="notice__title">{error}</p>
              </div>
            ) : null}

            <div className="dialog-actions">
              <Button type="button" variant="secondary" onClick={closeDialog} disabled={submitting}>
                Avbryt
              </Button>
              <Button
                type="button"
                data-color={pending.kind === "delete" ? "danger" : undefined}
                onClick={runAction}
                loading={submitting}
                disabled={
                  submitting ||
                  (pending.kind === "delete" && deleteConfirm.trim().toLowerCase() !== "slett")
                }
              >
                {pending.kind === "delete" ? (
                  <>
                    <Trash width={16} height={16} aria-hidden="true" />
                    Slett
                  </>
                ) : (
                  "Bekreft"
                )}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
}

type RowProps = {
  item: AdminBookingRecord;
  start: Date;
  expanded: boolean;
  now: Date;
  onToggle: () => void;
  onAction: (action: PendingAction) => void;
};

function FragmentRow({ item, start, expanded, now, onToggle, onAction }: RowProps) {
  const canDelete = canDeleteAdminBooking(item, now);
  const canMark = canMarkAdminStatus(item, now);
  const canCancel = canCancelAdminBooking(item);

  return (
    <>
      <tr>
        <td>
          <span className="booking-time">{formatDate(start)}</span>
          <span className="booking-time__range">
            kl. {formatTime(start)} · {item.durationMinutes} min
          </span>
        </td>
        <td>{item.advisorName}</td>
        <td>{item.categoryName ?? "Ikke angitt"}</td>
        <td>{item.studentName}</td>
        <td>{item.studentEmail}</td>
        <td>
          <span>{item.locationName}</span>
          <span className="booking-location__address">{item.locationAddress}</span>
        </td>
        <td>
          <span className="status-label">
            {statusIcon(item.status)}
            {bookingStatusLabel(item.status)}
          </span>
        </td>
        <td>
          <div className="row-actions">
            <Button
              type="button"
              variant="tertiary"
              data-size="sm"
              aria-expanded={expanded}
              onClick={onToggle}
            >
              {expanded ? "Skjul" : "Detaljer"}
            </Button>
          </div>
        </td>
      </tr>
      {expanded ? (
        <tr className="booking-details">
          <td colSpan={8}>
            <dl>
              <div>
                <dt>Grunn</dt>
                <dd>{item.reason ?? "Ikke oppgitt"}</dd>
              </div>
              <div>
                <dt>Lengde</dt>
                <dd>{item.durationMinutes} minutter</dd>
              </div>
              <div>
                <dt>Bestilt</dt>
                <dd>{formatDate(new Date(item.createdAt))}</dd>
              </div>
            </dl>

            <div className="row-actions">
              {canCancel ? (
                <Button
                  type="button"
                  variant="secondary"
                  data-size="sm"
                  onClick={() => onAction({ kind: "cancel", booking: item })}
                >
                  <CalendarXmark width={16} height={16} aria-hidden="true" />
                  Avbestill
                </Button>
              ) : null}
              {canMark ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    data-size="sm"
                    onClick={() =>
                      onAction({ kind: "status", booking: item, status: "completed" })
                    }
                  >
                    <CheckCircle width={16} height={16} aria-hidden="true" />
                    Gjennomført
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    data-size="sm"
                    onClick={() =>
                      onAction({ kind: "status", booking: item, status: "noShow" })
                    }
                  >
                    <XmarkCircle width={16} height={16} aria-hidden="true" />
                    Ikke møtt
                  </Button>
                </>
              ) : null}
              <Button
                type="button"
                variant="tertiary"
                data-size="sm"
                data-color="danger"
                disabled={!canDelete}
                title={
                  canDelete
                    ? undefined
                    : "Avbestill timen før den kan slettes."
                }
                onClick={() => onAction({ kind: "delete", booking: item })}
              >
                <WarningTriangle width={16} height={16} aria-hidden="true" />
                Slett permanent
              </Button>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
