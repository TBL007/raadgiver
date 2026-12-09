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
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  BOOKING_DURATIONS,
  DEFAULT_BOOKING_DURATION,
  type AvailabilityDayView,
  type AvailabilitySlotView,
} from "@/lib/availability";
import type { PublicAdvisor } from "@/lib/advisorTypes";
import {
  bookingRequestSchema,
  fieldErrorsFromZod,
} from "@/lib/bookingValidation";
import { formatDateLabel, formatTime } from "@/lib/time";

type AvailabilityResponse = {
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
};

type FieldErrors = Record<string, string>;

export function BookingForm({
  advisors,
  initialAdvisorId = null,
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
  const [days, setDays] = useState<AvailabilityDayView[]>([]);
  const [loading, setLoading] = useState(false);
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

  const requestId = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  const selectedAdvisor =
    advisors.find((advisor) => advisor.id === advisorId) ?? null;
  const categories = selectedAdvisor?.categories ?? [];
  const daysWithSlots = days.filter((day) => day.slots.length > 0);
  const hasSelection = advisorId !== null && categoryId !== null;

  async function loadAvailability(
    nextAdvisorId: number,
    nextCategoryId: number,
    nextDuration: number,
  ) {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    const currentRequest = requestId.current + 1;
    requestId.current = currentRequest;

    setLoading(true);
    setLoadError(null);

    try {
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

      const data = (await response.json()) as AvailabilityResponse;

      if (requestId.current !== currentRequest) {
        return;
      }

      setDays(data.days);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      if (requestId.current !== currentRequest) {
        return;
      }

      setDays([]);
      setLoadError(
        "Vi klarte ikke å hente ledige tider akkurat nå. Prøv igjen om litt.",
      );
    } finally {
      if (requestId.current === currentRequest) {
        setLoading(false);
      }
    }
  }

  function chooseAdvisor(value: string) {
    const nextId = Number(value) || null;

    setAdvisorId(nextId);
    setCategoryId(null);
    setSelectedSlot(null);
    setDays([]);
    setErrors((current) => ({ ...current, advisorId: "", categoryId: "" }));
  }

  function chooseCategory(value: string) {
    const nextId = Number(value) || null;

    setCategoryId(nextId);
    setSelectedSlot(null);
    setDays([]);
    setErrors((current) => ({ ...current, categoryId: "" }));

    if (advisorId !== null && nextId !== null) {
      void loadAvailability(advisorId, nextId, duration);
    }
  }

  function chooseDuration(minutes: number) {
    setDuration(minutes);
    setSelectedSlot(null);
    setDays([]);

    if (advisorId !== null && categoryId !== null) {
      void loadAvailability(advisorId, categoryId, minutes);
    }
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
            await loadAvailability(advisorId, categoryId, duration);
          }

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

  return (
    <form className="booking-form" onSubmit={submitBooking} noValidate>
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
              ? "Velg en tid som passer. Tidene er i norsk tid."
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

          {loading ? <Paragraph role="status">Henter ledige tider …</Paragraph> : null}

          {!loading &&
          hasSelection &&
          !loadError &&
          daysWithSlots.length === 0 ? (
            <Paragraph>Ingen ledige tider i denne perioden.</Paragraph>
          ) : null}

          {!loading && daysWithSlots.length > 0 ? (
            <div className="slot-days">
              {daysWithSlots.map((day) => (
                <fieldset className="slot-day" key={day.date}>
                  <legend>{formatDateLabel(day.date)}</legend>
                  <div className="slot-options">
                    {day.slots.map((slot) => (
                      <label className="slot-option" key={slot.startAt}>
                        <input
                          type="radio"
                          name="slot"
                          value={slot.startAt}
                          checked={selectedSlot?.startAt === slot.startAt}
                          onChange={() => {
                            setSelectedSlot(slot);
                            setErrors((current) => ({
                              ...current,
                              startAt: "",
                            }));
                          }}
                        />
                        <span className="slot-option__time">
                          kl. {formatTime(new Date(slot.startAt))}
                        </span>
                        <span className="slot-option__meta">
                          {slot.locationName ?? "Sted avklares"}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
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
          <Button type="submit" loading={submitting} disabled={submitting}>
            Send inn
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
