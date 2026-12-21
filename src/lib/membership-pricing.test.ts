import { describe, expect, it } from "vitest";
import { membershipPlans } from "./membership-plans";
import { getMembershipQuote, isMembershipOfferEnabled, parseMembershipPrice } from "./membership-pricing";

const ultimate = membershipPlans[2];
const live = Date.parse("2027-01-10T00:00:00+08:00");

describe("membership pricing", () => {
  it.each([
    ["2026-12-30T15:59:59.999Z", 329.8],
    ["2026-12-30T16:00:00.000Z", 99],
    ["2027-01-31T15:59:59.999Z", 99],
    ["2027-01-31T16:00:00.000Z", 329.8],
  ] as const)("applies the Shanghai calendar boundary at %s", (date, amount) => {
    expect(getMembershipQuote(ultimate, 329.8, true, Date.parse(date))).toEqual({
      amount, regular: 329.8, special: amount === 99,
    });
  });

  it("honours the switch, never increases a lower price, and leaves timed plans alone", () => {
    expect(isMembershipOfferEnabled(undefined)).toBe(true);
    expect(isMembershipOfferEnabled("true")).toBe(true);
    expect(isMembershipOfferEnabled("false")).toBe(false);
    expect(isMembershipOfferEnabled("bad-config")).toBe(false);
    expect(getMembershipQuote(ultimate, 301, false, live)?.amount).toBe(301);
    expect(getMembershipQuote(ultimate, 89, true, live)).toEqual({ regular: 89, amount: 89, special: false });
    for (const plan of membershipPlans.slice(0, 2)) {
      expect(getMembershipQuote(plan, 199.8, true, live)?.amount).toBe(199.8);
    }
    expect(getMembershipQuote(ultimate, 0, true, live)).toBeNull();
  });

  it("accepts positive yuan with up to two fractional digits in the database range", () => {
    for (const invalid of ["", null, "1e3", "1.005", "100000000", "-1", "NaN", "0", "0.00", "¥99", "1,000"]) {
      expect(parseMembershipPrice(invalid)).toBeNull();
    }
    expect(parseMembershipPrice(" 0.01 ")).toBe(0.01);
    expect(parseMembershipPrice("99999999.99")).toBe(99999999.99);
    expect(parseMembershipPrice("69.90")).toBe(69.9);
  });
});
