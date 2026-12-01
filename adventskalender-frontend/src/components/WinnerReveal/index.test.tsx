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

    test('dresses St. Nicholas Day up with a boot for every winner', () => {
        renderReveal('2026-12-06');

        expect(screen.getByRole('dialog', { name: 'Door No. 6' })).toBeInTheDocument();
        expect(screen.getByText('St. Nicholas Day · Sunday, December 6, 2026')).toBeInTheDocument();
        expect(screen.getByText('St. Nicholas was here. Three boots were filled overnight:')).toBeInTheDocument();
        expect(screen.queryByText(/The winners for/)).not.toBeInTheDocument();
        const rows = within(screen.getByRole('list')).getAllByRole('listitem');
        expect(rows.map((row) => row.textContent)).toEqual(['ABen HartmannPackage A', 'CLena RothPackage C', '–Milan Petrov' + English.calendar.selected_door.no_package]);
    });

    test('fills a single boot on St. Nicholas Day', () => {
        renderReveal('2026-12-06', winners.slice(0, 1));

        expect(screen.getByText('St. Nicholas was here. One boot was filled overnight:')).toBeInTheDocument();
    });

    test('counts more boots than there are number words in digits', () => {
        const manyWinners = Array.from({ length: 9 }, (_, index) => ({ id: index, firstName: 'First', lastName: `Last${index}`, presentIdentifier: null }));
        renderReveal('2026-12-06', manyWinners);

        expect(screen.getByText('St. Nicholas was here. 9 boots were filled overnight:')).toBeInTheDocument();
    });

    test('leaves the boot count out on St. Nicholas Day without winners', () => {
        renderReveal('2026-12-06', []);

        expect(screen.getByText('St. Nicholas Day · Sunday, December 6, 2026')).toBeInTheDocument();
        expect(screen.queryByText(/St. Nicholas was here/)).not.toBeInTheDocument();
        expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    test('dresses St. Nicholas Day up in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderReveal('2026-12-06');

        expect(screen.getByRole('dialog', { name: 'Türchen Nr. 6' })).toBeInTheDocument();
        expect(screen.getByText('Nikolaustag · Sonntag den 06. Dezember 2026')).toBeInTheDocument();
        expect(screen.getByText('Der Nikolaus war da. Drei Stiefel wurden über Nacht gefüllt:')).toBeInTheDocument();
    });

    test('names Christmas Eve', () => {
        renderReveal('2026-12-24');

        expect(screen.getByText(English.calendar.reveal.special_days.christmas_eve)).toBeInTheDocument();
    });

    test('dresses an ordinary door up for no special day', () => {
        renderReveal('2026-12-07');

        expect(screen.queryByText(/St. Nicholas/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Christmas Eve/)).not.toBeInTheDocument();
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
