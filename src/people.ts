/** People's names as owners take them. Pure; tested. */

export function personName(user: { firstName?: string; lastName?: string } | undefined | null): string {
  return `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.replace(/\s+/g, ' ').trim();
}

/** Unique "First Last" names of real people, in the order given. Pure; tested. */
export function peopleNames(users: { firstName?: string; lastName?: string; email?: string; origin?: string }[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of users) {
    if (u.origin === 'SYSTEM' || !u.email || /^unify@bizzdesign\.com$/i.test(u.email)) continue;
    const name = personName(u);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}
