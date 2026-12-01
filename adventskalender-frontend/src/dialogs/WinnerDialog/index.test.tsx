import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import userEvent from '@testing-library/user-event';
import { WinnerDialog } from './index';
import { MemoryRouter } from 'react-router';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';
import { API_BACKEND_URL } from '../../api';

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
    Toaster: () => null,
}));

import { toast } from 'sonner';

const winners = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, firstName: `First${id}`, lastName: `Last${id}` }));

const mockFetch = (participantPutStatus?: number) => {
    global.fetch = vi.fn().mockImplementation((url: string) =>
        Promise.resolve({
            status: url.endsWith('/auth/me') ? 200 : url.includes('/participants/') && participantPutStatus ? participantPutStatus : 204,
            ok: url.endsWith('/auth/me') ? true : !participantPutStatus || participantPutStatus < 400,
            json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }),
        } as Response)
    );
};

const renderDialog = (setDialogOpenStateFunction: (open: boolean) => void, { dialogWinners = winners, existingPackages = [] as string[] } = {}) =>
    render(
        <MemoryRouter>
            <AuthenticationProvider>
                <LocalizationProvider resources={{ english: English, german: English }}>
                    <WinnerDialog
                        isOpen={true}
                        winner={dialogWinners}
                        existingPackages={existingPackages}
                        numberOfMaxSubPackages={8}
                        date={'2026-12-06'}
                        setDialogOpenStateFunction={setDialogOpenStateFunction}
                    />
                </LocalizationProvider>
            </AuthenticationProvider>
        </MemoryRouter>
    );

const goToSecondStep = async () => {
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
    fireEvent.click(screen.getByRole('button', { name: 'Select automatically' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument());
};

const packageButton = (name: string, letter: string) => within(screen.getByRole('group', { name: `Package for ${name}` })).getByRole('button', { name: new RegExp(`^Package ${letter}`) });

const rowOf = (name: string) => screen.getByRole('group', { name: `Package for ${name}` }).closest('li')!;

const pickPackage = async (name: string, letter: string) => {
    await userEvent.setup().click(packageButton(name, letter));
};

describe('WinnerDialog', () => {
    beforeEach(() => {
        mockFetch();
        (globalThis as unknown as { __DEV__: boolean }).__DEV__ = true;
    });

    afterEach(() => {
        (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
        (toast.error as Mock).mockClear();
    });

    test('the close button un-picks the winners on the first step', async () => {
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await new Promise((resolve) => setTimeout(resolve, 50));
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/won/1`, expect.anything()));
        await waitFor(() => expect(setDialogOpenStateFunction).toHaveBeenCalledWith(false));
    });

    test('the close button keeps the winners on the second step', async () => {
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await goToSecondStep();
        (global.fetch as Mock).mockClear();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        await waitFor(() => expect(setDialogOpenStateFunction).toHaveBeenCalledWith(false));
        expect((global.fetch as Mock).mock.calls.filter(([url]) => url.includes('/participants/won/'))).toHaveLength(0);
    });

    test('escape does not un-pick the winners on the second step', async () => {
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await goToSecondStep();
        (global.fetch as Mock).mockClear();
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

        await new Promise((resolve) => setTimeout(resolve, 100));
        expect((global.fetch as Mock).mock.calls.filter(([url]) => url.includes('/participants/won/'))).toHaveLength(0);
        expect(setDialogOpenStateFunction).not.toHaveBeenCalledWith(false);
        expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument();
    });

    test('escape does not un-pick the winners on the first step', async () => {
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await new Promise((resolve) => setTimeout(resolve, 50));
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

        await new Promise((resolve) => setTimeout(resolve, 100));
        expect((global.fetch as Mock).mock.calls.filter(([url]) => url.includes('/participants/won/'))).toHaveLength(0);
        expect(setDialogOpenStateFunction).not.toHaveBeenCalledWith(false);
        expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
    });

    test('stores an empty package when clearing the selection and still allows continuing', async () => {
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        fireEvent.click(screen.getByRole('button', { name: 'Select automatically' }));
        await waitFor(() => expect(packageButton('First1 Last1', 'A')).toHaveAttribute('aria-pressed', 'true'));

        await pickPackage('First1 Last1', 'A');

        await waitFor(() => expect(packageButton('First1 Last1', 'A')).toHaveAttribute('aria-pressed', 'false'));
        const participantOneCalls = (global.fetch as Mock).mock.calls.filter(([url]) => url === `${API_BACKEND_URL}/participants/1`);
        const [, init] = participantOneCalls[participantOneCalls.length - 1]!;
        expect(JSON.parse(init.body)).toEqual({ package: '' });

        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument());
        expect(screen.getByText('First1 Last1').closest('li')).toHaveTextContent(English.calendar.selected_door.no_package);
        expect(screen.getByText('First2 Last2').closest('li')).toHaveTextContent('Package B');
    });

    test('disables the packages of earlier winners of the day and of the other new winners', async () => {
        renderDialog(vi.fn(), { existingPackages: ['A'] });
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        expect(packageButton('First2 Last2', 'A')).toBeDisabled();
        await pickPackage('First1 Last1', 'B');

        await waitFor(() => expect(packageButton('First2 Last2', 'B')).toBeDisabled());
        expect(packageButton('First1 Last1', 'B')).not.toBeDisabled();
        expect(packageButton('First2 Last2', 'C')).not.toBeDisabled();
    });

    test('selects automatically only the packages which are still free on that day', async () => {
        renderDialog(vi.fn(), { dialogWinners: winners.slice(0, 2), existingPackages: ['A', 'C'] });
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        fireEvent.click(screen.getByRole('button', { name: 'Select automatically' }));

        await waitFor(() => expect(packageButton('First1 Last1', 'B')).toHaveAttribute('aria-pressed', 'true'));
        expect(packageButton('First2 Last2', 'D')).toHaveAttribute('aria-pressed', 'true');
    });

    test('shows an error toast when un-picking the winners fails', async () => {
        mockFetch();
        (global.fetch as Mock).mockImplementation((url: string) =>
            Promise.resolve({
                status: url.endsWith('/auth/me') ? 200 : url.includes('/participants/won/') ? 500 : 204,
                ok: url.endsWith('/auth/me'),
                json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }),
            } as Response)
        );
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await new Promise((resolve) => setTimeout(resolve, 50));
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('could not be removed'), expect.anything()));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(setDialogOpenStateFunction).not.toHaveBeenCalledWith(false);
    });

    test('shows an error toast when the package is already taken on that day (409)', async () => {
        mockFetch(409);
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await pickPackage('First1 Last1', 'A');

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/1`, expect.objectContaining({ method: 'PUT' })));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('already taken'), expect.anything()));
    });

    test('shows an error toast when the package format is invalid (422)', async () => {
        mockFetch(422);
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await pickPackage('First1 Last1', 'A');

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/1`, expect.objectContaining({ method: 'PUT' })));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Failed to select package'), expect.anything()));
        expect(within(rowOf('First1 Last1')).getByRole('alert')).toHaveTextContent(English.calendar.dialogs.new_winners.table.error_package_selection);
    });

    test('asks for the missing packages when continuing', async () => {
        renderDialog(vi.fn(), { dialogWinners: winners.slice(0, 2) });
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await pickPackage('First1 Last1', 'A');
        await waitFor(() => expect(packageButton('First1 Last1', 'A')).toHaveAttribute('aria-pressed', 'true'));

        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        expect(await within(rowOf('First2 Last2')).findByRole('alert')).toHaveTextContent(English.calendar.dialogs.new_winners.missing_package);
        expect(within(rowOf('First1 Last1')).queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Finish' })).not.toBeInTheDocument();
    });

    test('the summary step has no cancel button', async () => {
        renderDialog(vi.fn());

        await goToSecondStep();

        expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    });

    test('presents the door of the new winners on the summary step', async () => {
        renderDialog(vi.fn());

        await goToSecondStep();

        expect(screen.getByRole('dialog', { name: 'Door No. 6' })).toBeInTheDocument();
        expect(screen.getByText(/St\. Nicholas was here\./)).toBeInTheDocument();
    });

    test('goes back to the packages with the selections kept', async () => {
        renderDialog(vi.fn());
        await goToSecondStep();

        fireEvent.click(screen.getByRole('button', { name: English.calendar.dialogs.new_winners.back_button }));

        expect(await screen.findByRole('button', { name: 'Continue' })).toBeInTheDocument();
        expect(packageButton('First1 Last1', 'A')).toHaveAttribute('aria-pressed', 'true');
        expect(packageButton('First5 Last5', 'E')).toHaveAttribute('aria-pressed', 'true');
    });

    test('keeps the revealed winners when the dialog is closed after going back to the packages', async () => {
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);
        await goToSecondStep();
        fireEvent.click(screen.getByRole('button', { name: English.calendar.dialogs.new_winners.back_button }));
        await screen.findByRole('button', { name: 'Continue' });

        expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
        (global.fetch as Mock).mockClear();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));

        await waitFor(() => expect(setDialogOpenStateFunction).toHaveBeenCalledWith(false));
        expect((global.fetch as Mock).mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(0);
    });

    test('does not show the winners of the previous draw while the winners of the next draw load', async () => {
        const winnersOfTheDay: (() => Promise<Response>)[] = [
            () => Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve([{ id: 9, first_name: 'Earlier', last_name: 'Winner', present_identifier: 'A' }]) } as Response),
            () => new Promise<Response>(() => undefined),
        ];
        (global.fetch as Mock).mockImplementation((url: string) => {
            if (url.endsWith('/participants/won/2026-12-06')) {
                return winnersOfTheDay.shift()!();
            }
            return Promise.resolve({ status: url.endsWith('/auth/me') ? 200 : 204, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 3600 }) } as Response);
        });
        const tree = (dialogWinners: typeof winners) => (
            <MemoryRouter>
                <AuthenticationProvider>
                    <LocalizationProvider resources={{ english: English, german: English }}>
                        <WinnerDialog isOpen={true} winner={dialogWinners} existingPackages={[]} numberOfMaxSubPackages={5} date={'2026-12-06'} setDialogOpenStateFunction={vi.fn()} />
                    </LocalizationProvider>
                </AuthenticationProvider>
            </MemoryRouter>
        );
        const { rerender } = render(tree(winners.slice(0, 1)));
        await goToSecondStep();
        expect(screen.getByText(/Earlier/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Finish' }));

        rerender(tree(winners.slice(1, 2)));
        await goToSecondStep();

        expect(screen.queryByText(/Earlier/)).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Door No. 6' })).toBeInTheDocument();
    });

    test('ignores a late answer for the winners of the previous draw', async () => {
        let answerFirstDraw!: (response: Response) => void;
        const winnersOfTheDay: (() => Promise<Response>)[] = [() => new Promise<Response>((resolve) => (answerFirstDraw = resolve)), () => new Promise<Response>(() => undefined)];
        (global.fetch as Mock).mockImplementation((url: string) => {
            if (url.endsWith('/participants/won/2026-12-06')) {
                return winnersOfTheDay.shift()!();
            }
            return Promise.resolve({ status: url.endsWith('/auth/me') ? 200 : 204, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 3600 }) } as Response);
        });
        const tree = (dialogWinners: typeof winners) => (
            <MemoryRouter>
                <AuthenticationProvider>
                    <LocalizationProvider resources={{ english: English, german: English }}>
                        <WinnerDialog isOpen={true} winner={dialogWinners} existingPackages={[]} numberOfMaxSubPackages={5} date={'2026-12-06'} setDialogOpenStateFunction={vi.fn()} />
                    </LocalizationProvider>
                </AuthenticationProvider>
            </MemoryRouter>
        );
        const { rerender } = render(tree(winners.slice(0, 1)));
        await goToSecondStep();
        fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
        rerender(tree(winners.slice(1, 2)));
        await goToSecondStep();

        answerFirstDraw({ status: 200, ok: true, json: () => Promise.resolve([{ id: 9, first_name: 'Earlier', last_name: 'Winner', present_identifier: 'A' }]) } as Response);
        await new Promise((resolve) => setTimeout(resolve, 50));

        expect(screen.queryByText(/Earlier/)).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Door No. 6' })).toBeInTheDocument();
    });

    test.each([
        ['English', English],
        ['German', German],
    ])('shows a translated error in %s when the winners of the day cannot be loaded', async (_, language) => {
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.endsWith('/auth/me')) {
                return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }) } as Response);
            }
            if (url.endsWith('/participants/won/2026-12-07')) {
                return Promise.resolve({ status: 500, ok: false } as Response);
            }
            return Promise.resolve({ status: 204, ok: true } as Response);
        });
        render(
            <MemoryRouter>
                <AuthenticationProvider>
                    <LocalizationProvider resources={{ english: language, german: language }}>
                        <WinnerDialog isOpen={true} winner={winners.slice(0, 4)} existingPackages={[]} numberOfMaxSubPackages={5} date={'2026-12-07'} setDialogOpenStateFunction={vi.fn()} />
                    </LocalizationProvider>
                </AuthenticationProvider>
            </MemoryRouter>
        );

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        fireEvent.click(screen.getByRole('button', { name: language.calendar.dialogs.new_winners.autofill_button }));
        fireEvent.click(screen.getByRole('button', { name: language.calendar.dialogs.new_winners.accept_button }));

        expect(await screen.findByText(language.calendar.dialogs.new_winners.error_loading_winners)).toBeInTheDocument();
        expect(screen.queryByText(language.calendar.reveal.winner_count_other.replace('{0}', '4'))).not.toBeInTheDocument();
    });

    test('counts the winners of the door only once all of them have loaded', async () => {
        let answerWinners!: (response: Response) => void;
        global.fetch = vi.fn().mockImplementation((url: string) => {
            if (url.endsWith('/auth/me')) {
                return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }) } as Response);
            }
            if (url.endsWith('/participants/won/2026-12-07')) {
                return new Promise<Response>((resolve) => (answerWinners = resolve));
            }
            return Promise.resolve({ status: 204, ok: true } as Response);
        });
        render(
            <MemoryRouter>
                <AuthenticationProvider>
                    <LocalizationProvider resources={{ english: English, german: English }}>
                        <WinnerDialog isOpen={true} winner={winners.slice(0, 2)} existingPackages={[]} numberOfMaxSubPackages={5} date={'2026-12-07'} setDialogOpenStateFunction={vi.fn()} />
                    </LocalizationProvider>
                </AuthenticationProvider>
            </MemoryRouter>
        );

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        fireEvent.click(screen.getByRole('button', { name: English.calendar.dialogs.new_winners.autofill_button }));
        fireEvent.click(screen.getByRole('button', { name: English.calendar.dialogs.new_winners.accept_button }));

        expect(await screen.findByRole('heading', { name: 'Door No. 7' })).toBeInTheDocument();
        expect(screen.queryByText(/already has/)).not.toBeInTheDocument();

        const earlierWinners = [3, 4, 5].map((id) => ({ id, first_name: 'Earlier', last_name: `Winner${id}`, present_identifier: String.fromCharCode(64 + id) }));
        answerWinners({ status: 200, ok: true, json: () => Promise.resolve([...earlierWinners, { id: 1, first_name: 'First1', last_name: 'Last1', present_identifier: 'A' }]) } as Response);

        expect(await screen.findByText('This day already has 4 winners')).toBeInTheDocument();
    });

    test('the cancel button un-picks all winners on the first step and closes the dialog', async () => {
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await new Promise((resolve) => setTimeout(resolve, 50));
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(setDialogOpenStateFunction).toHaveBeenCalledWith(false));
        const deletedUrls = (global.fetch as Mock).mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url);
        expect(deletedUrls).toEqual(winners.map((winner) => `${API_BACKEND_URL}/participants/won/${winner.id}`));
    });

    test('a partially failed un-pick only keeps the winners that are still picked', async () => {
        let failSecondWinner = true;
        (global.fetch as Mock).mockImplementation((url: string) => {
            const fails = failSecondWinner && url.endsWith('/participants/won/2');
            return Promise.resolve({
                status: url.endsWith('/auth/me') ? 200 : fails ? 500 : 204,
                ok: !fails,
                json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }),
            } as Response);
        });
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction);

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await new Promise((resolve) => setTimeout(resolve, 50));
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('could not be removed'), expect.anything()));
        await waitFor(() => expect(screen.queryByText('First1 Last1')).not.toBeInTheDocument());
        expect(screen.getByText('First2 Last2')).toBeInTheDocument();
        expect(screen.queryByText('First5 Last5')).not.toBeInTheDocument();
        expect(setDialogOpenStateFunction).not.toHaveBeenCalledWith(false);

        failSecondWinner = false;
        (global.fetch as Mock).mockClear();
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

        await waitFor(() => expect(setDialogOpenStateFunction).toHaveBeenCalledWith(false));
        const deletedUrls = (global.fetch as Mock).mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url);
        expect(deletedUrls).toEqual([`${API_BACKEND_URL}/participants/won/2`]);
    });

    test('continuing after a partially failed un-pick ignores the errors of the un-picked winners', async () => {
        let failFirstWinner = false;
        (global.fetch as Mock).mockImplementation((url: string, init?: RequestInit) => {
            if (url.endsWith('/participants/won/2026-12-06')) {
                return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve([]) } as Response);
            }
            const fails = failFirstWinner && init?.method === 'DELETE' && url.endsWith('/participants/won/1');
            return Promise.resolve({
                status: url.endsWith('/auth/me') ? 200 : fails ? 500 : 204,
                ok: !fails,
                json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }),
            } as Response);
        });
        const setDialogOpenStateFunction = vi.fn();
        renderDialog(setDialogOpenStateFunction, { dialogWinners: winners.slice(0, 3) });
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        for (const [name, letter] of [
            ['First1 Last1', 'A'],
            ['First2 Last2', 'B'],
        ]) {
            await pickPackage(name, letter);
            await waitFor(() => expect(packageButton(name, letter)).toHaveAttribute('aria-pressed', 'true'));
        }
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        await waitFor(() => expect(within(rowOf('First3 Last3')).getByRole('alert')).toBeInTheDocument());
        failFirstWinner = true;
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('could not be removed'), expect.anything()));
        await waitFor(() => expect(screen.queryByText('First3 Last3')).not.toBeInTheDocument());
        expect(screen.queryByText('First2 Last2')).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument());
        expect(setDialogOpenStateFunction).not.toHaveBeenCalledWith(false);
    });

    test('continuing ignores a failed selection of a winner who still holds a valid package', async () => {
        (global.fetch as Mock).mockImplementation((url: string, init?: RequestInit) => {
            if (url.endsWith('/participants/won/2026-12-06')) {
                return Promise.resolve({ status: 200, ok: true, json: () => Promise.resolve([]) } as Response);
            }
            const isTaken = init?.method === 'PUT' && url.endsWith('/participants/2') && JSON.parse(String(init.body)).package === 'C';
            return Promise.resolve({
                status: url.endsWith('/auth/me') ? 200 : isTaken ? 409 : 204,
                ok: !isTaken,
                json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }),
            } as Response);
        });
        renderDialog(vi.fn(), { dialogWinners: winners.slice(0, 3) });
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        await pickPackage('First1 Last1', 'A');
        await waitFor(() => expect(packageButton('First1 Last1', 'A')).toHaveAttribute('aria-pressed', 'true'));
        await pickPackage('First2 Last2', 'B');
        await waitFor(() => expect(packageButton('First2 Last2', 'B')).toHaveAttribute('aria-pressed', 'true'));
        await pickPackage('First2 Last2', 'C');
        await waitFor(() => expect(within(rowOf('First2 Last2')).getByRole('alert')).toBeInTheDocument());
        expect(packageButton('First2 Last2', 'B')).toHaveAttribute('aria-pressed', 'true');

        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
        await waitFor(() => expect(within(rowOf('First3 Last3')).getByRole('alert')).toBeInTheDocument());
        expect(screen.queryByRole('button', { name: 'Finish' })).not.toBeInTheDocument();

        await pickPackage('First3 Last3', 'D');
        await waitFor(() => expect(within(rowOf('First3 Last3')).queryByRole('alert')).not.toBeInTheDocument());
        fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

        await waitFor(() => expect(screen.getByRole('button', { name: 'Finish' })).toBeInTheDocument());
    });

    test('keeps both selections when two packages are selected before the first request finishes', async () => {
        const pendingPuts: (() => void)[] = [];
        (global.fetch as Mock).mockImplementation((url: string, init?: RequestInit) => {
            const response = { status: url.endsWith('/auth/me') ? 200 : 204, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }) } as Response;
            if (init?.method === 'PUT') {
                return new Promise<Response>((resolve) => pendingPuts.push(() => resolve(response)));
            }
            return Promise.resolve(response);
        });
        renderDialog(vi.fn());
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        await pickPackage('First1 Last1', 'A');
        await pickPackage('First2 Last2', 'B');
        await waitFor(() => expect(pendingPuts).toHaveLength(2));
        pendingPuts.forEach((resolve) => resolve());

        await waitFor(() => expect(packageButton('First2 Last2', 'B')).toHaveAttribute('aria-pressed', 'true'));
        expect(packageButton('First1 Last1', 'A')).toHaveAttribute('aria-pressed', 'true');
    });

    test('blocks the packages of a winner while the selection of that winner is saved', async () => {
        const pendingPuts: (() => void)[] = [];
        (global.fetch as Mock).mockImplementation((url: string, init?: RequestInit) => {
            const response = { status: url.endsWith('/auth/me') ? 200 : 204, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }) } as Response;
            if (init?.method === 'PUT') {
                return new Promise<Response>((resolve) => pendingPuts.push(() => resolve(response)));
            }
            return Promise.resolve(response);
        });
        renderDialog(vi.fn());
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        await pickPackage('First1 Last1', 'A');

        await waitFor(() => expect(packageButton('First1 Last1', 'B')).toHaveAttribute('aria-disabled', 'true'));
        expect(packageButton('First1 Last1', 'B')).not.toBeDisabled();
        expect(packageButton('First2 Last2', 'B')).not.toHaveAttribute('aria-disabled', 'true');
        expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();

        await pickPackage('First1 Last1', 'B');
        expect((global.fetch as Mock).mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1);

        pendingPuts.forEach((resolve) => resolve());
        await waitFor(() => expect(packageButton('First1 Last1', 'B')).not.toHaveAttribute('aria-disabled', 'true'));
        expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
    });
});
