export const STATES = {
  IDLE: "idle", WALKING: "walking", SLEEPING: "sleeping", WAKING: "waking",
  SURPRISED: "surprised", HAPPY: "happy", DRAGGED: "dragged", DROPPED: "dropped",
};

const TRANSITIONS = {
  [STATES.IDLE]: { startWalking: STATES.WALKING, sleepTimeout: STATES.SLEEPING, pet: STATES.HAPPY, dragStart: STATES.DRAGGED, click: STATES.SURPRISED, reset: STATES.IDLE },
  [STATES.WALKING]: { arrive: STATES.IDLE, pet: STATES.HAPPY, dragStart: STATES.DRAGGED, sleepTimeout: STATES.SLEEPING, click: STATES.SURPRISED, reset: STATES.IDLE },
  [STATES.SLEEPING]: { click: STATES.WAKING, reset: STATES.IDLE },
  [STATES.WAKING]: { wakeComplete: STATES.IDLE, reset: STATES.IDLE },
  [STATES.SURPRISED]: { fleeStart: STATES.WALKING, dragStart: STATES.DRAGGED, sleepTimeout: STATES.SLEEPING, reset: STATES.IDLE },
  [STATES.HAPPY]: { petEnd: STATES.IDLE, dragStart: STATES.DRAGGED, sleepTimeout: STATES.SLEEPING, click: STATES.SURPRISED, reset: STATES.IDLE },
  [STATES.DRAGGED]: { dragEnd: STATES.DROPPED, sleepTimeout: STATES.SLEEPING, reset: STATES.IDLE },
  [STATES.DROPPED]: { dropAnimEnd: STATES.IDLE, sleepTimeout: STATES.SLEEPING, reset: STATES.IDLE },
};

export function createStateMachine() {
  let state = STATES.IDLE;
  const listeners = [];
  return {
    get state() { return state; },
    trigger(event) {
      const table = TRANSITIONS[state];
      if (table && event in table) {
        const prev = state;
        state = table[event];
        listeners.forEach((fn) => fn(state, prev, event));
      }
    },
    onTransition(fn) { listeners.push(fn); },
  };
}
