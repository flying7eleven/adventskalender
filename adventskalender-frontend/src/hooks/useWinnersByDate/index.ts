import { WinnersOnDateMapSchema } from '../../schemas';
import { useAuthenticatedResource } from '../useAuthenticatedResource';

export const useWinnersByDate = () => {
    const { resource: winners, hasLoadError, reload } = useAuthenticatedResource('/participants/won', WinnersOnDateMapSchema);
    return { winners, hasLoadError, reload };
};
