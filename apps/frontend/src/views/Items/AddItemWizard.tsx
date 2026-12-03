"use client";
import { useEffect, useState } from "react";
import { WizardDialog, WizardStepHeader, WizardSummaryTitle } from "@/components/ui/wizard-dialog";
import { cn } from "@/lib/utils";
import {
  ITEM_TYPE_GROUPS,
  ITEM_TYPE_INFO,
  ITEM_TYPE_META,
  ItemPanel,
  type ItemType,
} from "./itemTypes";
import type { PanelProps } from "./panels/shared";

const STEPS = [
  { id: "type", label: "Item type" },
  { id: "details", label: "Details" },
];

// The ~20 item types differ so much that each keeps its own form (host, key, type-specific
// fields, interval, trigger, tags) with its own "Add item" button. The wizard's job is the part
// they share: choosing the type from a grouped picker instead of a long dropdown, then showing
// that form. Picking a card moves straight on to it; Back returns to the picker.
export const AddItemWizard = ({
  open,
  onOpenChange,
  itemType,
  setItemType,
  panelProps,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemType: ItemType;
  setItemType: (t: ItemType) => void;
  panelProps: PanelProps;
}) => {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  const meta = ITEM_TYPE_META.find((t) => t.value === itemType);
  const info = ITEM_TYPE_INFO[itemType];

  return (
    <WizardDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add item"
      description="Add a monitoring item in two steps: choose the item type, then fill in its details."
      steps={STEPS}
      step={step}
      onStepChange={setStep}
      canContinue
      onSubmit={() => undefined}
      submitLabel=""
      hidePrimary={step === 1}
      cancelLabel={step === 1 ? "Close" : "Cancel"}
      summary={
        <>
          <WizardSummaryTitle title={meta?.label ?? itemType} />
          <p className="m-0 text-[0.8125rem] leading-relaxed text-text">{info.blurb}.</p>
          <p className="m-0 text-[0.8125rem] leading-relaxed text-text-muted">
            {step === 0
              ? "Pick the kind of check this item performs. Choosing a card opens its form."
              : "This window stays open after you add an item, so you can add more. Use Close when you're done."}
          </p>
        </>
      }
    >
      {step === 0 && (
        <>
          <WizardStepHeader
            title="What kind of item is this?"
            hint="Grouped by where the check runs. You can change the type later by coming back here."
          />
          {ITEM_TYPE_GROUPS.map((g) => (
            <section key={g.id} aria-label={g.label} className="flex flex-col gap-2">
              <h3 className="m-0 text-xs font-semibold text-text-muted">{g.label}</h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ITEM_TYPE_META.filter((t) => ITEM_TYPE_INFO[t.value].group === g.id).map((t) => {
                  const active = t.value === itemType;
                  return (
                    <button
                      key={t.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setItemType(t.value);
                        setStep(1);
                      }}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border px-3.5 py-3 text-left transition-colors",
                        active
                          ? "border-text bg-surface-raised"
                          : "border-border hover:border-border-strong hover:bg-surface-raised/60",
                      )}
                    >
                      <span className="mt-0.5 text-text-muted">{t.icon}</span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-[0.8125rem] font-medium text-text">{t.label}</span>
                        <span className="text-xs text-text-faint">
                          {ITEM_TYPE_INFO[t.value].blurb}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}

      {step === 1 && (
        <>
          <WizardStepHeader title={meta?.label ?? "Details"} hint={info.blurb} />
          {meta?.alert}
          <ItemPanel itemType={itemType} panelProps={panelProps} />
        </>
      )}
    </WizardDialog>
  );
};
