import { useContext } from 'react';
import { format, parse } from 'date-fns';
import { DialogTitle } from '@/components/ui/dialog';
import { BrandStar } from '../BrandStar';
import { ChristmasEveReveal } from './ChristmasEveReveal';
import { StNicholasReveal } from './StNicholasReveal';
import { translatePackageLabel } from './translations';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { sortByPackage } from '../../utils/sortByPackage';
import { getSpecialDay } from '../../utils/specialDays';
import { translateCount } from '../../utils/translateCount';
import type { WinnerInformation } from '../../api';

interface Props {
    date: string;
    winners: WinnerInformation[];
}

export const WinnerReveal = ({ date, winners }: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const winningDate = parse(date, 'yyyy-MM-dd', new Date());
    const day = winningDate.getDate();
    const specialDay = getSpecialDay(winningDate);
    const formattedDate = format(winningDate, localizationContext.translate('calendar.dialogs.new_winners.date_format'), { locale: localizationContext.dateLocale });
    const sortedWinners = sortByPackage(winners, (winner) => winner.presentIdentifier);

    if (specialDay === 'st_nicholas') {
        return <StNicholasReveal day={day} formattedDate={formattedDate} winners={sortedWinners} />;
    }
    if (specialDay === 'christmas_eve') {
        return <ChristmasEveReveal day={day} formattedDate={formattedDate} winners={sortedWinners} />;
    }

    return (
        <div className="flex flex-col items-center gap-5 pt-2 text-center sm:flex-row sm:items-center sm:gap-8 sm:pt-0">
            <div className="flex shrink-0 flex-col items-center gap-1.5 sm:w-64">
                <BrandStar filled className="size-7" />
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">{formattedDate}</p>
                <DialogTitle className="text-[36px] leading-none whitespace-nowrap text-gold-ink">{localizationContext.translate('calendar.selected_door.title', [day])}</DialogTitle>
                {winners.length > 0 && <p className="text-[15px] text-muted-foreground">{translateCount(localizationContext.translate, 'calendar.reveal.winner_count', winners.length)}</p>}
            </div>
            {winners.length > 0 && (
                <ul className="grid w-full grid-cols-1 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
                    {sortedWinners.map((winner) => (
                        <li key={winner.id} className="flex items-center gap-3 rounded-lg bg-raised py-1 pr-3 pl-1 text-left">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary font-display text-base font-bold text-primary-foreground">
                                {winner.presentIdentifier || '–'}
                            </span>
                            <span className="min-w-0 font-display text-[15px] leading-tight font-medium">
                                {winner.firstName} {winner.lastName}
                            </span>
                            <span className="ml-auto shrink-0 text-xs text-muted-foreground">{translatePackageLabel(localizationContext.translate, winner.presentIdentifier)}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};
