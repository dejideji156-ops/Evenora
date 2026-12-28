// Sidebar sections and the record type ("kind") each one shows. "Today" shows every type.
export const sections = [
  "Today", "Tasks", "Bills", "Subscriptions", "Repairs", "Documents", "Home", "Warranties",
  "Vehicles", "Appointments", "Education", "Work", "Shopping", "Travel", "Goals", "Contacts",
  "Emergency",
] as const;
export type Section = (typeof sections)[number];

export const kinds = [
  "task", "bill", "subscription", "repair", "document", "home", "warranty", "vehicle",
  "appointment", "education", "work", "shopping", "travel", "goal", "contact", "emergency",
  "purchase", "asset", "other",
] as const;
export type Kind = (typeof kinds)[number];

const sectionKinds: Record<Exclude<Section, "Today">, Kind> = {
  Tasks: "task", Bills: "bill", Subscriptions: "subscription", Repairs: "repair",
  Documents: "document", Home: "home", Warranties: "warranty", Vehicles: "vehicle",
  Appointments: "appointment", Education: "education", Work: "work", Shopping: "shopping",
  Travel: "travel", Goals: "goal", Contacts: "contact", Emergency: "emergency",
};

/** The record type a section filters by; null for "Today", which shows everything. */
export function kindForSection(section: Section): Kind | null {
  return section === "Today" ? null : sectionKinds[section];
}

export function parseSection(value: unknown): Section {
  return sections.find((s) => s === value) ?? "Today";
}

export function isKind(value: string): value is Kind {
  return (kinds as readonly string[]).includes(value);
}
