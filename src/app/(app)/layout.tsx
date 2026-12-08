import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ensureOverdueNotifications, unreadCount } from "@/lib/services/notify";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await ensureOverdueNotifications(user);
  const unread = await unreadCount(user.id);
  return (
    <Shell user={user} unread={unread}>
      {children}
    </Shell>
  );
}
