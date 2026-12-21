import { PublicShell } from "@/components/PublicShell";
import { StatusLookupClient } from "@/components/StatusLookupClient";

export const dynamic = "force-dynamic";

export default async function StatusPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; email?: string }>;
}) {
  const { code, email } = await searchParams;

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Check Registration Status
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Look up your team roster, payment verification state, and next steps.
        </p>

        <div className="mt-8">
          <StatusLookupClient initialCode={code} initialEmail={email} />
        </div>
      </div>
    </PublicShell>
  );
}
