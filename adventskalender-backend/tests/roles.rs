mod common;

use adventskalender_backend::build_rocket;
use adventskalender_backend::guards::AdminUser;
use common::client::{configuration_with_key_bytes, fresh_key_bytes, login};
use common::{PICKING_USER_PASSWORD, PartiallyMigratedDatabase, TestDatabase};
use rocket::http::Status;
use rocket::local::blocking::Client;
use rocket::serde::json::{Value, json};
use rocket::{get, routes};

#[get("/admin-only")]
fn admin_only(admin: AdminUser) -> String {
    admin.user.username
}

/// A client for the backend with an additional route which only admins may call.
fn client_with_admin_route(database: &TestDatabase) -> Client {
    let rocket = build_rocket(
        rocket::Config::figment(),
        configuration_with_key_bytes(&fresh_key_bytes(), false),
        database.new_connection_pool(),
        adventskalender_backend::cors::Cors::new(["http://localhost:5173"]).unwrap(),
    )
    .mount("/test", routes![admin_only]);
    Client::tracked(rocket).unwrap()
}

#[test]
fn the_role_migration_turns_existing_users_into_admins_and_new_users_into_drawers() {
    let database = PartiallyMigratedDatabase::start_before("2026-12-01-100000_add_role_to_users");
    database.execute("INSERT INTO users (username, password_hash) VALUES ('existing', 'hash')");

    database.run_pending_migrations();

    assert_eq!(
        database.text("SELECT role AS value FROM users WHERE username = 'existing'"),
        "admin"
    );
    database.execute("INSERT INTO users (username, password_hash) VALUES ('new', 'hash')");
    assert_eq!(
        database.text("SELECT role AS value FROM users WHERE username = 'new'"),
        "drawer"
    );
}

#[test]
fn the_database_rejects_unknown_roles() {
    let database = TestDatabase::start(0);

    let result = database.try_execute(
        "INSERT INTO users (username, password_hash, role) VALUES ('someone', 'hash', 'superuser')",
    );

    assert!(
        result.is_err(),
        "an unknown role must violate the check constraint"
    );
}

#[test]
fn login_refresh_and_the_current_user_report_the_role() {
    let database = TestDatabase::start(0);
    let (admin, _) = database.create_user("admin");

    for (username, role) in [
        (admin.as_str(), "admin"),
        (database.picking_user.as_str(), "drawer"),
    ] {
        let client = client_with_admin_route(&database);
        let (status, body) = login(&client, username, PICKING_USER_PASSWORD);
        assert_eq!(status, Status::Ok);
        assert_eq!(body.unwrap()["role"], json!(role), "login of {username}");

        let body: Value = client.get("/v1/auth/me").dispatch().into_json().unwrap();
        assert_eq!(body["role"], json!(role), "current user {username}");

        let body: Value = client
            .post("/v1/auth/refresh")
            .dispatch()
            .into_json()
            .unwrap();
        assert_eq!(body["role"], json!(role), "refresh of {username}");
    }
}

#[test]
fn only_admins_pass_the_admin_guard() {
    let database = TestDatabase::start(0);
    let (admin, _) = database.create_user("admin");

    let anonymous = client_with_admin_route(&database);
    assert_eq!(
        anonymous.get("/test/admin-only").dispatch().status(),
        Status::Forbidden
    );

    let drawer = client_with_admin_route(&database);
    login(&drawer, &database.picking_user, PICKING_USER_PASSWORD);
    assert_eq!(
        drawer.get("/test/admin-only").dispatch().status(),
        Status::Forbidden
    );

    let admin_client = client_with_admin_route(&database);
    login(&admin_client, &admin, PICKING_USER_PASSWORD);
    let response = admin_client.get("/test/admin-only").dispatch();
    assert_eq!(response.status(), Status::Ok);
    assert_eq!(response.into_string().unwrap(), admin);
}

#[test]
fn a_role_change_applies_to_existing_sessions_immediately() {
    let database = TestDatabase::start(0);
    let (admin, admin_id) = database.create_user("admin");
    let client = client_with_admin_route(&database);
    login(&client, &admin, PICKING_USER_PASSWORD);
    assert_eq!(
        client.get("/test/admin-only").dispatch().status(),
        Status::Ok
    );

    database.execute(&format!(
        "UPDATE users SET role = 'drawer' WHERE id = {admin_id}"
    ));

    assert_eq!(
        client.get("/test/admin-only").dispatch().status(),
        Status::Forbidden
    );
    let body: Value = client.get("/v1/auth/me").dispatch().into_json().unwrap();
    assert_eq!(body["role"], json!("drawer"));
}
