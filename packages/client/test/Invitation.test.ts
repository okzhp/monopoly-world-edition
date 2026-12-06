import assert from 'node:assert/strict';
import { copyInvitation, invitationUrl } from '../src/utils/invitation.js';

const url = invitationUrl('http://nas:4001/game/?preview=1&room=111111#old', '234567');
assert.equal(url, 'http://nas:4001/game/?preview=1&room=234567');
const input = document.createElement('input');
input.readOnly = true; input.value = url; document.body.append(input);
const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const copyDescriptor = Object.getOwnPropertyDescriptor(document, 'execCommand');
let fallbackCalls = 0;
try {
  Object.defineProperty(document, 'execCommand', { configurable: true, value: (command: string) => {
    assert.equal(command, 'copy'); assert.equal(document.activeElement, input);
    assert.equal(input.selectionStart, 0); assert.equal(input.selectionEnd, url.length);
    fallbackCalls++; return true;
  } });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  assert.equal(await copyInvitation(input), true, 'LAN HTTP uses the selected visible link');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw Error('denied'); } } });
  assert.equal(await copyInvitation(input), true, 'Denied permissions fall back to copying the link');
  assert.equal(fallbackCalls, 2);
  let copied = '';
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value: string) => { copied = value; } } });
  assert.equal(await copyInvitation(input), true); assert.equal(copied, url); assert.equal(fallbackCalls, 2);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  Object.defineProperty(document, 'execCommand', { configurable: true, value: () => false });
  assert.equal(await copyInvitation(input), false, 'Never report success when both copy paths are unavailable');
} finally {
  if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor);
  else delete (navigator as any).clipboard;
  if (copyDescriptor) Object.defineProperty(document, 'execCommand', copyDescriptor);
  else delete (document as any).execCommand;
  input.remove();
}
console.log('✅ Invitation URLs and secure, LAN HTTP, denied and unavailable clipboard paths');
