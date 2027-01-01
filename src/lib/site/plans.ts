/**
 * The hosted plans, as the pricing page shows them. The prices are the hosted service's own (US
 * dollars; a year costs ten months). What each plan unlocks is decided by the server, not here:
 * this is what the page says, and it must say the same.
 */

export type PlanId = "free" | "plus" | "pro";

export interface Plan {
  id: PlanId;
  /** US dollars a month; 0 is free. */
  monthly: number;
  /** US dollars a year: ten months. */
  yearly: number;
  /** Days of trial before the first charge (a card is asked for). */
  trialDays: number;
}

export const PLANS: readonly Plan[] = [
  { id: "free", monthly: 0, yearly: 0, trialDays: 0 },
  { id: "plus", monthly: 5, yearly: 50, trialDays: 0 },
  { id: "pro", monthly: 12, yearly: 120, trialDays: 7 },
];

/** What the service keeps of each paid membership a server sells to its members. */
export const MEMBERSHIP_FEE_PERCENT = 5;

/** AI pictures a day, per plan (`/imagine`). */
export const IMAGES_PER_DAY: Record<PlanId, number> = { free: 0, plus: 5, pro: 25 };

export function price(amount: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
}
