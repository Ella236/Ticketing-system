/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as auth from "../auth.js";
import type * as chat from "../chat.js";
import type * as coreBanking from "../coreBanking.js";
import type * as crons from "../crons.js";
import type * as cuAccess from "../cuAccess.js";
import type * as delivery from "../delivery.js";
import type * as email from "../email.js";
import type * as http from "../http.js";
import type * as jobs from "../jobs.js";
import type * as monitoring from "../monitoring.js";
import type * as notifications from "../notifications.js";
import type * as operations from "../operations.js";
import type * as tickets from "../tickets.js";
import type * as twoStep from "../twoStep.js";
import type * as users from "../users.js";
import type * as workspace from "../workspace.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  auth: typeof auth;
  chat: typeof chat;
  coreBanking: typeof coreBanking;
  crons: typeof crons;
  cuAccess: typeof cuAccess;
  delivery: typeof delivery;
  email: typeof email;
  http: typeof http;
  jobs: typeof jobs;
  monitoring: typeof monitoring;
  notifications: typeof notifications;
  operations: typeof operations;
  tickets: typeof tickets;
  twoStep: typeof twoStep;
  users: typeof users;
  workspace: typeof workspace;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
