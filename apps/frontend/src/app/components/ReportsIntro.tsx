"use client";
import { type IntroConcept, SectionIntro, SectionIntroButton } from "./SectionIntro";
import { useDismissible } from "./useDismissible";

export const useReportsIntro = () => useDismissible("reportsIntroDismissed");

export const ReportsIntroButton = ({ onClick }: { onClick: () => void }) => (
  <SectionIntroButton label="Which report answers what?" onClick={onClick} />
);

const CONCEPTS: IntroConcept[] = [
  {
    slug: "availability",
    title: "Availability",
    text: "“How much of the time was each server healthy?” Uptime per host, from the problems Zabbix recorded. Use it for monthly reports.",
  },
  {
    slug: "top-triggers",
    title: "Top triggers",
    text: "“What keeps going wrong?” The triggers that raised the most problems in the period, even if they have recovered since.",
  },
  {
    slug: "notifications",
    title: "Notifications",
    text: "“Was someone told, and did the message arrive?” Every message Zabbix sent, whether it was delivered, and why not if it failed.",
  },
  {
    slug: "audit-log",
    title: "Audit log",
    text: "“What changed in Zabbix?” Zabbix's own record of configuration changes. Changes made through this portal all show the shared service account.",
  },
  {
    slug: "portal-actions",
    title: "Portal actions",
    text: "“Who did it in the portal?” Every change made here, with the real person who made it, including attempts that were refused.",
  },
];

export const ReportsIntro = ({
  current,
  onDismiss,
}: {
  current: string;
  onDismiss: () => void;
}) => (
  <SectionIntro
    title="Which report answers what?"
    lead="Reports are read-only. Pick the one that matches the question you are asking."
    concepts={CONCEPTS}
    current={current}
    onDismiss={onDismiss}
  />
);
