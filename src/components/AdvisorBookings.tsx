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
  Clock,
  Copy,
  Download,
  NavArrowDown,
  NavArrowUp,
  Refresh,
  XmarkCircle,
} from "iconoir-react";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  DEFAULT_BOOKING_QUERY,
  bookingStatusLabel,
  canCancelBooking,
  canMarkStatus,
  canSendReminder,
  categoryOptions,
  filterAdvisorBookings,
  sortAdvisorBookings,
  type AdvisorBookingRecord,
  type BookingPeriod,
  type BookingSortKey,
  type SortDirection,
} from "@/lib/advisorBookings";
import type { BookingStatus } from "@/db/schema";
import { formatDate, formatTime } from "@/lib/time";

type AdvisorBookingsProps = {
  initialBookings: AdvisorBookingRecord[];
  initialHasMore: boolean;
  /** ISO instants used for the server query and "load more". */
  from: string;
  to: string;
  initialFeedUrl: string;
};

type PendingAction =
  | { kind: "cancel"; booking: AdvisorBookingRecord }
  | { kind: "remind"; booking: AdvisorBookingRecord }
  | {
      kind: "status";
      booking: AdvisorBookingRecord;
      status: "completed" | "noShow";
    };

type ListResponse = {
  bookings: AdvisorBookingRecord[];
  hasMore: boolean;
};

const STATUS_OPTIONS: Array<{ value: BookingStatus | "all"; label: string }> = [
  { value: "all", label: "Alle statuser" },
  { value: "booked", label: "Booket" },
  { value: "completed", label: "Gjennomført" },
  { value: "noShow", label: "Ikke møtt" },
  { value: "cancelledByStudent", label: "Avbestilt av elev" },
  { value: "cancelledByAdvisor", label: "Avbestilt av rådgiver" },
];

const PERIODS: Array<{ value: BookingPeriod; label: string }> = [
  { value: "upcoming", label: "Kommende" },
  { value: "previous", label: "Tidligere" },
  { value: "all", label: "Alle" },
];

function actionErrorMessage(error?: string): string {
  switch (error) {
    case "notFound":
      return "Vi fant ikke timen. Oppdater siden og prøv igjen.";
    case "notCancellable":
    case "notBooked":
      return "Timen kan ikke endres nå.";
    case "notStarted":
      return "Du kan først markere timen etter at den har startet.";
    case "notUpcoming":
      return "Du kan bare sende påminnelse for kommende timer.";
    case "reminderTooSoon":
      return "Det er allerede sendt en påminnelse for denne timen den siste timen. Prøv igjen senere.";
    default:
      return "Noe gikk galt. Prøv igjen om et øyeblikk.";
  }
}

function StatusBadge({ status }: { status: BookingStatus }) {
  const label = bookingStatusLabel(status);
  const icon = (() => {
    switch (status) {
      case "completed":
        return <CheckCircle width={16} height={16} aria-hidden="true" />;
      case "noShow":
        return <XmarkCircle width={16} height={16} aria-hidden="true" />;
      case "cancelledByStudent":
      case "cancelledByAdvisor":
        return <CalendarXmark width={16} height={16} aria-hidden="true" />;
      default:
        return <Clock width={16} height={16} aria-hidden="true" />;
    }
  })();

  return (
    <span className={`status-badge status-badge--${status}`}>
      {icon}
      <span>{label}</span>
    </span>
  );
}

function SortHeader({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
}: {
  label: string;
  sortKey: BookingSortKey;
  activeKey: BookingSortKey;
  direction: SortDirection;
  onSort: (key: BookingSortKey) => void;
}) {
  const active = activeKey === sortKey;

  return (
    <th
      scope="col"
      aria-sort={
        active
          ? direction === "ascending"
            ? "ascending"
            : "descending"
          : "none"
      }
    >
      <button
        type="button"
        className="sort-button"
        onClick={() => onSort(sortKey)}
      >
        {label}
        {active ? (
          direction === "ascending" ? (
            <NavArrowUp width={14} height={14} aria-hidden="true" />
          ) : (
            <NavArrowDown width={14} height={14} aria-hidden="true" />
          )
        ) : null}
      </button>
    </th>
  );
}

export function AdvisorBookings({
  initialBookings,
  initialHasMore,
  from,
  to,
  initialFeedUrl,
}: AdvisorBookingsProps) {
  const [bookings, setBookings] =
    useState<AdvisorBookingRecord[]>(initialBookings);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [category, setCategory] = useState("all");
  const [status, setStatus] = useState<BookingStatus | "all">("all");
  const [period, setPeriod] = useState<BookingPeriod>("upcoming");
  const [sortKey, setSortKey] = useState<BookingSortKey>("startAt");
  const [direction, setDirection] = useState<SortDirection>("ascending");

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [feedUrl, setFeedUrl] = useState(initialFeedUrl);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateError, setRegenerateError] = useState<string | null>(null);
  const regenerateRef = useRef<HTMLDialogElement>(null);

  // A fixed "now" keeps the period filter stable while the advisor works.
  const [now] = useState(() => new Date());

  const categories = useMemo(() => categoryOptions(bookings), [bookings]);
  const visible = useMemo(() => {
    const filtered = filterAdvisorBookings(
      bookings,
      { query: deferredQuery, category, status, period },
      now,
    );

    return sortAdvisorBookings(filtered, sortKey, direction);
  }, [bookings, deferredQuery, category, status, period, sortKey, direction, now]);

  useEffect(() => {
    if (pending) {
      dialogRef.current?.showModal();
    }
  }, [pending]);

  function toggleSort(key: BookingSortKey) {
    if (sortKey === key) {
      setDirection((value) =>
        value === "ascending" ? "descending" : "ascending",
      );
      return;
    }

    setSortKey(key);
    setDirection("ascending");
  }

  function toggleDetails(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function openAction(action: PendingAction) {
    setReason("");
    setDialogError(null);
    setPending(action);
  }

  function closeDialog() {
    setPending(null);
    setDialogError(null);
    setReason("");
  }

  function applyStatus(
    bookingId: string,
    nextStatus: BookingStatus,
  ): void {
    setBookings((current) =>
      current.map((booking) =>
        booking.id === bookingId ? { ...booking, status: nextStatus } : booking,
      ),
    );
  }

  async function submitAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!pending) {
      return;
    }

    setSubmitting(true);
    setDialogError(null);

    const { booking } = pending;
    const path =
      pending.kind === "cancel"
        ? `/api/advisor/bookings/${booking.id}/cancel`
        : pending.kind === "remind"
          ? `/api/advisor/bookings/${booking.id}/remind`
          : `/api/advisor/bookings/${booking.id}/status`;

    const body =
      pending.kind === "cancel"
        ? JSON.stringify({ reason })
        : pending.kind === "status"
          ? JSON.stringify({ status: pending.status })
          : undefined;

    try {
      const response = await fetch(path, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body,
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setDialogError(actionErrorMessage(data.error));
        return;
      }

      if (pending.kind === "cancel") {
        applyStatus(booking.id, "cancelledByAdvisor");
        setResultMessage("Timen er avbestilt. Eleven får beskjed på e-post.");
      } else if (pending.kind === "status") {
        applyStatus(booking.id, pending.status);
        setResultMessage(
          pending.status === "completed"
            ? "Timen er markert som gjennomført."
            : "Timen er markert som ikke møtt.",
        );
      } else {
        setResultMessage("Påminnelsen er sendt til eleven.");
      }

      closeDialog();
    } catch {
      setDialogError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  async function loadMore() {
    setLoadingMore(true);
    setLoadError(null);

    try {
      const params = new URLSearchParams({
        from,
        to,
        offset: String(bookings.length),
      });
      const response = await fetch(`/api/advisor/bookings?${params}`, {
        cache: "no-store",
      });

      if (!response.ok) {
        setLoadError("Vi klarte ikke å laste flere timer. Prøv igjen.");
        return;
      }

      const data = (await response.json()) as ListResponse;
      setBookings((current) => {
        const ids = new Set(current.map((booking) => booking.id));
        return [
          ...current,
          ...data.bookings.filter((booking) => !ids.has(booking.id)),
        ];
      });
      setHasMore(data.hasMore);
    } catch {
      setLoadError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function copyFeedLink() {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopyMessage("Abonnementslenken er kopiert.");
    } catch {
      setCopyMessage(
        "Vi klarte ikke å kopiere. Merk teksten i feltet og kopier manuelt.",
      );
    }
  }

  async function regenerateFeed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRegenerating(true);
    setRegenerateError(null);

    try {
      const response = await fetch("/api/advisor/feed/regenerate", {
        method: "POST",
      });

      if (!response.ok) {
        setRegenerateError("Vi klarte ikke å lage en ny lenke. Prøv igjen.");
        return;
      }

      const data = (await response.json()) as { token: string };
      const nextUrl = `${window.location.origin}/api/advisor/feed/${encodeURIComponent(
        data.token,
      )}/calendar.ics`;

      setFeedUrl(nextUrl);
      setCopyMessage(
        "Ny lenke er laget. Den forrige lenken slutter å virke.",
      );
      regenerateRef.current?.close();
    } catch {
      setRegenerateError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setRegenerating(false);
    }
  }

  const filterActive =
    Boolean(query.trim()) ||
    category !== "all" ||
    status !== "all" ||
    period !== DEFAULT_BOOKING_QUERY.period;

  const countLabel = `${visible.length} ${
    visible.length === 1 ? "time" : "timer"
  }`;

  return (
    <>
      <Heading level={1} data-size="xl">
        Mine timer
      </Heading>
      <Paragraph data-size="lg">
        Oversikt over timene elevene har bestilt hos deg. Søk, filtrer og
        sorter i listen uten at siden lastes på nytt.
      </Paragraph>

      <section className="advisor-toolbar" aria-label="Søk og filter">
        <div className="advisor-toolbar__row">
          <div className="advisor-toolbar__search">
            <Textfield
              label="Søk i timer"
              type="search"
              value={query}
              placeholder="Navn, e-post eller grunn"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          <Field>
            <Label>Kategori</Label>
            <Select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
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
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as BookingStatus | "all")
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

        <ul className="period-chips" aria-label="Velg periode">
          {PERIODS.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                className="period-chip"
                aria-pressed={period === option.value}
                onClick={() => setPeriod(option.value)}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="advisor-toolbar__summary">
        <p className="result-count" aria-live="polite" aria-atomic="true">
          {countLabel}
        </p>
        {filterActive ? (
          <Button
            type="button"
            variant="tertiary"
            data-size="sm"
            onClick={() => {
              setQuery("");
              setCategory("all");
              setStatus("all");
              setPeriod(DEFAULT_BOOKING_QUERY.period);
            }}
          >
            Nullstill filter
          </Button>
        ) : null}
      </div>

      {resultMessage ? (
        <div className="notice notice--success" role="status">
          <p className="notice__title">{resultMessage}</p>
        </div>
      ) : null}

      {visible.length === 0 ? (
        <div className="notice">
          <p className="notice__title">
            {bookings.length === 0
              ? "Ingen timer i perioden"
              : "Ingen timer passer med søket"}
          </p>
          <p>
            {bookings.length === 0
              ? "Når elevene bestiller timer, dukker de opp her."
              : "Prøv et annet søk eller nullstill filtrene."}
          </p>
        </div>
      ) : (
        <div className="table-wrapper advisor-table">
          <table>
            <caption className="visually-hidden">
              Dine timer. Bruk kolonneknappene for å sortere.
            </caption>
            <thead>
              <tr>
                <SortHeader
                  label="Tid"
                  sortKey="startAt"
                  activeKey={sortKey}
                  direction={direction}
                  onSort={toggleSort}
                />
                <SortHeader
                  label="Navn"
                  sortKey="studentName"
                  activeKey={sortKey}
                  direction={direction}
                  onSort={toggleSort}
                />
                <th scope="col">E-post</th>
                <SortHeader
                  label="Kategori"
                  sortKey="categoryName"
                  activeKey={sortKey}
                  direction={direction}
                  onSort={toggleSort}
                />
                <th scope="col">Sted</th>
                <th scope="col">Status</th>
                <th scope="col">Handlinger</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((booking) => {
                const isOpen = expanded.has(booking.id);
                const detailsId = `booking-details-${booking.id}`;

                return (
                  <BookingRows
                    key={booking.id}
                    booking={booking}
                    now={now}
                    isOpen={isOpen}
                    detailsId={detailsId}
                    onToggleDetails={() => toggleDetails(booking.id)}
                    onAction={openAction}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {loadError ? (
        <Paragraph data-size="sm" data-color="danger" role="alert">
          {loadError}
        </Paragraph>
      ) : null}

      {hasMore ? (
        <div className="advisor-load-more">
          <Button
            type="button"
            variant="secondary"
            loading={loadingMore}
            disabled={loadingMore}
            onClick={loadMore}
          >
            Last inn flere
          </Button>
        </div>
      ) : null}

      <section className="advisor-calendar" aria-labelledby="calendar-heading">
        <Heading level={2} data-size="md" id="calendar-heading">
          Kalender
        </Heading>
        <Paragraph>
          Last ned timene som en kalenderfil, eller abonner på dem i
          kalenderen din. Abonnementet oppdateres når timene endres.
        </Paragraph>

        <div className="button-row">
          <Button asChild variant="secondary">
            <a href="/api/advisor/bookings.ics" download="radgivertimer.ics">
              <Download width={18} height={18} aria-hidden="true" />
              Last ned kalender (.ics)
            </a>
          </Button>
        </div>

        <Textfield
          label="Abonnementslenke"
          value={feedUrl}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
        />

        <div className="button-row">
          <Button type="button" variant="secondary" onClick={copyFeedLink}>
            <Copy width={18} height={18} aria-hidden="true" />
            Kopier abonnementslenke
          </Button>
          <Button
            type="button"
            variant="tertiary"
            command="show-modal"
            commandfor="feed-regenerate-dialog"
          >
            <Refresh width={18} height={18} aria-hidden="true" />
            Lag ny lenke
          </Button>
        </div>

        {copyMessage ? (
          <Paragraph data-size="sm" role="status">
            {copyMessage}
          </Paragraph>
        ) : null}

        <div className="notice notice--warning">
          <p className="notice__title">Del lenken med omhu</p>
          <p>
            Alle som har abonnementslenken kan se timene dine, men ikke endre
            dem. Lag en ny lenke hvis du ikke lenger vil dele den. Den gamle
            slutter da å virke.
          </p>
        </div>
      </section>

      <Dialog
        ref={dialogRef}
        id="advisor-action-dialog"
        closeButton="Lukk"
        onClose={closeDialog}
      >
        {pending ? (
          <form className="dialog-form" onSubmit={submitAction} noValidate>
            <Heading level={2} data-size="sm">
              {pending.kind === "cancel"
                ? "Avbestille timen?"
                : pending.kind === "remind"
                  ? "Sende påminnelse?"
                  : pending.status === "completed"
                    ? "Markere som gjennomført?"
                    : "Markere som ikke møtt?"}
            </Heading>
            <Paragraph>
              {pending.kind === "cancel"
                ? `Timen med ${pending.booking.studentName} avbestilles, og eleven får beskjed på e-post. Tiden blir ledig for andre.`
                : pending.kind === "remind"
                  ? `Eleven ${pending.booking.studentName} får en påminnelse på e-post om timen.`
                  : `Timen med ${pending.booking.studentName} merkes som ${
                      pending.status === "completed"
                        ? "gjennomført"
                        : "ikke møtt"
                    }. Du kan ikke angre dette selv.`}
            </Paragraph>

            {pending.kind === "cancel" ? (
              <Textfield
                label="Årsak (valgfritt)"
                multiline
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            ) : null}

            {dialogError ? (
              <Paragraph data-size="sm" data-color="danger" role="alert">
                {dialogError}
              </Paragraph>
            ) : null}

            <div className="dialog-actions">
              <Button
                type="button"
                variant="secondary"
                command="close"
                commandfor="advisor-action-dialog"
                disabled={submitting}
              >
                Avbryt
              </Button>
              <Button
                type="submit"
                data-color={pending.kind === "cancel" ? "danger" : undefined}
                loading={submitting}
                disabled={submitting}
              >
                {pending.kind === "cancel"
                  ? "Avbestill"
                  : pending.kind === "remind"
                    ? "Send påminnelse"
                    : "Marker"}
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      <Dialog
        ref={regenerateRef}
        id="feed-regenerate-dialog"
        closeButton="Lukk"
        onClose={() => setRegenerateError(null)}
      >
        <form className="dialog-form" onSubmit={regenerateFeed} noValidate>
          <Heading level={2} data-size="sm">
            Lage ny abonnementslenke?
          </Heading>
          <Paragraph>
            Den gamle lenken slutter å virke med en gang. Kalenderen du allerede
            har abonnert på, må legges til på nytt med den nye lenken.
          </Paragraph>

          {regenerateError ? (
            <Paragraph data-size="sm" data-color="danger" role="alert">
              {regenerateError}
            </Paragraph>
          ) : null}

          <div className="dialog-actions">
            <Button
              type="button"
              variant="secondary"
              command="close"
              commandfor="feed-regenerate-dialog"
              disabled={regenerating}
            >
              Behold lenken
            </Button>
            <Button type="submit" loading={regenerating} disabled={regenerating}>
              Lag ny lenke
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

type BookingRowsProps = {
  booking: AdvisorBookingRecord;
  now: Date;
  isOpen: boolean;
  detailsId: string;
  onToggleDetails: () => void;
  onAction: (action: PendingAction) => void;
};

function BookingRows({
  booking,
  now,
  isOpen,
  detailsId,
  onToggleDetails,
  onAction,
}: BookingRowsProps) {
  const start = new Date(booking.startAt);
  const end = new Date(booking.endAt);

  return (
    <>
      <tr>
        <td data-label="Tid">
          <span className="booking-time">{formatDate(start)}</span>
          <span className="booking-time__range">
            kl. {formatTime(start)}–{formatTime(end)}
          </span>
        </td>
        <td data-label="Navn">{booking.studentName}</td>
        <td data-label="E-post">
          <a className="text-link" href={`mailto:${booking.studentEmail}`}>
            {booking.studentEmail}
          </a>
        </td>
        <td data-label="Kategori">{booking.categoryName ?? "Ikke angitt"}</td>
        <td data-label="Sted">
          {booking.locationName}
          {booking.locationAddress ? (
            <span className="booking-location__address">
              {booking.locationAddress}
            </span>
          ) : null}
        </td>
        <td data-label="Status">
          <StatusBadge status={booking.status} />
        </td>
        <td data-label="Handlinger">
          <div className="row-actions">
            <Button
              type="button"
              variant="tertiary"
              data-size="sm"
              aria-expanded={isOpen}
              aria-controls={detailsId}
              onClick={onToggleDetails}
            >
              {isOpen ? "Skjul detaljer" : "Vis detaljer"}
            </Button>

            {canSendReminder(booking, now) ? (
              <Button
                type="button"
                variant="tertiary"
                data-size="sm"
                onClick={() => onAction({ kind: "remind", booking })}
              >
                <Bell width={16} height={16} aria-hidden="true" />
                Send påminnelse
              </Button>
            ) : null}

            {canMarkStatus(booking, now) ? (
              <>
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  onClick={() =>
                    onAction({ kind: "status", booking, status: "completed" })
                  }
                >
                  <CheckCircle width={16} height={16} aria-hidden="true" />
                  Gjennomført
                </Button>
                <Button
                  type="button"
                  variant="tertiary"
                  data-size="sm"
                  onClick={() =>
                    onAction({ kind: "status", booking, status: "noShow" })
                  }
                >
                  <XmarkCircle width={16} height={16} aria-hidden="true" />
                  Ikke møtt
                </Button>
              </>
            ) : null}

            {canCancelBooking(booking) ? (
              <Button
                type="button"
                variant="tertiary"
                data-size="sm"
                data-color="danger"
                onClick={() => onAction({ kind: "cancel", booking })}
              >
                Avbestill
              </Button>
            ) : null}
          </div>
        </td>
      </tr>

      {isOpen ? (
        <tr className="booking-details" id={detailsId}>
          <td colSpan={7}>
            <dl>
              <div>
                <dt>Grunn fra eleven</dt>
                <dd>{booking.reason?.trim() || "Ikke oppgitt"}</dd>
              </div>
              <div>
                <dt>Lengde</dt>
                <dd>{booking.durationMinutes} minutter</dd>
              </div>
              <div>
                <dt>Bestilt</dt>
                <dd>{formatDate(new Date(booking.createdAt))}</dd>
              </div>
              <div>
                <dt>Sted</dt>
                <dd>
                  {booking.locationName}, {booking.locationAddress}
                </dd>
              </div>
            </dl>
          </td>
        </tr>
      ) : null}
    </>
  );
}
