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
        <div className="flex flex-col items-center gap-7 pt-4 text-center">
            <div className="flex flex-col items-center gap-2">
                <BrandStar filled className="size-9" />
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-gold-ink">{formattedDate}</p>
                <DialogTitle className="text-[clamp(44px,9vw,84px)] leading-none text-gold-ink">{localizationContext.translate('calendar.selected_door.title', [day])}</DialogTitle>
                <p className="text-[17px] text-muted-foreground">{localizationContext.translate('calendar.reveal.winner_count', [winners.length])}</p>
            </div>
            {winners.length > 0 && (
                <ul className="flex w-full flex-col gap-2">
                    {sortedWinners.map((winner) => (
                        <li key={winner.id} className="flex items-center gap-4 rounded-xl bg-raised py-2.5 pr-4 pl-2.5 text-left">
                            <span className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-primary font-display text-2xl font-bold text-primary-foreground">
                                {winner.presentIdentifier || '–'}
                            </span>
                            <span className="font-display text-[clamp(20px,3.4vw,28px)] font-medium">
                                {winner.firstName} {winner.lastName}
                            </span>
                            <span className="ml-auto text-[13px] text-muted-foreground">{translatePackageLabel(localizationContext.translate, winner.presentIdentifier)}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};
