import { useContext } from 'react';
import { format } from 'date-fns';
import { Gift, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { DoorBadge } from '../DoorBadge';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { getRaffleDate } from '../../utils/raffleDate';
import { sortByPackage } from '../../utils/sortByPackage';
import { translateCount } from '../../utils/translateCount';
import type { Participant } from '../../schemas';

interface Props {
    day: number;
    winners: Participant[];
    maxWinners: number;
    canPick: boolean;
    isPicking: boolean;
    onPick: () => void;
}

export const SelectedDoorCard = ({ day, winners, maxWinners, canPick, isPicking, onPick }: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const sortedWinners = sortByPackage(winners, (winner) => winner.present_identifier);
    const openSlots = Math.max(maxWinners - winners.length, 0);

    return (
        <div className="@container flex flex-col gap-[18px] rounded-2xl border bg-card p-6">
            {/* the date never wraps: next to the badge where the card is wide enough, below badge and title where it is not */}
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1">
                <DoorBadge day={day} className="@[22.5rem]:row-span-2" />
                <h2 className="font-display text-2xl font-bold leading-tight @[22.5rem]:self-end">{localizationContext.translate('calendar.selected_door.title', [day])}</h2>
                <p className="col-span-2 whitespace-nowrap text-muted-foreground @[22.5rem]:col-span-1 @[22.5rem]:self-start">
                    {format(getRaffleDate(day), localizationContext.translate('calendar.dialogs.new_winners.date_format'), { locale: localizationContext.dateLocale })}
                </p>
            </div>
            <p className="text-muted-foreground">{translateCount(localizationContext.translate, 'calendar.cards.pick_new_winner.description', winners.length)}</p>
            <ul className="flex flex-col gap-1.5">
                {sortedWinners.map((winner) => (
                    <li key={winner.id} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-solid bg-raised px-3.5">
                        <span>
                            {winner.first_name} {winner.last_name}
                        </span>
                        <span className={cn('font-semibold', winner.present_identifier ? 'text-gold-ink' : 'text-destructive')}>
                            {winner.present_identifier
                                ? localizationContext.translate('calendar.selected_door.package', [winner.present_identifier])
                                : localizationContext.translate('calendar.selected_door.no_package')}
                        </span>
                    </li>
                ))}
                {Array.from({ length: openSlots }, (_, index) => (
                    <li key={`open-slot-${index}`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 text-subtle-foreground">
                        <span>{localizationContext.translate('calendar.selected_door.open_slot')}</span>
                        <span aria-hidden="true">–</span>
                    </li>
                ))}
            </ul>
            {maxWinners === 0 ? (
                <p className="rounded-lg bg-background px-3.5 py-3 text-muted-foreground">{localizationContext.translate('calendar.selected_door.no_draw')}</p>
            ) : openSlots > 0 ? (
                <Button size="lg" className="gap-2.5" disabled={!canPick || isPicking} onClick={onPick}>
                    {isPicking ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Gift aria-hidden="true" />}
                    {localizationContext.translate('calendar.pick_winner_button')}
                </Button>
            ) : (
                <p className="rounded-lg bg-background px-3.5 py-3 text-muted-foreground">{localizationContext.translate('calendar.dialogs.max_winners_per_day')}</p>
            )}
        </div>
    );
};
