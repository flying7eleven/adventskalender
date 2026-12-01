// every integration test crate compiles this module, but not every crate uses all helpers
#![allow(dead_code)]

pub mod client;

use adventskalender_backend::fairings::AdventskalenderDatabaseConnection;
use diesel::r2d2::{ConnectionManager, CustomizeConnection, Pool};
use diesel::sql_types::{BigInt, Integer, Text};
use diesel::{PgConnection, QueryableByName, RunQueryDsl, sql_query};
use diesel_migrations::{EmbeddedMigrations, MigrationHarness, embed_migrations};
use std::sync::atomic::{AtomicUsize, Ordering};
use testcontainers_modules::postgres::Postgres;
use testcontainers_modules::testcontainers::Container;
use testcontainers_modules::testcontainers::runners::SyncRunner;
use time::{Date, Month, OffsetDateTime};

const MIGRATIONS: EmbeddedMigrations = embed_migrations!("migrations/");
pub const PICKING_USER_PASSWORD: &str = "picker-password";
static CREATED_DATABASES: AtomicUsize = AtomicUsize::new(0);

pub struct TestDatabase {
    pub pool: AdventskalenderDatabaseConnection,
    /// Unique per database, since the login rate limiter is process-wide and keyed by username.
    pub picking_user: String,
    pub picking_user_id: i32,
    raw_pool: Pool<ConnectionManager<PgConnection>>,
    container: Container<Postgres>,
}

#[derive(QueryableByName)]
struct Count {
    #[diesel(sql_type = BigInt)]
    count: i64,
}

#[derive(QueryableByName)]
struct UserId {
    #[diesel(sql_type = Integer)]
    id: i32,
}

/// Code that depends on an isolation level has to request it explicitly, so the tests run with a
/// stricter session default than the PostgreSQL default of READ COMMITTED.
#[derive(Debug)]
struct RepeatableReadByDefault;

impl CustomizeConnection<PgConnection, diesel::r2d2::Error> for RepeatableReadByDefault {
    fn on_acquire(&self, connection: &mut PgConnection) -> Result<(), diesel::r2d2::Error> {
        sql_query("SET SESSION CHARACTERISTICS AS TRANSACTION ISOLATION LEVEL REPEATABLE READ")
            .execute(connection)
            .map(|_| ())
            .map_err(diesel::r2d2::Error::QueryError)
    }
}

impl TestDatabase {
    pub fn start(number_of_participants: i32) -> TestDatabase {
        let container = Postgres::default()
            .start()
            .expect("Docker is required to run the database tests");
        let url = format!(
            "postgres://postgres:postgres@{}:{}/postgres",
            container.get_host().unwrap(),
            container.get_host_port_ipv4(5432).unwrap()
        );
        let raw_pool = Pool::builder()
            .max_size(16)
            .connection_customizer(Box::new(RepeatableReadByDefault))
            .build(ConnectionManager::<PgConnection>::new(url))
            .unwrap();

        let picking_user = format!(
            "picker-{}",
            CREATED_DATABASES.fetch_add(1, Ordering::Relaxed)
        );
        let connection = &mut raw_pool.get().unwrap();
        connection.run_pending_migrations(MIGRATIONS).unwrap();
        let picking_user_id =
            sql_query("INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id")
                .bind::<Text, _>(&picking_user)
                .bind::<Text, _>(bcrypt::hash(PICKING_USER_PASSWORD, 4).unwrap())
                .get_result::<UserId>(connection)
                .unwrap()
                .id;
        sql_query(
            "INSERT INTO participants (first_name, last_name) \
             SELECT 'First' || n, 'Last' || n FROM generate_series(1, $1) AS n",
        )
        .bind::<Integer, _>(number_of_participants)
        .execute(connection)
        .unwrap();

        TestDatabase {
            pool: AdventskalenderDatabaseConnection::from(raw_pool.clone()),
            picking_user,
            picking_user_id,
            raw_pool,
            container,
        }
    }

    pub fn new_connection_pool(&self) -> AdventskalenderDatabaseConnection {
        AdventskalenderDatabaseConnection::from(self.raw_pool.clone())
    }

    pub fn count(&self, query: &str) -> i64 {
        sql_query(query)
            .get_result::<Count>(&mut self.raw_pool.get().unwrap())
            .unwrap()
            .count
    }

    pub fn execute(&self, statement: &str) {
        sql_query(statement)
            .execute(&mut self.raw_pool.get().unwrap())
            .unwrap();
    }

    pub fn stop(&self) {
        self.container.stop().unwrap();
    }
}

pub fn current_year() -> i32 {
    OffsetDateTime::now_utc().year()
}

pub fn day_this_year(month: u8, day: u8) -> Date {
    Date::from_calendar_date(current_year(), Month::try_from(month).unwrap(), day).unwrap()
}

/// Formats a date of the current year as the backend expects it in paths; an impossible day is
/// kept verbatim, so tests can build invalid dates as well.
pub fn date_this_year(month: u32, day: u32) -> String {
    format!("{}-{month:02}-{day:02}", current_year())
}

pub fn christmas_eve() -> Date {
    day_this_year(12, 24)
}
