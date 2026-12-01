import { parse } from 'date-fns';
import { getSpecialDay, type SpecialDay } from '../../utils/specialDays';

// the reveal is posted as a screenshot, so it is wide and low: the header sits beside the winners
const REVEAL_DIALOG_CLASS_NAME = 'max-w-[960px] border-[1.5px] border-primary';

const SPECIAL_DAY_DIALOG_CLASS_NAMES: Record<SpecialDay, string> = {
    // the close button sits on the red band of narrow screens
    st_nicholas: 'max-sm:[&>button:last-child]:text-festive-band-foreground max-sm:[&>button:last-child]:focus-visible:outline-festive-band-foreground',
    christmas_eve: 'outline-[1.5px] outline-offset-[6px] outline-primary',
};

export const getRevealDialogClassName = (date: string) => {
    const specialDay = getSpecialDay(parse(date, 'yyyy-MM-dd', new Date()));
    return [REVEAL_DIALOG_CLASS_NAME, specialDay && SPECIAL_DAY_DIALOG_CLASS_NAMES[specialDay]];
};
