use crate::schema::{participants, performed_actions};
use diesel::deserialize::{FromSql, FromSqlRow};
use diesel::expression::AsExpression;
use diesel::pg::{Pg, PgValue};
use diesel::serialize::{Output, ToSql};
use diesel::sql_types::Text;
use diesel::{AsChangeset, Insertable, Queryable};
use serde::{Deserialize, Serialize};
use time::{Date, PrimitiveDateTime};

/// The role of a user. Admins have all rights of drawers and additionally configure the raffle
/// and manage users.
#[derive(Clone, Copy, Debug, PartialEq, Eq, AsExpression, FromSqlRow, Serialize, Deserialize)]
#[diesel(sql_type = Text)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    Admin,
    Drawer,
}

impl Role {
    pub fn as_str(&self) -> &'static str {
        match self {
            Role::Admin => "admin",
            Role::Drawer => "drawer",
        }
    }
}

impl FromSql<Text, Pg> for Role {
    fn from_sql(bytes: PgValue<'_>) -> diesel::deserialize::Result<Self> {
        match <String as FromSql<Text, Pg>>::from_sql(bytes)?.as_str() {
            "admin" => Ok(Role::Admin),
            "drawer" => Ok(Role::Drawer),
            unknown => Err(format!("Unknown role '{unknown}'").into()),
        }
    }
}

impl ToSql<Text, Pg> for Role {
    fn to_sql<'b>(&'b self, out: &mut Output<'b, '_, Pg>) -> diesel::serialize::Result {
        <str as ToSql<Text, Pg>>::to_sql(self.as_str(), &mut out.reborrow())
    }
}

#[derive(Queryable, Clone)]
pub struct Participant {
    pub id: i32,
    pub first_name: String,
    pub last_name: String,
    pub won_on: Option<Date>,
    pub picked_by: Option<i32>,
    pub picking_time: Option<PrimitiveDateTime>,
    pub present_identifier: Option<String>,
}

#[derive(AsChangeset)]
#[diesel(table_name = participants, treat_none_as_null = true)]
pub struct ParticipantPicking {
    pub won_on: Option<Date>,
    pub picked_by: Option<i32>,
    pub picking_time: Option<PrimitiveDateTime>,
    pub present_identifier: Option<String>,
}

#[derive(Queryable, Clone)]
pub struct User {
    pub id: i32,
    pub username: String,
    pub password_hash: String,
    pub session_epoch: i32,
    pub role: Role,
    pub active: bool,
}

#[derive(Insertable)]
#[diesel(table_name = performed_actions)]
pub struct NewPerformedAction {
    pub time_of_action: PrimitiveDateTime,
    pub user_id: Option<i32>,
    pub action: String,
    pub description: Option<String>,
}
