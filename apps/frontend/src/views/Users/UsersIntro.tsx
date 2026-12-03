"use client";
import { SectionIntro, SectionIntroButton } from "../../app/components/SectionIntro";
import { useDismissible } from "../../app/components/useDismissible";
import { ROLE_OPTIONS } from "./shared";

export const useUsersIntro = () => useDismissible("usersIntroDismissed");

export const UsersIntroButton = ({ onClick }: { onClick: () => void }) => (
  <SectionIntroButton label="What do the roles mean?" onClick={onClick} />
);

const CONCEPTS = ROLE_OPTIONS.map((r) => ({ slug: r.value, title: r.label, text: r.description }));

export const UsersIntro = ({ onDismiss }: { onDismiss: () => void }) => (
  <SectionIntro
    title="Who are portal users?"
    lead="These are the people who sign in to Overwatch. Each one also gets a matching account in Zabbix; the Zabbix access section manages Zabbix's own side of that (user groups, roles, API tokens, notification media). A person can hold several roles and the highest one decides most of what they can do. Restrictions then take away write access to one area even when the role allows it."
    concepts={CONCEPTS}
    current=""
    onDismiss={onDismiss}
  />
);
