import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import * as schema from "@/db/schema";
import { db } from "@/lib/db";
import { sendOtpEmail } from "@/lib/mail";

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
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 60 * 10,
      disableSignUp: true,
      storeOTP: "hashed",
      allowedAttempts: 5,
      async sendVerificationOTP({ email, otp }) {
        await sendOtpEmail(email, otp);
      },
    }),
    // Must be the last plugin so cookies set by other plugins are forwarded.
    nextCookies(),
  ],
});
