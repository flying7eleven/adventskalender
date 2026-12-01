import { HIGHEST_WINNER_LIMIT } from '../../api';
import type { TranslationVariable } from '../../provider/LocalizationContext';

type Translate = (key: string, variables?: TranslationVariable[]) => string;

// the number words are capitalized, so every counted lead has to start a sentence with the count
export const translateCountedLead = (translate: Translate, keyPrefix: string, count: number) => {
    if (count === 1) {
        return translate(`${keyPrefix}_one`);
    }
    const countText = count <= HIGHEST_WINNER_LIMIT ? translate(`calendar.reveal.number_words.${count}`) : count;
    return translate(`${keyPrefix}_other`, [countText]);
};

export const translatePackageLabel = (translate: Translate, presentIdentifier: string | null | undefined) =>
    presentIdentifier ? translate('calendar.selected_door.package', [presentIdentifier]) : translate('calendar.selected_door.no_package');
