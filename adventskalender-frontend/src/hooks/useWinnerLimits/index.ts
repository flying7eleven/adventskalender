import { HIGHEST_WINNER_LIMIT } from '../../api';
import { WinnerLimitsSchema, type WinnerLimits } from '../../schemas';
import { useAuthenticatedResource } from '../useAuthenticatedResource';

// the number of winners a day allows; the limits only cover the advent days of the current year, so winners of earlier
// years keep all package letters, as in the backend
export const winnerLimitOf = (limits: WinnerLimits, date: string) => limits.days.find((day) => day.day === date)?.max_winners ?? HIGHEST_WINNER_LIMIT;

export const useWinnerLimits = () => {
    const { resource: limits, hasLoadError, reload, replace } = useAuthenticatedResource('/winner-limits', WinnerLimitsSchema);
    return { limits, hasLoadError, reload, replace };
};
