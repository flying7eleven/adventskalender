import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import { MemoryRouter } from 'react-router';
import { WinnerLimitsView } from './index';
import { RequireAdmin } from '../../components/RequireAdmin';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import { API_BACKEND_URL } from '../../api';
import { formatRaffleDay, RAFFLE_DAYS } from '../../utils/raffleDate';
import type { WinnerLimits } from '../../schemas';

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
    Toaster: () => null,
}));

import { toast } from 'sonner';

type FakeResponse = { status: number; ok: boolean; json: () => Promise<unknown> };

const json = (status: number, body: unknown): FakeResponse => ({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) });

const limits = (overrides: Record<number, number> = {}, defaultLimit = 8): WinnerLimits => ({
    default_max_winners: defaultLimit,
    days: RAFFLE_DAYS.map((day) => ({ day: formatRaffleDay(day), max_winners: overrides[day] ?? defaultLimit, is_override: day in overrides })),
});

const participant = (id: number) => ({ id, first_name: `First${id}`, last_name: `Last${id}`, present_identifier: null });

interface Backend {
    roles?: ('admin' | 'drawer')[];
    initialLimits?: WinnerLimits;
    winners?: Record<string, unknown[]>;
    write?: (url: string, init: RequestInit) => FakeResponse;
}

const mockBackend = ({ roles = ['admin'], initialLimits = limits(), winners = {}, write = () => json(500, {}) }: Backend = {}) => {
    const sessionChecks = [...roles];
    global.fetch = vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
        if (url === `${API_BACKEND_URL}/auth/me`) {
            const role = sessionChecks.length > 1 ? sessionChecks.shift() : sessionChecks[0];
            return json(200, { username: 'admin', role, expires_in: 3600 });
        }
        if (url === `${API_BACKEND_URL}/participants/won`) {
            return json(200, winners);
        }
        if (url === `${API_BACKEND_URL}/winner-limits` && init.method === 'GET') {
            return json(200, initialLimits);
        }
        if (url.startsWith(`${API_BACKEND_URL}/winner-limits`)) {
            return write(url, init);
        }
        return json(404, {});
    });
};

const renderView = () =>
    render(
        <MemoryRouter>
            <AuthenticationProvider>
                <LocalizationProvider resources={{ english: English, german: English }}>
                    <RequireAdmin>
                        <WinnerLimitsView />
                    </RequireAdmin>
                </LocalizationProvider>
            </AuthenticationProvider>
        </MemoryRouter>
    );

const dayRow = (day: number) => screen.getByRole('group', { name: `Door ${day}` });

const defaultRow = () => screen.getByRole('group', { name: English.admin.limits.default_label });

const writeCalls = () => (global.fetch as Mock).mock.calls.filter(([url, init]) => String(url).startsWith(`${API_BACKEND_URL}/winner-limits`) && init.method !== 'GET');

const replaceValue = async (input: HTMLElement, value: string) => {
    const user = userEvent.setup();
    await user.clear(input);
    if (value !== '') {
        await user.type(input, value);
    }
};

describe('WinnerLimitsView', () => {
    beforeEach(() => {
        (toast.error as Mock).mockClear();
        (toast.success as Mock).mockClear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('lists the default and every door with its number of winners and the winners already drawn', async () => {
        mockBackend({ initialLimits: limits({ 6: 3 }, 8), winners: { [formatRaffleDay(6)]: [participant(1), participant(2)] } });
        renderView();

        expect(await screen.findByRole('heading', { level: 1, name: English.admin.limits.title })).toBeInTheDocument();
        expect(within(defaultRow()).getByRole('spinbutton')).toHaveValue(8);
        expect(screen.getAllByRole('group', { name: /^Door \d+$/ })).toHaveLength(24);
        expect(within(dayRow(6)).getByRole('spinbutton')).toHaveValue(3);
        expect(within(dayRow(6)).getByText(English.admin.limits.own_number)).toBeInTheDocument();
        expect(within(dayRow(6)).getByText('2 drawn')).toBeInTheDocument();
        expect(within(dayRow(7)).getByRole('spinbutton')).toHaveValue(8);
        expect(within(dayRow(7)).getByText(English.admin.limits.uses_default)).toBeInTheDocument();
        expect(within(dayRow(7)).queryByRole('button', { name: English.admin.limits.reset })).not.toBeInTheDocument();
    });

    test('saves the number of winners of a door and shows the result', async () => {
        mockBackend({ write: () => json(200, limits({ 6: 12 })) });
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        await replaceValue(within(dayRow(6)).getByRole('spinbutton'), '12');
        await userEvent.setup().click(within(dayRow(6)).getByRole('button', { name: English.admin.limits.save }));

        await waitFor(() => expect(within(dayRow(6)).getByText(English.admin.limits.own_number)).toBeInTheDocument());
        const [[url, init]] = writeCalls();
        expect(url).toBe(`${API_BACKEND_URL}/winner-limits/days/${formatRaffleDay(6)}`);
        expect(init).toEqual(expect.objectContaining({ method: 'PUT', body: JSON.stringify({ max_winners: 12 }) }));
        expect(toast.success).toHaveBeenCalledWith(English.admin.limits.saved);
    });

    test('returns a door to the default', async () => {
        mockBackend({ initialLimits: limits({ 6: 3 }), write: () => json(200, limits()) });
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        await userEvent.setup().click(within(dayRow(6)).getByRole('button', { name: English.admin.limits.reset }));

        await waitFor(() => expect(within(dayRow(6)).getByText(English.admin.limits.uses_default)).toBeInTheDocument());
        expect(within(dayRow(6)).getByRole('spinbutton')).toHaveValue(8);
        const [[url, init]] = writeCalls();
        expect(url).toBe(`${API_BACKEND_URL}/winner-limits/days/${formatRaffleDay(6)}`);
        expect(init.method).toBe('DELETE');
    });

    test('saves the default', async () => {
        mockBackend({ write: () => json(200, limits({}, 5)) });
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        await replaceValue(within(defaultRow()).getByRole('spinbutton'), '5');
        await userEvent.setup().click(within(defaultRow()).getByRole('button', { name: English.admin.limits.save }));

        await waitFor(() => expect(within(dayRow(7)).getByRole('spinbutton')).toHaveValue(5));
        const [[url, init]] = writeCalls();
        expect(url).toBe(`${API_BACKEND_URL}/winner-limits/default`);
        expect(init).toEqual(expect.objectContaining({ method: 'PUT', body: JSON.stringify({ max_winners: 5 }) }));
    });

    test('explains a rejected change and keeps the old number', async () => {
        mockBackend({ winners: { [formatRaffleDay(6)]: [participant(1), participant(2), participant(3)] }, write: () => json(409, {}) });
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        await replaceValue(within(dayRow(6)).getByRole('spinbutton'), '2');
        await userEvent.setup().click(within(dayRow(6)).getByRole('button', { name: English.admin.limits.save }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(English.admin.limits.conflict, expect.anything()));
        expect(within(dayRow(6)).getByText(English.admin.limits.uses_default)).toBeInTheDocument();
    });

    test('tells about an unexpected failure', async () => {
        mockBackend({ write: () => json(500, {}) });
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        await replaceValue(within(dayRow(6)).getByRole('spinbutton'), '2');
        await userEvent.setup().click(within(dayRow(6)).getByRole('button', { name: English.admin.limits.save }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(English.admin.limits.failed, expect.anything()));
    });

    test.each(['27', '-1', '', '2.5'])('offers no saving for the invalid number %j', async (value) => {
        mockBackend();
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        await replaceValue(within(dayRow(6)).getByRole('spinbutton'), value);

        expect(within(dayRow(6)).getByRole('button', { name: English.admin.limits.save })).toBeDisabled();
        expect(within(dayRow(6)).getByText(English.admin.limits.invalid)).toBeInTheDocument();
        expect(writeCalls()).toHaveLength(0);
    });

    test('offers no saving while the number is unchanged', async () => {
        mockBackend();
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        expect(within(dayRow(6)).getByRole('button', { name: English.admin.limits.save })).toBeDisabled();
        expect(within(defaultRow()).getByRole('button', { name: English.admin.limits.save })).toBeDisabled();
    });

    test('drops the admin page when the backend no longer accepts the user as admin', async () => {
        mockBackend({ roles: ['admin', 'drawer'], write: () => json(403, {}) });
        renderView();
        await screen.findByRole('heading', { level: 1, name: English.admin.limits.title });

        await replaceValue(within(dayRow(6)).getByRole('spinbutton'), '2');
        await userEvent.setup().click(within(dayRow(6)).getByRole('button', { name: English.admin.limits.save }));

        expect(await screen.findByText(English.global.not_allowed.message)).toBeInTheDocument();
    });

    test('tells that the number of winners could not be loaded', async () => {
        mockBackend();
        const backend = global.fetch as Mock;
        global.fetch = vi.fn().mockImplementation((url: string, init: RequestInit) => (url === `${API_BACKEND_URL}/winner-limits` ? Promise.resolve(json(500, {})) : backend(url, init)));
        renderView();

        expect(await screen.findByRole('alert')).toHaveTextContent(English.admin.limits.load_error);
    });
});
