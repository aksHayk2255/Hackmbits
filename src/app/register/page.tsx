import { PublicShell } from "@/components/PublicShell";
import { RegistrationForm } from "@/components/RegistrationForm";
import { getPublishedEvents, getSettingsMap } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string }>;
}) {
  const { event: initialSlug } = await searchParams;
  const [events, settings] = await Promise.all([
    getPublishedEvents(),
    getSettingsMap(),
  ]);

  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Team Registration
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Register your team for an event under {settings.event_name}.
        </p>

        <div className="mt-8">
          <RegistrationForm
            events={events}
            initialSlug={initialSlug}
            registrationEnabled={settings.registration_enabled_globally !== "false"}
          />
        </div>
      </div>
    </PublicShell>
  );
}
