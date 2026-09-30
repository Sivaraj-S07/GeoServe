/**
 * useCancellationEvents — subscribes to the Socket.IO channel used for the
 * mutual booking-cancellation workflow and worker job-completion events.
 *
 * onEvent(type, payload) is called for each of:
 *   - "cancellation_requested" — someone sent you a cancellation request
 *   - "cancellation_resolved"  — your cancellation request was approved/rejected
 *   - "job_marked_complete"    — the worker locked the final amount for a job
 */
import { useEffect, useRef } from "react";
import { getSocket, disconnectSocket } from "../socket";

const EVENTS = ["cancellation_requested", "cancellation_resolved", "job_marked_complete"];

export function useCancellationEvents(user, onEvent) {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!user?.id) return undefined;

    const socket = getSocket();
    if (!socket) return undefined;

    const handlers = {};
    EVENTS.forEach((type) => {
      const handler = (payload) => onEventRef.current?.(type, payload);
      handlers[type] = handler;
      socket.on(type, handler);
    });

    return () => {
      EVENTS.forEach((type) => socket.off(type, handlers[type]));
    };
  }, [user?.id]);

  // Disconnect the shared socket when the app/user session actually ends
  // (call disconnectSocket() from logout logic elsewhere if desired).
  useEffect(() => () => {}, []);
}

export { disconnectSocket };
