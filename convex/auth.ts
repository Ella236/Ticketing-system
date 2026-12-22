import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { Email } from "@convex-dev/auth/providers/Email";
import { byId } from "./access";
import type { MutationCtx } from "./_generated/server";
import { sendEmail } from "./email";
import { ConvexError } from "convex/values";

const recovery = Email({
  id: "password-reset",
  maxAge: 900,
  async sendVerificationRequest({ identifier, token }) {
    const result = await sendEmail(
      identifier,
      "IssuDesk password reset",
      `Your IssuDesk verification code is ${token}. It expires in 15 minutes.`,
    );
    if (result === "unconfigured")
      throw new ConvexError(
        "Password recovery email is unavailable. Contact your workspace administrator.",
      );
    if (result !== "sent") throw new ConvexError("Could not send the recovery email.");
  },
});

const verify = Email({
  id: "verify-email",
  maxAge: 900,
  async sendVerificationRequest({ identifier, token }) {
    const result = await sendEmail(
      identifier,
      "Verify your IssuDesk account",
      `Your IssuDesk email verification code is ${token}. It expires in 15 minutes.`,
    );
    if (result !== "sent") throw new ConvexError("Could not send the email verification code.");
  },
});

export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  callbacks: {
    async afterUserCreatedOrUpdated(ctx, { profile, existingUserId }) {
      if (existingUserId || process.env.AUTH_INVITE_ONLY !== "true") return;
      const email = profile.email;
      if (typeof email !== "string") throw new ConvexError("An invited email is required.");
      const typedCtx = ctx as MutationCtx;
      const invitation = await typedCtx.db
        .query("profiles")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (invitation?.status !== "Pending" && email !== process.env.AUTH_BOOTSTRAP_EMAIL)
        throw new ConvexError("Contact an administrator for a workspace invitation.");
    },
    async beforeSessionCreation(ctx, { userId }) {
      const user = await byId(ctx as MutationCtx, "profiles", userId);
      if (user?.status === "Deactivated") throw new ConvexError("Your account is deactivated.");
    },
  },
  providers: [
    Password({
      reset: recovery,
      verify: process.env.AUTH_VERIFY_EMAIL === "true" ? verify : undefined,
      validatePasswordRequirements(password) {
        if (typeof password !== "string" || password.length < 8 || password.length > 128)
          throw new ConvexError("Use between 8 and 128 characters for your password.");
      },
      profile(params) {
        const email = String(params.email ?? "")
          .trim()
          .toLowerCase();
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          throw new ConvexError("Enter a valid email.");
        return {
          email,
          ...(typeof params.name === "string" ? { name: params.name.trim().slice(0, 100) } : {}),
        };
      },
    }),
  ],
});
