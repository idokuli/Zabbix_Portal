"use client";
import {
  type IntroConcept,
  SectionIntro,
  SectionIntroButton,
} from "../../app/components/SectionIntro";
import { useDismissible } from "../../app/components/useDismissible";

export const useAdministrationIntro = () => useDismissible("administrationIntroDismissed");

export const AdministrationIntroButton = ({ onClick }: { onClick: () => void }) => (
  <SectionIntroButton label="What is this section for?" onClick={onClick} />
);

// Listed in left-menu order.
const CONCEPTS: IntroConcept[] = [
  {
    slug: "proxies",
    title: "Proxies",
    text: "Machines that collect data close to your hosts and pass it to the Zabbix server. The State column shows whether each one is still in contact.",
  },
  {
    slug: "proxy-groups",
    title: "Proxy groups",
    text: "Sets of proxies that take over for each other, so hosts keep being monitored if one proxy fails (Zabbix 7 and later).",
  },
  {
    slug: "macros",
    title: "Global macros",
    text: "Named values, like a password or a threshold, that any host, template, item or trigger can use. Secret macros are never shown after you save them.",
  },
  {
    slug: "housekeeping",
    title: "Housekeeping",
    text: "How long Zabbix keeps events, history and trends before deleting them. Shortening a period deletes data that can't be recovered. Root only.",
  },
  {
    slug: "authentication",
    title: "Zabbix authentication",
    text: "How people sign in to Zabbix itself, including LDAP servers and password rules. How people sign in to this portal is under Zabbix access → Portal login. Root only.",
  },
];

export const AdministrationIntro = ({
  current,
  onDismiss,
}: {
  current: string;
  onDismiss: () => void;
}) => (
  <SectionIntro
    title="What is this section for?"
    lead="Settings of the Zabbix server itself, rather than of what it monitors. Most of it changes how every host is monitored, so changes here are worth a second look."
    concepts={CONCEPTS}
    current={current}
    onDismiss={onDismiss}
  />
);
