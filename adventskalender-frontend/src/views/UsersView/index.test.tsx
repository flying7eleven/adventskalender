import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import { MemoryRouter } from 'react-router';
import { UsersView } from './index';
import { RequireAdmin } from '../../components/RequireAdmin';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import { API_BACKEND_URL } from '../../api';
import type { UserSummary } from '../../schemas';

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
    Toaster: () => null,
}));

import { toast } from 'sonner';

type FakeResponse = { status: number; ok: boolean; json: () => Promise<unknown> };

const json = (status: number, body: unknown): FakeResponse => ({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) });

const STRONG_PASSWORD = 'Lebkuchen-Glühwein-42!';

const users: UserSummary[] = [
    { id: 1, username: 'anna', role: 'admin', active: true },
    { id: 2, username: 'bernd', role: 'drawer', active: true },
    { id: 3, username: 'clara', role: 'drawer', active: false },
];

interface Backend {
    roles?: ('admin' | 'drawer')[];
    write?: (url: string, init: RequestInit) => FakeResponse;
}

const mockBackend = ({ roles = ['admin'], write = () => json(500, {}) }: Backend = {}) => {
    const sessionChecks = [...roles];
    global.fetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
        if (url === `${API_BACKEND_URL}/auth/me`) {
            const role = sessionChecks.length > 1 ? sessionChecks.shift() : sessionChecks[0];
            return json(200, { username: 'anna', role, expires_in: 3600 });
        }
        if (url === `${API_BACKEND_URL}/users` && init.method === 'GET') {
            return json(200, users);
        }
        if (url.startsWith(`${API_BACKEND_URL}/users`)) {
            return write(url, init);
        }
        return json(404, {});
    });
};

const renderView = async () => {
    render(
        <MemoryRouter>
            <AuthenticationProvider>
                <LocalizationProvider resources={{ english: English, german: English }}>
                    <RequireAdmin>
                        <UsersView />
                    </RequireAdmin>
                </LocalizationProvider>
            </AuthenticationProvider>
        </MemoryRouter>
    );
    await screen.findByRole('row', { name: /bernd/ });
};

const rowOf = (username: string) => screen.getByRole('row', { name: new RegExp(username) });

const writeCalls = () => (global.fetch as Mock).mock.calls.filter(([url, init]) => String(url).startsWith(`${API_BACKEND_URL}/users`) && init.method !== 'GET');

const confirm = async () => {
    const dialog = await screen.findByRole('dialog');
    await userEvent.setup().click(within(dialog).getByRole('button', { name: English.admin.users.dialogs.confirm }));
};

describe('UsersView', () => {
    beforeEach(() => {
        (toast.error as Mock).mockClear();
        (toast.success as Mock).mockClear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('lists the users with their role and state', async () => {
        mockBackend();
        await renderView();

        expect(rowOf('anna')).toHaveTextContent(English.admin.users.roles.admin);
        expect(rowOf('bernd')).toHaveTextContent(English.admin.users.roles.drawer);
        expect(rowOf('bernd')).toHaveTextContent(English.admin.users.states.active);
        expect(rowOf('clara')).toHaveTextContent(English.admin.users.states.inactive);
        expect(within(rowOf('clara')).getByRole('button', { name: English.admin.users.actions.activate })).toBeInTheDocument();
    });

    test('offers no deactivation of the own account', async () => {
        mockBackend();
        await renderView();

        expect(within(rowOf('anna')).queryByRole('button', { name: English.admin.users.actions.deactivate })).not.toBeInTheDocument();
        expect(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.deactivate })).toBeInTheDocument();
    });

    test('creates a user and lists it', async () => {
        mockBackend({ write: () => json(201, { id: 4, username: 'dora', role: 'admin', active: true }) });
        await renderView();
        const user = userEvent.setup();

        await user.type(screen.getByLabelText(English.admin.users.create.username), 'dora');
        await user.type(screen.getByLabelText(English.admin.users.create.password), STRONG_PASSWORD);
        await user.selectOptions(screen.getByLabelText(English.admin.users.create.role), 'admin');
        await user.click(screen.getByRole('button', { name: English.admin.users.create.submit }));

        expect(await screen.findByRole('row', { name: /dora/ })).toHaveTextContent(English.admin.users.roles.admin);
        const [[url, init]] = writeCalls();
        expect(url).toBe(`${API_BACKEND_URL}/users`);
        expect(init).toEqual(expect.objectContaining({ method: 'POST', body: JSON.stringify({ username: 'dora', password: STRONG_PASSWORD, role: 'admin' }) }));
        expect(toast.success).toHaveBeenCalledWith(English.admin.users.messages.created);
        expect(screen.getByLabelText(English.admin.users.create.username)).toHaveValue('');
    });

    test('explains why a new user was rejected', async () => {
        mockBackend({ write: () => json(409, { reason: 'username_taken' }) });
        await renderView();
        const user = userEvent.setup();

        await user.type(screen.getByLabelText(English.admin.users.create.username), 'bernd');
        await user.type(screen.getByLabelText(English.admin.users.create.password), STRONG_PASSWORD);
        await user.click(screen.getByRole('button', { name: English.admin.users.create.submit }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(English.admin.users.errors.username_taken, expect.anything()));
        expect(screen.getByLabelText(English.admin.users.create.username)).toHaveValue('bernd');
    });

    test('promotes a drawer after a confirmation', async () => {
        mockBackend({ write: () => json(200, { ...users[1], role: 'admin' }) });
        await renderView();

        await userEvent.setup().click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.make_admin }));
        expect(writeCalls()).toHaveLength(0);
        await confirm();

        await waitFor(() => expect(rowOf('bernd')).toHaveTextContent(English.admin.users.roles.admin));
        const [[url, init]] = writeCalls();
        expect(url).toBe(`${API_BACKEND_URL}/users/2/role`);
        expect(init).toEqual(expect.objectContaining({ method: 'PUT', body: JSON.stringify({ role: 'admin' }) }));
    });

    test('changes nothing when the confirmation is cancelled', async () => {
        mockBackend();
        await renderView();

        await userEvent.setup().click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.make_admin }));
        await userEvent.setup().click(within(await screen.findByRole('dialog')).getByRole('button', { name: English.admin.users.dialogs.cancel }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(writeCalls()).toHaveLength(0);
    });

    test('explains that the last admin keeps its role', async () => {
        mockBackend({ write: () => json(409, { reason: 'last_admin' }) });
        await renderView();

        await userEvent.setup().click(within(rowOf('anna')).getByRole('button', { name: English.admin.users.actions.make_drawer }));
        await confirm();

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(English.admin.users.errors.last_admin, expect.anything()));
        expect(rowOf('anna')).toHaveTextContent(English.admin.users.roles.admin);
    });

    test('deactivates and reactivates a user', async () => {
        mockBackend({ write: (_, init) => json(200, { ...users[1], active: JSON.parse(String(init.body)).active }) });
        await renderView();

        await userEvent.setup().click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.deactivate }));
        await confirm();
        await waitFor(() => expect(rowOf('bernd')).toHaveTextContent(English.admin.users.states.inactive));

        await userEvent.setup().click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.activate }));
        await confirm();
        await waitFor(() => expect(rowOf('bernd')).toHaveTextContent(English.admin.users.states.active));

        expect(writeCalls().map(([url, init]) => [url, init.body])).toEqual([
            [`${API_BACKEND_URL}/users/2/active`, JSON.stringify({ active: false })],
            [`${API_BACKEND_URL}/users/2/active`, JSON.stringify({ active: true })],
        ]);
    });

    test('resets the password of a user', async () => {
        mockBackend({ write: () => ({ status: 204, ok: true, json: () => Promise.reject(new Error('no body')) }) });
        await renderView();
        const user = userEvent.setup();

        await user.click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.reset_password }));
        const dialog = await screen.findByRole('dialog');
        await user.type(within(dialog).getByLabelText(English.admin.users.dialogs.new_password), STRONG_PASSWORD);
        await user.click(within(dialog).getByRole('button', { name: English.admin.users.dialogs.confirm }));

        await waitFor(() => expect(toast.success).toHaveBeenCalledWith(English.admin.users.messages.password_reset));
        const [[url, init]] = writeCalls();
        expect(url).toBe(`${API_BACKEND_URL}/users/2/password`);
        expect(init).toEqual(expect.objectContaining({ method: 'PUT', body: JSON.stringify({ password: STRONG_PASSWORD }) }));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('explains why a reset password was rejected', async () => {
        mockBackend({ write: () => json(422, { reason: 'password_too_weak' }) });
        await renderView();
        const user = userEvent.setup();

        await user.click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.reset_password }));
        const dialog = await screen.findByRole('dialog');
        await user.type(within(dialog).getByLabelText(English.admin.users.dialogs.new_password), 'aaaaaaaa');
        await user.click(within(dialog).getByRole('button', { name: English.admin.users.dialogs.confirm }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(English.admin.users.errors.password_too_weak, expect.anything()));
    });

    test('drops the admin page when the backend no longer accepts the user as admin', async () => {
        mockBackend({ roles: ['admin', 'drawer'], write: () => json(403, {}) });
        await renderView();

        await userEvent.setup().click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.make_admin }));
        await confirm();

        expect(await screen.findByText(English.global.not_allowed.message)).toBeInTheDocument();
    });

    test('tells that the users could not be loaded', async () => {
        mockBackend();
        const backend = global.fetch as Mock;
        global.fetch = vi.fn().mockImplementation((url: string, init: RequestInit) => (url === `${API_BACKEND_URL}/users` ? Promise.resolve(json(500, {})) : backend(url, init)));
        render(
            <MemoryRouter>
                <AuthenticationProvider>
                    <LocalizationProvider resources={{ english: English, german: English }}>
                        <RequireAdmin>
                            <UsersView />
                        </RequireAdmin>
                    </LocalizationProvider>
                </AuthenticationProvider>
            </MemoryRouter>
        );

        expect(await screen.findByRole('alert')).toHaveTextContent(English.admin.users.load_error);
    });

    test('drops the admin page without signing out when the users are refused on load', async () => {
        mockBackend({ roles: ['admin', 'drawer'] });
        const backend = global.fetch as Mock;
        global.fetch = vi.fn().mockImplementation((url: string, init: RequestInit) => (url === `${API_BACKEND_URL}/users` ? Promise.resolve(json(403, {})) : backend(url, init)));
        render(
            <MemoryRouter>
                <AuthenticationProvider>
                    <LocalizationProvider resources={{ english: English, german: English }}>
                        <RequireAdmin>
                            <UsersView />
                        </RequireAdmin>
                    </LocalizationProvider>
                </AuthenticationProvider>
            </MemoryRouter>
        );

        expect(await screen.findByText(English.global.not_allowed.message)).toBeInTheDocument();
        expect(global.fetch).not.toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/logout`, expect.anything());
    });

    test('offers no password reset for the own account', async () => {
        mockBackend();
        await renderView();

        expect(within(rowOf('anna')).queryByRole('button', { name: English.admin.users.actions.reset_password })).not.toBeInTheDocument();
        expect(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.reset_password })).toBeInTheDocument();
    });

    test('drops the admin pages after demoting the own account', async () => {
        mockBackend({ roles: ['admin', 'drawer'], write: () => json(200, { ...users[0], role: 'drawer' }) });
        await renderView();

        await userEvent.setup().click(within(rowOf('anna')).getByRole('button', { name: English.admin.users.actions.make_drawer }));
        await confirm();

        expect(await screen.findByText(English.global.not_allowed.message)).toBeInTheDocument();
    });

    test('keeps both changes when their responses arrive in reverse order', async () => {
        const responses: Record<string, (response: FakeResponse) => void> = {};
        mockBackend({ write: () => json(500, {}) });
        const backend = global.fetch as Mock;
        global.fetch = vi
            .fn()
            .mockImplementation((url: string, init: RequestInit) => (init.method === 'PUT' ? new Promise((resolve) => (responses[url.replace(API_BACKEND_URL, '')] = resolve)) : backend(url, init)));
        await renderView();
        const user = userEvent.setup();

        await user.click(within(rowOf('bernd')).getByRole('button', { name: English.admin.users.actions.make_admin }));
        await confirm();
        await user.click(within(rowOf('clara')).getByRole('button', { name: English.admin.users.actions.activate }));
        await confirm();
        await waitFor(() => expect(Object.keys(responses)).toHaveLength(2));
        responses['/users/3/active'](json(200, { ...users[2], active: true }));
        responses['/users/2/role'](json(200, { ...users[1], role: 'admin' }));

        await waitFor(() => expect(rowOf('bernd')).toHaveTextContent(English.admin.users.roles.admin));
        expect(rowOf('clara')).toHaveTextContent(English.admin.users.states.active);
    });

    test('tells that the users could not be loaded when the backend refuses them but the role stays admin', async () => {
        mockBackend();
        const backend = global.fetch as Mock;
        global.fetch = vi.fn().mockImplementation((url: string, init: RequestInit) => (url === `${API_BACKEND_URL}/users` ? Promise.resolve(json(403, {})) : backend(url, init)));
        render(
            <MemoryRouter>
                <AuthenticationProvider>
                    <LocalizationProvider resources={{ english: English, german: English }}>
                        <RequireAdmin>
                            <UsersView />
                        </RequireAdmin>
                    </LocalizationProvider>
                </AuthenticationProvider>
            </MemoryRouter>
        );

        expect(await screen.findByRole('alert')).toHaveTextContent(English.admin.users.load_error);
    });
});
