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
        expect(screen.getByText('Monday, December 7, 2026')).toBeInTheDocument();
        expect(screen.getByText('This day already has 3 winners')).toBeInTheDocument();
    });

    test('counts a single winner in the singular', () => {
        renderReveal('2026-12-07', winners.slice(0, 1));

        expect(screen.getByText('This day already has 1 winner')).toBeInTheDocument();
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
        expect(screen.queryByText(/already has/)).not.toBeInTheDocument();
        const rows = within(screen.getByRole('list')).getAllByRole('listitem');
        expect(rows.map((row) => row.textContent)).toEqual(['ABen HartmannPackage A', 'CLena RothPackage C', '–Milan Petrov' + English.calendar.selected_door.no_package]);
    });

    test('fills a single boot on St. Nicholas Day', () => {
        renderReveal('2026-12-06', winners.slice(0, 1));

        expect(screen.getByText('St. Nicholas was here. One boot was filled overnight:')).toBeInTheDocument();
    });

    test('counts up to twenty-six boots in words', () => {
        const manyWinners = Array.from({ length: 26 }, (_, index) => ({ id: index, firstName: 'First', lastName: `Last${index}`, presentIdentifier: null }));
        renderReveal('2026-12-06', manyWinners);

        expect(screen.getByText('St. Nicholas was here. Twenty-six boots were filled overnight:')).toBeInTheDocument();
    });

    test('counts more boots than there are number words in digits', () => {
        const manyWinners = Array.from({ length: 27 }, (_, index) => ({ id: index, firstName: 'First', lastName: `Last${index}`, presentIdentifier: null }));
        renderReveal('2026-12-06', manyWinners);

        expect(screen.getByText('St. Nicholas was here. 27 boots were filled overnight:')).toBeInTheDocument();
    });

    test('leaves the boot count out on St. Nicholas Day without winners', () => {
        renderReveal('2026-12-06', []);

        expect(screen.getByText('St. Nicholas Day · Sunday, December 6, 2026')).toBeInTheDocument();
        expect(screen.queryByText(/St. Nicholas was here/)).not.toBeInTheDocument();
        expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    test('leaves the count and the list out on an ordinary door without winners', () => {
        renderReveal('2026-12-07', []);

        expect(screen.getByRole('dialog', { name: 'Door No. 7' })).toBeInTheDocument();
        expect(screen.queryByText(/already has/)).not.toBeInTheDocument();
        expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    test('dresses St. Nicholas Day up in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderReveal('2026-12-06');

        expect(screen.getByRole('dialog', { name: 'Türchen Nr. 6' })).toBeInTheDocument();
        expect(screen.getByText('Nikolaustag · Sonntag den 06. Dezember 2026')).toBeInTheDocument();
        expect(screen.getByText('Der Nikolaus war da. Drei Stiefel wurden über Nacht gefüllt:')).toBeInTheDocument();
    });

    test('dresses Christmas Eve up with a present for every winner', () => {
        renderReveal('2026-12-24');

        expect(screen.getByRole('dialog', { name: 'Door No. 24' })).toBeInTheDocument();
        expect(screen.getByText('Christmas Eve · Thursday, December 24, 2026')).toBeInTheDocument();
        expect(screen.getByText('The last door. Three presents are waiting under the tree:')).toBeInTheDocument();
        expect(screen.getByText('Merry Christmas!')).toBeInTheDocument();
        expect(screen.queryByText(/already has/)).not.toBeInTheDocument();
        const rows = within(screen.getByRole('list')).getAllByRole('listitem');
        expect(rows.map((row) => row.textContent)).toEqual(['ABen HartmannPackage A', 'CLena RothPackage C', '–Milan Petrov' + English.calendar.selected_door.no_package]);
    });

    test('puts a single present under the tree on Christmas Eve', () => {
        renderReveal('2026-12-24', winners.slice(0, 1));

        expect(screen.getByText('The last door. One present is waiting under the tree:')).toBeInTheDocument();
    });

    test('leaves the presents out on Christmas Eve without winners', () => {
        renderReveal('2026-12-24', []);

        expect(screen.getByText('Christmas Eve · Thursday, December 24, 2026')).toBeInTheDocument();
        expect(screen.queryByText(/The last door/)).not.toBeInTheDocument();
        expect(screen.queryByText('Merry Christmas!')).not.toBeInTheDocument();
        expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    test('dresses Christmas Eve up in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderReveal('2026-12-24');

        expect(screen.getByRole('dialog', { name: 'Türchen Nr. 24' })).toBeInTheDocument();
        expect(screen.getByText('Heiligabend · Donnerstag den 24. Dezember 2026')).toBeInTheDocument();
        expect(screen.getByText('Das letzte Türchen. Drei Geschenke liegen unter dem Baum:')).toBeInTheDocument();
        expect(screen.getByText('Frohe Weihnachten!')).toBeInTheDocument();
    });

    test('dresses an ordinary door up for no special day', () => {
        renderReveal('2026-12-07');

        expect(screen.queryByText(/St. Nicholas/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Christmas Eve/)).not.toBeInTheDocument();
        expect(screen.queryByText('Merry Christmas!')).not.toBeInTheDocument();
    });

    test('presents the winners in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderReveal('2026-12-07');

        expect(screen.getByRole('dialog', { name: 'Türchen Nr. 7' })).toBeInTheDocument();
        expect(screen.getByText('Montag den 07. Dezember 2026')).toBeInTheDocument();
        expect(screen.getByText('Das sind die 3 Gewinner:innen an diesem Tag')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Paket A');
    });

    test('counts a single winner in the singular in German', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderReveal('2026-12-07', winners.slice(0, 1));

        expect(screen.getByText('Das ist die 1 Gewinner:in an diesem Tag')).toBeInTheDocument();
    });
});
