export const sortByPackage = <T>(entries: T[], packageOf: (entry: T) => string | null | undefined) =>
    [...entries].sort((entryA, entryB) => {
        const packageA = packageOf(entryA);
        const packageB = packageOf(entryB);
        if (!packageA || !packageB) {
            return Number(!packageA) - Number(!packageB);
        }
        return packageA.localeCompare(packageB);
    });
