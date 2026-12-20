// API names are upper case ("COMMERCIAL BANKS"); show them in title case.
export const title = (s: string) =>
  s.toLowerCase().replace(/(^|[\s&(/_-])(\w)/g, (m) => m.toUpperCase());
