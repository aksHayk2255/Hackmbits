import { PublicShell } from "@/components/PublicShell";
import { PaymentSubmitClient } from "@/components/PaymentSubmitClient";

export const dynamic = "force-dynamic";

export default async function PaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ registrationCode: string }>;
  searchParams: Promise<{ email?: string }>;
}) {
  const { registrationCode } = await params;
  const { email } = await searchParams;

  return (
    <PublicShell>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Manual Payment Submission
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Complete your payment and upload the receipt screenshot for verification.
        </p>

        <div className="mt-8">
          <PaymentSubmitClient
            registrationCode={registrationCode}
            initialEmail={email}
          />
        </div>
      </div>
    </PublicShell>
  );
}
