export function invitationUrl(href: string, roomCode: string): string {
  const url = new URL(href);
  url.searchParams.set('room', roomCode);
  url.hash = '';
  return url.href;
}

/** LAN HTTP pages may have no Clipboard API; keep the visible link selectable. */
export async function copyInvitation(input: HTMLInputElement): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(input.value);
      return true;
    }
  } catch { /* Fall back when clipboard permission is unavailable. */ }
  input.focus();
  input.select();
  input.setSelectionRange(0, input.value.length);
  try { return document.execCommand('copy'); }
  catch { return false; }
}
