import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { ParticipantsCard } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';

const renderCard = (total: number, won: number, eligible: number) =>
    render(
        <LocalizationProvider resources={{ english: English, german: German }}>
            <ParticipantsCard total={total} won={won} eligible={eligible} />
        </LocalizationProvider>
    );

describe('ParticipantsCard', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('shows how many people take part, have won and can still win', () => {
        renderCard(148, 30, 118);

        expect(screen.getByRole('heading', { name: English.calendar.participants.title })).toBeInTheDocument();
        expect(screen.getByText(`148 ${English.calendar.cards.total.description}`)).toBeInTheDocument();
        expect(screen.getByText('30')).toBeInTheDocument();
        expect(screen.getByText(English.calendar.cards.won.description)).toBeInTheDocument();
        expect(screen.getByText('118')).toBeInTheDocument();
        expect(screen.getByText(English.calendar.cards.eligible.description)).toBeInTheDocument();
    });

    test('describes the share of winners for screen readers', () => {
        renderCard(148, 30, 118);

        expect(screen.getByRole('img', { name: '30 of 148 participants have won' })).toBeInTheDocument();
    });

    test('shows an empty progress bar without participants', () => {
        renderCard(0, 0, 0);

        const bar = screen.getByRole('img', { name: '0 of 0 participants have won' });
        expect(bar.firstElementChild).toHaveStyle({ width: '0%' });
    });

    test('describes the share of winners in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderCard(148, 30, 118);

        expect(screen.getByRole('img', { name: '30 von 148 Teilnehmer:innen haben gewonnen' })).toBeInTheDocument();
    });
});
