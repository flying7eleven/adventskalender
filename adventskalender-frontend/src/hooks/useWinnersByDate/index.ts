import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiAuthExpiredError, apiFetch } from '../../api';
import { WinnersOnDateMap, WinnersOnDateMapSchema } from '../../schemas';
import { useAuthentication } from '../useAuthentication';

export const useWinnersByDate = () => {
    const [winners, setWinners] = useState<WinnersOnDateMap | null>(null);
    const [hasLoadError, setHasLoadError] = useState<boolean>(false);
    const auth = useAuthentication();
    const navigate = useNavigate();
    const requestIdRef = useRef<number>(0);

    const reload = () => {
        if (!auth.isAuthenticated) {
            return;
        }

        // each request gets an ID so that a late response of an outdated request cannot overwrite the current winners
        const requestId = ++requestIdRef.current;
        apiFetch('/participants/won', WinnersOnDateMapSchema)
            .then((loadedWinners) => {
                if (requestId !== requestIdRef.current) {
                    return;
                }
                setWinners(loadedWinners);
                setHasLoadError(false);
            })
            .catch((error: unknown) => {
                if (error instanceof ApiAuthExpiredError) {
                    auth.signout(() => navigate('/'));
                    return;
                }
                if (requestId !== requestIdRef.current) {
                    return;
                }
                setHasLoadError(true);
            });
    };

    useEffect(() => {
        reload();
        // load once on mount; callers reload explicitly after they changed winners
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return { winners, hasLoadError, reload };
};
