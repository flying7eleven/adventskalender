import { useState, useEffect, useCallback, ReactNode } from 'react';
import { AuthenticationContext, type SigninCallbacks } from '../../hooks/useAuthentication';
import { ApiAuthExpiredError, ApiResponseError, apiFetch } from '../../api';
import { type Role, SessionInformationSchema } from '../../schemas';

export const AuthenticationProvider = ({ children }: { children: ReactNode }) => {
    // Remove token state - authentication is now server-side via httpOnly cookies
    const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [expiresIn, setExpiresIn] = useState<number | null>(null);
    const [user, setUser] = useState<{ username: string; role: Role } | null>(null);
    const [hasSessionExpired, setHasSessionExpired] = useState<boolean>(false);

    // Check authentication status on mount by calling /auth/me
    useEffect(() => {
        apiFetch('/auth/me', SessionInformationSchema)
            .then((sessionInformation) => {
                setIsAuthenticated(true);
                setExpiresIn(sessionInformation.expires_in);
                setUser({ username: sessionInformation.username, role: sessionInformation.role });
            })
            .catch(() => {
                setIsAuthenticated(false);
                setExpiresIn(null);
                setUser(null);
            })
            .finally(() => {
                setIsLoading(false);
            });
    }, []);

    const signin = (username: string, password: string, callbacks: SigninCallbacks) => {
        const requestData = {
            username,
            password,
        };

        // the rejection handler sits beside the success handler so that a throwing
        // onSuccess is never reported as a failed login
        apiFetch('/auth/token', SessionInformationSchema, { method: 'POST', body: requestData }).then(
            (sessionInformation) => {
                setExpiresIn(sessionInformation.expires_in);
                setUser({ username: sessionInformation.username, role: sessionInformation.role });
                setIsAuthenticated(true);
                setHasSessionExpired(false);
                callbacks.onSuccess();
            },
            (error: unknown) => {
                setIsAuthenticated(false);
                setExpiresIn(null);
                setUser(null);
                if ((error instanceof ApiAuthExpiredError && error.status === 401) || (error instanceof ApiResponseError && error.status === 400)) {
                    callbacks.onInvalidCredentials();
                } else if (error instanceof ApiResponseError && error.status === 429) {
                    const retryAfter = Number.parseInt(error.response.headers.get('Retry-After') || '0', 10);
                    callbacks.onRateLimited(Number.isNaN(retryAfter) ? 0 : retryAfter);
                } else {
                    callbacks.onError();
                }
            }
        );
    };

    const signoutLocally = () => {
        setIsAuthenticated(false);
        setExpiresIn(null);
        setUser(null);
    };

    // the backend already ended the session, so only the local state is cleared; the login page names the expiry
    const expireSession = useCallback(() => {
        setHasSessionExpired(true);
        signoutLocally();
    }, []);

    const signout = (callback: VoidFunction) => {
        apiFetch('/auth/logout', { method: 'POST' })
            // Even if logout fails, clear local state
            .catch(() => undefined)
            .then(() => {
                signoutLocally();
                callback();
            });
    };

    const refresh = useCallback((successCallback: (expiresIn: number) => void, failCallback: VoidFunction) => {
        apiFetch('/auth/refresh', SessionInformationSchema, { method: 'POST' })
            .then((sessionInformation) => {
                setExpiresIn(sessionInformation.expires_in);
                setUser({ username: sessionInformation.username, role: sessionInformation.role });
                successCallback(sessionInformation.expires_in);
            })
            .catch(() => {
                failCallback();
            });
    }, []);

    // the backend answers both an ended session and a missing admin role with 403, so a rejected admin request asks for
    // the current session: a demoted admin keeps the session without the admin pages, an ended session expires, and
    // any other failure keeps the current state
    const recheckRole = useCallback(() => {
        apiFetch('/auth/me', SessionInformationSchema)
            .then((sessionInformation) => setUser({ username: sessionInformation.username, role: sessionInformation.role }))
            .catch((error: unknown) => {
                if (error instanceof ApiAuthExpiredError) {
                    expireSession();
                }
            });
    }, [expireSession]);

    const value = {
        isAuthenticated,
        isLoading,
        username: user?.username ?? null,
        isAdmin: user?.role === 'admin',
        expiresIn,
        hasSessionExpired,
        signin,
        signout,
        expireSession,
        refresh,
        recheckRole,
    };

    return <AuthenticationContext.Provider value={value}>{children}</AuthenticationContext.Provider>;
};
