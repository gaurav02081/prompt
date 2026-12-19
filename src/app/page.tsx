import { Suspense } from "react";
import { requireUser } from "@/lib/api";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/lib/auth";
import LoginForm from "@/components/LoginForm";
import Workspace from "@/components/Workspace";

async function Gate() {
  const user = await requireUser();
  if (!user) return <LoginForm demoEmail={DEMO_EMAIL} demoPassword={DEMO_PASSWORD} />;
  return <Workspace user={user} />;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-slate-400" role="status">
          Loading YearWise…
        </p>
      }
    >
      <Gate />
    </Suspense>
  );
}
