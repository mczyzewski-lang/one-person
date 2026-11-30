"use client";
import { Button } from "@/components/ui/Button";
import { useRouter } from "@/i18n/navigation";

/** Closes the tab opened for the connect flow; if the browser refuses, goes to the app instead. */
export function CloseTabButton({ label }: { label: string }) {
  const router = useRouter();
  return (
    <Button className="mt-8" onClick={() => { window.close(); setTimeout(() => router.push("/app/settings"), 300); }}>{label}</Button>
  );
}
