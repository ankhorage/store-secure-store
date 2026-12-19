/***
 * Encode one SecureStore scope or key component into an injective provider-safe form.
 *
 * Only letters, digits and `-` pass through. Every other UTF-16 unit becomes `_` plus four hex
 * digits, so components are injective and `.` can safely separate service components.
 */
export function encodeSecureStoreComponent(component: string): string {
  return component
    .split('')
    .map((unit) =>
      /[A-Za-z0-9-]/u.test(unit) ? unit : `_${unit.charCodeAt(0).toString(16).padStart(4, '0')}`,
    )
    .join('');
}
