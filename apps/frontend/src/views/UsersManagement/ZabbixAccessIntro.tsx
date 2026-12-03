"use client";
import {
  type IntroConcept,
  SectionIntro,
  SectionIntroButton,
} from "../../app/components/SectionIntro";
import { useDismissible } from "../../app/components/useDismissible";

export const useZabbixAccessIntro = () => useDismissible("zabbixAccessIntroDismissed");

export const ZabbixAccessIntroButton = ({ onClick }: { onClick: () => void }) => (
  <SectionIntroButton label="What is this section for?" onClick={onClick} />
);

// Listed in left-menu order.
const CONCEPTS: IntroConcept[] = [
  {
    slug: "user-groups",
    title: "User groups",
    text: "Zabbix's way of giving people access to host groups and templates. Each portal team has a same-named group that the portal keeps in step — those are marked and can't be deleted here.",
  },
  {
    slug: "roles",
    title: "Zabbix roles",
    text: "What a Zabbix user may do inside Zabbix itself. Not the same as the portal's roles under Users → Roles & permissions.",
  },
  {
    slug: "api-tokens",
    title: "API tokens",
    text: "Long-lived keys for scripts that talk to the Zabbix API as one of its users. Root only. A token is shown once, when you create it.",
  },
  {
    slug: "media",
    title: "Notification media",
    text: "Where Zabbix sends each person's alerts: an email address, a chat handle or a phone number.",
  },
  {
    slug: "authentication",
    title: "Portal login",
    text: "How people sign in to this portal, including LDAP. Root only.",
  },
];

export const ZabbixAccessIntro = ({
  current,
  onDismiss,
}: {
  current: string;
  onDismiss: () => void;
}) => (
  <SectionIntro
    title="What is this section for?"
    lead="This is Zabbix's own side of access: who can do what inside Zabbix, and how alerts reach people. Who can do what in this portal is under Users."
    concepts={CONCEPTS}
    current={current}
    onDismiss={onDismiss}
  />
);
