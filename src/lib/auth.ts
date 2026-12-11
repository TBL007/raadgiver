import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import * as schema from "@/db/schema";
import { db } from "@/lib/db";
import { sendOtpEmail } from "@/lib/mail";
import { consumeOtpSend } from "@/lib/otpRateLimit";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.APP_BASE_URL,
  database: drizzleAdapter(db, {
    provider: "mysql",
    schema,
  }),
  user: {
    additionalFields: {
      role: {
        type: ["advisor", "admin"],
        required: true,
        defaultValue: "advisor",
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 60,
  },
  rateLimit: {
    // Enabled in development too, so the limits are exercised before deploy.
    enabled: true,
    window: 10,
    max: 100,
    customRules: {
      "/email-otp/send-verification-otp": { window: 60, max: 3 },
    },
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      // No public sign-up: unknown addresses get the same success response as
      // known ones, and the callback is only reached for existing users.
      disableSignUp: true,
      storeOTP: "hashed",
      allowedAttempts: 5,
      async sendVerificationOTP({ email, otp }) {
        // The per-email limit complements Better Auth's per-IP limit.
        if (!consumeOtpSend(email)) {
          console.warn("[auth] Login code request limited for an address");
          return;
        }

        // Never await the send: an existing and an unknown address must look
        // the same from the outside. Login codes are sent directly and never
        // stored in emailOutbox.
        void sendOtpEmail(email, otp).catch((error: unknown) => {
          console.error(
            "[auth] Failed to send login code:",
            error instanceof Error ? error.message : "Unknown error",
          );
        });
      },
    }),
    // Must be the last plugin so cookies set by other plugins are forwarded.
    nextCookies(),
  ],
});
