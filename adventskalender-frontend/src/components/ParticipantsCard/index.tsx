import { useContext } from 'react';
import { LocalizationContext } from '../../provider/LocalizationContext';

interface Props {
    total: number;
    won: number;
    eligible: number;
}

export const ParticipantsCard = ({ total, won, eligible }: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const wonShare = total > 0 ? (won / total) * 100 : 0;

    return (
        <div className="flex flex-col gap-4 rounded-2xl border bg-card p-6">
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold">{localizationContext.translate('calendar.participants.title')}</h2>
                <span className="text-[13px] text-muted-foreground">{`${total} ${localizationContext.translate('calendar.cards.total.description')}`}</span>
            </div>
            <div role="img" aria-label={localizationContext.translate('calendar.participants.progress_label', [won, total])} className="h-2.5 overflow-hidden rounded-[5px] bg-background">
                <div className="h-full rounded-[5px] bg-primary" style={{ width: `${wonShare}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div>
                    <div className="font-display text-4xl font-bold leading-none text-gold-ink">{won}</div>
                    <div className="mt-1 text-[13px] text-muted-foreground">{localizationContext.translate('calendar.cards.won.description')}</div>
                </div>
                <div>
                    <div className="font-display text-4xl font-bold leading-none">{eligible}</div>
                    <div className="mt-1 text-[13px] text-muted-foreground">{localizationContext.translate('calendar.cards.eligible.description')}</div>
                </div>
            </div>
        </div>
    );
};
