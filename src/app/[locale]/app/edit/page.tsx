import { Suspense } from "react";
import { setRequestLocale } from "next-intl/server";
import { Editor } from "@/components/studio/Editor";

export const metadata = { robots: { index: false, follow: false }, title: "One-Person AI" };

/** Video editor: /app/edit?id=<content item id>. Works on phone and desktop. */
export default async function EditPage({ params }: PageProps<"/[locale]/app/record">) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <Suspense fallback={<div className="h-dvh bg-bg" />}>
      <Editor />
    </Suspense>
  );
}
