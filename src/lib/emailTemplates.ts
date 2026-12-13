import type { EmailType } from "@/db/schema";
import { buildBookingIcs } from "@/lib/ics";
import { contact, SCHOOL_NAME } from "@/lib/site";
import { formatDateTime } from "@/lib/time";

export type EmailRecipientRole = "student" | "advisor";

export type EmailRenderContext = {
  bookingId: string;
  sequence: number;
  recipientRole: EmailRecipientRole;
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
  /**
   * Null when the booking predates TOKEN_ENCRYPTION_KEY or the stored token
   * cannot be decrypted. The email then points to the original confirmation.
   */
  manageUrl: string | null;
};

export type EmailAttachment = {
  filename: string;
  content: string;
  contentType?: string;
};

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
  attachments: EmailAttachment[];
};

const SUBJECTS: Record<EmailType, string> = {
  confirmation: "Bekreftelse på veiledningstime",
  changed: "Veiledningstimen din er endret",
  cancelled: "Veiledningstimen er avbestilt",
  reminder: "Påminnelse om veiledningstime",
  locationChanged: "Nytt sted for veiledningstimen",
};

const PROTOTYPE_NOTICE = "Dette er en prototype laget som skoleoppgave.";

const LINK_LABELS: Record<EmailType, string> = {
  confirmation: "Se, endre eller avbestill",
  changed: "Se, endre eller avbestill",
  reminder: "Se, endre eller avbestill",
  locationChanged: "Se, endre eller avbestill",
  cancelled: "Bestill ny time",
};

const MISSING_LINK_TEXT = "Bruk lenken i bekreftelsen din.";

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

function detailLines(
  context: EmailRenderContext,
): { label: string; value: string }[] {
  const lines = [
    { label: "Tid", value: formatDateTime(context.startAt) },
    { label: "Lengde", value: `${context.durationMinutes} minutter` },
    { label: "Rådgiver", value: context.advisorName },
    { label: "Kategori", value: context.categoryName ?? "Ikke angitt" },
    {
      label: "Sted",
      value: `${context.locationName}, ${context.locationAddress}`,
    },
  ];

  if (context.reason) {
    lines.push({ label: "Grunn", value: context.reason });
  }

  if (context.cancellationReason) {
    lines.push({
      label: "Årsak til avbestilling",
      value: context.cancellationReason,
    });
  }

  return lines;
}

function plainText(type: EmailType, context: EmailRenderContext): string {
  const role = context.recipientRole;
  const greeting =
    role === "student" ? `Hei ${context.studentName}!` : "Hei!";
  const linkLine = context.manageUrl
    ? `${LINK_LABELS[type]}: ${context.manageUrl}`
    : MISSING_LINK_TEXT;
  const lines = [
    greeting,
    "",
    introduction(type, role, context.studentName),
    "",
    ...detailLines(context).map((line) => `${line.label}: ${line.value}`),
    "",
    linkLine,
    "",
    `Trenger du hjelp? Ring skolen på ${contact.phone}.`,
    "",
    PROTOTYPE_NOTICE,
    "",
    SCHOOL_NAME,
  ];

  return lines.join("\n");
}

function html(type: EmailType, context: EmailRenderContext): string {
  const role = context.recipientRole;
  const greeting =
    role === "student" ? `Hei ${escapeHtml(context.studentName)}!` : "Hei!";
  const rows = detailLines(context)
    .map(
      (line) =>
        `<li style="margin:0 0 8px;"><strong>${escapeHtml(line.label)}:</strong> ${multilineHtml(line.value)}</li>`,
    )
    .join("");
  const linkBlock = context.manageUrl
    ? `<p style="margin:0 0 20px;"><a href="${escapeHtml(context.manageUrl)}" style="display:inline-block;padding:12px 18px;background:#005850;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">${LINK_LABELS[type]}</a></p>`
    : `<p style="margin:0 0 20px;">${MISSING_LINK_TEXT}</p>`;

  return [
    "<!doctype html>",
    '<html lang="nb">',
    "<body style=\"margin:0;padding:24px;background:#f6f8f7;color:#3d4543;font-family:Roboto,Arial,sans-serif;line-height:1.5;\">",
    '<div style="max-width:560px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #cfd2d3;border-radius:8px;">',
    `<h1 style="margin:0 0 16px;font-family:'Roboto Slab',Georgia,serif;font-size:24px;line-height:1.3;color:#005850;">${escapeHtml(SUBJECTS[type])}</h1>`,
    `<p style="margin:0 0 8px;">${greeting}</p>`,
    `<p style="margin:0 0 16px;">${multilineHtml(introduction(type, role, context.studentName))}</p>`,
    `<ul style="margin:0 0 20px;padding:0;list-style:none;">${rows}</ul>`,
    linkBlock,
    `<p style="margin:0 0 20px;">Trenger du hjelp? Ring skolen på <a href="${escapeHtml(contact.phoneHref)}" style="color:#005850;">${escapeHtml(contact.phone)}</a>.</p>`,
    `<p style="margin:0;font-size:12px;color:#6f7271;">${escapeHtml(PROTOTYPE_NOTICE)}</p>`,
    "</div>",
    "</body>",
    "</html>",
  ].join("");
}

function attachmentsFor(
  type: EmailType,
  context: EmailRenderContext,
): EmailAttachment[] {
  if (
    type !== "confirmation" &&
    type !== "changed" &&
    type !== "cancelled" &&
    type !== "locationChanged"
  ) {
    return [];
  }

  const ics = buildBookingIcs({
    bookingId: context.bookingId,
    sequence: context.sequence,
    startAt: context.startAt,
    endAt: context.endAt,
    advisorName: context.advisorName,
    categoryName: context.categoryName,
    locationName: context.locationName,
    locationAddress: context.locationAddress,
    reason: context.reason,
    manageUrl: context.manageUrl,
    cancelled: type === "cancelled",
  });

  return [
    {
      filename: "veiledning.ics",
      content: ics,
      contentType: "text/calendar; charset=utf-8",
    },
  ];
}

/**
 * Renders the full Norwegian email for one booking and one recipient role.
 * Called by the outbox worker when the message is actually sent, so no email
 * text or personal link is stored in the database.
 */
export function renderEmail(
  type: EmailType,
  context: EmailRenderContext,
): RenderedEmail {
  return {
    subject: SUBJECTS[type],
    html: html(type, context),
    text: plainText(type, context),
    attachments: attachmentsFor(type, context),
  };
}
