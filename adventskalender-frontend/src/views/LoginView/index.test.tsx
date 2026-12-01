import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router';

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
    Toaster: () => null,
}));

import { toast } from 'sonner';
import { LoginView } from './index';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import { API_BACKEND_URL } from '../../api';
import { AuthenticationContext } from '../../hooks/useAuthentication';

const LocationProbe = () => {
    const location = useLocation();
    return <div data-testid="location">{`${location.pathname}${location.search}${location.hash}`}</div>;
};

const renderLoginView = (initialEntries: InitialEntry[] = ['/login']) =>
    render(
        <MemoryRouter initialEntries={initialEntries}>
            <LocalizationProvider resources={{ english: English, german: English }}>
                <AuthenticationProvider>
                    <Routes>
                        <Route path="/login" element={<LoginView />} />
                        <Route path="*" element={<LocationProbe />} />
                    </Routes>
                </AuthenticationProvider>
            </LocalizationProvider>
        </MemoryRouter>
    );

const jsonResponse = (body: unknown, status = 200) => ({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) }) as unknown as Response;

const mockFetch = (tokenResponse: () => Promise<Response>, meResponse: () => Promise<Response> = () => Promise.resolve(jsonResponse({}, 401))) => {
    global.fetch = vi.fn().mockImplementation((url: RequestInfo | URL) => {
        if (String(url) === `${API_BACKEND_URL}/auth/token`) {
            return tokenResponse();
        }
        return meResponse();
    });
};

const tokenCalls = () => (global.fetch as Mock).mock.calls.filter(([url]) => String(url) === `${API_BACKEND_URL}/auth/token`);

const fromState = (from: { pathname: string; search: string; hash: string }) => ({ pathname: '/login', state: { from } });

const submitCredentials = async (user: ReturnType<typeof userEvent.setup>) => {
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
    await user.type(screen.getByLabelText(/Username/), 'user');
    await user.type(screen.getByLabelText(/Password/), 'password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
};

describe('LoginView', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
        global.fetch = vi.fn().mockImplementation(() => Promise.resolve({ status: 401, ok: false } as Response));
    });

    test('names the app and asks to sign in', async () => {
        renderLoginView();
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        expect(screen.getByRole('heading', { level: 1, name: English.login.headlines.signin })).toBeInTheDocument();
        expect(screen.getByText(English.global.header.app_title)).toBeInTheDocument();
        expect(screen.getByLabelText(English.login.form.username_field_label)).toBeInTheDocument();
        expect(screen.getByLabelText(English.login.form.password_field_label)).toBeInTheDocument();
    });

    const renderWithSession = (hasSessionExpired: boolean) =>
        render(
            <MemoryRouter initialEntries={['/login']}>
                <LocalizationProvider resources={{ english: English, german: English }}>
                    <AuthenticationContext.Provider
                        value={{
                            isAuthenticated: false,
                            isLoading: false,
                            username: null,
                            isAdmin: false,
                            expiresIn: null,
                            hasSessionExpired,
                            signin: vi.fn(),
                            signout: vi.fn(),
                            expireSession: vi.fn(),
                            refresh: vi.fn(),
                            recheckRole: vi.fn(),
                        }}
                    >
                        <LoginView />
                    </AuthenticationContext.Provider>
                </LocalizationProvider>
            </MemoryRouter>
        );

    test('tells why the user has to sign in again after the session expired', () => {
        renderWithSession(true);

        expect(screen.getByRole('alert')).toHaveTextContent(English.session.expired.message);
    });

    test('shows no alert when the user was not signed out by an expired session', () => {
        renderWithSession(false);

        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
});

describe('LoginView sign in', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
    });

    test('redirects an already authenticated user to the page they came from', async () => {
        mockFetch(
            () => Promise.resolve(jsonResponse({}, 401)),
            () => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 60 * 60 }))
        );
        renderLoginView([fromState({ pathname: '/calendar', search: '?day=3', hash: '#winners' })]);

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/calendar?day=3#winners'));
        expect(tokenCalls()).toHaveLength(0);
    });

    test('redirects an already authenticated user without a previous page to the dashboard', async () => {
        mockFetch(
            () => Promise.resolve(jsonResponse({}, 401)),
            () => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 60 * 60 }))
        );
        renderLoginView();

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
    });

    test('keeps path, query and hash of the original page after signing in', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 60 * 60 })));
        renderLoginView([fromState({ pathname: '/calendar', search: '?day=3', hash: '#winners' })]);

        await submitCredentials(userEvent.setup());

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/calendar?day=3#winners'));
    });

    test('goes to the dashboard after signing in when the login page was opened directly', async () => {
        mockFetch(() => Promise.resolve(jsonResponse({ username: 'test', role: 'drawer', expires_in: 60 * 60 })));
        renderLoginView(['/login']);

        await submitCredentials(userEvent.setup());

        await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
    });

    test('disables the submit button while the login request runs and sends only one request', async () => {
        let resolveToken: (response: Response) => void = () => undefined;
        mockFetch(
            () =>
                new Promise<Response>((resolve) => {
                    resolveToken = resolve;
                })
        );
        renderLoginView();
        const user = userEvent.setup();

        await submitCredentials(user);

        const submitButton = screen.getByRole('button', { name: 'Sign in' });
        await waitFor(() => expect(submitButton).toBeDisabled());
        await user.click(submitButton);
        await user.type(screen.getByLabelText(/Password/), '{Enter}');
        expect(tokenCalls()).toHaveLength(1);

        await act(async () => resolveToken(jsonResponse({}, 401)));

        await waitFor(() => expect(submitButton).toBeEnabled());
        expect(screen.getByRole('alert')).toHaveTextContent(English.login.alerts.failed_login.message);
        expect(toast.error).not.toHaveBeenCalled();
    });

    test('counts the rate limit down and blocks signing in until it ran out', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            mockFetch(() => Promise.resolve({ status: 429, ok: false, headers: new Headers({ 'Retry-After': '2' }) } as unknown as Response));
            renderLoginView();

            await submitCredentials(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));

            const rateLimitedMessage = (seconds: number) => English.login.alerts.rate_limited.message.replace('{0}', String(seconds));
            expect(await screen.findByRole('alert')).toHaveTextContent(English.login.alerts.rate_limited.message_without_time);
            expect(screen.getByRole('timer')).toHaveTextContent(rateLimitedMessage(2));
            expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();

            act(() => vi.advanceTimersByTime(1000));
            expect(screen.getByRole('timer')).toHaveTextContent(rateLimitedMessage(1));
            expect(screen.getByRole('alert')).toHaveTextContent(English.login.alerts.rate_limited.message_without_time);
            expect(screen.getByRole('button', { name: 'Sign in' })).toBeDisabled();

            act(() => vi.advanceTimersByTime(1000));
            expect(screen.queryByRole('alert')).not.toBeInTheDocument();
            expect(screen.queryByRole('timer')).not.toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
            expect(tokenCalls()).toHaveLength(1);
        } finally {
            vi.useRealTimers();
        }
    });

    test('still tells about the rate limit when the backend names no wait time', async () => {
        mockFetch(() => Promise.resolve({ status: 429, ok: false, headers: new Headers() } as unknown as Response));
        renderLoginView();

        await submitCredentials(userEvent.setup());

        expect(await screen.findByRole('alert')).toHaveTextContent(English.login.alerts.rate_limited.message_without_time);
        expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    });

    test('shows a generic error instead of the wrong credentials message when the session could not be started', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mockFetch(() => Promise.resolve(jsonResponse({ username: 'test' })));
        renderLoginView();

        await submitCredentials(userEvent.setup());

        expect(await screen.findByRole('alert')).toHaveTextContent(English.login.alerts.unexpected_error.message);
        expect(screen.getByRole('alert')).not.toHaveTextContent(English.login.alerts.failed_login.message);
        expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
        expect(screen.queryByTestId('location')).not.toBeInTheDocument();
    });

    test('replaces the alert of a failed attempt with the outcome of the next attempt', async () => {
        let tokenStatus = 401;
        mockFetch(() => Promise.resolve(jsonResponse(tokenStatus === 200 ? { username: 'test', role: 'drawer', expires_in: 3600 } : {}, tokenStatus)));
        renderLoginView();
        const user = userEvent.setup();

        await submitCredentials(user);
        expect(await screen.findByRole('alert')).toBeInTheDocument();

        tokenStatus = 500;
        await user.click(screen.getByRole('button', { name: 'Sign in' }));

        await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(English.login.alerts.unexpected_error.message));
        expect(tokenCalls()).toHaveLength(2);
    });
});
