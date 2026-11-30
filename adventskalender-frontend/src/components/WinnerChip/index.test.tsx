import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { WinnerChip } from './index';
import { AuthenticationProvider } from '../../provider/AuthenticationProvider';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';
import { API_BACKEND_URL, WinnerInformation } from '../../api';

vi.mock('sonner', () => ({
    toast: { error: vi.fn(), warning: vi.fn(), success: vi.fn() },
    Toaster: () => null,
}));

const renderChip = (winner: WinnerInformation, updateWinnerList = vi.fn()) => {
    render(
        <MemoryRouter>
            <AuthenticationProvider>
                <LocalizationProvider resources={{ english: English, german: German }}>
                    <ul>
                        <WinnerChip winner={winner} updateWinnerList={updateWinnerList} />
                    </ul>
                </LocalizationProvider>
            </AuthenticationProvider>
        </MemoryRouter>
    );
    return updateWinnerList;
};

const deleteCalls = () => vi.mocked(global.fetch).mock.calls.filter(([, init]) => init?.method === 'DELETE');

describe('WinnerChip', () => {
    beforeEach(() => {
        global.fetch = vi.fn().mockImplementation((url: string) =>
            Promise.resolve({
                status: url.endsWith('/auth/me') ? 200 : 204,
                ok: true,
                json: () => Promise.resolve({ username: 'test', expires_in: 60 * 60 }),
            } as Response)
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('shows the full name of the winner with the package', () => {
        renderChip({ id: 1, firstName: 'Anna Maria', lastName: 'Schmidt', presentIdentifier: 'B' });

        expect(screen.getByRole('listitem')).toHaveTextContent('BAnna Maria Schmidt');
    });

    test('marks a winner without a package', () => {
        renderChip({ id: 1, firstName: 'Max', lastName: 'Mustermann', presentIdentifier: null });

        expect(screen.getByRole('listitem')).toHaveTextContent('–Max Mustermann');
        expect(screen.getByLabelText(English.winners.cards.winners.no_package)).toBeInTheDocument();
        expect(screen.queryByText(/null|undefined/)).not.toBeInTheDocument();
    });

    test('removes the winner after the full name was confirmed', async () => {
        const updateWinnerList = renderChip({ id: 42, firstName: 'Anna Maria', lastName: 'Schmidt', presentIdentifier: 'B' });
        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/auth/me`, expect.anything()));
        const user = userEvent.setup();

        await user.click(screen.getByRole('button', { name: 'Remove Anna Maria Schmidt' }));
        const dialog = await screen.findByRole('dialog', { name: English.winners.dialogs.remove_participant.title });
        expect(dialog).toHaveTextContent('Anna Maria Schmidt');
        expect(deleteCalls()).toHaveLength(0);

        await user.click(screen.getByRole('button', { name: English.winners.dialogs.remove_participant.accept_button }));

        await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(`${API_BACKEND_URL}/participants/won/42`, expect.objectContaining({ method: 'DELETE' })));
        await waitFor(() => expect(updateWinnerList).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    test('keeps the winner when the removal is cancelled', async () => {
        const updateWinnerList = renderChip({ id: 42, firstName: 'Max', lastName: 'Mustermann', presentIdentifier: 'A' });
        const user = userEvent.setup();

        await user.click(screen.getByRole('button', { name: 'Remove Max Mustermann' }));
        await user.click(await screen.findByRole('button', { name: English.winners.dialogs.remove_participant.cancel_button }));

        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(deleteCalls()).toHaveLength(0);
        expect(updateWinnerList).not.toHaveBeenCalled();
    });

    test('names the remove button in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderChip({ id: 42, firstName: 'Max', lastName: 'Mustermann', presentIdentifier: 'A' });

        expect(screen.getByRole('button', { name: 'Max Mustermann entfernen' })).toBeInTheDocument();
    });
});
