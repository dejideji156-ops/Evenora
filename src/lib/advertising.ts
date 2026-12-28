import { effectivePlan, type EntitlementLike } from "@/lib/plans";

/** Public account identifier supplied by the owner; verification alone never loads ads. */
export const ADSENSE_PUBLISHER_ID = "ca-pub-5111904042390847";

/** Fail closed while the account plan is unknown; test subscriptions are still Free. */
export function isAdEligible(
  entitlement: EntitlementLike | null | undefined,
  planLoaded: boolean,
  now: Date = new Date(),
): boolean {
  return planLoaded && effectivePlan(entitlement, now) === "free";
}