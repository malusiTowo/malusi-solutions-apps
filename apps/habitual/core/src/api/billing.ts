import { resolveOrgTenant } from "@repo/api";
import { billingOverview, openBillingPortal, startCheckout } from "@repo/payments";
import { Effect, Schema } from "effect";
import { HabitualPlans } from "../billing/plans";
import { builder, decodeInput, runEffect } from "./builder";
import {
  BillingOverviewType,
  BillingPlanEnum,
  BillingPortalSessionType,
  CheckoutSessionType,
} from "./types";

/**
 * Organization billing. The organization is always the caller's verified one:
 * no field takes a tenant, a price or a plan state from the client. Mutations
 * need a signed-in member holding `billing:manage` (owners and admins) — the
 * scope here is UX, `requireBillingManager` in `@repo/payments` is the authority.
 */

/** Return URLs are optional; when given they must be on an allow-listed origin. */
const ReturnUrl = Schema.optional(Schema.NullOr(Schema.String.pipe(Schema.maxLength(2048))));

const CreateCheckoutSessionInput = builder.inputType("CreateCheckoutSessionInput", {
  fields: (t) => ({
    plan: t.field({ type: BillingPlanEnum, required: true }),
    successUrl: t.string(),
    cancelUrl: t.string(),
  }),
});

const CreateCheckoutSessionSchema = Schema.Struct({
  // `free` decodes, and is refused by `startCheckout`: no price sells it.
  plan: Schema.Literal(...HabitualPlans),
  successUrl: ReturnUrl,
  cancelUrl: ReturnUrl,
});

const _checkoutShapesAgree: (
  input: typeof CreateCheckoutSessionInput.$inferInput,
) => typeof CreateCheckoutSessionSchema.Type = (input) => input;

const CreateBillingPortalSessionInput = builder.inputType("CreateBillingPortalSessionInput", {
  fields: (t) => ({ returnUrl: t.string() }),
});

const CreateBillingPortalSessionSchema = Schema.Struct({ returnUrl: ReturnUrl });

const _portalShapesAgree: (
  input: typeof CreateBillingPortalSessionInput.$inferInput,
) => typeof CreateBillingPortalSessionSchema.Type = (input) => input;

const parseCheckout = decodeInput(CreateCheckoutSessionSchema);
const parsePortal = decodeInput(CreateBillingPortalSessionSchema);

builder.queryField("billing", (t) =>
  t.withAuth({ org: true }).field({
    type: BillingOverviewType,
    description:
      "The active organization's plan, features and subscription, as synced from Stripe.",
    resolve: (_parent, _args, ctx) =>
      runEffect(ctx, Effect.flatMap(resolveOrgTenant, billingOverview)),
  }),
);

builder.mutationField("createCheckoutSession", (t) =>
  t.withAuth({ $all: { authenticated: true, permission: "billing:manage" } }).field({
    type: CheckoutSessionType,
    description: "Start a Stripe Checkout for a paid plan. Redirect the browser to `url`.",
    args: { input: t.arg({ type: CreateCheckoutSessionInput, required: true }) },
    resolve: (_parent, args, ctx) => runEffect(ctx, startCheckout(parseCheckout(args.input))),
  }),
);

builder.mutationField("createBillingPortalSession", (t) =>
  t.withAuth({ $all: { authenticated: true, permission: "billing:manage" } }).field({
    type: BillingPortalSessionType,
    description: "Open the Stripe customer portal to change or cancel the plan.",
    args: { input: t.arg({ type: CreateBillingPortalSessionInput }) },
    resolve: (_parent, args, ctx) =>
      runEffect(ctx, openBillingPortal(parsePortal(args.input ?? {}))),
  }),
);
