// Fragments are not sent to the server; only the explicit Start action claims a trial.
export function readTrialInviteFragment(fragment: string): string | null {
  return /^#invite=([a-f0-9]{20})$/.exec(fragment)?.[1] ?? null;
}
