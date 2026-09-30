/**
 * useSocketEvents — generic Socket.IO event subscription hook.
 *
 * Same pattern as useCancellationEvents, generalized so any component can
 * listen for a set of event names on the shared socket without opening its
 * own connection. Used to replace fixed-interval polling (chat, support,
 * payment status) with push-driven updates, which cuts the repeated
 * SELECT/UPDATE queries those polls were issuing every few seconds.
 *
 * onEvent(type, payload) fires for each event in `events` that arrives
 * while `enabled` is true.
 */
import { useEffect, useRef } from "react";
import { getSocket } from "../socket";

export function useSocketEvents(events, onEvent, enabled = true) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled) return undefined;

    const socket = getSocket();
    if (!socket) return undefined;

    const handlers = {};
    events.forEach((type) => {
      const handler = (payload) => onEventRef.current?.(type, payload);
      handlers[type] = handler;
      socket.on(type, handler);
    });

    return () => {
      events.forEach((type) => socket.off(type, handlers[type]));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, events.join(",")]);
}
