import { describe, expect, it } from "vitest";
import { cookMessage } from "./use-ticket-actions";

describe("cookMessage (issue #287)", () => {
  it("keeps a real message from the kitchen API", () => {
    expect(cookMessage(new Error("Ticket already bumped"))).toBe("Ticket already bumped");
  });

  it("replaces a routing/URL error a cook can't act on", () => {
    expect(cookMessage(new Error("Cannot POST /kitchen/v1/tickets/01a0/start"))).toBe("That didn't reach the kitchen");
    expect(cookMessage(new Error(""))).toBe("That didn't reach the kitchen");
    expect(cookMessage("not an error")).toBe("That didn't reach the kitchen");
    expect(cookMessage(new Error("x".repeat(90)))).toBe("That didn't reach the kitchen");
  });
});
