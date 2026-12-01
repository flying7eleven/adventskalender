import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { SelectedDoorCard } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';
import type { Participant } from '../../schemas';

const winner = (id: number, firstName: string, lastName: string, presentIdentifier: string | null): Participant => ({
    id,
    first_name: firstName,
    last_name: lastName,
    present_identifier: presentIdentifier,
});

const renderCard = ({ winners = [] as Participant[], canPick = true, isPicking = false, maxWinners = 5 } = {}) => {
    const onPick = vi.fn();
    render(
        <LocalizationProvider resources={{ english: English, german: German }}>
            <SelectedDoorCard day={5} winners={winners} maxWinners={maxWinners} canPick={canPick} isPicking={isPicking} onPick={onPick} />
        </LocalizationProvider>
    );
    return { onPick };
};

describe('SelectedDoorCard', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 10, 30, 12, 0, 0));
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    test('names the door and its date', () => {
        renderCard();

        expect(screen.getByRole('heading', { name: 'Door No. 5' })).toBeInTheDocument();
        expect(screen.getByText('Saturday, December 5, 2026')).toBeInTheDocument();
    });

    test('lists the winners by package and fills the rest with open slots', () => {
        renderCard({ winners: [winner(1, 'Lena', 'Roth', 'B'), winner(2, 'Ben', 'Hartmann', 'A')] });

        const slots = within(screen.getByRole('list')).getAllByRole('listitem');
        expect(slots).toHaveLength(5);
        expect(slots[0]).toHaveTextContent('Ben Hartmann');
        expect(slots[0]).toHaveTextContent('Package A');
        expect(slots[1]).toHaveTextContent('Lena Roth');
        expect(slots[1]).toHaveTextContent('Package B');
        expect(slots.slice(2).every((slot) => slot.textContent?.includes(English.calendar.selected_door.open_slot))).toBe(true);
        expect(screen.getByText('The selected day has 2 winners so far')).toBeInTheDocument();
    });

    test('marks a winner who has no package yet', () => {
        renderCard({ winners: [winner(1, 'Lena', 'Roth', null)] });

        expect(screen.getAllByRole('listitem')[0]).toHaveTextContent(English.calendar.selected_door.no_package);
    });

    test('counts a single winner in the singular', () => {
        renderCard({ winners: [winner(1, 'Lena', 'Roth', 'A')] });

        expect(screen.getByText('The selected day has 1 winner so far')).toBeInTheDocument();
    });

    test('picks new winners with the pick button', async () => {
        const { onPick } = renderCard();

        await userEvent.setup().click(screen.getByRole('button', { name: English.calendar.pick_winner_button }));

        expect(onPick).toHaveBeenCalledTimes(1);
    });

    test('disables the pick button while picking', () => {
        renderCard({ isPicking: true });
        expect(screen.getByRole('button', { name: English.calendar.pick_winner_button })).toBeDisabled();
    });

    test('disables the pick button when picking is not possible', () => {
        renderCard({ canPick: false });
        expect(screen.getByRole('button', { name: English.calendar.pick_winner_button })).toBeDisabled();
    });

    test('replaces the pick button with a notice once all winners are drawn', () => {
        renderCard({ winners: ['A', 'B', 'C', 'D', 'E'].map((pkg, index) => winner(index + 1, 'First', `Last${index}`, pkg)) });

        expect(screen.queryByRole('button', { name: English.calendar.pick_winner_button })).not.toBeInTheDocument();
        expect(screen.getByText(English.calendar.dialogs.max_winners_per_day)).toBeInTheDocument();
    });

    test('shows the door in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderCard({ winners: [winner(1, 'Lena', 'Roth', 'A')] });

        expect(screen.getByRole('heading', { name: 'Türchen Nr. 5' })).toBeInTheDocument();
        expect(screen.getByText('Das ist die 1 Gewinner:in an diesem Tag')).toBeInTheDocument();
        expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Paket A');
        expect(screen.getAllByRole('listitem')[1]).toHaveTextContent(German.calendar.selected_door.open_slot);
    });

    test('counts several winners in the plural in German', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderCard({ winners: [winner(1, 'Lena', 'Roth', 'A'), winner(2, 'Ben', 'Hartmann', 'B')] });

        expect(screen.getByText('Das sind die 2 Gewinner:innen an diesem Tag')).toBeInTheDocument();
    });

    test('offers as many open slots as the day allows winners', () => {
        renderCard({ winners: [winner(1, 'Lena', 'Roth', 'A')], maxWinners: 12 });

        expect(screen.getAllByText(English.calendar.selected_door.open_slot)).toHaveLength(11);
        expect(screen.getByRole('button', { name: /Pick new winners/ })).toBeEnabled();
    });

    test('offers no picking on a day without a draw', () => {
        renderCard({ maxWinners: 0 });

        expect(screen.getByText(English.calendar.selected_door.no_draw)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Pick new winners/ })).not.toBeInTheDocument();
        expect(screen.queryByText(English.calendar.selected_door.open_slot)).not.toBeInTheDocument();
        expect(screen.queryByText(English.calendar.dialogs.max_winners_per_day)).not.toBeInTheDocument();
    });
});
