import { sortByPackage } from './sortByPackage';

describe('sortByPackage', () => {
    test('orders the entries by package and puts entries without a package last', () => {
        const entries = [
            { name: 'none', pkg: null },
            { name: 'c', pkg: 'C' },
            { name: 'a', pkg: 'A' },
            { name: 'missing', pkg: undefined },
            { name: 'b', pkg: 'B' },
        ];

        expect(sortByPackage(entries, (entry) => entry.pkg).map((entry) => entry.name)).toEqual(['a', 'b', 'c', 'none', 'missing']);
    });

    test('leaves the given list untouched', () => {
        const entries = [{ pkg: 'B' }, { pkg: 'A' }];

        sortByPackage(entries, (entry) => entry.pkg);

        expect(entries.map((entry) => entry.pkg)).toEqual(['B', 'A']);
    });
});
