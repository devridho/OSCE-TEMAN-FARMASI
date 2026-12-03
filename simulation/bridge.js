// Only our parent at the exact same origin may initialise the simulation.
(() => {
  const scene = location.pathname.match(/^\/godot-exports\/station-(0[1-9]|10)\/index\.html$/);
  window.osceStationNumber = scene ? Number(scene[1]) : 0;
  let context = null;
  window.osceGetContext = () => JSON.stringify(context);
  window.osceState = { ready: false, locked: true };
  window.osceNotify = (json) => {
    const state = JSON.parse(json);
    window.osceState = state;
    window.parent.postMessage({ type: 'osce:state', ...state }, location.origin);
  };
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin === 'null') return;
    let trusted = false;
    try {
      trusted = 'Origin' in globalThis
        ? Origin.from(event).isSameOrigin(Origin.from(window))
        : new URL(event.origin).origin === location.origin;
    } catch { return; }
    if (!trusted) return;
    if (event.data?.type === 'osce:init' && !context) {
      const { token, attemptId } = event.data;
      if (typeof token !== 'string' || typeof attemptId !== 'string' || !/^[a-f0-9-]{36}$/i.test(attemptId)) return;
      context = { token, attemptId, origin: location.origin };
    }
    if (event.data?.type === 'osce:lock') window.osceParentLocked = true;
  });
  window.osceParentLocked = false;
  window.parent.postMessage({ type: 'osce:ready' }, location.origin);
})();
