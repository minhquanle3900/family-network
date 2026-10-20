const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * Id for a new person, place or home: the time plus random characters, so two records added in
 * the same millisecond (or on two devices later merged) still differ. Short enough that GEDCOM
 * references such as @I…@ stay within the 22-character limit. Uses crypto.getRandomValues, which
 * unlike crypto.randomUUID also works over plain http on the LAN.
 */
export const newId = (prefix = ''): string => {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const random = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `${prefix}${Date.now().toString(36)}${random}`;
};
