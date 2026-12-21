"use client";

import { useEffect, useId, useRef } from "react";
import { ArrowRight } from "lucide-react";
import { createMembershipOrderAction } from "@/app/membership/actions";
import { Button } from "@/components/ui/button";
import { FormSubmitButton } from "@/components/form-submit-button";

// A server-action redirect can drop the fragment. Only the server-selected card may restore it.
export function MembershipPlanFocus({ planId }: { planId: string }) {
  useEffect(() => {
    const card = document.getElementById(planId);
    if (!card?.matches('article.enhe-membership-plan[aria-current="true"]')) return;
    const hash = `#${planId}`;
    if (window.location.hash !== hash) window.history.replaceState(window.history.state, "", hash);
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: "start", behavior: "instant" });
  }, [planId]);
  return null;
}

export function MembershipCheckoutButton({ planId, title, amount, locale, csrfToken }: {
  planId: string;
  title: string;
  amount: number;
  locale: "zh" | "en";
  csrfToken: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const en = locale === "en";
  return (
    <>
      <Button type="button" className="enhe-membership-plan-action" aria-haspopup="dialog" data-analytics-event="click_open_vip" data-analytics-entity-type="plan" data-analytics-entity-id={planId} onClick={() => dialog.current?.showModal()}>
        {en ? `Choose ${title}` : `选择${title}`} <ArrowRight size={16} aria-hidden="true" />
      </Button>
      <dialog ref={dialog} className="enhe-membership-dialog" data-no-card-glow aria-labelledby={titleId}>
        <h2 id={titleId}>{title} · ¥{amount}</h2>
        <form action={createMembershipOrderAction}>
          <input type="hidden" name="planId" value={planId} />
          <input type="hidden" name="expectedAmount" value={amount} />
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="csrfToken" value={csrfToken} />
          <fieldset>
            <legend>{en ? "Payment method" : "支付方式"}</legend>
            <label><input type="radio" name="paymentMethod" value="wechat" defaultChecked /> {en ? "WeChat Pay" : "微信支付"}</label>
            <label><input type="radio" name="paymentMethod" value="alipay" /> {en ? "Alipay" : "支付宝"}</label>
          </fieldset>
          <div className="enhe-membership-dialog-actions">
            <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>{en ? "Back" : "返回"}</Button>
            <FormSubmitButton pendingLabel={en ? "Creating order…" : "正在生成订单…"}>{en ? "Continue to payment" : "确认并支付"}</FormSubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}
