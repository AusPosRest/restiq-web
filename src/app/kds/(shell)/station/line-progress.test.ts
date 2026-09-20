import { beforeEach, describe, expect, it } from "vitest";
import { nextLineProgress, pruneLineProgress, readLineProgress, setLineProgress, writeLineProgress } from "./line-progress";

describe("per-line progress (issue #287)", () => {
  beforeEach(() => window.localStorage.clear());

  it("cycles waiting -> cooking -> done -> waiting", () => {
    expect(nextLineProgress(undefined)).toBe("cooking");
    expect(nextLineProgress("waiting")).toBe("cooking");
    expect(nextLineProgress("cooking")).toBe("done");
    expect(nextLineProgress("done")).toBe("waiting");
  });

  it("stores a mark and drops it again when it goes back to waiting", () => {
    const cooking = setLineProgress({}, "l1", "cooking");
    expect(cooking).toEqual({ l1: "cooking" });
    expect(setLineProgress(cooking, "l1", "done")).toEqual({ l1: "done" });
    expect(setLineProgress(cooking, "l1", "waiting")).toEqual({});
    expect(cooking).toEqual({ l1: "cooking" }); // unchanged - callers rely on a new object
  });

  it("forgets lines that have left the board", () => {
    expect(pruneLineProgress({ l1: "cooking", l2: "done" }, ["l2"])).toEqual({ l2: "done" });
  });

  it("round-trips through localStorage, per station, ignoring junk", () => {
    writeLineProgress("s1", { l1: "done" });
    expect(readLineProgress("s1")).toEqual({ l1: "done" });
    expect(readLineProgress("s2")).toEqual({});
    window.localStorage.setItem("restiq.kds.line-progress.s3", '{"l1":"nonsense","l2":"cooking"}');
    expect(readLineProgress("s3")).toEqual({ l2: "cooking" });
    window.localStorage.setItem("restiq.kds.line-progress.s4", "not json");
    expect(readLineProgress("s4")).toEqual({});
  });
});
