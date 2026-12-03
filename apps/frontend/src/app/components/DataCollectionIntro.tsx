"use client";
import { type IntroConcept, SectionIntro, SectionIntroButton } from "./SectionIntro";
import { useDismissible } from "./useDismissible";

export const useDataCollectionIntro = () => useDismissible("dataCollectionIntroDismissed");

export const DataCollectionIntroButton = ({ onClick }: { onClick: () => void }) => (
  <SectionIntroButton label="What is this section for?" onClick={onClick} />
);

const CONCEPTS: IntroConcept[] = [
  {
    slug: "template-groups",
    title: "Template groups",
    text: "Folders for templates. They only keep the template list tidy; they don't change what is monitored.",
  },
  {
    slug: "host-groups",
    title: "Host groups",
    text: "Folders for servers. Used for permissions and filtering, and to aim alerts, maintenance and reports at a set of servers — for example “Linux servers” or “Production”.",
  },
  {
    slug: "templates",
    title: "Templates",
    text: "Reusable bundles of items, triggers and graphs. Link a template to a host and the host gets all of them at once, such as “Linux by Zabbix agent”.",
  },
  {
    slug: "maintenance",
    title: "Maintenance",
    text: "Planned downtime. During a window Zabbix holds back alerts for the hosts or groups you choose, so patching doesn't page anyone.",
  },
  {
    slug: "event-correlation",
    title: "Event correlation",
    text: "Rules that close related problems for you, so a repeat of a problem that is already open doesn't raise a second alert.",
  },
  {
    slug: "discovery",
    title: "Discovery",
    text: "Scans an IP range for devices and can add what it finds as hosts automatically.",
  },
];

export const DataCollectionIntro = ({
  current,
  onDismiss,
}: {
  current: string;
  onDismiss: () => void;
}) => (
  <SectionIntro
    title="What is this section for?"
    lead="Data collection sets up what Zabbix monitors and how it is organised. A common order is: make host groups, create or import templates, then link templates to hosts."
    concepts={CONCEPTS}
    current={current}
    onDismiss={onDismiss}
  />
);
