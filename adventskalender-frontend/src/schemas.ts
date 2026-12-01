import { z } from 'zod';
import { HIGHEST_WINNER_LIMIT } from './api';

// Schema for participant count response
export const ParticipantCountSchema = z.object({
    number_of_participants: z.number().int().nonnegative(),
    number_of_participants_won: z.number().int().nonnegative(),
    number_of_participants_still_in_raffle: z.number().int().nonnegative(),
});

// Schema for participant data
export const ParticipantSchema = z.object({
    id: z.number().int().positive(),
    first_name: z.string().min(1).max(100),
    last_name: z.string().min(1).max(100),
    present_identifier: z
        .string()
        .regex(/^[A-Z]$/)
        .nullable()
        .optional(),
});

// Schema for version information
export const VersionInformationSchema = z.object({
    backend_version: z.string().min(1),
    backend_arch: z.string().min(1),
    rustc_version: z.string().min(1),
    build_date: z.string().min(1),
    build_time: z.string().min(1),
});

// Schema for audit event count
export const AuditEventCountSchema = z.object({
    count: z.number().int().nonnegative(),
});

// Schema for arrays of participants
export const ParticipantArraySchema = z.array(ParticipantSchema);

// Schema for WinnersOnDateMap - a map of dates to arrays of winners
export const WinnersOnDateMapSchema = z.record(z.string(), z.array(ParticipantSchema));

export type Participant = z.infer<typeof ParticipantSchema>;
export type WinnersOnDateMap = z.infer<typeof WinnersOnDateMapSchema>;

export const RoleSchema = z.enum(['admin', 'drawer']);

export type Role = z.infer<typeof RoleSchema>;

// Schema for session information returned by /auth/token, /auth/me and /auth/refresh
export const SessionInformationSchema = z.object({
    username: z.string().min(1),
    role: RoleSchema,
    expires_in: z.number().int().nonnegative(),
});

const WinnerLimitSchema = z.number().int().min(0).max(HIGHEST_WINNER_LIMIT);

// Schema for the number of winners per day returned by /winner-limits and its write requests
export const WinnerLimitsSchema = z.object({
    default_max_winners: WinnerLimitSchema,
    days: z.array(
        z.object({
            day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            max_winners: WinnerLimitSchema,
            is_override: z.boolean(),
        })
    ),
});

export type WinnerLimits = z.infer<typeof WinnerLimitsSchema>;

// Schema for a user as the user management of /users returns it
export const UserSummarySchema = z.object({
    id: z.number().int().positive(),
    username: z.string().min(1),
    role: RoleSchema,
    active: z.boolean(),
});

export const UserSummaryArraySchema = z.array(UserSummarySchema);

export type UserSummary = z.infer<typeof UserSummarySchema>;

// Schema for the body of a rejected request which names its reason
export const RejectionSchema = z.object({ reason: z.string() });
