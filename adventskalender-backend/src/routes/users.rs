use super::{PasswordRuleViolation, check_password_rules, is_valid_new_username};
use crate::fairings::AdventskalenderDatabaseConnection;
use crate::guards::AdminUser;
use crate::models::Role;
use crate::{Action, record_action};
use diesel::result::{DatabaseErrorKind, Error as DieselError};
use diesel::{PgConnection, QueryResult, Queryable};
use rocket::http::{ContentType, Status};
use rocket::response::Responder;
use rocket::response::status::{Custom, NoContent};
use rocket::serde::json::{Json, json};
use rocket::{State, get, post, put};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Queryable)]
pub struct UserSummary {
    pub id: i32,
    pub username: String,
    pub role: Role,
    pub active: bool,
}

#[derive(Deserialize)]
pub struct NewUser {
    username: String,
    password: String,
    role: Role,
}

#[derive(Deserialize)]
pub struct NewRole {
    role: Role,
}

#[derive(Deserialize)]
pub struct NewActiveState {
    active: bool,
}

#[derive(Deserialize)]
pub struct NewUserPassword {
    password: String,
}

/// A rejected user management request, answered with its status and a JSON body of the shape
/// `{"reason": "..."}`.
#[derive(Debug)]
pub struct UserManagementError {
    status: Status,
    reason: &'static str,
}

impl UserManagementError {
    const UNKNOWN_USER: UserManagementError = UserManagementError {
        status: Status::NotFound,
        reason: "unknown_user",
    };
    const USERNAME_TAKEN: UserManagementError = UserManagementError {
        status: Status::Conflict,
        reason: "username_taken",
    };
    const LAST_ADMIN: UserManagementError = UserManagementError {
        status: Status::Conflict,
        reason: "last_admin",
    };
    const OWN_ACCOUNT: UserManagementError = UserManagementError {
        status: Status::Conflict,
        reason: "own_account",
    };
    const INVALID_USERNAME: UserManagementError = UserManagementError {
        status: Status::UnprocessableEntity,
        reason: "invalid_username",
    };
    const INTERNAL_SERVER_ERROR: UserManagementError = UserManagementError {
        status: Status::InternalServerError,
        reason: "internal_server_error",
    };
}

impl From<PasswordRuleViolation> for UserManagementError {
    fn from(violation: PasswordRuleViolation) -> Self {
        UserManagementError {
            status: Status::UnprocessableEntity,
            reason: violation.reason(),
        }
    }
}

impl From<DieselError> for UserManagementError {
    fn from(error: DieselError) -> Self {
        log::error!("A user management request failed. The error was: {error}");
        UserManagementError::INTERNAL_SERVER_ERROR
    }
}

impl<'r> Responder<'r, 'static> for UserManagementError {
    fn respond_to(
        self,
        _request: &'r rocket::Request<'_>,
    ) -> Result<rocket::response::Response<'static>, Status> {
        let body = json!({ "reason": self.reason }).to_string();
        rocket::response::Response::build()
            .status(self.status)
            .header(ContentType::JSON)
            .sized_body(body.len(), std::io::Cursor::new(body))
            .ok()
    }
}

/// Runs user management work in a READ COMMITTED transaction on a blocking thread.
async fn in_transaction<T, F>(
    db_connection_pool: &AdventskalenderDatabaseConnection,
    work: F,
) -> Result<T, UserManagementError>
where
    T: Send + 'static,
    F: FnOnce(&mut PgConnection) -> Result<T, UserManagementError> + Send + 'static,
{
    db_connection_pool
        .run_blocking(move |db_connection| {
            db_connection
                .build_transaction()
                .read_committed()
                .read_write()
                .run(work)
        })
        .await
        .map_err(|error| {
            log::error!("A user management request failed. The error was: {error}");
            UserManagementError::INTERNAL_SERVER_ERROR
        })?
}

fn hash_password(password: &str) -> Result<String, UserManagementError> {
    bcrypt::hash(password, crate::PASSWORD_HASH_COST).map_err(|error| {
        log::error!("Could not hash a new password. The error was: {error}");
        UserManagementError::INTERNAL_SERVER_ERROR
    })
}

/// Locks the active admins and returns their ids, so that concurrent role and state changes
/// serialize. After waiting for a concurrent change, READ COMMITTED re-checks the filter, so an
/// admin who was demoted or deactivated meanwhile is not counted.
fn lock_active_admins(connection: &mut PgConnection) -> QueryResult<Vec<i32>> {
    use crate::schema::users::dsl::{active, id, role, users};
    use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl};

    users
        .filter(role.eq(Role::Admin))
        .filter(active.eq(true))
        .select(id)
        .for_update()
        .load(connection)
}

fn lock_user(
    connection: &mut PgConnection,
    user_id: i32,
) -> Result<UserSummary, UserManagementError> {
    use crate::schema::users::dsl::{active, id, role, username, users};
    use diesel::{OptionalExtension, QueryDsl, RunQueryDsl};

    users
        .find(user_id)
        .select((id, username, role, active))
        .for_update()
        .first::<UserSummary>(connection)
        .optional()?
        .ok_or(UserManagementError::UNKNOWN_USER)
}

/// Whether taking the admin rights from the user would leave no active admin.
fn is_last_active_admin(active_admins: &[i32], user: &UserSummary) -> bool {
    active_admins.contains(&user.id) && active_admins.len() <= 1
}

#[get("/users")]
pub async fn get_users(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    _admin: AdminUser,
) -> Result<Json<Vec<UserSummary>>, UserManagementError> {
    use crate::schema::users::dsl::{active, id, role, username, users};
    use diesel::{QueryDsl, RunQueryDsl};

    in_transaction(db_connection_pool, |connection| {
        Ok(users
            .select((id, username, role, active))
            .order_by(username)
            .load::<UserSummary>(connection)?)
    })
    .await
    .map(Json)
}

#[post("/users", data = "<new_user>")]
pub async fn create_user(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    admin: AdminUser,
    new_user: Json<NewUser>,
) -> Result<Custom<Json<UserSummary>>, UserManagementError> {
    use crate::schema::users::dsl::{
        active, id, password_hash, role, session_epoch, username, users,
    };
    use diesel::{ExpressionMethods, RunQueryDsl, insert_into};

    let NewUser {
        username: new_username,
        password,
        role: new_role,
    } = new_user.into_inner();
    if !is_valid_new_username(&new_username) {
        return Err(UserManagementError::INVALID_USERNAME);
    }
    check_password_rules(&password)?;

    let admin_id = admin.user.user_id;
    in_transaction(db_connection_pool, move |connection| {
        let hashed_password = hash_password(&password)?;
        let created = insert_into(users)
            .values((
                username.eq(&new_username),
                password_hash.eq(hashed_password),
                role.eq(new_role),
                session_epoch.eq(0),
            ))
            .returning((id, username, role, active))
            .get_result::<UserSummary>(connection)
            .map_err(|error| match error {
                DieselError::DatabaseError(DatabaseErrorKind::UniqueViolation, _) => {
                    UserManagementError::USERNAME_TAKEN
                }
                error => error.into(),
            })?;
        record_action(
            connection,
            Some(admin_id),
            Action::UserCreated,
            Some(format!(
                "The user '{new_username}' was created with the role {}",
                new_role.as_str()
            )),
        )?;
        Ok(created)
    })
    .await
    .map(|created| Custom(Status::Created, Json(created)))
}

#[put("/users/<user_id>/role", data = "<new_role>")]
pub async fn set_user_role(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    admin: AdminUser,
    user_id: i32,
    new_role: Json<NewRole>,
) -> Result<Json<UserSummary>, UserManagementError> {
    use crate::schema::users::dsl::{role, users};
    use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl, update};

    let new_role = new_role.role;
    let admin_id = admin.user.user_id;
    in_transaction(db_connection_pool, move |connection| {
        let active_admins = lock_active_admins(connection)?;
        let mut user = lock_user(connection, user_id)?;
        if user.role == new_role {
            return Ok(user);
        }
        if new_role == Role::Drawer && is_last_active_admin(&active_admins, &user) {
            return Err(UserManagementError::LAST_ADMIN);
        }

        update(users.find(user_id))
            .set(role.eq(new_role))
            .execute(connection)?;
        record_action(
            connection,
            Some(admin_id),
            Action::UserRoleChanged,
            Some(format!(
                "The role of the user '{}' was changed to {}",
                user.username,
                new_role.as_str()
            )),
        )?;
        user.role = new_role;
        Ok(user)
    })
    .await
    .map(Json)
}

/// Deactivates or reactivates a user. Deactivating ends all sessions of the user.
#[put("/users/<user_id>/active", data = "<new_state>")]
pub async fn set_user_active(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    admin: AdminUser,
    user_id: i32,
    new_state: Json<NewActiveState>,
) -> Result<Json<UserSummary>, UserManagementError> {
    use crate::schema::users::dsl::{active, session_epoch, users};
    use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl, update};

    let new_active = new_state.active;
    let admin_id = admin.user.user_id;
    if !new_active && user_id == admin_id {
        return Err(UserManagementError::OWN_ACCOUNT);
    }
    in_transaction(db_connection_pool, move |connection| {
        let active_admins = lock_active_admins(connection)?;
        let mut user = lock_user(connection, user_id)?;
        if user.active == new_active {
            return Ok(user);
        }
        if !new_active && is_last_active_admin(&active_admins, &user) {
            return Err(UserManagementError::LAST_ADMIN);
        }

        let (action, verb) = if new_active {
            update(users.find(user_id))
                .set(active.eq(true))
                .execute(connection)?;
            (Action::UserActivated, "reactivated")
        } else {
            update(users.find(user_id))
                .set((active.eq(false), session_epoch.eq(session_epoch + 1)))
                .execute(connection)?;
            (Action::UserDeactivated, "deactivated")
        };
        record_action(
            connection,
            Some(admin_id),
            action,
            Some(format!("The user '{}' was {verb}", user.username)),
        )?;
        user.active = new_active;
        Ok(user)
    })
    .await
    .map(Json)
}

/// Sets a new password for a user and ends all its sessions. Admins change their own password in
/// the settings instead, which keeps their current session.
#[put("/users/<user_id>/password", data = "<new_password>")]
pub async fn reset_user_password(
    db_connection_pool: &State<AdventskalenderDatabaseConnection>,
    admin: AdminUser,
    user_id: i32,
    new_password: Json<NewUserPassword>,
) -> Result<NoContent, UserManagementError> {
    use crate::schema::users::dsl::{password_hash, session_epoch, users};
    use diesel::{ExpressionMethods, QueryDsl, RunQueryDsl, update};

    let password = new_password.into_inner().password;
    if user_id == admin.user.user_id {
        return Err(UserManagementError::OWN_ACCOUNT);
    }
    check_password_rules(&password)?;

    let admin_id = admin.user.user_id;
    in_transaction(db_connection_pool, move |connection| {
        let user = lock_user(connection, user_id)?;
        let hashed_password = hash_password(&password)?;
        update(users.find(user_id))
            .set((
                password_hash.eq(hashed_password),
                session_epoch.eq(session_epoch + 1),
            ))
            .execute(connection)?;
        record_action(
            connection,
            Some(admin_id),
            Action::UserPasswordReset,
            Some(format!(
                "The password of the user '{}' was reset",
                user.username
            )),
        )?;
        Ok(NoContent)
    })
    .await
}
