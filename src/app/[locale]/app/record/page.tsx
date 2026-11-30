import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { Recorder } from "@/components/studio/Recorder";

export const metadata = { robots: { index: false, follow: false }, title: "One-Person AI" };

/** Full-screen Recording Studio: /app/record?ids=<id>[,<id>...] (several ids = Batch Recording). */
export default async function RecordPage({ params }: PageProps<"/[locale]/app/record">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense fallback={<div className="h-dvh bg-black" />}>
      <Recorder />
    </Suspense>
  );
}
