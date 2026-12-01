export type SpecialDay = 'st_nicholas' | 'christmas_eve';

const SPECIAL_DAYS: Record<number, SpecialDay> = { 6: 'st_nicholas', 24: 'christmas_eve' };

export const getSpecialDay = (date: Date): SpecialDay | undefined => SPECIAL_DAYS[date.getDate()];
