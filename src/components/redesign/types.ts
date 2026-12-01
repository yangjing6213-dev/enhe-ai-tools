import type { MembershipTier } from "@/lib/membership-plans";

export type RedesignLocale = "zh" | "en";

export type RedesignLanguageHrefs = Readonly<Record<RedesignLocale, string>>;

export type RedesignNavItem = {
  label: string;
  href: string;
  children?: ReadonlyArray<RedesignNavChild>;
};

export type RedesignNavChild = {
  label: string;
  href: string;
};

export type RedesignAccount =
  | {
      status: "guest";
      loginLabel: string;
      loginHref: string;
    }
  | {
      status: "authenticated";
      displayName: string;
      membership?: { tier: MembershipTier; label: string };
      avatarLabel: string;
      userLabel: string;
      userHref: string;
      isAdmin: boolean;
      adminLabel: string;
      adminHref: string;
    };

export type RedesignFooterLink = {
  label: string;
  href: string;
};

export type RedesignFooterColumn = {
  title: string;
  links: ReadonlyArray<RedesignFooterLink>;
};

export type RedesignFooterCopy = {
  ariaLabel: string;
  columns: ReadonlyArray<RedesignFooterColumn>;
  copyright: string;
};
