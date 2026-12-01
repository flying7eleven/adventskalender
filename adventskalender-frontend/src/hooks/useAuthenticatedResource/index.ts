import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ZodType } from 'zod';
import { ApiAuthExpiredError, apiFetch } from '../../api';
import { useAuthentication } from '../useAuthentication';

interface Options {
    // the backend also answers 403 to a user who lost the admin role, which must keep the session
    requiresAdmin?: boolean;
}

// loads a resource once on mount; callers reload it explicitly after they changed it, or replace it with the state a
// write request answered with
export const useAuthenticatedResource = <T>(path: string, schema: ZodType<T>, { requiresAdmin = false }: Options = {}) => {
    const [resource, setResource] = useState<T | null>(null);
    const [hasLoadError, setHasLoadError] = useState<boolean>(false);
    const auth = useAuthentication();
    const navigate = useNavigate();
    const requestIdRef = useRef<number>(0);

    const reload = () => {
        if (!auth.isAuthenticated) {
            return;
        }

        // each request gets an ID so that a late response of an outdated request cannot overwrite the current state
        const requestId = ++requestIdRef.current;
        apiFetch(path, schema)
            .then((loadedResource) => {
                if (requestId !== requestIdRef.current) {
                    return;
                }
                setResource(loadedResource);
                setHasLoadError(false);
            })
            .catch((error: unknown) => {
                if (error instanceof ApiAuthExpiredError && !requiresAdmin) {
                    auth.signout(() => navigate('/'));
                    return;
                }
                // a refused admin resource ends in the admin pages being dropped, or, if the role is still admin, in the
                // load error
                if (error instanceof ApiAuthExpiredError) {
                    auth.recheckRole();
                }
                if (requestId !== requestIdRef.current) {
                    return;
                }
                setHasLoadError(true);
            });
    };

    // an updater derives the new state from the latest one, so that overlapping write responses do not undo each other
    const replace = (update: T | ((current: T | null) => T)) => {
        ++requestIdRef.current;
        setResource((current) => (typeof update === 'function' ? (update as (current: T | null) => T)(current) : update));
        setHasLoadError(false);
    };

    useEffect(() => {
        reload();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return { resource, hasLoadError, reload, replace };
};
