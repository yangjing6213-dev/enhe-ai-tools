"use client";

import { createContext, useContext, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { CATALOG_FEATURE_LIMIT, type CatalogSelection } from "@/lib/catalog-featured";
import { setCatalogFeatured } from "./catalog-featured-action";

type Item = CatalogSelection["items"][number];
type Controls = {
  en: boolean;
  pending: boolean;
  selected: Item[];
  change: (item: Item, value: boolean) => void;
};

const FeatureContext = createContext<Controls | null>(null);

export function CatalogFeaturePanel({ selection, locale, children }: {
  selection: CatalogSelection;
  locale: Locale;
  children: ReactNode;
}) {
  const en = locale === "en";
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useOptimistic(selection.items);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const full = selected.length >= CATALOG_FEATURE_LIMIT;
  const fullHint = en ? "Remove a pick before adding another." : "推荐位已满，请先取消一项再更换。";

  function change(item: Item, value: boolean) {
    if (pending) return;
    setMessage("");
    setError(false);
    startTransition(async () => {
      setSelected(value ? [...selected, item] : selected.filter(entry => entry.id !== item.id));
      try {
        const result = await setCatalogFeatured(selection.type, item.id, value);
        if (result === "ok") {
          setMessage(en ? "Saved" : "已保存");
        } else {
          setError(true);
          setMessage(result === "full" ? fullHint
            : en ? "This product is no longer available. Refresh the list." : "产品已变更，请刷新列表。");
        }
      } catch {
        setError(true);
        setMessage(en ? "Save failed. Refresh the list and try again." : "保存失败，请刷新列表后重试。");
      }
    });
  }

  return (
    <FeatureContext.Provider value={{ en, pending, selected, change }}>
      <section className="enhe-catalog-picks mt-6 rounded-2xl border p-4" aria-labelledby="catalog-picks-title" aria-busy={pending}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="catalog-picks-title" className="text-base font-bold">{en ? "Featured picks" : "精选推荐"}</h2>
          <span className="text-sm font-semibold tabular-nums">{selected.length} / {CATALOG_FEATURE_LIMIT}</span>
          <span className="text-sm" role="status" aria-live="polite" data-save-error={error || undefined}>
            {pending ? en ? "Saving…" : "保存中…" : message}
          </span>
        </div>
        <p className="mt-1 text-sm leading-6">
          {selection.automatic && !pending
            ? en ? "Currently showing the first three published models. " : "当前按列表顺序展示前 3 款已发布模型。"
            : null}
          {full ? fullHint : en ? "Select published products in the list. Changes save automatically." : "勾选列表中的已发布产品，修改后自动保存。"}
        </p>
        {selected.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {selected.map(item => (
              <li key={item.id} className="min-w-0 max-w-full">
                <button type="button" disabled={pending} onClick={() => change(item, false)}
                  aria-label={(en ? "Remove from featured picks: " : "取消精选推荐 ") + item.name}
                  title={item.name}
                  className="enhe-catalog-pick inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-2 text-sm">
                  <span className="truncate">{item.name}</span>
                  <X size={15} className="shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
      {children}
    </FeatureContext.Provider>
  );
}

export function CatalogFeatureCheckbox({ id, name, published }: Item & { published: boolean }) {
  const controls = useContext(FeatureContext);
  if (!controls) return null;
  const { selected, en, pending, change } = controls;
  const checked = selected.some(item => item.id === id);
  const disabled = !published || pending || (!checked && selected.length >= CATALOG_FEATURE_LIMIT);
  const label = en ? "Featured" : "精选推荐";
  return (
    <label className="enhe-catalog-feature-check mt-1 inline-flex min-h-8 items-center gap-2 text-sm"
      title={!published ? en ? "Publish first" : "发布后才可推荐" : undefined}>
      <input type="checkbox" checked={checked} disabled={disabled} aria-label={label + " " + name}
        onChange={event => change({ id, name }, event.target.checked)} />
      {label}
    </label>
  );
}
