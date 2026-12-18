export const PROTOCOL = 'monkeyai';
export const DEEP_LINK_PREFIX = `${PROTOCOL}://`;

/** True when the string is a monkeyai:// deep link. */
export function isDeepLink(value: string): boolean {
  return typeof value === 'string' && value.toLowerCase().startsWith(DEEP_LINK_PREFIX);
}

/** Return the first monkeyai:// deep link found in an argv array, if any. */
export function findDeepLink(argv: string[]): string | undefined {
  for (const arg of argv) {
    if (isDeepLink(arg)) return arg;
  }
  return undefined;
}
