"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../app/api";
import type { ZabbixUserMedia } from "../../app/api/admin";
import { type ActionLookups, EMPTY_LOOKUPS } from "./actionSummary";

export type ActionData = {
  lookups: ActionLookups;
  users: Array<{ userid: string; display: string }>;
  userGroups: Array<{ usrgrpid: string; name: string; users: Array<{ userid: string }> }>;
  mediaTypes: Array<{ mediatypeid: string; name: string; type_label: string; status: number }>;
  hostGroups: Array<{ groupid: string; name: string }>;
  hosts: Array<{ hostid: string; host: string }>;
  userMedia: ZabbixUserMedia[];
};

const EMPTY: ActionData = {
  lookups: EMPTY_LOOKUPS,
  users: [],
  userGroups: [],
  mediaTypes: [],
  hostGroups: [],
  hosts: [],
  userMedia: [],
};

// Everything the action summary and builder need to turn ids into names. Each source is fetched
// independently so a role that can't read one (e.g. user media) still gets the rest.
export const useActionLookups = (enabled: boolean) => {
  const [data, setData] = useState<ActionData>(EMPTY);

  const load = useCallback(async () => {
    const [u, g, m, hg, h, um] = await Promise.allSettled([
      api.listZabbixUsers(),
      api.listUserGroups(),
      api.listMediaTypes(),
      api.listHostGroups(),
      api.listHosts(),
      api.listUserMedia(),
    ]);
    const users = u.status === "fulfilled" ? u.value.users : [];
    const userGroups = g.status === "fulfilled" ? g.value.groups : [];
    const mediaTypes = m.status === "fulfilled" ? m.value.media_types : [];
    const hostGroups = hg.status === "fulfilled" ? hg.value.groups : [];
    const hosts = h.status === "fulfilled" ? h.value.hosts : [];
    setData({
      lookups: {
        users: new Map(users.map((x) => [x.userid, x.display])),
        groups: new Map(userGroups.map((x) => [x.usrgrpid, x.name])),
        mediaTypes: new Map(mediaTypes.map((x) => [x.mediatypeid, x.name])),
        hostGroups: new Map(hostGroups.map((x) => [x.groupid, x.name])),
        hosts: new Map(hosts.map((x) => [x.hostid, x.host])),
      },
      users,
      userGroups,
      mediaTypes,
      hostGroups,
      hosts,
      userMedia: um.status === "fulfilled" ? um.value.users : [],
    });
  }, []);

  useEffect(() => {
    if (enabled) {
      void load();
    }
  }, [enabled, load]);

  return { data, reload: load };
};
