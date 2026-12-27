/** Runs in the page. Hold frame timestamps between inputs while letting the browser draw normally. */
export function frameClock() {
  const request = window.requestAnimationFrame;
  const cancel = window.cancelAnimationFrame;
  const pending = new Map<number, FrameRequestCallback>();
  let time = performance.now();
  let held = true;
  window.requestAnimationFrame = (callback) => {
    const id = request.call(window, (now) => {
      pending.delete(id);
      callback(held ? time : now);
    });
    pending.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    pending.delete(id);
    cancel.call(window, id);
  };
  return {
    /** Runs the pending callbacks once at the new timestamp. */
    advance(milliseconds: number) {
      time += milliseconds;
      for (const id of [...pending.keys()]) {
        const callback = pending.get(id);
        if (!callback) continue;
        window.cancelAnimationFrame(id);
        callback(time);
      }
    },
    restore() {
      held = false;
      pending.clear();
      window.requestAnimationFrame = request;
      window.cancelAnimationFrame = cancel;
    },
  };
}
