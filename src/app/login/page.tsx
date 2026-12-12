import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/account-forms";
import "./cover.css";

export const dynamic = "force-dynamic";

function safeNext(value: string | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/login")) return "/";
  return value;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  const params = await searchParams;
  if (user) redirect(safeNext(params.next));
  return (
    <div className="login-cover">
      <div className="login-cover-inner">
        <p className="login-mark">
          Daydream
          <span>Works</span>
        </p>
        <p className="login-company">Daydream Works Sdn. Bhd.</p>
        <h1>Sign in</h1>
        <p className="lede">See what you need to do today. Accounts are created by a director.</p>
        <LoginForm nextPath={safeNext(params.next)} />
      </div>
    </div>
  );
}
