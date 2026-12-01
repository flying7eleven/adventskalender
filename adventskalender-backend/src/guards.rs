use crate::models::Role;
use rocket::Request;
use rocket::request::{FromRequest, Outcome};

/// The client IP of the request, honouring the reverse proxy's `X-Real-IP` header via Rocket's
/// `client_ip()`.
pub struct ClientIp(pub Option<std::net::IpAddr>);

#[rocket::async_trait]
impl<'r> FromRequest<'r> for ClientIp {
    type Error = std::convert::Infallible;

    async fn from_request(request: &'r Request<'_>) -> Outcome<Self, Self::Error> {
        Outcome::Success(ClientIp(request.client_ip()))
    }
}

/// The representation of an authenticated user. As soon as this is included in the parameters
/// of a route, the call can only be made with a valid, unrevoked token in the `auth_token`
/// cookie.
pub struct AuthenticatedUser {
    pub user_id: i32,
    pub username: String,
    /// The role of the user, read from the database on every request, so that a role change
    /// applies to existing sessions immediately.
    pub role: Role,
    /// The session epoch the token was issued for, which equals the user's current epoch.
    pub session_epoch: i32,
    /// The UNIX timestamp (in seconds) at which the validated token expires.
    pub expires_at: u64,
    /// The UNIX timestamp (in seconds) of the original login of the session, preserved across
    /// refreshs so that the absolute session lifetime can be enforced.
    pub auth_time: u64,
}

#[derive(Debug)]
pub enum AuthorizationError {
    /// The request carries no `auth_token` cookie.
    MissingToken,
    /// The supplied token is not valid (e.g. the signature validation failed or it expired).
    InvalidToken,
    /// The token was revoked by a logout or a password change, or its user was deactivated or
    /// does not exist anymore.
    RevokedToken,
    /// We failed to validate the token (e.g. we do not know if the token is valid or not).
    CannotValidateToken,
    /// The user is authenticated but lacks the admin role the route requires.
    NotAnAdmin,
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for AuthenticatedUser {
    type Error = AuthorizationError;

    async fn from_request(
        request: &'r Request<'_>,
    ) -> Outcome<AuthenticatedUser, AuthorizationError> {
        use crate::Claims;
        use crate::fairings::{AdventskalenderDatabaseConnection, BackendConfiguration};
        use crate::schema::users::dsl::{active, id, role, session_epoch, username, users};
        use diesel::{ExpressionMethods, OptionalExtension, QueryDsl, RunQueryDsl};
        use jsonwebtoken::decode;
        use jsonwebtoken::errors::ErrorKind;
        use log::{debug, error, warn};
        use rocket::http::Status;

        let Some(token_cookie) = request.cookies().get("auth_token") else {
            debug!("The request carries no auth_token cookie");
            return Outcome::Error((Status::Forbidden, AuthorizationError::MissingToken));
        };

        let rocket = request.rocket();
        let (Some(backend_config), Some(database)) = (
            rocket.state::<BackendConfiguration>(),
            rocket.state::<AdventskalenderDatabaseConnection>(),
        ) else {
            error!("The backend configuration or the database is missing from the managed state");
            return Outcome::Error((
                Status::InternalServerError,
                AuthorizationError::CannotValidateToken,
            ));
        };

        let claims = match decode::<Claims>(
            token_cookie.value(),
            &backend_config.decoding_key,
            &backend_config.token_validation,
        ) {
            Ok(token) => token.claims,
            Err(error) => {
                if matches!(error.kind(), ErrorKind::ExpiredSignature) {
                    debug!("The supplied token has expired");
                } else {
                    warn!("The supplied token is invalid. The error was: {error}");
                }
                return Outcome::Error((Status::Forbidden, AuthorizationError::InvalidToken));
            }
        };

        let token_user_id = claims.uid;
        let token_username = claims.sub.clone();
        let current_user_state = database
            .run_blocking(move |db_connection| {
                users
                    .filter(id.eq(token_user_id))
                    .filter(username.eq(&token_username))
                    .select((session_epoch, role, active))
                    .first::<(i32, Role, bool)>(db_connection)
                    .optional()
            })
            .await;
        let current_role = match current_user_state {
            Ok(Ok(Some((current_epoch, current_role, true))))
                if current_epoch == claims.session_epoch =>
            {
                current_role
            }
            Ok(Ok(Some((_, _, false)))) => {
                debug!("The supplied token belongs to a deactivated user");
                return Outcome::Error((Status::Forbidden, AuthorizationError::RevokedToken));
            }
            Ok(Ok(Some(_))) => {
                debug!("The supplied token was revoked by a logout or a password change");
                return Outcome::Error((Status::Forbidden, AuthorizationError::RevokedToken));
            }
            Ok(Ok(None)) => {
                warn!(
                    "The supplied token belongs to the user '{}' who does not exist anymore",
                    claims.sub
                );
                return Outcome::Error((Status::Forbidden, AuthorizationError::RevokedToken));
            }
            Ok(Err(error)) => {
                error!("Could not look up the session epoch of a user. The error was: {error}");
                return Outcome::Error((
                    Status::InternalServerError,
                    AuthorizationError::CannotValidateToken,
                ));
            }
            Err(error) => {
                error!("Could not look up the session epoch of a user. The error was: {error}");
                return Outcome::Error((
                    Status::InternalServerError,
                    AuthorizationError::CannotValidateToken,
                ));
            }
        };

        Outcome::Success(AuthenticatedUser {
            user_id: claims.uid,
            username: claims.sub,
            role: current_role,
            session_epoch: claims.session_epoch,
            expires_at: claims.exp as u64,
            auth_time: claims.auth_time as u64,
        })
    }
}

/// An authenticated user with the admin role. Routes which take this guard answer 403 for
/// drawers and unauthenticated requests.
pub struct AdminUser {
    pub user: AuthenticatedUser,
}

#[rocket::async_trait]
impl<'r> FromRequest<'r> for AdminUser {
    type Error = AuthorizationError;

    async fn from_request(request: &'r Request<'_>) -> Outcome<AdminUser, AuthorizationError> {
        use rocket::http::Status;

        let user = rocket::outcome::try_outcome!(request.guard::<AuthenticatedUser>().await);
        if user.role == Role::Admin {
            Outcome::Success(AdminUser { user })
        } else {
            Outcome::Error((Status::Forbidden, AuthorizationError::NotAnAdmin))
        }
    }
}
