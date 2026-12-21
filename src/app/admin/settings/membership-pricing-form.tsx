"use client";

import { useActionState, useState } from "react";
import { Field, inputClass, SubmitButton } from "@/app/admin/admin-ui";
import { membershipPlans } from "@/lib/membership-plans";
import { membershipOffer } from "@/lib/membership-pricing";
import { saveMembershipPricingAction, type MembershipPricingState } from "./membership-pricing-actions";

const initialState: MembershipPricingState = { status: "idle", message: "" };

export function MembershipPricingForm({ prices, enabled, csrfToken }: {
  prices: number[]; enabled: boolean; csrfToken: string;
}) {
  const [state, action, pending] = useActionState(saveMembershipPricingAction, initialState);
  const [values, setValues] = useState(() => prices.map(String));
  const [checked, setChecked] = useState(enabled);
  const complete = prices.every(price => Number.isFinite(price));
  return (
    <section id="membership-pricing" className="enhe-admin-settings-create-card scroll-mt-24" aria-labelledby="membership-pricing-title">
      <div className="enhe-admin-settings-section-heading"><h2 id="membership-pricing-title">会员价格与限时特惠</h2></div>
      <p>常规价仅适用于新订单。已下单用户仍按原订单金额支付，现有会员权益不变。</p>
      <form action={action} className="mt-4 grid gap-4">
        <input type="hidden" name="csrfToken" value={csrfToken} />
        <input type="hidden" name="revision" value={[...prices, enabled].join(",")} />
        <div className="grid gap-4 md:grid-cols-3">
          {membershipPlans.map(({ id, name, days, tier }, i) => (
            <Field key={id} label={name + " · " + (days ? days + " 天" : "永久") + "（元）"}>
              <input className={inputClass} type="number" name={tier} inputMode="decimal" min="0.01" step="0.01" max="99999999.99"
                value={values[i]} onChange={event => setValues(values.map((v, j) => j === i ? event.target.value : v))} required />
            </Field>
          ))}
        </div>
        <label className="enhe-admin-announcement-enabled">
          <input type="checkbox" name="offerEnabled" checked={checked} onChange={event => setChecked(event.target.checked)} />
          启用至尊会员限时特惠、首页弹窗和挂件
        </label>
        <p className="text-sm">北京时间 {membershipOffer.dates}（含首尾两天）内，永久至尊会员按 ¥{membershipOffer.amount} 结算。关闭或到期后恢复常规价。常规价低于特惠价时按更低价销售，并隐藏特惠提示。</p>
        {!complete ? <p role="alert">未找到完整的会员套餐，请先核对套餐配置。</p> : null}
        <div><SubmitButton disabled={pending || !complete}>{pending ? "保存中…" : "保存会员设置"}</SubmitButton></div>
        {state.message ? <p role={state.status === "error" ? "alert" : "status"}>{state.message}</p> : null}
      </form>
    </section>
  );
}
