/** Where the office does not check the form, any words may stand in place of a number or an address. */
export function PhoneLink({ phone }: { phone: string }) {
  return /^\+\d+$/.test(phone) ? <a href={`tel:${phone}`}>{phone}</a> : <>{phone}</>;
}

export function EmailLink({ email, subject }: { email: string; subject?: string }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return <>{email}</>;
  return <a href={`mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`}>{email}</a>;
}
