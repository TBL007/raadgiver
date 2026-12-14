import "server-only";
import { createTransport, type Mail } from "nodemailer";

export type MailAttachment = {
  filename: string;
  content: string | Buffer;
  contentType?: string;
};

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: MailAttachment[];
};

type MailContent = {
  subject: string;
  text: string;
  html: string;
};

let transporter: Mail | undefined;

function getTransporter(): Mail | null {
  const user = process.env.GMAIL_USER;
  const password = process.env.GMAIL_APP_PASSWORD;

  if (!user || !password) {
    return null;
  }

  if (!transporter) {
    // One pooled transporter for the whole process. The timeouts make SMTP
    // problems fail fast instead of hanging the caller.
    transporter = createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user, pass: password },
      pool: true,
      maxConnections: 3,
      maxMessages: 50,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }

  return transporter;
}

/**
 * Sends one email. In development the full content is logged as a fallback,
 * so the app works without Gmail credentials on a local machine.
 */
export async function sendMail(message: MailMessage): Promise<boolean> {
  const isDevelopment = process.env.NODE_ENV !== "production";

  if (isDevelopment) {
    console.info("[mail] Outgoing message", {
      to: message.to,
      subject: message.subject,
      text: message.text,
    });
  }

  const client = getTransporter();

  if (!client) {
    if (isDevelopment) {
      console.info("[mail] Gmail credentials missing, using console output");
      return false;
    }

    throw new Error("GMAIL_USER and GMAIL_APP_PASSWORD must be set");
  }

  await client.sendMail({
    from: process.env.GMAIL_USER,
    to: message.to,
    subject: message.subject,
    text: message.text,
    html: message.html,
    attachments: message.attachments,
  });

  return true;
}

/**
 * SMTP login failures and Gmail's daily sending limit are not per-message
 * problems. The outbox stops the run and leaves the rows pending instead of
 * burning their retries.
 */
export function isFatalSmtpError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const details = error as {
    code?: unknown;
    responseCode?: unknown;
    response?: unknown;
    message?: unknown;
  };

  if (details.code === "EAUTH" || details.responseCode === 535) {
    return true;
  }

  const text = [
    typeof details.response === "string" ? details.response : "",
    typeof details.message === "string" ? details.message : "",
  ]
    .join(" ")
    .toLowerCase();

  if (
    text.includes("username and password not accepted") ||
    text.includes("invalid login") ||
    text.includes("authentication failed")
  ) {
    return true;
  }

  return (
    text.includes("daily user sending limit") ||
    text.includes("sending limit exceeded") ||
    (details.responseCode === 550 && text.includes("limit"))
  );
}

function buildOtpEmail(otp: string): MailContent {
  const subject = "Påloggingskode for rådgivertimen";

  const text = [
    "Hei!",
    "",
    `Påloggingskoden din er: ${otp}`,
    "",
    "Koden er gyldig i 10 minutter og kan bare brukes én gang.",
    "Har du ikke bedt om koden, kan du se bort fra denne e-posten.",
    "",
    "Hilsen rådgivningstjenesten",
  ].join("\n");

  const html = [
    "<!doctype html>",
    '<html lang="nb">',
    "<body>",
    "<p>Hei!</p>",
    "<p>Påloggingskoden din er:</p>",
    `<p style="font-size: 1.5rem; font-weight: 700; letter-spacing: 0.2em;">${otp}</p>`,
    "<p>Koden er gyldig i 10 minutter og kan bare brukes én gang.</p>",
    "<p>Har du ikke bedt om koden, kan du se bort fra denne e-posten.</p>",
    "<p>Hilsen rådgivningstjenesten</p>",
    "</body>",
    "</html>",
  ].join("");

  return { subject, text, html };
}

/** Sends the one-time login code. The code appears in the dev console. */
export async function sendOtpEmail(to: string, otp: string): Promise<void> {
  const content = buildOtpEmail(otp);

  await sendMail({
    to,
    subject: content.subject,
    text: content.text,
    html: content.html,
  });
}
