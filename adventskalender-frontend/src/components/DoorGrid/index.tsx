import { useContext } from 'react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { getRaffleDate, isRaffleToday, RAFFLE_DAYS } from '../../utils/raffleDate';

// more dots than this do not fit into a door, so larger days show their count as a fraction
const MAX_DOTS = 8;

interface Props {
    selectedDay: number;
    winnerCounts: Partial<Record<number, number>>;
    winnerLimits: Record<number, number>;
    onSelectDay: (day: number) => void;
}

export const DoorGrid = ({ selectedDay, winnerCounts, winnerLimits, onSelectDay }: Props) => {
    const localizationContext = useContext(LocalizationContext);
    const weekdayFormat = localizationContext.translate('calendar.doors.weekday_format');

    return (
        <>
            <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6">
                {RAFFLE_DAYS.map((day) => {
                    const count = winnerCounts[day] ?? 0;
                    const maxWinners = winnerLimits[day];
                    const isSelected = day === selectedDay;
                    const isToday = isRaffleToday(day);
                    const isNoDraw = maxWinners === 0;
                    const isFull = !isNoDraw && count >= maxWinners;
                    const label =
                        (isNoDraw ? localizationContext.translate('calendar.doors.door_label_no_draw', [day]) : localizationContext.translate('calendar.doors.door_label', [day, count, maxWinners])) +
                        (isToday ? localizationContext.translate('calendar.doors.today_suffix') : '');

                    return (
                        <button
                            key={day}
                            type="button"
                            aria-label={label}
                            aria-pressed={isSelected}
                            onClick={() => onSelectDay(day)}
                            className={cn(
                                'flex aspect-[1/1.08] min-h-14 cursor-pointer flex-col items-center justify-between rounded-xl border-[1.5px] px-1.5 py-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                                isSelected
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : isToday
                                      ? 'border-gold-line bg-raised text-foreground'
                                      : isFull
                                        ? 'border-border bg-card text-foreground/80'
                                        : isNoDraw
                                          ? 'border-dashed border-border-subtle text-subtle-foreground hover:bg-raised'
                                          : 'border-border-subtle text-subtle-foreground hover:bg-raised'
                            )}
                        >
                            <span className={cn('text-[11px] font-semibold uppercase tracking-[0.06em]', isSelected ? 'text-primary-foreground/75' : isToday && 'text-gold-ink')}>
                                {format(getRaffleDate(day), weekdayFormat, { locale: localizationContext.dateLocale })}
                            </span>
                            <span className="font-display text-[clamp(22px,4.2vw,46px)] font-bold leading-none">{day}</span>
                            {maxWinners > MAX_DOTS ? (
                                <span aria-hidden="true" className={cn('text-[11px] font-semibold leading-none', isSelected ? 'text-primary-foreground' : 'text-gold-ink')}>
                                    {count}/{maxWinners}
                                </span>
                            ) : (
                                <span aria-hidden="true" className="flex gap-0.5">
                                    {Array.from({ length: maxWinners }, (_, index) => (
                                        <span
                                            key={index}
                                            className={cn(
                                                'size-1.5 rounded-full',
                                                index < count ? (isSelected ? 'bg-primary-foreground' : 'bg-gold-ink') : isSelected ? 'bg-primary-foreground/30' : 'bg-border'
                                            )}
                                        />
                                    ))}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-muted-foreground">
                <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-3.5 rounded border-[1.5px] border-border bg-card" />
                    {localizationContext.translate('calendar.doors.legend.full')}
                </span>
                <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-3.5 rounded border-[1.5px] border-dashed border-border-subtle" />
                    {localizationContext.translate('calendar.doors.legend.no_draw')}
                </span>
                <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-3.5 rounded border-[1.5px] border-gold-line" />
                    {localizationContext.translate('calendar.doors.legend.today')}
                </span>
                <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-3.5 rounded bg-primary" />
                    {localizationContext.translate('calendar.doors.legend.selected')}
                </span>
                <span className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-gold-ink" />
                    {localizationContext.translate('calendar.doors.legend.dot')}
                </span>
            </div>
        </>
    );
};
