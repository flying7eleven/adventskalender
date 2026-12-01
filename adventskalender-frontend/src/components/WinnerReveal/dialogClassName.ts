import { parse } from 'date-fns';
import { getSpecialDay, type SpecialDay } from '../../utils/specialDays';

const SPECIAL_DAY_DIALOG_CLASS_NAMES: Partial<Record<SpecialDay, string>> = {
    // the close button sits on the red band
    st_nicholas: 'max-w-[820px] [&>button:last-child]:text-festive-band-foreground',
};

export const getRevealDialogClassName = (date: string) => {
    const specialDay = getSpecialDay(parse(date, 'yyyy-MM-dd', new Date()));
    return specialDay && SPECIAL_DAY_DIALOG_CLASS_NAMES[specialDay];
};
