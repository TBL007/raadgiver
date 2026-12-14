"use client";

import {
  Alert,
  Button,
  ErrorSummary,
  Field,
  Fieldset,
  Heading,
  Label,
  Paragraph,
  Select,
  Textfield,
} from "@digdir/designsystemet-react";
import { Check, NavArrowLeft, NavArrowRight } from "iconoir-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BOOKING_DURATIONS,
  DEFAULT_BOOKING_DURATION,
  toDateOptions,
  type AvailabilityDayView,
  type AvailabilitySlotView,
} from "@/lib/availability";
import type { PublicAdvisor } from "@/lib/advisorTypes";
import {
  bookingRequestSchema,
  fieldErrorsFromZod,
} from "@/lib/bookingValidation";
import { formatDateLabel, formatTime } from "@/lib/time";

type AvailabilityEntry = {
  from: string;
  to: string;
  days: AvailabilityDayView[];
};

type BookingResponse = {
  manageToken: string;
  manageUrl: string;
};

type BookingFormProps = {
  advisors: PublicAdvisor[];
  /** Set when an advisor card links to the form with ?radgiver=<id>. */
  initialAdvisorId?: number | null;
  /** Token for the booking being changed, from ?erstatter=<token>. */
  initialChangeToken?: string | null;
};

type FieldErrors = Record<string, string>;

type LocationGroup = {
  name: string;
  slots: AvailabilitySlotView[];
};

/** Number of days shown in the date strip at a time. */
const WEEK_LENGTH = 7;

function availabilityKey(advisorId: number, duration: number): string {
  return `${advisorId}:${duration}`;
}

function groupSlotsByLocation(
  slots: AvailabilitySlotView[],
): LocationGroup[] {
  const groups = new Map<string, AvailabilitySlotView[]>();

  for (const slot of slots) {
    const name = slot.locationName ?? "Sted avklares";
    const group = groups.get(name);

    if (group) {
      group.push(slot);
    } else {
      groups.set(name, [slot]);
    }
  }

  return Array.from(groups, ([name, groupSlots]) => ({
    name,
    slots: groupSlots,
  }));
}

function slotCountLabel(count: number): string {
  return count === 1 ? "1 ledig tid" : `${count} ledige tider`;
}

export function BookingForm({
  advisors,
  initialAdvisorId = null,
  initialChangeToken = null,
}: BookingFormProps) {
  const router = useRouter();
  const initialAdvisor =
    advisors.find((advisor) => advisor.id === initialAdvisorId) ??
    advisors[0] ??
    null;

  const [advisorId, setAdvisorId] = useState<number | null>(
    initialAdvisor?.id ?? null,
  );
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [duration, setDuration] = useState<number>(DEFAULT_BOOKING_DURATION);
  const [availability, setAvailability] = useState<Map<string, AvailabilityEntry>>(
    () => new Map(),
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [weekIndex, setWeekIndex] = useState(0);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlotView | null>(
    null,
  );
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** Set while the student changes an existing booking. */
  const [changeToken, setChangeToken] = useState<string | null>(
    initialChangeToken,
  );
  const [changeLoading, setChangeLoading] = useState(
    initialChangeToken !== null,
  );
  const [changeError, setChangeError] = useState<string | null>(null);

  const requestId = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  // Mirrors the state map so handlers can read the cache synchronously.
  const availabilityRef = useRef<Map<string, AvailabilityEntry>>(new Map());

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  const selectedAdvisor =
    advisors.find((advisor) => advisor.id === advisorId) ?? null;
  const categories = selectedAdvisor?.categories ?? [];
  const hasSelection = advisorId !== null && categoryId !== null;
  const cacheKey =
    advisorId !== null ? availabilityKey(advisorId, duration) : null;
  const currentEntry = cacheKey
    ? availability.get(cacheKey) ?? null
    : null;
  const days = currentEntry?.days ?? [];
  const dateOptions = toDateOptions(days);
  const weekCount = Math.max(1, Math.ceil(dateOptions.length / WEEK_LENGTH));
  const activeWeekIndex = Math.min(weekIndex, weekCount - 1);
  const weekOptions = dateOptions.slice(
    activeWeekIndex * WEEK_LENGTH,
    (activeWeekIndex + 1) * WEEK_LENGTH,
  );
  const selectedDay = selectedDate
    ? days.find((day) => day.date === selectedDate) ?? null
    : null;
  const locationGroups = groupSlotsByLocation(selectedDay?.slots ?? []);
  const hasAnySlots = days.some((day) => day.slots.length > 0);
  const loading = loadingKey !== null && loadingKey === cacheKey;

  function rememberAvailability(key: string, entry: AvailabilityEntry) {
    const next = new Map(availabilityRef.current);

    next.set(key, entry);
    availabilityRef.current = next;
    setAvailability(next);
  }

  function showFirstAvailable(nextDays: AvailabilityDayView[]) {
    const index = nextDays.findIndex((day) => day.slots.length > 0);

    setSelectedDate(index >= 0 ? nextDays[index].date : null);
    setSelectedSlot(null);
    setWeekIndex(index >= 0 ? Math.floor(index / WEEK_LENGTH) : 0);
  }

  function keepDateWhenPossible(nextDays: AvailabilityDayView[]) {
    const index = selectedDate
      ? nextDays.findIndex(
          (day) => day.date === selectedDate && day.slots.length > 0,
        )
      : -1;

    if (index >= 0) {
      setWeekIndex(Math.floor(index / WEEK_LENGTH));
      return;
    }

    showFirstAvailable(nextDays);
  }

  function resetSlotSelection() {
    controllerRef.current?.abort();
    requestId.current += 1;
    setLoadingKey(null);
    setSelectedDate(null);
    setSelectedSlot(null);
    setWeekIndex(0);
  }

  async function loadAvailability(
    nextAdvisorId: number,
    nextCategoryId: number,
    nextDuration: number,
    mode: "reset" | "keep",
    options: { force?: boolean } = {},
  ) {
    const key = availabilityKey(nextAdvisorId, nextDuration);
    const cached = availabilityRef.current.get(key);

    if (cached && !options.force) {
      setLoadError(null);

      if (mode === "reset") {
        showFirstAvailable(cached.days);
      }

      return;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    const currentRequest = requestId.current + 1;
    requestId.current = currentRequest;

    setLoadingKey(key);
    setLoadError(null);

    try {
      // No from/to: the API returns the whole 30-day horizon, so switching
      // dates never needs another request.
      const params = new URLSearchParams({
        advisorId: String(nextAdvisorId),
        categoryId: String(nextCategoryId),
        duration: String(nextDuration),
      });
      const response = await fetch(`/api/availability?${params.toString()}`, {
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Availability request failed");
      }

      const data = (await response.json()) as AvailabilityEntry;

      if (requestId.current !== currentRequest) {
        return;
      }

      rememberAvailability(key, data);

      if (mode === "keep") {
        keepDateWhenPossible(data.days);
      } else {
        showFirstAvailable(data.days);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      if (requestId.current !== currentRequest) {
        return;
      }

      setLoadError(
        "Vi klarte ikke å hente ledige tider akkurat nå. Prøv igjen om litt.",
      );
    } finally {
      if (requestId.current === currentRequest) {
        setLoadingKey(null);
      }
    }
  }

  // Change mode: fetch the old booking once and fill the form. A token that
  // cannot be changed anymore quietly falls back to a normal booking.
  useEffect(() => {
    if (!initialChangeToken) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    async function loadChangeTarget() {
      try {
        const response = await fetch(
          `/api/bookings/${encodeURIComponent(initialChangeToken ?? "")}/prefill`,
          { signal: controller.signal, cache: "no-store" },
        );

        if (!active) {
          return;
        }

        if (!response.ok) {
          setChangeToken(null);
          setChangeLoading(false);
          setChangeError(
            response.status === 404
              ? "Vi fant ikke timen. Lenken kan være utløpt, så du kan bestille en ny time nedenfor."
              : "Timen kan ikke endres lenger. Du kan bestille en ny time nedenfor.",
          );
          return;
        }

        const data = (await response.json()) as {
          advisorId: number;
          categoryId: number | null;
          durationMinutes: number;
          studentName: string;
          studentEmail: string;
          reason: string | null;
        };

        if (!active) {
          return;
        }

        const nextAdvisor = advisors.find(
          (item) => item.id === data.advisorId,
        );
        const categoryIsOffered =
          nextAdvisor !== undefined &&
          data.categoryId !== null &&
          nextAdvisor.categories.some(
            (category) => category.id === data.categoryId,
          );

        if (!nextAdvisor) {
          setChangeToken(null);
          setChangeLoading(false);
          setChangeError(
            "Rådgiveren for timen er ikke tilgjengelig. Du kan bestille en ny time nedenfor.",
          );
          return;
        }

        resetSlotSelection();
        setAdvisorId(nextAdvisor.id);
        setCategoryId(categoryIsOffered ? data.categoryId : null);
        setDuration(
          (BOOKING_DURATIONS as readonly number[]).includes(
            data.durationMinutes,
          )
            ? data.durationMinutes
            : DEFAULT_BOOKING_DURATION,
        );
        setStudentName(data.studentName);
        setStudentEmail(data.studentEmail);
        setReason(data.reason ?? "");
        setErrors({});
        setFormError(null);
        setChangeLoading(false);

        if (categoryIsOffered && data.categoryId !== null) {
          void loadAvailability(
            nextAdvisor.id,
            data.categoryId,
            data.durationMinutes,
            "reset",
          );
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }

        if (!active) {
          return;
        }

        setChangeToken(null);
        setChangeLoading(false);
        setChangeError(
          "Vi klarte ikke å hente timen. Du kan bestille en ny time nedenfor.",
        );
      }
    }

    void loadChangeTarget();

    return () => {
      active = false;
      controller.abort();
    };
    // The token is only read on mount; the form takes over after the prefill.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialChangeToken]);

  function cancelChange() {
    setChangeToken(null);
    setChangeError(null);
    setChangeLoading(false);
  }

  function chooseAdvisor(value: string) {
    const nextId = Number(value) || null;

    resetSlotSelection();
    setAdvisorId(nextId);
    setCategoryId(null);
    setErrors((current) => ({ ...current, advisorId: "", categoryId: "" }));
  }

  function chooseCategory(value: string) {
    const nextId = Number(value) || null;

    setCategoryId(nextId);
    setErrors((current) => ({ ...current, categoryId: "" }));

    if (advisorId === null || nextId === null) {
      return;
    }

    // Availability does not depend on the category, so a cached advisor and
    // duration is reused when only the category changes. The current date and
    // time are kept; they are only preselected when nothing is chosen yet.
    const cached = availabilityRef.current.get(
      availabilityKey(advisorId, duration),
    );

    if (cached) {
      setLoadError(null);

      if (!selectedDate) {
        showFirstAvailable(cached.days);
      }

      return;
    }

    void loadAvailability(advisorId, nextId, duration, "reset");
  }

  function chooseDuration(minutes: number) {
    resetSlotSelection();
    setDuration(minutes);

    if (advisorId !== null && categoryId !== null) {
      void loadAvailability(advisorId, categoryId, minutes, "reset");
    }
  }

  function chooseDate(date: string) {
    setSelectedDate(date);
    setSelectedSlot(null);
    setErrors((current) => ({ ...current, startAt: "" }));
  }

  async function submitBooking(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const candidate = {
      advisorId,
      categoryId,
      startAt: selectedSlot?.startAt ?? "",
      durationMinutes: duration,
      studentName,
      studentEmail,
      reason,
      replaces: changeToken ?? undefined,
    };

    const parsed = bookingRequestSchema.safeParse(candidate);

    if (!parsed.success) {
      const fieldErrors = fieldErrorsFromZod(parsed.error);
      setErrors(fieldErrors);

      requestAnimationFrame(() => {
        document.getElementById("booking-errors")?.focus();
      });
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await response.json()) as BookingResponse & {
        error?: string;
      };

      if (!response.ok) {
        if (data.error === "slotTaken" || data.error === "slotUnavailable") {
          setFormError(
            "Tiden ble nettopp booket av noen andre. Vi har oppdatert listen, så du kan velge en ny tid.",
          );
          setSelectedSlot(null);

          if (advisorId !== null && categoryId !== null) {
            await loadAvailability(advisorId, categoryId, duration, "keep", {
              force: true,
            });
          }

          return;
        }

        if (data.error === "replacesInvalid") {
          cancelChange();
          setFormError(
            "Timen du prøver å endre, kan ikke endres lenger. Den gamle timen er uberørt. Du kan bestille en ny time nedenfor.",
          );
          return;
        }

        if (data.error === "invalidRequest") {
          setFormError(
            "Sjekk at navn, e-post og valgt tid er riktig fylt ut.",
          );
          return;
        }

        setFormError("Noe gikk galt. Prøv igjen om et øyeblikk.");
        return;
      }

      router.push(`/time/${data.manageToken}?ny=1`);
    } catch {
      setFormError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setSubmitting(false);
    }
  }

  if (advisors.length === 0) {
    return (
      <Alert data-color="warning">
        Det er ingen aktive rådgivere akkurat nå. Prøv igjen senere, eller
        kontakt skolen på telefon.
      </Alert>
    );
  }

  const summaryErrors = Object.entries(errors).filter(([, message]) => message);
  const selectedLocation = selectedSlot?.locationName ?? "Sted avklares";

  return (
    <form className="booking-form" onSubmit={submitBooking} noValidate>
      {changeToken ? (
        <div className="notice change-banner" role="status" aria-live="polite">
          <p>
            Du endrer en eksisterende time. Den gamle timen avbestilles først
            når den nye er lagret.
            {changeLoading ? " Henter opplysningene om timen …" : null}
          </p>
          <Button
            type="button"
            variant="secondary"
            data-size="sm"
            onClick={cancelChange}
            disabled={changeLoading}
          >
            Avbryt endring
          </Button>
        </div>
      ) : null}

      {changeError ? (
        <Alert data-color="warning" role="status">
          {changeError}
        </Alert>
      ) : null}

      {summaryErrors.length > 0 ? (
        <ErrorSummary id="booking-errors" tabIndex={-1}>
          <ErrorSummary.Heading>
            Vi mangler noen opplysninger
          </ErrorSummary.Heading>
          <ErrorSummary.List>
            {summaryErrors.map(([field, message]) => (
              <ErrorSummary.Item key={field}>
                <ErrorSummary.Link href={`#booking-${field}`}>
                  {message}
                </ErrorSummary.Link>
              </ErrorSummary.Item>
            ))}
          </ErrorSummary.List>
        </ErrorSummary>
      ) : null}

      <div className="booking-layout">
        <div className="booking-controls">
          <Field>
            <Label>Rådgiver</Label>
            <Select
              id="booking-advisorId"
              value={advisorId ?? ""}
              onChange={(event) => chooseAdvisor(event.target.value)}
            >
              <Select.Option value="">Velg rådgiver</Select.Option>
              {advisors.map((advisor) => (
                <Select.Option value={advisor.id} key={advisor.id}>
                  {advisor.name} – {advisor.title}
                </Select.Option>
              ))}
            </Select>
          </Field>

          <Field>
            <Label>Kategori</Label>
            <Select
              id="booking-categoryId"
              value={categoryId ?? ""}
              onChange={(event) => chooseCategory(event.target.value)}
              disabled={categories.length === 0}
            >
              <Select.Option value="">
                {selectedAdvisor
                  ? "Velg kategori"
                  : "Velg rådgiver først"}
              </Select.Option>
              {categories.map((category) => (
                <Select.Option value={category.id} key={category.id}>
                  {category.name}
                </Select.Option>
              ))}
            </Select>
            {errors.categoryId ? (
              <Paragraph data-size="sm" data-color="danger">
                {errors.categoryId}
              </Paragraph>
            ) : null}
          </Field>

          <Fieldset>
            <Fieldset.Legend>Lengde</Fieldset.Legend>
            <div className="duration-group">
              {BOOKING_DURATIONS.map((minutes) => (
                <label
                  key={minutes}
                  className="duration-choice"
                  data-selected={duration === minutes ? "true" : "false"}
                >
                  <input
                    type="radio"
                    name="duration"
                    value={minutes}
                    checked={duration === minutes}
                    onChange={() => chooseDuration(minutes)}
                  />
                  {minutes} min
                </label>
              ))}
            </div>
          </Fieldset>
        </div>

        <div className="slot-panel cut-corner">
          <Heading level={3} data-size="sm">
            Ledige tider
          </Heading>
          <Paragraph className="slot-panel__intro" data-size="sm">
            {hasSelection
              ? "Velg dato og en tid som passer. Tidene er i norsk tid."
              : "Velg rådgiver og kategori for å se ledige tider."}
          </Paragraph>

          {loadError ? (
            <Alert data-color="danger" role="alert">
              {loadError}
            </Alert>
          ) : null}

          {errors.startAt ? (
            <Alert data-color="danger" role="alert">
              {errors.startAt}
            </Alert>
          ) : null}

          {loading ? (
            <div className="slot-skeleton" role="status">
              <span className="visually-hidden">Henter ledige tider …</span>
              <div className="slot-skeleton__dates" aria-hidden="true">
                {Array.from({ length: WEEK_LENGTH }, (_, index) => (
                  <span className="slot-skeleton__date" key={index} />
                ))}
              </div>
              <div className="slot-skeleton__chips" aria-hidden="true">
                {Array.from({ length: 8 }, (_, index) => (
                  <span className="slot-skeleton__chip" key={index} />
                ))}
              </div>
            </div>
          ) : null}

          {!loading && hasSelection && !loadError && !hasAnySlots ? (
            <Paragraph>
              Ingen ledige tider for valgt lengde. Prøv en annen lengde eller
              rådgiver.
            </Paragraph>
          ) : null}

          {!loading && !loadError && hasAnySlots ? (
            <>
              <Fieldset className="date-fieldset">
                <Fieldset.Legend>Dato</Fieldset.Legend>
                <div className="date-strip">
                  <div className="date-strip__nav">
                    <Button
                      type="button"
                      variant="tertiary"
                      data-size="sm"
                      onClick={() => setWeekIndex(activeWeekIndex - 1)}
                      disabled={activeWeekIndex === 0}
                    >
                      <NavArrowLeft width={18} height={18} aria-hidden="true" />
                      Forrige uke
                    </Button>
                    <Button
                      type="button"
                      variant="tertiary"
                      data-size="sm"
                      onClick={() => setWeekIndex(activeWeekIndex + 1)}
                      disabled={activeWeekIndex >= weekCount - 1}
                    >
                      Neste uke
                      <NavArrowRight width={18} height={18} aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="date-options">
                    {weekOptions.map((option) => (
                      <label
                        key={option.date}
                        className="date-option"
                        data-selected={
                          option.date === selectedDate ? "true" : "false"
                        }
                        data-disabled={option.disabled ? "true" : "false"}
                      >
                        <input
                          className="visually-hidden"
                          type="radio"
                          name="date"
                          value={option.date}
                          checked={option.date === selectedDate}
                          disabled={option.disabled}
                          onChange={() => chooseDate(option.date)}
                        />
                        <span className="date-option__date">
                          {formatDateLabel(option.date)}
                        </span>
                        <span className="date-option__meta">
                          {option.disabled
                            ? "Ingen ledige tider"
                            : slotCountLabel(option.slotCount)}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </Fieldset>

              {selectedDay ? (
                locationGroups.length > 0 ? (
                  <div className="slot-times">
                    {locationGroups.length > 1 ? null : (
                      <Paragraph className="slot-location" data-size="sm">
                        Sted: {locationGroups[0]?.name}
                      </Paragraph>
                    )}

                    <Fieldset>
                      <Fieldset.Legend>Tid</Fieldset.Legend>
                      {locationGroups.map((group) => (
                        <div className="slot-group" key={group.name}>
                          {locationGroups.length > 1 ? (
                            <Heading level={4} data-size="xs">
                              {group.name}
                            </Heading>
                          ) : null}
                          <div className="slot-chips">
                            {group.slots.map((slot) => {
                              const isSelected =
                                selectedSlot?.startAt === slot.startAt;

                              return (
                                <label
                                  key={slot.startAt}
                                  className="slot-chip"
                                  data-selected={
                                    isSelected ? "true" : "false"
                                  }
                                >
                                  <input
                                    className="visually-hidden"
                                    type="radio"
                                    name="slot"
                                    value={slot.startAt}
                                    checked={isSelected}
                                    onChange={() => {
                                      setSelectedSlot(slot);
                                      setErrors((current) => ({
                                        ...current,
                                        startAt: "",
                                      }));
                                    }}
                                  />
                                  <span>kl. {formatTime(new Date(slot.startAt))}</span>
                                  {isSelected ? (
                                    <Check
                                      width={16}
                                      height={16}
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </Fieldset>

                    {selectedSlot && selectedDay ? (
                      <Paragraph
                        className="slot-summary"
                        data-size="sm"
                        aria-live="polite"
                      >
                        Valgt: {formatDateLabel(selectedDay.date)} kl.{" "}
                        {formatTime(new Date(selectedSlot.startAt))}–
                        {formatTime(new Date(selectedSlot.endAt))},{" "}
                        {selectedLocation}
                      </Paragraph>
                    ) : null}
                  </div>
                ) : (
                  <Paragraph>
                    Ingen ledige tider denne dagen. Velg en annen dato.
                  </Paragraph>
                )
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <div className="booking-fields">
        <Textfield
          id="booking-reason"
          label="Grunn for timen (valgfritt)"
          description="Ikke skriv sensitive opplysninger her. Det kan du ta opp i timen."
          multiline
          rows={4}
          maxLength={500}
          value={reason}
          error={errors.reason}
          onChange={(event) => setReason(event.target.value)}
        />

        <div className="field-row field-row--2">
          <Textfield
            id="booking-studentName"
            label="Navn"
            value={studentName}
            autoComplete="name"
            required
            error={errors.studentName}
            onChange={(event) => setStudentName(event.target.value)}
          />
          <Textfield
            id="booking-studentEmail"
            label="E-post"
            type="email"
            value={studentEmail}
            autoComplete="email"
            required
            error={errors.studentEmail}
            onChange={(event) => setStudentEmail(event.target.value)}
          />
        </div>

        {formError ? (
          <Alert data-color="danger" role="alert">
            {formError}
          </Alert>
        ) : null}

        <div className="booking-submit">
          <Button
            type="submit"
            loading={submitting}
            disabled={submitting || changeLoading}
          >
            {changeToken ? "Lagre ny tid" : "Send inn"}
          </Button>
          <Paragraph data-size="sm">
            <a className="text-link" href="/personvern">
              Slik behandler vi opplysningene dine
            </a>
          </Paragraph>
        </div>
      </div>
    </form>
  );
}
