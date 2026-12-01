import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { ZodType } from 'zod';
import { ApiAuthExpiredError, apiFetch } from '../../api';
import { useAuthentication } from '../useAuthentication';

// loads a resource once on mount; callers reload it explicitly after they changed it, or replace it with the state a
// write request answered with
export const useAuthenticatedResource = <T>(path: string, schema: ZodType<T>) => {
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

    const replace = (newResource: T) => {
        ++requestIdRef.current;
        setResource(newResource);
        setHasLoadError(false);
    };

    useEffect(() => {
        reload();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return { resource, hasLoadError, reload, replace };
};
