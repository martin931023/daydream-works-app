import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { NotificationList } from "@/components/account-forms";
import { formatDateTimeKL } from "@/lib/dates";
import { listNotifications } from "@/lib/services/notify";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const notifications = await listNotifications(user);
  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Notifications</h1>
          <p className="lede">In the app only. Email and WhatsApp come later.</p>
        </div>
      </div>
      <NotificationList items={notifications.map((item) => ({ ...item, createdLabel: formatDateTimeKL(new Date(item.createdAt)) }))} />
    </div>
  );
}
