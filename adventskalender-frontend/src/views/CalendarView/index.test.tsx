import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import userEvent from '@testing-library/user-event';
import { CalendarView } from './index';
import { RequireAuthentication } from '../../components/RequireAuthentication';
import { MemoryRouter } from 'react-router';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import { API_BACKEND_URL } from '../../api';
import { formatRaffleDay, RAFFLE_DAYS } from '../../utils/raffleDate';

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
    Toaster: () => null,
}));

import { toast } from 'sonner';

type MaybePromise<T> = T | Promise<T>;

const winnerLimits = (overrides: Record<number, number> = {}, defaultLimit = 8) => ({
    status: 200,
    ok: true,
    json: () =>
        Promise.resolve({
            default_max_winners: defaultLimit,
            days: RAFFLE_DAYS.map((day) => ({ day: formatRaffleDay(day), max_winners: overrides[day] ?? defaultLimit, is_override: day in overrides })),
        }),
});

const mockFetchWith = (handlers: Record<string, () => MaybePromise<{ status: number; ok: boolean; json: () => Promise<unknown> }>>) => {
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
        for (const [prefix, respond] of Object.entries(handlers)) {
            if (url.startsWith(prefix)) {
                return respond();
            }
        }
        return { status: 404, ok: false, json: () => Promise.resolve({}) };
    });
};

const renderView = () =>
    render(
        <MemoryRouter>
            <AuthenticationProvider>
                <LocalizationProvider resources={{ english: English, german: English }}>
                    <RequireAuthentication>
                        <CalendarView />
                    </RequireAuthentication>
                </LocalizationProvider>
            </AuthenticationProvider>
        </MemoryRouter>
    );

const waitForAuth = async () => {
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/count`, expect.anything()));
    await new Promise((resolve) => setTimeout(resolve, 50));
};

const selectDay = async (day: number) => {
    await userEvent.setup().click(screen.getByRole('button', { name: new RegExp(`^Door ${day},`) }));
};

describe('CalendarView', () => {
    beforeEach(() => {
        (toast.error as Mock).mockClear();
    });

    test('shows a message when the day already has the maximum number of winners', async () => {
        mockFetchWith({
            [`${API_BACKEND_URL}/auth/me`]: () => ({ status: 200, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 3600 }) }),
            [`${API_BACKEND_URL}/winner-limits`]: () => winnerLimits(),
            [`${API_BACKEND_URL}/participants/count`]: () => ({
                status: 200,
                ok: true,
                json: () => Promise.resolve({ number_of_participants: 10, number_of_participants_won: 3, number_of_participants_still_in_raffle: 7 }),
            }),
            [`${API_BACKEND_URL}/participants/won`]: () => ({ status: 200, ok: true, json: () => Promise.resolve({}) }),
            [`${API_BACKEND_URL}/participants/pick/`]: () => ({ status: 409, ok: false, json: () => Promise.resolve({}) }),
        });
        renderView();
        await waitForAuth();

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('maximum number of winners'), expect.anything()));
        expect(screen.queryByRole('button', { name: 'Okay' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Pick new winners/ })).not.toBeDisabled();
    });

    const pickHandlers = (pick: () => MaybePromise<{ status: number; ok: boolean; json: () => Promise<unknown> }>, winners: Record<string, unknown[]> = {}) => ({
        [`${API_BACKEND_URL}/auth/me`]: () => ({ status: 200, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 3600 }) }),
        [`${API_BACKEND_URL}/winner-limits`]: () => winnerLimits(),
        [`${API_BACKEND_URL}/participants/count`]: () => ({
            status: 200,
            ok: true,
            json: () => Promise.resolve({ number_of_participants: 10, number_of_participants_won: 3, number_of_participants_still_in_raffle: 7 }),
        }),
        [`${API_BACKEND_URL}/participants/won`]: () => ({ status: 200, ok: true, json: () => Promise.resolve(winners) }),
        [`${API_BACKEND_URL}/participants/pick/`]: pick,
        [`${API_BACKEND_URL}/auth/logout`]: () => ({ status: 204, ok: true, json: () => Promise.reject(new Error('no body')) }),
    });

    const participant = (id: number, presentIdentifier: string | null = null) => ({ id, first_name: `First${id}`, last_name: `Last${id}`, present_identifier: presentIdentifier });

    const winnersRequests = () => (global.fetch as Mock).mock.calls.filter(([url]) => url === `${API_BACKEND_URL}/participants/won`);

    test('shows the no participants dialog when nobody is left in the raffle', async () => {
        mockFetchWith(pickHandlers(() => ({ status: 404, ok: false, json: () => Promise.resolve({}) })));
        renderView();
        await waitForAuth();

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(screen.getByText(/no participants left/)).toBeInTheDocument());
        expect(screen.getByRole('button', { name: /Pick new winners/, hidden: true })).not.toBeDisabled();
    });

    test('shows the unknown error dialog when picking fails unexpectedly', async () => {
        mockFetchWith(pickHandlers(() => ({ status: 500, ok: false, json: () => Promise.resolve({}) })));
        renderView();
        await waitForAuth();

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(screen.getByText(/unknown error/)).toBeInTheDocument());
        expect(screen.getByRole('button', { name: /Pick new winners/, hidden: true })).not.toBeDisabled();
    });

    test('shows the unknown error dialog when the picked winners cannot be read', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mockFetchWith(pickHandlers(() => ({ status: 200, ok: true, json: () => Promise.resolve({ not: 'a list' }) })));
        renderView();
        await waitForAuth();

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(screen.getByText(/unknown error/)).toBeInTheDocument());
        expect(screen.getByRole('button', { name: /Pick new winners/, hidden: true })).not.toBeDisabled();
        consoleError.mockRestore();
    });

    test('shows the unknown error dialog and re-enables the button when the backend is unreachable', async () => {
        mockFetchWith(pickHandlers(() => Promise.reject(new TypeError('Failed to fetch'))));
        renderView();
        await waitForAuth();

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(screen.getByText(/unknown error/)).toBeInTheDocument());
        expect(screen.getByRole('button', { name: /Pick new winners/, hidden: true })).not.toBeDisabled();
    });

    test('logs the user out when picking is rejected as unauthenticated', async () => {
        mockFetchWith(pickHandlers(() => ({ status: 401, ok: false, json: () => Promise.resolve({}) })));
        renderView();
        await waitForAuth();

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/logout`, expect.anything()));
        expect(screen.queryByText(/unknown error/)).not.toBeInTheDocument();
    });

    test('requests the counters without a Content-Type header', async () => {
        mockFetchWith(pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })));
        renderView();
        await waitForAuth();

        const [, init] = (global.fetch as Mock).mock.calls.find(([url]) => url === `${API_BACKEND_URL}/participants/count`)!;
        expect(init).toEqual(expect.objectContaining({ method: 'GET', credentials: 'include' }));
        expect(init.headers).toBeUndefined();
    });

    test('counts the winners of the selected day from the winners of all days', async () => {
        const year = new Date().getFullYear();
        mockFetchWith(pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) }), { [`${year}-12-02`]: [participant(1, 'A'), participant(2, 'B')] }));
        renderView();
        await waitForAuth();

        await selectDay(2);
        await waitFor(() => expect(screen.getByText(/day has 2 winner/)).toBeInTheDocument());

        await selectDay(3);
        await waitFor(() => expect(screen.getByText(/day has 0 winner/)).toBeInTheDocument());
        expect((global.fetch as Mock).mock.calls.some(([url]) => String(url).endsWith('/count') && String(url).includes('/participants/won/'))).toBe(false);
    });

    test('offers no picking on a day which already has all of its winners', async () => {
        const year = new Date().getFullYear();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(year, 11, 5, 12, 0, 0));
        try {
            mockFetchWith(pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) }), { [`${year}-12-05`]: [1, 2, 3, 4, 5, 6, 7, 8].map((id) => participant(id, 'A')) }));
            renderView();
            await waitForAuth();

            await waitFor(() => expect(screen.getByText(/day has 8 winner/)).toBeInTheDocument());
            expect(screen.queryByRole('button', { name: /Pick new winners/ })).not.toBeInTheDocument();
            expect(screen.getByText(English.calendar.dialogs.max_winners_per_day)).toBeInTheDocument();
        } finally {
            vi.useRealTimers();
        }
    });

    test('loads the winners of all days again after picking new winners', async () => {
        mockFetchWith(pickHandlers(() => ({ status: 200, ok: true, json: () => Promise.resolve([participant(7)]) })));
        renderView();
        await waitForAuth();
        await waitFor(() => expect(winnersRequests()).toHaveLength(1));

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(winnersRequests()).toHaveLength(2));
    });

    test('keeps the packages of the earlier winners of the day out of reach for the new winners', async () => {
        const year = new Date().getFullYear();
        mockFetchWith(pickHandlers(() => ({ status: 200, ok: true, json: () => Promise.resolve([participant(7)]) }), { [`${year}-12-02`]: [participant(1, 'A'), participant(2, null)] }));
        renderView();
        await waitForAuth();
        await selectDay(2);

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        const packages = await screen.findByRole('group', { name: 'Package for First7 Last7' });
        expect(within(packages).getByRole('button', { name: 'Package A, already taken' })).toBeDisabled();
        expect(within(packages).getByRole('button', { name: 'Package B' })).not.toBeDisabled();
    });

    test('offers as many winners as the selected day allows with the matching packages', async () => {
        const year = new Date().getFullYear();
        mockFetchWith({
            ...pickHandlers(() => ({ status: 200, ok: true, json: () => Promise.resolve([participant(7)]) }), { [`${year}-12-02`]: [participant(1, 'A')] }),
            [`${API_BACKEND_URL}/winner-limits`]: () => winnerLimits({ 2: 3 }),
        });
        renderView();
        await waitForAuth();
        await selectDay(2);

        expect(screen.getByRole('button', { name: /^Door 2, 1 of 3 winners(, today)?$/ })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /^Door 3, 0 of 8 winners(, today)?$/ })).toBeInTheDocument();
        expect(screen.getAllByText(English.calendar.selected_door.open_slot)).toHaveLength(2);

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/participants\/pick\/2\/for\//), expect.anything()));
        const packages = await screen.findByRole('group', { name: 'Package for First7 Last7' });
        expect(
            within(packages)
                .getAllByRole('button')
                .map((button) => button.textContent)
        ).toEqual(['A', 'B', 'C']);
    });

    test('offers no picking on a day without a draw', async () => {
        mockFetchWith({
            ...pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })),
            [`${API_BACKEND_URL}/winner-limits`]: () => winnerLimits({ 2: 0 }),
        });
        renderView();
        await waitForAuth();
        await selectDay(2);

        expect(screen.getByText(English.calendar.selected_door.no_draw)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Pick new winners/ })).not.toBeInTheDocument();
    });

    test('tells that the winner limits could not be loaded and offers no picking', async () => {
        mockFetchWith({
            ...pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })),
            [`${API_BACKEND_URL}/winner-limits`]: () => ({ status: 500, ok: false, json: () => Promise.resolve({}) }),
        });
        renderView();

        expect(await screen.findByRole('alert')).toHaveTextContent(English.calendar.limits.load_error);
        expect(screen.queryByRole('button', { name: /Pick new winners/ })).not.toBeInTheDocument();
    });

    test('loads the winner limits again when the backend refuses a pick', async () => {
        let limitRequests = 0;
        mockFetchWith({
            ...pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })),
            [`${API_BACKEND_URL}/winner-limits`]: () => winnerLimits(++limitRequests === 1 ? {} : { 2: 4 }),
        });
        renderView();
        await waitForAuth();
        await selectDay(2);

        fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

        await waitFor(() => expect(screen.getByRole('button', { name: /^Door 2, 0 of 4 winners(, today)?$/ })).toBeInTheDocument());
        expect(screen.getAllByText(English.calendar.selected_door.open_slot)).toHaveLength(4);
    });

    test('tells that the winners could not be loaded and offers no picking', async () => {
        mockFetchWith({
            ...pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })),
            [`${API_BACKEND_URL}/participants/won`]: () => ({ status: 500, ok: false, json: () => Promise.resolve({}) }),
        });
        renderView();
        await waitForAuth();

        expect(await screen.findByRole('alert')).toHaveTextContent(English.winners.load_error);
        expect(screen.getByRole('button', { name: /Pick new winners/ })).toBeDisabled();
    });

    test('offers picking only once the participant counts arrived', async () => {
        const year = new Date().getFullYear();
        let resolveCount!: (value: { status: number; ok: boolean; json: () => Promise<unknown> }) => void;
        mockFetchWith({
            ...pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) }), { [`${year}-12-02`]: [participant(1, 'A')] }),
            [`${API_BACKEND_URL}/participants/count`]: () => new Promise((resolve) => (resolveCount = resolve)),
        });
        renderView();
        await waitFor(() => expect(resolveCount).toBeDefined());
        await selectDay(2);
        await waitFor(() => expect(screen.getByText(/day has 1 winner/)).toBeInTheDocument());

        expect(screen.getByRole('button', { name: /Pick new winners/ })).toBeDisabled();

        resolveCount({ status: 200, ok: true, json: () => Promise.resolve({ number_of_participants: 10, number_of_participants_won: 3, number_of_participants_still_in_raffle: 7 }) });

        await waitFor(() => expect(screen.getByRole('button', { name: /Pick new winners/ })).toBeEnabled());
    });

    test('tells that the participant numbers could not be loaded and offers no picking', async () => {
        mockFetchWith({
            ...pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })),
            [`${API_BACKEND_URL}/participants/count`]: () => ({ status: 500, ok: false, json: () => Promise.resolve({}) }),
        });
        renderView();

        expect(await screen.findByRole('alert')).toHaveTextContent(English.calendar.participants.load_error);
        expect(screen.getByRole('button', { name: /Pick new winners/ })).toBeDisabled();
    });

    describe('default raffle day', () => {
        afterEach(() => {
            vi.useRealTimers();
        });

        const today = (year: number, monthIndex: number, day: number) => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date(year, monthIndex, day, 12, 0, 0));
        };

        test.each([
            { label: 'November 27', date: [2026, 10, 27], expectedDate: '2026-12-01', expectedDoor: /^Door 1,/ },
            { label: 'December 5', date: [2026, 11, 5], expectedDate: '2026-12-05', expectedDoor: /^Door 5,/ },
            { label: 'December 26', date: [2026, 11, 26], expectedDate: '2026-12-24', expectedDoor: /^Door 24,/ },
            { label: 'January 3', date: [2027, 0, 3], expectedDate: '2027-12-01', expectedDoor: /^Door 1,/ },
        ])('preselects $expectedDate on $label', async ({ date: [year, monthIndex, day], expectedDate, expectedDoor }) => {
            today(year, monthIndex, day);
            mockFetchWith(pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })));
            renderView();
            await waitForAuth();

            await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/won`, expect.anything()));
            expect(screen.getByRole('button', { pressed: true })).toHaveAccessibleName(expectedDoor);
            expect(screen.getByText(`Raffle ${expectedDate.slice(0, 4)}`)).toBeInTheDocument();
        });

        test('picks winners for the zero padded raffle date', async () => {
            today(2026, 10, 27);
            mockFetchWith(pickHandlers(() => ({ status: 409, ok: false, json: () => Promise.resolve({}) })));
            renderView();
            await waitForAuth();

            fireEvent.click(screen.getByRole('button', { name: /Pick new winners/ }));

            await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^${API_BACKEND_URL}/participants/pick/\\d+/for/2026-12-01$`)), expect.anything()));
        });
    });
});
