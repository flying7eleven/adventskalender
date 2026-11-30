export const getPackageLetters = (packageCount: number) => Array.from({ length: packageCount }, (_, index) => String.fromCharCode('A'.charCodeAt(0) + index));
