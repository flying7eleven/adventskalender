import type { TranslationVariable } from '../provider/LocalizationContext';

export type Translate = (key: string, variables?: TranslationVariable[]) => string;

export const translateCount = (translate: Translate, keyPrefix: string, count: number) => (count === 1 ? translate(`${keyPrefix}_one`) : translate(`${keyPrefix}_other`, [count]));
