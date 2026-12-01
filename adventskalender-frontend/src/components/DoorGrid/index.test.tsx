import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { DoorGrid } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';
import { RAFFLE_DAYS } from '../../utils/raffleDate';

const renderGrid = ({ selectedDay = 3, winnerCounts = {} as Partial<Record<number, number>>, limitOverrides = {} as Record<number, number> } = {}) => {
    const onSelectDay = vi.fn();
    const winnerLimits = Object.fromEntries(RAFFLE_DAYS.map((day) => [day, limitOverrides[day] ?? 5]));
    render(
        <LocalizationProvider resources={{ english: English, german: German }}>
            <DoorGrid selectedDay={selectedDay} winnerCounts={winnerCounts} winnerLimits={winnerLimits} onSelectDay={onSelectDay} />
        </LocalizationProvider>
    );
    return { onSelectDay };
};

describe('DoorGrid', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 10, 30, 12, 0, 0));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    test('shows one door per raffle day with its number of winners', () => {
        renderGrid({ winnerCounts: { 1: 5, 2: 2 } });

        expect(screen.getAllByRole('button')).toHaveLength(24);
        expect(screen.getByRole('button', { name: 'Door 1, 5 of 5 winners' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Door 2, 2 of 5 winners' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Door 24, 0 of 5 winners' })).toBeInTheDocument();
    });

    test('counts the winners of each door against the limit of its day', () => {
        renderGrid({ winnerCounts: { 2: 2, 3: 12 }, limitOverrides: { 2: 3, 3: 26 } });

        expect(screen.getByRole('button', { name: 'Door 2, 2 of 3 winners' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Door 3, 12 of 26 winners' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Door 4, 0 of 5 winners' })).toBeInTheDocument();
    });

    test('names a door without a draw', () => {
        renderGrid({ limitOverrides: { 5: 0 } });

        expect(screen.getByRole('button', { name: 'Door 5, no draw' })).toBeInTheDocument();
    });

    test('marks only the selected door as pressed', () => {
        renderGrid({ selectedDay: 3 });

        expect(screen.getByRole('button', { name: /^Door 3,/ })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
    });

    test('selects the day of a clicked door', async () => {
        const { onSelectDay } = renderGrid();

        await userEvent.setup().click(screen.getByRole('button', { name: /^Door 12,/ }));

        expect(onSelectDay).toHaveBeenCalledWith(12);
    });

    test('names the door of today during the raffle', () => {
        vi.setSystemTime(new Date(2026, 11, 7, 12, 0, 0));
        renderGrid();

        expect(screen.getByRole('button', { name: 'Door 7, 0 of 5 winners, today' })).toBeInTheDocument();
        expect(screen.getAllByRole('button', { name: /today/ })).toHaveLength(1);
    });

    test('names no door as today outside of December', () => {
        renderGrid();

        expect(screen.queryByRole('button', { name: /today/ })).not.toBeInTheDocument();
    });

    test('shows the weekday of each door', () => {
        renderGrid();

        expect(within(screen.getByRole('button', { name: /^Door 1,/ })).getByText('Tue')).toBeInTheDocument();
        expect(within(screen.getByRole('button', { name: /^Door 6,/ })).getByText('Sun')).toBeInTheDocument();
    });

    test('shows the doors and the legend in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderGrid({ winnerCounts: { 1: 1 } });

        expect(within(screen.getByRole('button', { name: 'Türchen 1, 1 von 5 Gewinner:innen' })).getByText('Di')).toBeInTheDocument();
        expect(screen.getByText(German.calendar.doors.legend.full)).toBeInTheDocument();
    });

    test('explains the door states in a legend', () => {
        renderGrid();

        for (const entry of Object.values(English.calendar.doors.legend)) {
            expect(screen.getByText(entry)).toBeInTheDocument();
        }
    });
});
