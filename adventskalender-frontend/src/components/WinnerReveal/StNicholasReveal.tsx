import { useContext } from 'react';
import { DialogTitle } from '@/components/ui/dialog';
import { Boot, Mitre, Sparkle } from './illustrations';
import { translateCountedLead, translatePackageLabel } from './translations';
import { LocalizationContext } from '../../provider/LocalizationContext';
import type { WinnerInformation } from '../../api';

interface Props {
    day: number;
    formattedDate: string;
    winners: WinnerInformation[];
}

export const StNicholasReveal = ({ day, formattedDate, winners }: Props) => {
    const localizationContext = useContext(LocalizationContext);

    return (
        <div className="flex flex-col gap-7 text-center">
            {/* the band cancels the dialog padding to run from edge to edge */}
            <div className="relative -mx-8 -mt-8 flex flex-col items-center gap-2 bg-festive-band px-8 pt-10 pb-9 text-festive-band-foreground">
                <Sparkle size={16} className="text-primary" style={{ left: '8%', top: '22%' }} />
                <Sparkle size={10} className="[animation-delay:1.1s]" style={{ left: '17%', top: '62%' }} />
                <Sparkle size={12} className="text-primary [animation-delay:2.1s]" style={{ left: '27%', top: '14%' }} />
                <Sparkle size={14} className="text-primary [animation-delay:1.1s]" style={{ right: '9%', top: '58%' }} />
                <Sparkle size={10} style={{ right: '19%', top: '18%' }} />
                <Sparkle size={12} className="text-primary [animation-delay:2.1s]" style={{ right: '28%', top: '74%' }} />
                <Mitre />
                <p className="mt-1.5 text-xs font-semibold uppercase tracking-[0.08em]">{`${localizationContext.translate('calendar.reveal.special_days.st_nicholas')} · ${formattedDate}`}</p>
                <DialogTitle className="text-[clamp(44px,9vw,84px)] leading-none text-primary">{localizationContext.translate('calendar.selected_door.title', [day])}</DialogTitle>
                {winners.length > 0 && <p className="mt-1 text-[17px]">{translateCountedLead(localizationContext.translate, 'calendar.reveal.st_nicholas.lead', winners.length)}</p>}
            </div>
            {winners.length > 0 && (
                <ul className="grid w-full grid-cols-[repeat(auto-fit,minmax(128px,1fr))] gap-2.5">
                    {winners.map((winner) => (
                        <li key={winner.id} className="flex flex-col items-center gap-2.5 rounded-[14px] bg-raised px-2.5 pt-[18px] pb-4">
                            <div className="relative h-[114px] w-[84px]">
                                <Boot />
                                <span className="absolute top-10 left-5 flex size-[34px] items-center justify-center rounded-lg bg-primary font-display text-xl font-bold text-primary-foreground">
                                    {winner.presentIdentifier || '–'}
                                </span>
                            </div>
                            <span className="font-display text-[19px] leading-tight font-medium">
                                {winner.firstName} {winner.lastName}
                            </span>
                            <span className="text-[13px] text-muted-foreground">{translatePackageLabel(localizationContext.translate, winner.presentIdentifier)}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};
