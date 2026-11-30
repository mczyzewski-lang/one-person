"use client";
import { useEffect } from "react";
import { captureAttribution } from "@/lib/analytics/events";

/** Stores first-touch UTM / creative attribution so it survives navigation, language changes and signup. */
export function AttributionKeeper({ locale }: { locale: string }) {
  useEffect(() => {
    captureAttribution(locale);
  }, [locale]);
  return null;
}
