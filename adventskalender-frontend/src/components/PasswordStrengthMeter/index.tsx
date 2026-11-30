import { useContext } from 'react';
import { cn } from '@/lib/utils';
import { LocalizationContext } from '../../provider/LocalizationContext';

interface Props {
    score: number | null;
}

const MAXIMUM_SCORE = 4;
const LABEL_KEYS = ['very_weak', 'weak', 'fair', 'good', 'strong'];

export const PasswordStrengthMeter = ({ score }: Props) => {
    const localizationContext = useContext(LocalizationContext);

    if (score === null) {
        return null;
    }

    const label = localizationContext.translate(`settings.cards.password.strength.${LABEL_KEYS[score] ?? LABEL_KEYS[0]}`);
    const isTooWeak = score < 2;

    return (
        <div className="flex items-center gap-3">
            <div role="img" aria-label={localizationContext.translate('settings.cards.password.strength.meter_label', [label, score, MAXIMUM_SCORE])} className="grid grow grid-cols-4 gap-1">
                {Array.from({ length: MAXIMUM_SCORE }, (_, index) => (
                    <span key={index} className={cn('h-1.5 rounded-[3px]', index < score ? (isTooWeak ? 'bg-destructive' : 'bg-primary') : 'border border-border bg-background')} />
                ))}
            </div>
            <span className="text-[13px] text-muted-foreground">
                {localizationContext.translate('settings.cards.password.strength.label')} <strong className="font-semibold text-foreground">{label}</strong>
            </span>
        </div>
    );
};
