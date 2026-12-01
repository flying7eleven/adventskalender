import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ViewWinnersDialog } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';
import { WinnerInformation } from '../../api';

const renderDialog = ({ winningDate = '2026-12-05', listOfWinner = [] as WinnerInformation[], isOpen = true, onClose = vi.fn() } = {}) =>
    render(
        <LocalizationProvider resources={{ english: English, german: German }}>
            <ViewWinnersDialog winningDate={winningDate} listOfWinner={listOfWinner} isOpen={isOpen} onClose={onClose} />
        </LocalizationProvider>
    );

describe('ViewWinnersDialog', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('presents the door and the winners of the day sorted by package', () => {
        renderDialog({
            winningDate: '2026-12-05',
            listOfWinner: [
                { id: 1, firstName: 'John', lastName: 'Doe', presentIdentifier: 'C' },
                { id: 2, firstName: 'Erika', lastName: 'Musterfrau', presentIdentifier: 'A' },
                { id: 3, firstName: 'Max', lastName: 'Mustermann', presentIdentifier: 'B' },
            ],
        });

        expect(screen.getByRole('dialog', { name: 'Door No. 5' })).toHaveTextContent(/Saturday, December 5, 2026.*This day already has 3 winner\(s\)/);
        const rows = within(screen.getByRole('list')).getAllByRole('listitem');
        expect(rows.map((row) => row.textContent)).toEqual(['AErika MusterfrauPackage A', 'BMax MustermannPackage B', 'CJohn DoePackage C']);
    });

    test('presents the door in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderDialog({ listOfWinner: [{ id: 1, firstName: 'Max', lastName: 'Mustermann', presentIdentifier: 'A' }] });

        expect(screen.getByRole('dialog', { name: 'Türchen Nr. 5' })).toHaveTextContent(/Samstag den 05. Dezember 2026.*An diesem Tag gibt es bereits 1 Gewinner:innen/);
    });

    test('closes with the finish button', async () => {
        const onClose = vi.fn();
        renderDialog({ onClose });

        await userEvent.setup().click(screen.getByRole('button', { name: English.calendar.dialogs.new_winners.finish_button }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('closes with the escape key', async () => {
        const onClose = vi.fn();
        renderDialog({ onClose });

        await userEvent.setup().keyboard('{Escape}');

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test('renders nothing while closed', () => {
        renderDialog({ isOpen: false, listOfWinner: [{ id: 1, firstName: 'Max', lastName: 'Mustermann', presentIdentifier: 'A' }] });

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.queryByText(/Mustermann/)).not.toBeInTheDocument();
    });
});
