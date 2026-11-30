"use client";
import { LogOut } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { logout } from "@/lib/store/workspace";

export function LogoutButton({ label }: { label: string }) {
  const router = useRouter();
  return (
    <Button variant="secondary" onClick={async () => { await logout(); router.replace("/login"); }}>
      <LogOut size={18} aria-hidden="true" />{label}
    </Button>
  );
}
