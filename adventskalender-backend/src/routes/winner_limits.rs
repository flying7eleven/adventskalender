use super::{advent_days, parse_advent_day};
use crate::fairings::{AdventskalenderDatabaseConnection, BlockingDatabaseError};
use crate::guards::{AdminUser, AuthenticatedUser};
use crate::{Action, record_action};
use diesel::result::Error as DieselError;
use diesel::{PgConnection, QueryResult};
use rocket::http::Status;
use rocket::serde::json::Json;
use rocket::{State, delete, get, put};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use time::Date;

/// The highest number of winners a day can allow, since the packages of a day are the letters A
/// up to Z.
pub const HIGHEST_WINNER_LIMIT: i16 = 26;

#[derive(Serialize)]
pub struct DayWinnerLimit {
    /// The day as `YYYY-MM-DD`.
    pub day: String,
    /// The number of winners which can be drawn on the day.
    pub max_winners: i16,
    /// Whether the day has an own number instead of the default.
    pub is_override: bool,
}

#[derive(Serialize)]
pub struct WinnerLimits {
    /// The number of winners of every day without an own number.
    pub default_max_winners: i16,
    /// The effective number of winners of each advent day of the current year, in order.
    pub days: Vec<DayWinnerLimit>,
}

#[derive(Deserialize)]
pub struct NewWinnerLimit {
    max_winners: i16,
}

/// Locks the default limit row and returns the default. Picks lock it shared and limit changes
/// exclusively, so that a pick always checks against the limits a concurrent change committed and
/// a change always counts the winners of a concurrent pick. The caller must run in READ COMMITTED,
/// so that the statements after the lock see what the other transaction committed meanwhile.
pub fn lock_default_winner_limit(
    connection: &mut PgConnection,
    exclusive: bool,
) -> QueryResult<i16> {
    use crate::schema::default_winner_limit::dsl::{default_winner_limit, max_winners};
    use diesel::{QueryDsl, RunQueryDsl};

    let query = default_winner_limit.select(max_winners);
    if exclusive {
        query.for_update().first(connection)
    } else {
        query.for_share().first(connection)
    }
}

/// The number of winners the given day allows, falling back to the given default.
pub fn winner_limit_of_day(
    connection: &mut PgConnection,
    day: Date,
    default_limit: i16,
) -> QueryResult<i16> {
    use crate::schema::winner_limits::dsl::{max_winners, winner_limits};
    use diesel::{OptionalExtension, QueryDsl, RunQueryDsl};

    Ok(winner_limits
        .find(day)
        .select(max_winners)
        .first::<i16>(connection)
        .optional()?
        .unwrap_or(default_limit))
}

fn load_winner_limits(connection: &mut PgConnection) -> QueryResult<WinnerLimits> {
    use crate::schema::default_winner_limit::dsl::{
        default_winner_limit, max_winners as default_max_winners,
    };
    use crate::schema::winner_limits::dsl::{day, max_winners, winner_limits};
    use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl};

    let default_limit = default_winner_limit
        .select(default_max_winners)
        .first::<i16>(connection)?;
    let overrides: HashMap<Date, i16> = winner_limits
        .filter(day.eq_any(advent_days()))
        .select((day, max_winners))
        .load::<(Date, i16)>(connection)?
        .into_iter()
        .collect();
    Ok(WinnerLimits {
        default_max_winners: default_limit,
        days: advent_days()
            .map(|advent_day| {
                let own_limit = overrides.get(&advent_day).copied();
                DayWinnerLimit {
                    day: advent_day.to_string(),
                    max_winners: own_limit.unwrap_or(default_limit),
                    is_override: own_limit.is_some(),
                }
            })
            .collect(),
    })
}

/// The package letters a day with the given number of winners does not offer, since the packages
/// of a day run from A up to the letter matching its number of winners. They are a set instead of
/// a lower bound, since the `en_US` collation of the database sorts punctuation before letters.
pub fn package_letters_beyond(limit: i16) -> Vec<String> {
    (limit..HIGHEST_WINNER_LIMIT)
        .map(|index| char::from(b'A' + index as u8).to_string())
        .collect()
}

/// Whether the winners already drawn on the day and their packages fit into the given limit.
fn day_fits_limit(connection: &mut PgConnection, day: Date, limit: i16) -> QueryResult<bool> {
    use crate::schema::participants::dsl::{participants, present_identifier, won_on};
    use diesel::dsl::{exists, select};
    use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl};

    let winners = participants
        .filter(won_on.eq(day))
        .count()
        .get_result::<i64>(connection)?;
    let has_package_beyond_limit =
        select(exists(participants.filter(won_on.eq(day)).filter(
            present_identifier.eq_any(package_letters_beyond(limit)),
        )))
        .get_result::<bool>(connection)?;
    Ok(winners <= i64::from(limit) && !has_package_beyond_limit)
}

enum LimitChangeError {
    Conflict,
    Database(DieselError),
}

impl From<DieselError> for LimitChangeError {
    fn from(error: DieselError) -> Self {
        LimitChangeError::Database(error)
    }
}

/// Runs a limit change under the exclusive limit lock, together with its audit entry, and answers
/// with the limits after the change.
async fn change_winner_limits<F>(
    db_connection_pool: &AdventskalenderDatabaseConnection,
    change: F,
) -> Result<Json<WinnerLimits>, Status>
where
    F: FnOnce(&mut PgConnection, i16) -> Result<(), LimitChangeError> + Send + 'static,
{
    use log::error;

    let outcome = db_connection_pool
        .run_blocking(move |db_connection| {
            db_connection
                .build_transaction()
                .read_committed()
                .read_write()
                .run(|connection| {
                    let default_limit = lock_default_winner_limit(connection, true)?;
                    change(connection, default_limit)?;
                    Ok(load_winner_limits(connection)?)
                })
        })
        .await;
    match outcome {
        Ok(Ok(limits)) => Ok(Json(limits)),
        Ok(Err(LimitChangeError::Conflict)) => Err(Status::Conflict),
        Ok(Err(LimitChangeError::Database(error))) => {
            error!("Could not change the winner limits. The error was: {error}");
            Err(Status::InternalServerError)
        }
        Err(error) => {
            error!("Could not change the winner limits. The error was: {error}");
            Err(Status::InternalServerError)
        }
    }
}

fn validated_limit(new_limit: &NewWinnerLimit) -> Result<i16, Status> {
    if (0..=HIGHEST_WINNER_LIMIT).contains(&new_limit.max_winners) {
        Ok(new_limit.max_winners)
    } else {
        Err(Status::UnprocessableEntity)
    }
}

#[get("/winner-limits")]
pub async fn get_winner_limits(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    _authenticated_user: AuthenticatedUser,
) -> Result<Json<WinnerLimits>, Status> {
    use log::error;

    match db_connection_pool
        .run_blocking(|db_connection| {
            db_connection
                .build_transaction()
                .read_only()
                .run(load_winner_limits)
        })
        .await
    {
        Ok(Ok(limits)) => Ok(Json(limits)),
        Ok(Err(error)) => {
            error!("Could not load the winner limits. The error was: {error}");
            Err(Status::InternalServerError)
        }
        Err(BlockingDatabaseError::NoConnection(error)) => {
            error!("Could not load the winner limits. The error was: {error}");
            Err(Status::InternalServerError)
        }
        Err(BlockingDatabaseError::Join(error)) => {
            error!("Could not load the winner limits. The error was: {error}");
            Err(Status::InternalServerError)
        }
    }
}

/// Sets the default number of winners. It is rejected with 409 if the winners of a day without
/// an own number or their packages do not fit into the new default.
#[put("/winner-limits/default", data = "<new_limit>")]
pub async fn set_default_winner_limit(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    admin: AdminUser,
    new_limit: Json<NewWinnerLimit>,
) -> Result<Json<WinnerLimits>, Status> {
    use crate::schema::default_winner_limit::dsl::{default_winner_limit, max_winners};
    use crate::schema::winner_limits::dsl::{day, winner_limits};
    use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl, update};

    let limit = validated_limit(&new_limit)?;
    let user_id = admin.user.user_id;
    change_winner_limits(db_connection_pool, move |connection, _| {
        let days_with_own_limit: Vec<Date> = winner_limits.select(day).load(connection)?;
        for default_day in
            advent_days().filter(|advent_day| !days_with_own_limit.contains(advent_day))
        {
            if !day_fits_limit(connection, default_day, limit)? {
                return Err(LimitChangeError::Conflict);
            }
        }

        update(default_winner_limit)
            .set(max_winners.eq(limit))
            .execute(connection)?;
        record_action(
            connection,
            Some(user_id),
            Action::DefaultWinnerLimitChanged,
            Some(format!(
                "The number of winners of the days without an own number was set to {limit}"
            )),
        )?;
        Ok(())
    })
    .await
}

/// Sets the number of winners of an advent day. It is rejected with 409 if the day already has
/// more winners or a package beyond the new number.
#[put("/winner-limits/days/<day_as_str>", data = "<new_limit>")]
pub async fn set_winner_limit_of_day(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    admin: AdminUser,
    day_as_str: &str,
    new_limit: Json<NewWinnerLimit>,
) -> Result<Json<WinnerLimits>, Status> {
    use crate::schema::winner_limits::dsl::{day, max_winners, winner_limits};
    use diesel::{ExpressionMethods, RunQueryDsl, insert_into};

    let advent_day = parse_advent_day(day_as_str).ok_or(Status::BadRequest)?;
    let limit = validated_limit(&new_limit)?;
    let user_id = admin.user.user_id;
    change_winner_limits(db_connection_pool, move |connection, _| {
        if !day_fits_limit(connection, advent_day, limit)? {
            return Err(LimitChangeError::Conflict);
        }

        insert_into(winner_limits)
            .values((day.eq(advent_day), max_winners.eq(limit)))
            .on_conflict(day)
            .do_update()
            .set(max_winners.eq(limit))
            .execute(connection)?;
        record_action(
            connection,
            Some(user_id),
            Action::WinnerLimitChanged,
            Some(format!(
                "The number of winners on {advent_day} was set to {limit}"
            )),
        )?;
        Ok(())
    })
    .await
}

/// Removes the own number of winners of an advent day, so the default applies again. It is
/// rejected with 409 if the winners of the day or their packages do not fit into the default.
#[delete("/winner-limits/days/<day_as_str>")]
pub async fn reset_winner_limit_of_day(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    admin: AdminUser,
    day_as_str: &str,
) -> Result<Json<WinnerLimits>, Status> {
    use crate::schema::winner_limits::dsl::winner_limits;
    use diesel::{QueryDsl, RunQueryDsl, delete};

    let advent_day = parse_advent_day(day_as_str).ok_or(Status::BadRequest)?;
    let user_id = admin.user.user_id;
    change_winner_limits(db_connection_pool, move |connection, default_limit| {
        if !day_fits_limit(connection, advent_day, default_limit)? {
            return Err(LimitChangeError::Conflict);
        }

        delete(winner_limits.find(advent_day)).execute(connection)?;
        record_action(
            connection,
            Some(user_id),
            Action::WinnerLimitReset,
            Some(format!(
                "The number of winners on {advent_day} was reset to the default"
            )),
        )?;
        Ok(())
    })
    .await
}
