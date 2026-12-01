import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
    Toaster: () => null,
}));

import { App } from './index';
import English from '../../languages/en.json';
import { API_BACKEND_URL } from '../../api';

const json = (body: unknown, status = 200) => ({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) }) as Response;

const mockBackend = ({ authenticated, role = 'drawer' }: { authenticated: boolean; role?: 'admin' | 'drawer' }) => {
    const session = { username: 'test', role, expires_in: 60 * 60 };
    global.fetch = vi.fn().mockImplementation((url: string) => {
        switch (url) {
            case `${API_BACKEND_URL}/auth/me`:
                return Promise.resolve(authenticated ? json(session) : json({}, 401));
            case `${API_BACKEND_URL}/auth/token`:
                return Promise.resolve(json(session));
            case `${API_BACKEND_URL}/participants/won`:
                return Promise.resolve(json({}));
            case `${API_BACKEND_URL}/winner-limits`:
                return Promise.resolve(json({ default_max_winners: 8, days: [] }));
            case `${API_BACKEND_URL}/users`:
                return Promise.resolve(json([{ id: 1, username: 'test', role, active: true }]));
            case `${API_BACKEND_URL}/participants/count`:
                return Promise.resolve(json({ number_of_participants: 10, number_of_participants_won: 3, number_of_participants_still_in_raffle: 7 }));
            default:
                return url.includes('/participants/won/') ? Promise.resolve(json(0)) : Promise.resolve(json({}, 404));
        }
    });
};

const openApp = (path: string) => {
    window.history.pushState({}, '', path);
    render(<App />);
};

describe('App routing', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        window.history.pushState({}, '', '/');
    });

    test('sends an unauthenticated user to the login page', async () => {
        mockBackend({ authenticated: false });
        openApp('/');

        expect(await screen.findByRole('button', { name: English.login.form.sign_in_button })).toBeInTheDocument();
        expect(window.location.pathname).toBe('/login');
        expect(screen.queryByRole('heading', { name: English.calendar.heading.title })).not.toBeInTheDocument();
    });

    test('shows the winner limits to an admin at /admin/limits', async () => {
        mockBackend({ authenticated: true, role: 'admin' });
        openApp('/admin/limits');

        expect(await screen.findByRole('heading', { level: 1, name: English.admin.limits.title })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: English.global.navigation.winner_limits })).toHaveAttribute('aria-current', 'page');
    });

    test('keeps the winner limits from a drawer', async () => {
        mockBackend({ authenticated: true });
        openApp('/admin/limits');

        expect(await screen.findByText(English.global.not_allowed.message)).toBeInTheDocument();
        expect(screen.queryByRole('heading', { level: 1, name: English.admin.limits.title })).not.toBeInTheDocument();
    });

    test('shows the users to an admin at /admin/users', async () => {
        mockBackend({ authenticated: true, role: 'admin' });
        openApp('/admin/users');

        expect(await screen.findByRole('heading', { level: 1, name: English.admin.users.title })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: English.global.navigation.users })).toHaveAttribute('aria-current', 'page');
    });

    test('keeps the users from a drawer', async () => {
        mockBackend({ authenticated: true });
        openApp('/admin/users');

        expect(await screen.findByText(English.global.not_allowed.message)).toBeInTheDocument();
        expect(screen.queryByRole('heading', { level: 1, name: English.admin.users.title })).not.toBeInTheDocument();
    });

    test('shows the calendar to an authenticated user', async () => {
        mockBackend({ authenticated: true });
        openApp('/');

        expect(await screen.findByRole('heading', { name: English.calendar.heading.title })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: English.global.navigation.calendar })).toHaveAttribute('aria-current', 'page');
        expect(window.location.pathname).toBe('/');
    });

    test('brings an unauthenticated user back to the requested page after signing in', async () => {
        mockBackend({ authenticated: false });
        openApp('/settings');
        const user = userEvent.setup();

        await user.type(await screen.findByLabelText(/Username/), 'user');
        await user.type(screen.getByLabelText(/Password/), 'password');
        await user.click(screen.getByRole('button', { name: English.login.form.sign_in_button }));

        await waitFor(() => expect(window.location.pathname).toBe('/settings'));
        expect(await screen.findByLabelText(English.settings.cards.password.labels.password_current)).toBeInTheDocument();
    });

    test('shows the past winners at /winners', async () => {
        mockBackend({ authenticated: true });
        openApp('/winners');

        expect(await screen.findByText(English.winners.empty)).toBeInTheDocument();
        expect(window.location.pathname).toBe('/winners');
    });

    test('redirects the former past winners address /calendar to /winners', async () => {
        mockBackend({ authenticated: true });
        openApp('/calendar');

        expect(await screen.findByText(English.winners.empty)).toBeInTheDocument();
        await waitFor(() => expect(window.location.pathname).toBe('/winners'));
    });

    test('redirects the former version address /version to the settings with the version information', async () => {
        mockBackend({ authenticated: true });
        openApp('/version');

        expect(await screen.findByText(English.version.card.headline)).toBeInTheDocument();
        expect(screen.getByLabelText(English.settings.cards.password.labels.password_current)).toBeInTheDocument();
        await waitFor(() => expect(window.location.pathname).toBe('/settings'));
    });
});
