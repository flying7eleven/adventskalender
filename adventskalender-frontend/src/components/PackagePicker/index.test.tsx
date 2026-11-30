import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { PackagePicker } from './index';
import { LocalizationProvider } from '../../provider/LocalizationProvider';
import English from '../../languages/en.json';
import German from '../../languages/de.json';

const renderPicker = ({ selectedPackage = null as string | null, takenPackages = [] as string[] } = {}) => {
    const onSelect = vi.fn();
    render(
        <LocalizationProvider resources={{ english: English, german: German }}>
            <PackagePicker winnerName="Ben Hartmann" packageCount={5} selectedPackage={selectedPackage} takenPackages={takenPackages} onSelect={onSelect} />
        </LocalizationProvider>
    );
    return { onSelect };
};

describe('PackagePicker', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('offers one button per package for the winner', () => {
        renderPicker();

        const group = screen.getByRole('group', { name: 'Package for Ben Hartmann' });
        expect(
            within(group)
                .getAllByRole('button')
                .map((button) => button.textContent)
        ).toEqual(['A', 'B', 'C', 'D', 'E']);
        expect(within(group).getByRole('button', { name: 'Package A' })).toHaveAttribute('aria-pressed', 'false');
    });

    test('marks the selected package as pressed', () => {
        renderPicker({ selectedPackage: 'B' });

        expect(screen.getByRole('button', { name: 'Package B' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
    });

    test('disables the packages other winners already have', async () => {
        const { onSelect } = renderPicker({ takenPackages: ['C'] });

        const taken = screen.getByRole('button', { name: 'Package C, already taken' });
        expect(taken).toBeDisabled();
        await userEvent.setup().click(taken);
        expect(onSelect).not.toHaveBeenCalled();
    });

    test('selects a free package', async () => {
        const { onSelect } = renderPicker({ selectedPackage: 'A' });

        await userEvent.setup().click(screen.getByRole('button', { name: 'Package D' }));

        expect(onSelect).toHaveBeenCalledWith('D');
    });

    test('clears the selection when the selected package is clicked again', async () => {
        const { onSelect } = renderPicker({ selectedPackage: 'A' });

        await userEvent.setup().click(screen.getByRole('button', { name: 'Package A' }));

        expect(onSelect).toHaveBeenCalledWith(null);
    });

    test('names the packages in German for German browsers', () => {
        vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('de-DE');
        renderPicker({ takenPackages: ['C'] });

        expect(screen.getByRole('group', { name: 'Paket für Ben Hartmann' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Paket C, bereits vergeben' })).toBeDisabled();
    });
});
