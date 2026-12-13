import "server-only";
import type { EmailType } from "@/db/schema";
import { contact, SCHOOL_NAME } from "@/lib/site";
import { formatDateTime } from "@/lib/time";

export type EmailRecipientRole = "student" | "advisor";

export type BookingEmailDetails = {
  type: EmailType;
  recipientRole?: EmailRecipientRole;
  studentName: string;
  advisorName: string;
  categoryName: string | null;
  startAt: Date;
  endAt: Date;
  durationMinutes: number;
  locationName: string;
  locationAddress: string;
  reason: string | null;
  /** Optional reason the student gave when cancelling. */
  cancellationReason?: string | null;
  manageUrl: string;
};

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

const SUBJECTS: Record<EmailType, string> = {
  confirmation: "Bekreftelse på veiledningstime",
  changed: "Veiledningstimen din er endret",
  cancelled: "Veiledningstimen er avbestilt",
  reminder: "Påminnelse om veiledningstime",
  locationChanged: "Nytt sted for veiledningstimen",
};

const PROTOTYPE_NOTICE = "Dette er en prototype laget som skoleoppgave.";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function multilineHtml(value: string): string {
  return escapeHtml(value).replaceAll("\n", "<br />");
}

function introduction(
  type: EmailType,
  role: EmailRecipientRole,
  studentName: string,
): string {
  if (role === "advisor") {
    switch (type) {
      case "cancelled":
        return `Timen med ${studentName} er avbestilt.`;
      case "changed":
        return `Timen med ${studentName} er endret til en ny tid.`;
      case "confirmation":
        return `Du har fått en ny time med ${studentName}.`;
      case "reminder":
        return `Påminnelse om timen med ${studentName}.`;
      case "locationChanged":
        return `Stedet for timen med ${studentName} er endret.`;
    }
  }

  switch (type) {
    case "confirmation":
      return "Timen din er booket. Under ser du detaljene.";
    case "changed":
      return "Timen din er endret til en ny tid.";
    case "cancelled":
      return "Timen din er avbestilt.";
    case "reminder":
      return "Dette er en påminnelse om timen din.";
    case "locationChanged":
      return "Stedet for timen er endret. Under ser du det nye stedet.";
  }
}

function detailLines(details: BookingEmailDetails): { label: string; value: string }[] {
  const lines = [
    { label: "Tid", value: formatDateTime(details.startAt) },
    { label: "Lengde", value: `${details.durationMinutes} minutter` },
    { label: "Rådgiver", value: details.advisorName },
    { label: "Kategori", value: details.categoryName ?? "Ikke angitt" },
    {
      label: "Sted",
      value: `${details.locationName}, ${details.locationAddress}`,
    },
  ];

  if (details.reason) {
    lines.push({ label: "Grunn", value: details.reason });
  }

  if (details.cancellationReason) {
    lines.push({ label: "Årsak til avbestilling", value: details.cancellationReason });
  }

  return lines;
}

function plainText(details: BookingEmailDetails): string {
  const role = details.recipientRole ?? "student";
  const greeting =
    role === "student" ? `Hei ${details.studentName}!` : "Hei!";
  const lines = [
    greeting,
    "",
    introduction(details.type, role, details.studentName),
    "",
    ...detailLines(details).map((line) => `${line.label}: ${line.value}`),
    "",
    `Se, endre eller avbestill: ${details.manageUrl}`,
    "",
    `Trenger du hjelp? Ring skolen på ${contact.phone}.`,
    "",
    PROTOTYPE_NOTICE,
    "",
    SCHOOL_NAME,
  ];

  return lines.join("\n");
}

function html(details: BookingEmailDetails): string {
  const role = details.recipientRole ?? "student";
  const greeting =
    role === "student" ? `Hei ${escapeHtml(details.studentName)}!` : "Hei!";
  const rows = detailLines(details)
    .map(
      (line) =>
        `<li style="margin:0 0 8px;"><strong>${escapeHtml(line.label)}:</strong> ${multilineHtml(line.value)}</li>`,
    )
    .join("");

  return [
    "<!doctype html>",
    '<html lang="nb">',
    "<body style=\"margin:0;padding:24px;background:#f6f8f7;color:#3d4543;font-family:Roboto,Arial,sans-serif;line-height:1.5;\">",
    '<div style="max-width:560px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #cfd2d3;border-radius:8px;">',
    `<h1 style="margin:0 0 16px;font-family:'Roboto Slab',Georgia,serif;font-size:24px;line-height:1.3;color:#005850;">${escapeHtml(SUBJECTS[details.type])}</h1>`,
    `<p style="margin:0 0 8px;">${greeting}</p>`,
    `<p style="margin:0 0 16px;">${multilineHtml(introduction(details.type, role, details.studentName))}</p>`,
    `<ul style="margin:0 0 20px;padding:0;list-style:none;">${rows}</ul>`,
    `<p style="margin:0 0 20px;"><a href="${escapeHtml(details.manageUrl)}" style="display:inline-block;padding:12px 18px;background:#005850;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Se, endre eller avbestill</a></p>`,
    `<p style="margin:0 0 20px;">Trenger du hjelp? Ring skolen på <a href="${escapeHtml(contact.phoneHref)}" style="color:#005850;">${escapeHtml(contact.phone)}</a>.</p>`,
    `<p style="margin:0;font-size:12px;color:#6f7271;">${escapeHtml(PROTOTYPE_NOTICE)}</p>`,
    "</div>",
    "</body>",
    "</html>",
  ].join("");
}

/** Renders the full Norwegian email for one booking and one recipient role. */
export function renderBookingEmail(details: BookingEmailDetails): RenderedEmail {
  return {
    subject: SUBJECTS[details.type],
    html: html(details),
    text: plainText(details),
  };
}
