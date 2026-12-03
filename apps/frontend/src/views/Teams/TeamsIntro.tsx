"use client";
import {
  type IntroConcept,
  SectionIntro,
  SectionIntroButton,
} from "../../app/components/SectionIntro";
import { useDismissible } from "../../app/components/useDismissible";

export const useTeamsIntro = () => useDismissible("teamsIntroDismissed");

export const TeamsIntroButton = ({ onClick }: { onClick: () => void }) => (
  <SectionIntroButton label="How do teams work?" onClick={onClick} />
);

const CONCEPTS: IntroConcept[] = [
  {
    slug: "members",
    title: "Members",
    text: "The people in the team. A person can be in several teams and sees the servers of all of them.",
  },
  {
    slug: "servers",
    title: "Servers",
    text: "The hosts a team can see and work on. A server can belong to more than one team. Each team also has a Zabbix host group with the same name, kept in sync.",
  },
  {
    slug: "linked-groups",
    title: "Linked host groups",
    text: 'Extra Zabbix host groups that appear in this team\'s "Filter by group" lists. They only change what the team can pick in filters, not which servers it sees.',
  },
  {
    slug: "extra-roles",
    title: "Extra roles",
    text: "Roles every member of the team gets on top of their own, in every team they belong to. Use sparingly: a team with the Team Lead role makes all its members team leads.",
  },
  {
    slug: "group-order",
    title: "Group order",
    text: "For people in two or more teams: which team's host group is listed first in group filters.",
  },
];

export const TeamsIntro = ({ onDismiss }: { onDismiss: () => void }) => (
  <SectionIntro
    title="How do teams work?"
    lead="A team decides which servers its members can see. Team leads manage their own team; only root can create or delete teams and change another team."
    concepts={CONCEPTS}
    current=""
    onDismiss={onDismiss}
  />
);
