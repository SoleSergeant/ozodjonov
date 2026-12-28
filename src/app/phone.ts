// What the Android app (android/) adds to this page. In a browser there is no phone, and nothing changes.
type Bridge = {
  secure(): boolean; // the phone has a screen lock, and the app asks for it
  opened(): void; // the vault is open, so it's a good time to ask about notifications
  shared(): string; // JSON, once: { text } or { data (base64), type }
  logged(day: string): void; // something was added on this day, so no reminder is needed; "" when nothing was
  checked(count: number): void; // the answer to a reminder's check; -1 when locked
  reminder(): string; // "21:00", or "" when off
  setReminder(time: string): void;
  addButton(): boolean; // offers the home-screen button
  close(): void;
  // From version 1.2:
  wishes?(): string; // telling the owner about New Year wishes: "on", "off", or "" when it has no pass yet
  setWishes?(pass: string): void; // the pass, or "off"
  // From version 1.3:
  wishesSeen?(newest: number): void; // when the newest wish on the screen came: its notification can go
  canNotify?(): boolean; // false when Android blocks the app's notifications
};
export const phone = (globalThis as { OzPhone?: Bridge }).OzPhone;

export type Shared = Blob | string;
export function sharedFromPhone(): Shared | undefined {
  const s = JSON.parse(phone?.shared() || 'null') as { text?: string; data?: string; type?: string } | null;
  if (s?.text) return s.text;
  if (s?.data) return new Blob([Uint8Array.from(atob(s.data), (c) => c.charCodeAt(0))], { type: s.type });
}

/** Android's back button: closes the open panel. False when there is none. */
export function closeSheet() {
  const sheet = [...document.querySelectorAll('dialog[open]')].at(-1);
  sheet?.dispatchEvent(new Event('cancel', { cancelable: true }));
  return !!sheet;
}
