"use client";

import {
  Button,
  Dialog,
  Heading,
  Paragraph,
  Textfield,
} from "@digdir/designsystemet-react";
import {
  Calendar,
  CheckCircle,
  NavArrowRight,
  Phone,
} from "iconoir-react";
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import type { BookingLifecycleState } from "@/lib/bookingState";
import { contact } from "@/lib/site";

type BookingActionsProps = {
  token: string;
  initialState: BookingLifecycleState;
  cancelDeadlineHours: number;
  /** True when the page was reached with ?ny=1 right after booking. */
  showNewConfirmation: boolean;
};

type CancelResponse = {
  error?: string;
};

const CALENDAR_PATH = "/api/bookings/";

/** Calendar file for the personal booking. */
function calendarHref(token: string): string {
  return `${CALENDAR_PATH}${encodeURIComponent(token)}/calendar.ics`;
}

function cancelErrorMessage(error?: string): string {
  switch (error) {
    case "tooLate":
      return "Det er for sent å avbestille her. Kontakt skolen på telefon.";
    case "alreadyCancelled":
      return "Timen er allerede avbestilt eller endret.";
    case "notFound":
      return "Vi fant ikke timen. Lenken kan være utløpt.";
    default:
      return "Vi klarte ikke å avbestille timen. Prøv igjen om et øyeblikk.";
  }
}

export function BookingActions({
  token,
  initialState,
  cancelDeadlineHours,
  showNewConfirmation,
}: BookingActionsProps) {
  const [state, setState] = useState<BookingLifecycleState>(initialState);
  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  async function submitCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCancelError(null);
    setCancelling(true);

    try {
      const response = await fetch(
        `/api/bookings/${encodeURIComponent(token)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        },
      );
      const data = (await response.json()) as CancelResponse;

      if (!response.ok) {
        setCancelError(cancelErrorMessage(data.error));
        return;
      }

      setReason("");
      setState("cancelled");
      dialogRef.current?.close();
    } catch {
      setCancelError("Vi fikk ikke kontakt med tjenesten. Prøv igjen.");
    } finally {
      setCancelling(false);
    }
  }

  if (state === "cancelled") {
    return (
      <>
        <div className="status-banner" role="status">
          <CheckCircle width={24} height={24} aria-hidden="true" />
          <p>Timen er avbestilt.</p>
        </div>
        <Paragraph>
          Du får en bekreftelse på e-post. Har du ombestemt deg, kan du bestille
          en ny time.
        </Paragraph>
        <div className="button-row">
          <Button asChild>
            <Link href="/#bestill">
              Bestill ny time
              <NavArrowRight width={18} height={18} aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </>
    );
  }

  if (state === "replaced") {
    return (
      <div className="notice">
        <p className="notice__title">Timen er endret</p>
        <p>
          Denne timen er endret til en ny tid. Sjekk e-posten din for den nye
          lenken.
        </p>
      </div>
    );
  }

  if (state === "completed") {
    return (
      <div className="notice">
        <p className="notice__title">Timen er gjennomført</p>
        <p>Denne timen er gjennomført.</p>
      </div>
    );
  }

  const canChange = state === "upcoming";

  return (
    <>
      {showNewConfirmation && canChange ? (
        <div className="status-banner" role="status">
          <CheckCircle width={24} height={24} aria-hidden="true" />
          <p>Timen din er booket. Du får en bekreftelse på e-post.</p>
        </div>
      ) : null}

      {state === "locked" ? (
        <div className="notice">
          <p>
            Det er for sent å endre eller avbestille her. Kontakt skolen på
            telefon{" "}
            <a className="text-link" href={contact.phoneHref}>
              <Phone width={16} height={16} aria-hidden="true" />
              {contact.phone}
            </a>
            .
          </p>
        </div>
      ) : null}

      <div className="button-row">
        <Button asChild>
          <a href={calendarHref(token)} download="veiledning.ics">
            <Calendar width={18} height={18} aria-hidden="true" />
            Legg til i kalender
          </a>
        </Button>

        {canChange ? (
          <>
            <Button asChild variant="secondary">
              <Link href={`/?erstatter=${encodeURIComponent(token)}#bestill`}>
                Endre time
              </Link>
            </Button>
            <Button
              type="button"
              variant="secondary"
              command="show-modal"
              commandfor="cancel-booking-dialog"
            >
              Avbestill time
            </Button>
          </>
        ) : null}
      </div>

      {canChange ? (
        <Paragraph data-size="sm">
          Du kan endre eller avbestille frem til {cancelDeadlineHours} timer før.
        </Paragraph>
      ) : null}

      {canChange ? (
        <Dialog
          ref={dialogRef}
          id="cancel-booking-dialog"
          closeButton="Lukk"
          onClose={() => setCancelError(null)}
        >
          <form className="dialog-form" onSubmit={submitCancel} noValidate>
            <Heading level={2} data-size="sm">
              Avbestill time?
            </Heading>
            <Paragraph>
              Er du sikker på at du vil avbestille timen? Du kan bestille en ny
              time senere.
            </Paragraph>

            <Textfield
              id="cancel-reason"
              label="Årsak (valgfritt)"
              multiline
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />

            {cancelError ? (
              <Paragraph data-size="sm" data-color="danger" role="alert">
                {cancelError}
              </Paragraph>
            ) : null}

            <div className="dialog-actions">
              <Button
                type="button"
                variant="secondary"
                command="close"
                commandfor="cancel-booking-dialog"
                disabled={cancelling}
              >
                Avbryt
              </Button>
              <Button
                type="submit"
                data-color="danger"
                loading={cancelling}
                disabled={cancelling}
              >
                Avbestill
              </Button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
