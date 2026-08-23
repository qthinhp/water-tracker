// Turn Postgres/Supabase errors into something a person can act on.
// Without this the screens just render zeros forever and nobody knows why.

type SupabaseIshError = { message?: string; code?: string; details?: string } | null | undefined;

export function friendlyError(e: SupabaseIshError): string | null {
  if (!e) return null;
  const msg = e.message ?? "";

  // No network: the offline queue has it, so reassure rather than alarm.
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return "Can't reach the server right now — anything you log is saved on this device and will sync.";
  }
  // Schema not applied yet (missing function/table/column).
  if (e.code === "42883" || e.code === "42P01" || e.code === "42703" ||
      /does not exist|schema cache/i.test(msg)) {
    return "This app's database isn't set up yet. Run supabase/setup.sql in the Supabase SQL editor, then reload.";
  }
  // Our own validation rules.
  if (e.code === "23514" || e.code === "P0001") {
    return msg.replace(/^ERROR:\s*/i, "") || "That value isn't allowed.";
  }
  if (/jwt|token is expired|not authenticated|invalid claim/i.test(msg)) {
    return "Your sign-in expired — please sign in again.";
  }
  if (e.code === "42501") {
    return "You don't have permission to do that.";
  }
  return msg || "Something went wrong.";
}
