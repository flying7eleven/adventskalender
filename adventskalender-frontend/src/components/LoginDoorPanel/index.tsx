import { useContext } from 'react';
import { cn } from '@/lib/utils';
import { LocalizationContext } from '../../provider/LocalizationContext';
import { getRaffleDate, isRaffleToday, RAFFLE_DAYS } from '../../utils/raffleDate';

export const LoginDoorPanel = () => {
    const localizationContext = useContext(LocalizationContext);
    const now = new Date();

    return (
        <div aria-hidden="true" className="hidden min-w-0 flex-[1_1_420px] flex-col justify-center gap-7 bg-card p-12 md:flex">
            <div className="mx-auto grid w-full max-w-[520px] grid-cols-6 gap-2">
                {RAFFLE_DAYS.map((day) => {
                    const isToday = isRaffleToday(day);
                    const isOpened = !isToday && getRaffleDate(day) < now;
                    return (
                        <div
                            key={day}
                            className={cn(
                                'flex aspect-square items-center justify-center rounded-[10px] border-[1.5px] font-display text-[clamp(16px,2.2vw,28px)] font-bold',
                                isToday ? 'border-primary bg-primary text-primary-foreground' : isOpened ? 'border-input bg-raised text-gold-ink' : 'border-border text-subtle-foreground'
                            )}
                        >
                            {day}
                        </div>
                    );
                })}
            </div>
            <p className="mx-auto w-full max-w-[520px] text-[17px] text-muted-foreground">{localizationContext.translate('login.tagline')}</p>
        </div>
    );
};
