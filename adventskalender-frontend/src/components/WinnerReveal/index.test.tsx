import { render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { WinnerReveal } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';
import type { WinnerInformation } from '../../api';

const winners: WinnerInformation[] = [
    { id: 1, firstName: 'Lena', lastName: 'Roth', presentIdentifier: 'C' },
    { id: 2, firstName: 'Ben', lastName: 'Hartmann', presentIdentifier: 'A' },
    { id: 3, firstName: 'Milan', lastName: 'Petrov', presentIdentifier: null },
];

const renderReveal = (date: string, revealedWinners = winners) =>
    render(
        <LocalizationProvider resources={{ english: English, german: German }}>
            <Dialog open>
                <DialogContent aria-describedby={undefined}>
                    <WinnerReveal date={date} winners={revealedWinners} />
                </DialogContent>
            </Dialog>
        </LocalizationProvider>
    );

describe('WinnerReveal', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('presents the door and the date of the winners', () => {
        renderReveal('2026-12-07');

        expect(screen.getByRole('dialog', { name: 'Door No. 7' })).toBeInTheDocument();
        expect(screen.getByText('The winners for Monday, December 7, 2026')).toBeInTheDocument();
    });

    test('lists the winners by package', () => {
        renderReveal('2026-12-07');

        const rows = within(screen.getByRole('list')).getAllByRole('listitem');
        expect(rows.map((row) => row.textContent)).toEqual(['ABen HartmannPackage A', 'CLena RothPackage C', '–Milan Petrov' + English.calendar.selected_door.no_package]);
    });

    test.each([
        ['2026-12-06', English.calendar.reveal.special_days.st_nicholas],
        ['2026-12-24', English.calendar.reveal.special_days.christmas_eve],
    ])('names the special day of %s', (date, specialDay) => {
        renderReveal(date);

        expect(screen.getByText(specialDay)).toBeInTheDocument();
    });

    test('names no special day on an ordinary door', () => {
        renderReveal('2026-12-07');

        for (const specialDay of Object.values(English.calendar.reveal.special_days)) {
            expect(screen.queryByText(specialDay)).not.toBeInTheDocument();
        }
    });

    test('presents the winners in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderReveal('2026-12-24');

        expect(screen.getByRole('dialog', { name: 'Türchen Nr. 24' })).toBeInTheDocument();
        expect(screen.getByText('Heiligabend')).toBeInTheDocument();
        expect(screen.getByText('Die Gewinner:innen für Donnerstag den 24. Dezember 2026')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Paket A');
    });
});
