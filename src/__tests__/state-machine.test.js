import { describe, it, expect, beforeEach } from "vitest";
import { createStateMachine, STATES } from "../state-machine.js";

describe("state machine", () => {
  let sm;
  beforeEach(() => { sm = createStateMachine(); });

  it("starts in idle state", () => { expect(sm.state).toBe(STATES.IDLE); });
  it("transitions idle -> walking", () => { sm.trigger("startWalking"); expect(sm.state).toBe(STATES.WALKING); });
  it("transitions walking -> idle on arrival", () => { sm.trigger("startWalking"); sm.trigger("arrive"); expect(sm.state).toBe(STATES.IDLE); });
  it("transitions idle -> sleeping after timeout", () => { sm.trigger("sleepTimeout"); expect(sm.state).toBe(STATES.SLEEPING); });
  it("transitions sleeping -> idle on wake", () => { sm.trigger("sleepTimeout"); sm.trigger("wake"); expect(sm.state).toBe(STATES.IDLE); });
  it("transitions sleeping -> surprised on fastMouse", () => { sm.trigger("sleepTimeout"); sm.trigger("fastMouse"); expect(sm.state).toBe(STATES.SURPRISED); });
  it("does not transition to surprised from non-sleeping", () => { sm.trigger("startWalking"); sm.trigger("fastMouse"); expect(sm.state).toBe(STATES.WALKING); });
  it("transitions surprised -> walking(flee)", () => { sm.trigger("sleepTimeout"); sm.trigger("fastMouse"); sm.trigger("fleeStart"); expect(sm.state).toBe(STATES.WALKING); });
  it("transitions any -> happy on pet", () => { sm.trigger("pet"); expect(sm.state).toBe(STATES.HAPPY); });
  it("transitions happy -> idle on petEnd", () => { sm.trigger("pet"); sm.trigger("petEnd"); expect(sm.state).toBe(STATES.IDLE); });
  it("transitions any -> dragged on dragStart", () => { sm.trigger("dragStart"); expect(sm.state).toBe(STATES.DRAGGED); });
  it("transitions dragged -> dropped on dragEnd", () => { sm.trigger("dragStart"); sm.trigger("dragEnd"); expect(sm.state).toBe(STATES.DROPPED); });
  it("transitions dropped -> idle on dropAnimEnd", () => { sm.trigger("dragStart"); sm.trigger("dragEnd"); sm.trigger("dropAnimEnd"); expect(sm.state).toBe(STATES.IDLE); });
  it("dragged ignores fastMouse", () => { sm.trigger("dragStart"); sm.trigger("fastMouse"); expect(sm.state).toBe(STATES.DRAGGED); });
  it("does not transition from sleeping to happy directly", () => { sm.trigger("sleepTimeout"); sm.trigger("pet"); expect(sm.state).toBe(STATES.SLEEPING); });
  it("reset returns to idle from any state", () => { sm.trigger("sleepTimeout"); sm.trigger("fastMouse"); expect(sm.state).toBe(STATES.SURPRISED); sm.trigger("reset"); expect(sm.state).toBe(STATES.IDLE); });
  it("reset returns to idle from dragged", () => { sm.trigger("dragStart"); sm.trigger("reset"); expect(sm.state).toBe(STATES.IDLE); });
});
