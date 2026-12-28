/** "Kupondole, Lalitpur". Some addresses already end with the city. */
export function formatPlace(address: string, city: string): string {
  const street = address.trim()
  // The space keeps "Newtown" from counting as an address in "Town".
  const words = ` ${street.toLowerCase().replaceAll(',', ' ')}`
  if (city && words.endsWith(` ${city.toLowerCase()}`)) return street
  return [street, city].filter(Boolean).join(', ')
}
