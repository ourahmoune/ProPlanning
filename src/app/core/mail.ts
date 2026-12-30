export const MAIL_VARIABLES = [
  { name: 'prenom', example: 'Camille' },
  { name: 'nom', example: 'Martin' },
  { name: 'entreprise', example: 'Votre entreprise' },
  { name: 'changement', example: 'Modification' },
  { name: 'site', example: 'Entrepôt Nord' },
  { name: 'date', example: 'lundi 4 janvier 2027' },
  { name: 'horaire', example: '08:00–16:00' },
] as const;

/** Remplace les {{variables}} ; une variable inconnue reste visible telle quelle. */
export function renderMail(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (raw, name: string) =>
    Object.hasOwn(values, name) ? values[name] : raw,
  );
}
