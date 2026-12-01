import { WinnerLimitsSchema, type WinnerLimits } from '../../schemas';
import { useAuthenticatedResource } from '../useAuthenticatedResource';

// the number of winners a day allows; days the backend does not list, like those of earlier years, use the default
export const winnerLimitOf = (limits: WinnerLimits, date: string) => limits.days.find((day) => day.day === date)?.max_winners ?? limits.default_max_winners;

export const useWinnerLimits = () => {
    const { resource: limits, hasLoadError, reload, replace } = useAuthenticatedResource('/winner-limits', WinnerLimitsSchema);
    return { limits, hasLoadError, reload, replace };
};
