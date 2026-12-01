import { render, screen, waitFor, within } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import userEvent from '@testing-library/user-event';
import { Dispatch, SetStateAction } from 'react';
import { EditWinnerDialog } from './index';
import { MemoryRouter } from 'react-router';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import { API_BACKEND_URL } from '../../api';

const winners = [
    { id: 1, firstName: 'Max', lastName: 'Mustermann', presentIdentifier: 'A' },
    { id: 2, firstName: 'Erika', lastName: 'Musterfrau', presentIdentifier: null },
];

const mockFetch = (putStatus: number) => {
    global.fetch = vi.fn().mockImplementation((url: string) =>
        Promise.resolve({
            status: url.endsWith('/auth/me') ? 200 : putStatus,
            ok: url.endsWith('/auth/me') ? true : putStatus < 400,
            json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }),
        } as Response)
    );
};

const dialogTree = (updateWinnerList: () => void, setDialogOpenStateFunction: Dispatch<SetStateAction<boolean>>, packageSelections: { [key: string]: string } = { '1': 'A', '2': '' }) => (
    <MemoryRouter>
        <AuthenticationProvider>
            <LocalizationProvider resources={{ english: English, german: English }}>
                <EditWinnerDialog
                    isOpen={true}
                    listOfWinner={winners}
                    setDialogOpenStateFunction={setDialogOpenStateFunction}
                    numberOfMaxSubPackages={5}
                    packageSelections={packageSelections}
                    updateWinnerList={updateWinnerList}
                />
            </LocalizationProvider>
        </AuthenticationProvider>
    </MemoryRouter>
);

const renderDialog = (updateWinnerList: () => void, setDialogOpenStateFunction: Dispatch<SetStateAction<boolean>>) => render(dialogTree(updateWinnerList, setDialogOpenStateFunction));

const selectedPackageOf = (userName: string) =>
    within(screen.getByRole('group', { name: `Package for ${userName}` }))
        .queryAllByRole('button', { pressed: true })
        .map((button) => button.textContent)
        .join('');

const selectPackageForUser = async (userName: string, letter: string) => {
    const group = screen.getByRole('group', { name: `Package for ${userName}` });
    await userEvent.setup().click(within(group).getByRole('button', { name: new RegExp(`^Package ${letter}`) }));
};

describe('EditWinnerDialog', () => {
    beforeEach(() => {
        (globalThis as unknown as { __DEV__: boolean }).__DEV__ = true;
    });

    afterEach(() => {
        (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
    });

    test('shows the stored package of every winner as the selected value', async () => {
        mockFetch(204);
        renderDialog(vi.fn(), vi.fn());

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        expect(selectedPackageOf('Max Mustermann')).toBe('A');
        expect(selectedPackageOf('Erika Musterfrau')).toBe('');
    });

    test('sends an empty package to the API when clearing the selection', async () => {
        mockFetch(204);
        const updateWinnerList = vi.fn();
        renderDialog(updateWinnerList, vi.fn());

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await selectPackageForUser('Max Mustermann', 'A');

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/1`, expect.objectContaining({ method: 'PUT' })));
        const [, init] = (global.fetch as Mock).mock.calls.find(([url]) => url === `${API_BACKEND_URL}/participants/1`)!;
        expect(JSON.parse(init.body)).toEqual({ package: '' });
    });

    test('sends the selected package to the API and refreshes the winner list', async () => {
        mockFetch(204);
        const updateWinnerList = vi.fn();
        renderDialog(updateWinnerList, vi.fn());

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await selectPackageForUser('Erika Musterfrau', 'C');

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/2`, expect.objectContaining({ method: 'PUT' })));
        const [, init] = (global.fetch as Mock).mock.calls.find(([url]) => url === `${API_BACKEND_URL}/participants/2`)!;
        expect(JSON.parse(init.body)).toEqual({ package: 'C' });
        await waitFor(() => expect(updateWinnerList).toHaveBeenCalledTimes(1));
    });

    test('shows the new packages when the package selections change', async () => {
        mockFetch(204);
        const { rerender } = render(dialogTree(vi.fn(), vi.fn()));

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        rerender(dialogTree(vi.fn(), vi.fn(), { '1': 'B', '2': 'D' }));

        expect(selectedPackageOf('Max Mustermann')).toBe('B');
        expect(selectedPackageOf('Erika Musterfrau')).toBe('D');
    });

    test('keeps a successfully saved package until the package selections change', async () => {
        mockFetch(204);
        const packageSelections = { '1': 'A', '2': '' };
        const { rerender } = render(dialogTree(vi.fn(), vi.fn(), packageSelections));

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        await selectPackageForUser('Erika Musterfrau', 'C');
        await waitFor(() => expect(selectedPackageOf('Erika Musterfrau')).toBe('C'));

        rerender(dialogTree(vi.fn(), vi.fn(), packageSelections));
        expect(selectedPackageOf('Erika Musterfrau')).toBe('C');

        rerender(dialogTree(vi.fn(), vi.fn(), { '1': 'A', '2': 'E' }));
        expect(selectedPackageOf('Erika Musterfrau')).toBe('E');
    });

    test('keeps both selections when two packages are selected before the first request finishes', async () => {
        const pendingPuts: (() => void)[] = [];
        global.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            const response = { status: url.endsWith('/auth/me') ? 200 : 204, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }) } as Response;
            if (init?.method === 'PUT') {
                return new Promise<Response>((resolve) => pendingPuts.push(() => resolve(response)));
            }
            return Promise.resolve(response);
        });
        renderDialog(vi.fn(), vi.fn());
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        await selectPackageForUser('Max Mustermann', 'B');
        await selectPackageForUser('Erika Musterfrau', 'C');
        await waitFor(() => expect(pendingPuts).toHaveLength(2));
        pendingPuts.forEach((resolve) => resolve());

        await waitFor(() => expect(selectedPackageOf('Erika Musterfrau')).toBe('C'));
        expect(selectedPackageOf('Max Mustermann')).toBe('B');
    });

    test('disables the packages the other winners of the day already have', async () => {
        mockFetch(204);
        renderDialog(vi.fn(), vi.fn());
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        const erikasPackages = screen.getByRole('group', { name: 'Package for Erika Musterfrau' });
        expect(within(erikasPackages).getByRole('button', { name: 'Package A, already taken' })).toBeDisabled();
        expect(within(erikasPackages).getByRole('button', { name: 'Package B' })).not.toBeDisabled();
    });

    test('blocks the packages of a winner while the selection of that winner is saved', async () => {
        const pendingPuts: (() => void)[] = [];
        global.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
            const response = { status: url.endsWith('/auth/me') ? 200 : 204, ok: true, json: () => Promise.resolve({ username: 'test', role: 'drawer', expires_in: 60 * 60 }) } as Response;
            if (init?.method === 'PUT') {
                return new Promise<Response>((resolve) => pendingPuts.push(() => resolve(response)));
            }
            return Promise.resolve(response);
        });
        renderDialog(vi.fn(), vi.fn());
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));

        await selectPackageForUser('Erika Musterfrau', 'C');

        const erikasPackages = screen.getByRole('group', { name: 'Package for Erika Musterfrau' });
        await waitFor(() => expect(within(erikasPackages).getByRole('button', { name: 'Package D' })).toHaveAttribute('aria-disabled', 'true'));
        await selectPackageForUser('Erika Musterfrau', 'D');
        expect(vi.mocked(global.fetch).mock.calls.filter(([, init]) => init?.method === 'PUT')).toHaveLength(1);
        pendingPuts.forEach((resolve) => resolve());
        await waitFor(() => expect(within(erikasPackages).getByRole('button', { name: 'Package D' })).not.toHaveAttribute('aria-disabled', 'true'));
    });
});
