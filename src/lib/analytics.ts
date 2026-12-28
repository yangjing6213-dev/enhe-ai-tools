import type { Prisma } from "@prisma/client";
import { headers } from "next/headers";
import {
  getPageViewEventName,
} from "@/lib/analytics-client";
import {
  analyticsEventNames,
  clientAnalyticsEventNames,
  clientWritableAnalyticsEventNames,
  isAnalyticsEventName,
  isClientAnalyticsEventName,
  isClientWritableAnalyticsEvent,
  isClientWritableAnalyticsEventName,
  isSeoAuditAnalyticsEventName,
  seoAuditEventNames,
  serverOnlyAnalyticsEventNames,
  type AnalyticsEventName,
  type ClientAnalyticsEventName,
  type SeoAuditAnalyticsEventName,
} from "@/lib/analytics-event-registry";
import {
  parseAnalyticsAttribution,
  parseAnalyticsAttributionCookieValue,
  sanitizeAnalyticsClientPayload,
  type AnalyticsAttributionPayload,
} from "@/lib/analytics-client-payload";
import { prisma } from "@/lib/db";

export {
  analyticsEventNames,
  clientAnalyticsEventNames,
  clientWritableAnalyticsEventNames,
  getPageViewEventName,
  isAnalyticsEventName,
  isClientAnalyticsEventName,
  isClientWritableAnalyticsEvent,
  isClientWritableAnalyticsEventName,
  isSeoAuditAnalyticsEventName,
  seoAuditEventNames,
  serverOnlyAnalyticsEventNames,
};
export type {
  AnalyticsEventName,
  ClientAnalyticsEventName,
  SeoAuditAnalyticsEventName,
};

export const analyticsFunnelSteps = [
  "visit_home",
  "view_tool",
  "click_open_vip",
  "create_order",
  "purchase_completed",
  "refund_request_submitted",
] as const;

export const organicConversionFunnelSteps = [
  "seo_landing_view",
  "content_to_product_click",
  "view_tool",
  "product_purchase_cta_click",
  "begin_checkout",
  "create_order",
  "purchase_completed",
] as const;

export const productEngagementEventNames = [
  "content_to_product_click",
  "product_purchase_cta_click",
  "product_use_cta_click",
  "begin_checkout",
  "product_download_click",
] as const;

export const seoAuditFunnelSteps = [
  "seo_audit_landing_view",
  "seo_audit_submitted",
  "seo_audit_completed",
  "seo_audit_paywall_viewed",
  "seo_audit_checkout_started",
  "seo_audit_purchased",
  "seo_audit_report_downloaded",
] as const;

export type SeoAuditFunnelEventName = (typeof seoAuditFunnelSteps)[number];

export type AnalyticsCorrelationContext = {
  clientId?: string;
  sessionId?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  offerId?: string;
  orderId?: string;
};

export type AnalyticsNetworkContext = {
  ip: string | null;
  userAgent: string | null;
};

export type AnalyticsFunnelInput = {
  eventName: string;
  count: number;
};

export type AnalyticsFunnelRow = {
  eventName: (typeof analyticsFunnelSteps)[number];
  count: number;
  conversionRate: number;
};

type ClientMetadataRule =
  | { type: "string"; maxLength: number; pattern?: RegExp }
  | { type: "integer"; minimum: number; maximum: number };

const identifierPattern = /^[A-Za-z0-9._:-]+$/;
const slugPattern = /^[A-Za-z0-9._/-]+$/;
const hostPattern = /^[A-Za-z0-9.-]+$/;
const safeAttributionPattern = /^[\p{L}\p{N} ._~:+/-]+$/u;
const localePattern = /^(?:zh|en)$/;
const clientMetadataMaxKeys = 10;
const clientMetadataMaxBytes = 2_048;

const clientMetadataRules: Partial<
  Record<AnalyticsEventName, Record<string, ClientMetadataRule>>
> = {
  click_open_vip: {
    placement: stringRule(80, identifierPattern),
  },
  search_ai_news: {
    locale: stringRule(2, localePattern),
    category: stringRule(80, slugPattern),
    tag: stringRule(80, slugPattern),
    sort: stringRule(40, identifierPattern),
    intent: stringRule(6, /^(?:query|filter)$/),
  },
  view_site_search_results: {
    locale: stringRule(2, localePattern),
    resultCount: { type: "integer", minimum: 0, maximum: 1_000_000 },
  },
  click_site_search_result: {
    category: stringRule(40, identifierPattern),
  },
  seo_landing_view: {
    locale: stringRule(2, localePattern),
    landingPath: stringRule(300, /^\/[^\s?#]*$/),
    contentType: stringRule(80, identifierPattern),
    source: stringRule(80, safeAttributionPattern),
    trafficMedium: stringRule(80, safeAttributionPattern),
    searchEngine: stringRule(80, identifierPattern),
    referrerHost: stringRule(253, hostPattern),
    utmSource: stringRule(120, safeAttributionPattern),
    utmMedium: stringRule(120, safeAttributionPattern),
    utmCampaign: stringRule(160, safeAttributionPattern),
    utmTerm: stringRule(160, safeAttributionPattern),
    utmContent: stringRule(160, safeAttributionPattern),
  },
  home_free_claim_cta_click: actionMetadataRules(),
  home_hot_ai_tools_cta_click: actionMetadataRules(),
  home_entry_click: {
    ...actionMetadataRules(),
    surface: stringRule(80, identifierPattern),
  },
  validation_ai_prompt_kit_cta_click: {
    surface: stringRule(80, identifierPattern),
  },
  validation_faceswap_cta_click: {
    surface: stringRule(80, identifierPattern),
  },
  validation_ai_video_cta_click: {
    surface: stringRule(80, identifierPattern),
  },
  seo_audit_paywall_viewed: {
    offerCount: {
      type: "integer",
      minimum: 0,
      maximum: 100,
    },
    placement: stringRule(80, identifierPattern),
  },
  seo_audit_prompt_copied: {
    promptId: stringRule(128, identifierPattern),
  },
};

export function sanitizeClientAnalyticsMetadata(
  eventName: AnalyticsEventName,
  metadata: Record<string, unknown> | null | undefined,
) {
  const globallySanitized =
    sanitizeAnalyticsClientPayload({ eventName, metadata: metadata ?? undefined })
      .metadata ?? {};
  const rules = clientMetadataRules[eventName];
  if (!rules) return globallySanitized;
  if (!metadata) return {};

  const sanitized: Record<string, unknown> = {};
  const globallyPreservedKeys = [
    "sessionId",
    "landingId",
    "firstLandingPath",
    "referrer",
    "referrerHost",
    "attribution",
  ];
  for (const key of globallyPreservedKeys) {
    if (globallySanitized[key] !== undefined) {
      sanitized[key] = globallySanitized[key];
    }
  }
  let acceptedKeys = 0;
  for (const [key, rule] of Object.entries(rules)) {
    const value = sanitizeClientMetadataValue(metadata[key], rule);
    if (value === undefined) continue;
    sanitized[key] = value;
    if (++acceptedKeys === clientMetadataMaxKeys) break;
  }

  return serializedByteLength(sanitized) <= clientMetadataMaxBytes
    ? sanitized
    : {};
}

export function buildAnalyticsEventMetadata(input: {
  eventName: AnalyticsEventName;
  trust: "client" | "server";
  metadata?: Record<string, unknown> | null;
  context?: AnalyticsCorrelationContext | null;
}) {
  const metadata =
    input.trust === "client"
      ? sanitizeClientAnalyticsMetadata(input.eventName, input.metadata)
      : { ...(input.metadata ?? {}) };
  for (const key of [
    "eventTrust",
    "product",
    "clientId",
    "offerId",
    "orderId",
  ]) {
    delete metadata[key];
  }

  const context = normalizeAnalyticsCorrelationContext(
    input.context,
    input.trust,
  );
  return {
    ...metadata,
    ...(isSeoAuditAnalyticsEventName(input.eventName)
      ? { product: "seo_geo_audit", eventTrust: input.trust }
      : {}),
    ...(input.eventName === "purchase_completed" || input.eventName === "registration_completed"
      ? { eventTrust: input.trust }
      : {}),
    ...context,
  };
}

export function buildAnalyticsFunnel(
  rows: AnalyticsFunnelInput[],
): AnalyticsFunnelRow[] {
  const counts = new Map(rows.map((row) => [row.eventName, row.count]));
  return analyticsFunnelSteps.map((eventName, index) => {
    const count = counts.get(eventName) ?? 0;
    const previousCount =
      index === 0
        ? count
        : (counts.get(analyticsFunnelSteps[index - 1]) ?? 0);
    return {
      eventName,
      count,
      conversionRate:
        index === 0
          ? count > 0
            ? 100
            : 0
          : previousCount > 0
            ? Math.round((count / previousCount) * 100)
            : 0,
    };
  });
}

export function isMissingAnalyticsStorageError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; meta?: { table?: unknown } };
  return (
    candidate.code === "P2021" &&
    typeof candidate.meta?.table === "string" &&
    candidate.meta.table.includes("analytics_events")
  );
}

export async function trackAnalyticsEvent(input: {
  eventName: AnalyticsEventName;
  path?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  userId?: string | null;
  metadata?: Record<string, unknown> | null;
  context?: AnalyticsCorrelationContext | null;
  networkContext?: AnalyticsNetworkContext;
}) {
  if (input.eventName === "purchase_completed" && input.metadata?.isTestData === true) return;
  const networkContext = await resolveAnalyticsNetworkContext(
    input.networkContext,
  );
  try {
    const attribution = await resolveServerAnalyticsAttribution(input);
    const metadata = mergeAnalyticsAttribution(input.metadata, attribution);
    const data = {
      eventName: input.eventName,
      path: input.path,
      entityType: input.entityType,
      entityId: input.entityId,
      userId: input.userId,
      metadata: toPrismaJson(
        buildAnalyticsEventMetadata({
          eventName: input.eventName,
          trust: "server",
          metadata,
          context: input.context,
        }),
      ),
      ip: networkContext.ip,
      userAgent: networkContext.userAgent,
    };
    if (input.eventName === "purchase_completed" || input.eventName === "registration_completed") {
      const entityType = input.eventName === "purchase_completed" ? "order" : "user";
      if (input.entityType !== entityType || !input.entityId) {
        throw new Error("COMPLETION_EVENT_REQUIRES_ENTITY");
      }
      // The primary key makes concurrent/replayed writes for one entity idempotent.
      const id = `${input.eventName}:${input.entityId}`;
      await prisma.analyticsEvent.upsert({
        where: { id },
        create: { id, ...data },
        update: {},
      });
    } else {
      await prisma.analyticsEvent.create({ data });
    }
  } catch (error) {
    if (isMissingAnalyticsStorageError(error)) {
      console.warn(
        "[analytics] analytics_events table is missing; event skipped",
      );
      return;
    }
    console.error("[analytics] failed to track event", error);
  }
}

const attributionCookieName = "enhe_analytics_attribution";
const orderAttributionEventNames = [
  "create_order",
  "payment_proof_submitted",
  "payment_review_approved",
  "purchase_completed",
  "payment_review_rejected",
  "order_receipt_submitted",
  "refund_request_submitted",
] as const;

async function resolveServerAnalyticsAttribution(input: {
  eventName: AnalyticsEventName;
  entityType?: string | null;
  entityId?: string | null;
  networkContext?: AnalyticsNetworkContext;
}) {
  const previousOrderAttribution = await findPreviousOrderAttribution(input);
  if (previousOrderAttribution || isPaymentReviewEvent(input.eventName) || input.eventName === "purchase_completed") {
    return previousOrderAttribution;
  }
  if (input.networkContext !== undefined) return null;
  try {
    const headerStore = await headers();
    return parseAttributionCookie(headerStore.get("cookie"));
  } catch {
    return null;
  }
}

async function findPreviousOrderAttribution(input: {
  eventName: AnalyticsEventName;
  entityType?: string | null;
  entityId?: string | null;
}) {
  if (
    input.entityType !== "order" ||
    !input.entityId ||
    input.eventName === "create_order"
  ) {
    return null;
  }
  const previous = await prisma.analyticsEvent.findMany({
    where: {
      entityType: "order",
      entityId: input.entityId,
      eventName: { in: [...orderAttributionEventNames] },
    },
    select: { metadata: true },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  for (const event of previous) {
    const attribution = extractAnalyticsAttribution(event.metadata);
    if (attribution) return attribution;
  }
  return null;
}

function isPaymentReviewEvent(eventName: AnalyticsEventName) {
  return eventName === "payment_review_approved" ||
    eventName === "payment_review_rejected";
}

function parseAttributionCookie(cookieHeader: string | null) {
  if (!cookieHeader) return null;
  const prefix = `${attributionCookieName}=`;
  const value = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
  return parseAnalyticsAttributionCookieValue(value);
}

function mergeAnalyticsAttribution(
  metadata: Record<string, unknown> | null | undefined,
  attribution: AnalyticsAttributionPayload | null,
) {
  if (!attribution) return metadata;
  return {
    ...metadata,
    sessionId: attribution.sessionId,
    landingId: attribution.landingId,
    firstLandingPath: attribution.firstLandingPath,
    attribution,
  };
}

function extractAnalyticsAttribution(
  value: unknown,
): AnalyticsAttributionPayload | null {
  const metadata = getRecord(value);
  const nested = getRecord(metadata.attribution);
  return Object.keys(nested).length ? parseAnalyticsAttribution(nested) : null;
}

function getRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function toPrismaJson(
  value?: Record<string, unknown> | null,
): Prisma.InputJsonValue | undefined {
  if (!value) return undefined;
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function stringRule(maxLength: number, pattern?: RegExp): ClientMetadataRule {
  return { type: "string", maxLength, pattern };
}

function actionMetadataRules(): Record<string, ClientMetadataRule> {
  return {
    target: stringRule(80, identifierPattern),
    placement: stringRule(80, identifierPattern),
  };
}

function sanitizeClientMetadataValue(
  value: unknown,
  rule: ClientMetadataRule,
) {
  if (rule.type === "integer") {
    return typeof value === "number" &&
      Number.isInteger(value) &&
      value >= rule.minimum &&
      value <= rule.maximum
      ? value
      : undefined;
  }
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  if (
    !normalized ||
    normalized.length > rule.maxLength ||
    (rule.pattern && !rule.pattern.test(normalized))
  ) {
    return undefined;
  }
  return normalized;
}

function serializedByteLength(value: Record<string, unknown>) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

async function resolveAnalyticsNetworkContext(
  explicitContext: AnalyticsNetworkContext | undefined,
): Promise<AnalyticsNetworkContext> {
  if (explicitContext !== undefined) {
    return normalizeAnalyticsNetworkContext(explicitContext);
  }

  try {
    const headerStore = await headers();
    return normalizeAnalyticsNetworkContext({
      ip: headerStore.get("x-forwarded-for")?.split(",")[0] ?? null,
      userAgent: headerStore.get("user-agent"),
    });
  } catch {
    return { ip: null, userAgent: null };
  }
}

function normalizeAnalyticsNetworkContext(
  context: AnalyticsNetworkContext,
): AnalyticsNetworkContext {
  return {
    ip: normalizeAnalyticsNetworkString(context.ip, 64),
    userAgent: normalizeAnalyticsNetworkString(context.userAgent, 512),
  };
}

function normalizeAnalyticsNetworkString(value: unknown, maxLength: number) {
  if (typeof value !== "string") return null;
  const normalized = value.trim().slice(0, maxLength);
  return normalized || null;
}

function normalizeAnalyticsCorrelationContext(
  context: AnalyticsCorrelationContext | null | undefined,
  trust: "client" | "server",
) {
  const normalized: AnalyticsCorrelationContext = {};
  assignContextString(
    normalized,
    "clientId",
    context?.clientId,
    128,
    trust === "client" ? identifierPattern : undefined,
  );
  assignContextString(
    normalized,
    "sessionId",
    context?.sessionId,
    128,
    trust === "client" ? identifierPattern : undefined,
  );
  assignContextString(
    normalized,
    "source",
    context?.source,
    120,
    trust === "client" ? safeAttributionPattern : undefined,
  );
  assignContextString(
    normalized,
    "medium",
    context?.medium,
    120,
    trust === "client" ? safeAttributionPattern : undefined,
  );
  assignContextString(
    normalized,
    "campaign",
    context?.campaign,
    160,
    trust === "client" ? safeAttributionPattern : undefined,
  );
  assignContextString(
    normalized,
    "offerId",
    context?.offerId,
    160,
    trust === "client" ? identifierPattern : undefined,
  );
  if (trust === "server") {
    assignContextString(normalized, "orderId", context?.orderId, 160);
  }
  return normalized;
}

function assignContextString(
  target: AnalyticsCorrelationContext,
  key: keyof AnalyticsCorrelationContext,
  value: unknown,
  maxLength: number,
  pattern?: RegExp,
) {
  if (typeof value !== "string") return;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength || (pattern && !pattern.test(trimmed))) {
    return;
  }
  target[key] = trimmed;
}
