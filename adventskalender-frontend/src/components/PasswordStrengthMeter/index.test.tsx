import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { PasswordStrengthMeter } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';

const renderMeter = (score: number | null) =>
    render(
        <LocalizationProvider resources={{ english: English, german: German }}>
            <PasswordStrengthMeter score={score} />
        </LocalizationProvider>
    );

describe('PasswordStrengthMeter', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test.each([
        { score: 0, label: 'Very Weak' },
        { score: 1, label: 'Weak' },
        { score: 2, label: 'Fair' },
        { score: 3, label: 'Good' },
        { score: 4, label: 'Strong' },
    ])('rates score $score as $label', ({ score, label }) => {
        renderMeter(score);

        expect(screen.getByText('Strength:').parentElement).toHaveTextContent(`Strength: ${label}`);
        expect(screen.getByRole('img', { name: `Password strength: ${label}, ${score} of 4` })).toBeInTheDocument();
    });

    test('shows nothing before a password was rated', () => {
        renderMeter(null);

        expect(screen.queryByText(/Strength:/)).not.toBeInTheDocument();
        expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });

    test('rates the password in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderMeter(3);

        expect(screen.getByRole('img', { name: 'Passwortstärke: Gut, 3 von 4' })).toBeInTheDocument();
    });
});
