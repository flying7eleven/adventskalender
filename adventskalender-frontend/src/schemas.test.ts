import { SessionInformationSchema } from './schemas';

describe('SessionInformationSchema', () => {
    test('accepts a session that is already in its last second', () => {
        expect(SessionInformationSchema.parse({ username: 'test', role: 'drawer', expires_in: 0 })).toEqual({ username: 'test', role: 'drawer', expires_in: 0 });
    });

    test('rejects a negative remaining lifetime', () => {
        expect(SessionInformationSchema.safeParse({ username: 'test', role: 'drawer', expires_in: -1 }).success).toBe(false);
    });

    test('rejects a non-integer remaining lifetime', () => {
        expect(SessionInformationSchema.safeParse({ username: 'test', role: 'drawer', expires_in: 1.5 }).success).toBe(false);
    });
});

describe('SessionInformationSchema role', () => {
    test('accepts the admin and drawer roles', () => {
        expect(SessionInformationSchema.parse({ username: 'test', role: 'admin', expires_in: 1 }).role).toBe('admin');
        expect(SessionInformationSchema.parse({ username: 'test', role: 'drawer', expires_in: 1 }).role).toBe('drawer');
    });

    test('rejects a missing or unknown role', () => {
        expect(SessionInformationSchema.safeParse({ username: 'test', expires_in: 1 }).success).toBe(false);
        expect(SessionInformationSchema.safeParse({ username: 'test', role: 'superuser', expires_in: 1 }).success).toBe(false);
    });
});
