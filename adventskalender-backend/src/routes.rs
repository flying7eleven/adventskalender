mod audit;
mod auth;
mod meta;
mod participants;
mod users;
mod winner_limits;

pub use audit::*;
pub use auth::*;
pub use meta::*;
pub use participants::*;
pub use users::*;
pub use winner_limits::*;

use rocket::{Build, Rocket, routes};
use time::macros::format_description;
use time::{Date, Month, OffsetDateTime};

/// Parses a day given as `YYYY-MM-DD`; month and day may omit their leading zero.
fn parse_day(value: &str) -> Option<Date> {
    Date::parse(
        value,
        format_description!("[year]-[month padding:none]-[day padding:none]"),
    )
    .ok()
}

/// Parses a day like [`parse_day`] and accepts only the advent days December 1–24 of the current
/// year, the only days on which winners can be drawn.
fn parse_advent_day(value: &str) -> Option<Date> {
    parse_day(value).filter(|day| advent_days().any(|advent_day| advent_day == *day))
}

/// The advent days December 1–24 of the current year in UTC.
fn advent_days() -> impl Iterator<Item = Date> {
    let year = OffsetDateTime::now_utc().year();
    (1..=24).filter_map(move |day| Date::from_calendar_date(year, Month::December, day).ok())
}

/// Mounts all routes of the backend below their base paths.
pub fn mount_routes(rocket: Rocket<Build>) -> Rocket<Build> {
    rocket
        .mount("/.well-known", routes![get_openid_configuration, get_jwks])
        .mount(
            "/v1",
            routes![
                get_login_token,
                logout,
                refresh_session,
                get_current_user,
                get_number_of_participants_who_already_won,
                pick_multiple_random_participant_from_raffle_list,
                get_all_won_participants,
                count_won_participants_on_day,
                update_participant_values,
                remove_participant_from_winner_list,
                check_backend_health,
                get_backend_version,
                update_user_password,
                get_audit_event_count,
                get_won_participants_on_day_route,
                get_winner_limits,
                set_default_winner_limit,
                set_winner_limit_of_day,
                reset_winner_limit_of_day,
                get_users,
                create_user,
                set_user_role,
                set_user_active,
                reset_user_password,
            ],
        )
}
