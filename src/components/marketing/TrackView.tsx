"use client";
import { useEffect } from "react";
import { track, type EventName } from "@/lib/analytics/events";

export function TrackView({ event, props }: { event: EventName; props?: Record<string, unknown> }) {
  useEffect(() => {
    track(event, props);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);
  return null;
}
