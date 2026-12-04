import type { Problem } from "../app/api";
import { isNotifiableForUser } from "../app/layout/useAlertPolling";

const makeProblem = (groups: string[]): Problem => ({
  eventid: "1",
  hostname: "host1",
  groups,
  severity: 3,
  severity_name: "Average",
  name: "Test problem",
  clock: 1700000000,
  age_seconds: 60,
  acknowledged: false,
});

describe("isNotifiableForUser", () => {
  it("notifies about everything when the user has no scope configured", () => {
    expect(isNotifiableForUser(makeProblem(["Dev servers"]), [])).toBe(true);
  });

  it("notifies when the problem's host is in an allowed group", () => {
    expect(isNotifiableForUser(makeProblem(["Operational servers"]), ["Operational servers"])).toBe(
      true,
    );
  });

  it("does not notify when the problem's host is only in a non-allowed group", () => {
    expect(isNotifiableForUser(makeProblem(["Dev servers"]), ["Operational servers"])).toBe(false);
  });

  it("notifies when the host is in multiple groups and at least one is allowed", () => {
    expect(
      isNotifiableForUser(makeProblem(["Dev servers", "Operational servers"]), [
        "Operational servers",
      ]),
    ).toBe(true);
  });

  it("does not notify a scoped user for a host with no group data at all", () => {
    expect(isNotifiableForUser(makeProblem([]), ["Operational servers"])).toBe(false);
  });
});
