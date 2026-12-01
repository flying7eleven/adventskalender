import { act, render, waitFor } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import { AuthenticationProvider } from './index';
import { useAuthentication, type SigninCallbacks } from '../../hooks/useAuthentication';
import { API_BACKEND_URL } from '../../api';

type SigninFn = (user: string, password: string, callbacks: SigninCallbacks) => void;

interface ProbeState {
    signin: SigninFn | null;
    expireSession: (() => void) | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    expiresIn: number | null;
    hasSessionExpired: boolean;
}

const renderProbe = () => {
    const state: ProbeState = { signin: null, expireSession: null, isAuthenticated: false, isLoading: true, expiresIn: null, hasSessionExpired: false };
    const ProbeComponent = () => {
        const auth = useAuthentication();
        state.signin = auth.signin;
        state.expireSession = auth.expireSession;
        state.isAuthenticated = auth.isAuthenticated;
        state.isLoading = auth.isLoading;
        state.expiresIn = auth.expiresIn;
        state.hasSessionExpired = auth.hasSessionExpired;
        return null;
    };
    render(
        <AuthenticationProvider>
            <ProbeComponent />
        </AuthenticationProvider>
    );
    return state;
};

const jsonResponse = (body: unknown, status = 200) => ({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) }) as unknown as Response;

const mockFetch = (tokenResponse: () => Promise<Response>, meResponse: () => Promise<Response> = () => Promise.resolve(jsonResponse({}, 401))) => {
    global.fetch = vi.fn().mockImplementation((url: RequestInfo | URL) => {
        if (String(url) === `${API_BACKEND_URL}/auth/token`) {
            return tokenResponse();
        }
        return meResponse();
    });
};

const signinCallbacks = () => ({
    onSuccess: vi.fn(),
    onInvalidCredentials: vi.fn(),
    onRateLimited: vi.fn(),
    onError: vi.fn(),
});

const renderReadyProbe = async () => {
    const probe = renderProbe();
    await waitFor(() => expect(probe.isLoading).toBe(false));
    return probe;
};

describe('AuthenticationProvider session check', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('is authenticated with the reported expiry when /auth/me returns valid session information', async () => {
        mockFetch(
            () => Promise.resolve(jsonResponse({}, 401)),
            () => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 120 }))
        );

        const probe = await renderReadyProbe();

        expect(probe.isAuthenticated).toBe(true);
        expect(probe.expiresIn).toBe(120);
    });

    test('is not authenticated when /auth/me returns a body that does not match the schema', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mockFetch(
            () => Promise.resolve(jsonResponse({}, 401)),
            () => Promise.resolve(jsonResponse({ username: 'test' }))
        );

        const probe = await renderReadyProbe();

        expect(probe.isAuthenticated).toBe(false);
        expect(probe.expiresIn).toBeNull();
    });

    test('is not authenticated when /auth/me rejects the session', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({}, 401)));

        const probe = await renderReadyProbe();

        expect(probe.isAuthenticated).toBe(false);
        expect(probe.expiresIn).toBeNull();
    });
});

describe('AuthenticationProvider signin', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('reports the Retry-After seconds to the rate limit callback on 429', async () => {
        mockFetch(() =>
            Promise.resolve({
                status: 429,
                ok: false,
                headers: new Headers({ 'Retry-After': '42' }),
            } as unknown as Response)
        );
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onRateLimited).toHaveBeenCalledWith(42));
        expect(callbacks.onSuccess).not.toHaveBeenCalled();
        expect(callbacks.onInvalidCredentials).not.toHaveBeenCalled();
        expect(callbacks.onError).not.toHaveBeenCalled();
    });

    test('reports invalid credentials when the backend rejects them with 401', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({}, 401)));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'wrong-password', callbacks);

        await waitFor(() => expect(callbacks.onInvalidCredentials).toHaveBeenCalledTimes(1));
        expect(callbacks.onRateLimited).not.toHaveBeenCalled();
        expect(callbacks.onSuccess).not.toHaveBeenCalled();
        expect(callbacks.onError).not.toHaveBeenCalled();
        expect(probe.isAuthenticated).toBe(false);
    });

    test('reports invalid credentials when the backend rejects the login request with 400', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({}, 400)));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('u'.repeat(65), 'password', callbacks);

        await waitFor(() => expect(callbacks.onInvalidCredentials).toHaveBeenCalledTimes(1));
        expect(callbacks.onError).not.toHaveBeenCalled();
        expect(callbacks.onRateLimited).not.toHaveBeenCalled();
        expect(callbacks.onSuccess).not.toHaveBeenCalled();
        expect(probe.isAuthenticated).toBe(false);
    });

    test('reports an error instead of invalid credentials when the backend forbids the login with 403', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({}, 403)));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onError).toHaveBeenCalledTimes(1));
        expect(callbacks.onInvalidCredentials).not.toHaveBeenCalled();
        expect(callbacks.onRateLimited).not.toHaveBeenCalled();
        expect(callbacks.onSuccess).not.toHaveBeenCalled();
        expect(probe.isAuthenticated).toBe(false);
    });

    test('starts the session from the token response and does not fetch the session information again', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 60 * 60 })));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalledTimes(1));
        const authMeCalls = (global.fetch as Mock).mock.calls.filter(([url]) => String(url) === `${API_BACKEND_URL}/auth/me`);
        expect(authMeCalls).toHaveLength(1);
        expect((global.fetch as Mock).mock.calls.filter(([url]) => String(url) === `${API_BACKEND_URL}/auth/token`)).toHaveLength(1);
        await waitFor(() => expect(probe.isAuthenticated).toBe(true));
        expect(probe.expiresIn).toBe(60 * 60);
    });

    test('reports an error instead of invalid credentials when the token response carries no session information', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mockFetch(() => Promise.resolve({ status: 200, ok: true, json: () => Promise.reject(new Error('no body')) } as unknown as Response));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onError).toHaveBeenCalledTimes(1));
        expect(callbacks.onInvalidCredentials).not.toHaveBeenCalled();
        expect(callbacks.onSuccess).not.toHaveBeenCalled();
        expect(callbacks.onRateLimited).not.toHaveBeenCalled();
        expect(probe.isAuthenticated).toBe(false);
        expect(probe.expiresIn).toBeNull();
    });

    test('reports an error instead of invalid credentials when the token response does not match the schema', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mockFetch(() => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 'soon' })));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onError).toHaveBeenCalledTimes(1));
        expect(callbacks.onInvalidCredentials).not.toHaveBeenCalled();
        expect(probe.isAuthenticated).toBe(false);
        expect(probe.expiresIn).toBeNull();
    });

    test('reports an error instead of invalid credentials when the backend fails', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({}, 500)));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onError).toHaveBeenCalledTimes(1));
        expect(callbacks.onInvalidCredentials).not.toHaveBeenCalled();
        expect(callbacks.onRateLimited).not.toHaveBeenCalled();
    });

    test('reports an error instead of invalid credentials when the backend is unreachable', async () => {
        mockFetch(() => Promise.reject(new TypeError('Failed to fetch')));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onError).toHaveBeenCalledTimes(1));
        expect(callbacks.onInvalidCredentials).not.toHaveBeenCalled();
    });

    test('accepts a token response whose session is already in its last second', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 0 })));
        const probe = await renderReadyProbe();

        const callbacks = signinCallbacks();
        probe.signin!('user', 'password', callbacks);

        await waitFor(() => expect(callbacks.onSuccess).toHaveBeenCalledTimes(1));
        expect(callbacks.onInvalidCredentials).not.toHaveBeenCalled();
        expect(callbacks.onError).not.toHaveBeenCalled();
    });
});

describe('AuthenticationProvider session expiry', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('signs out locally and remembers the expired session until the next sign in', async () => {
        mockFetch(
            () => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 3600 })),
            () => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 3600 }))
        );
        const probe = await renderReadyProbe();
        expect(probe.isAuthenticated).toBe(true);

        act(() => probe.expireSession!());

        expect(probe.isAuthenticated).toBe(false);
        expect(probe.expiresIn).toBeNull();
        expect(probe.hasSessionExpired).toBe(true);
        expect(global.fetch).not.toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/logout`, expect.anything());

        act(() => probe.signin!('user', 'password', signinCallbacks()));

        await waitFor(() => expect(probe.isAuthenticated).toBe(true));
        expect(probe.hasSessionExpired).toBe(false);
    });
});

interface RoleProbeState {
    isAdmin: boolean;
    isAuthenticated: boolean;
    isLoading: boolean;
    hasSessionExpired: boolean;
    signin: SigninFn | null;
    recheckRole: (() => void) | null;
    refresh: ((onSuccess: (expiresIn: number) => void, onFailure: () => void) => void) | null;
}

const renderRoleProbe = async () => {
    const state: RoleProbeState = { isAdmin: false, isAuthenticated: false, isLoading: true, hasSessionExpired: false, signin: null, recheckRole: null, refresh: null };
    const ProbeComponent = () => {
        const auth = useAuthentication();
        state.isAdmin = auth.isAdmin;
        state.isAuthenticated = auth.isAuthenticated;
        state.isLoading = auth.isLoading;
        state.hasSessionExpired = auth.hasSessionExpired;
        state.signin = auth.signin;
        state.recheckRole = auth.recheckRole;
        state.refresh = auth.refresh;
        return null;
    };
    render(
        <AuthenticationProvider>
            <ProbeComponent />
        </AuthenticationProvider>
    );
    await waitFor(() => expect(state.isLoading).toBe(false));
    return state;
};

const mockRoutes = (responses: Record<string, Array<() => Promise<Response>>>) => {
    global.fetch = vi.fn().mockImplementation((url: RequestInfo | URL) => {
        const path = String(url).replace(API_BACKEND_URL, '');
        const queue = responses[path];
        const respond = queue.length > 1 ? queue.shift()! : queue[0];
        return respond();
    });
};

describe('AuthenticationProvider role', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('knows an admin from the session check', async () => {
        mockRoutes({ '/auth/me': [() => Promise.resolve(jsonResponse({ username: 'test', role: 'admin', expires_in: 3600 }))] });

        const probe = await renderRoleProbe();

        expect(probe.isAdmin).toBe(true);
    });

    test('knows a drawer from the session check', async () => {
        mockRoutes({ '/auth/me': [() => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 3600 }))] });

        const probe = await renderRoleProbe();

        expect(probe.isAuthenticated).toBe(true);
        expect(probe.isAdmin).toBe(false);
    });

    test('takes the role from the login response', async () => {
        mockRoutes({
            '/auth/me': [() => Promise.resolve(jsonResponse({}, 401))],
            '/auth/token': [() => Promise.resolve(jsonResponse({ username: 'test', role: 'admin', expires_in: 3600 }))],
        });
        const probe = await renderRoleProbe();

        act(() => probe.signin!('user', 'password', signinCallbacks()));

        await waitFor(() => expect(probe.isAdmin).toBe(true));
    });

    test('takes the role from a refresh', async () => {
        mockRoutes({
            '/auth/me': [() => Promise.resolve(jsonResponse({ username: 'test', role: 'admin', expires_in: 3600 }))],
            '/auth/refresh': [() => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 3600 }))],
        });
        const probe = await renderRoleProbe();

        act(() => probe.refresh!(vi.fn(), vi.fn()));

        await waitFor(() => expect(probe.isAdmin).toBe(false));
    });

    test('drops the admin rights but keeps the session when a recheck reports a demoted user', async () => {
        mockRoutes({
            '/auth/me': [
                () => Promise.resolve(jsonResponse({ username: 'test', role: 'admin', expires_in: 3600 })),
                () => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 3500 })),
            ],
        });
        const probe = await renderRoleProbe();
        expect(probe.isAdmin).toBe(true);

        act(() => probe.recheckRole!());

        await waitFor(() => expect(probe.isAdmin).toBe(false));
        expect(probe.isAuthenticated).toBe(true);
        expect(probe.hasSessionExpired).toBe(false);
    });

    test('expires the session when a recheck finds no valid session', async () => {
        mockRoutes({
            '/auth/me': [() => Promise.resolve(jsonResponse({ username: 'test', role: 'admin', expires_in: 3600 })), () => Promise.resolve(jsonResponse({}, 403))],
        });
        const probe = await renderRoleProbe();

        act(() => probe.recheckRole!());

        await waitFor(() => expect(probe.hasSessionExpired).toBe(true));
        expect(probe.isAuthenticated).toBe(false);
        expect(probe.isAdmin).toBe(false);
    });

    test('keeps the session and the role when a recheck fails for another reason', async () => {
        mockRoutes({
            '/auth/me': [() => Promise.resolve(jsonResponse({ username: 'test', role: 'admin', expires_in: 3600 })), () => Promise.resolve(jsonResponse({}, 500))],
        });
        const probe = await renderRoleProbe();

        act(() => probe.recheckRole!());

        await waitFor(() => expect((global.fetch as Mock).mock.calls).toHaveLength(2));
        await new Promise((resolve) => setTimeout(resolve, 20));
        expect(probe.isAuthenticated).toBe(true);
        expect(probe.isAdmin).toBe(true);
        expect(probe.hasSessionExpired).toBe(false);
    });
});
