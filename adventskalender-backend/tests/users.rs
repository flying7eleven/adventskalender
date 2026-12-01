mod common;

use common::client::{client, fresh_key_bytes, logged_in_client, logged_in_client_as, login};
use common::{PICKING_USER_PASSWORD, TestDatabase, unique_username};
use rocket::http::{ContentType, Status};
use rocket::local::blocking::Client;
use rocket::serde::json::{Value, json};
use std::sync::{Arc, Barrier};

const STRONG_PASSWORD: &str = "Lebkuchen-Gl\u{fc}hwein-42!";

fn admin_client(database: &TestDatabase) -> (Client, String, i32) {
    let (admin, admin_id) = database.create_user("admin");
    (
        logged_in_client_as(database, &fresh_key_bytes(), &admin, PICKING_USER_PASSWORD),
        admin,
        admin_id,
    )
}

fn client_of(database: &TestDatabase, username: &str) -> Client {
    logged_in_client_as(
        database,
        &fresh_key_bytes(),
        username,
        PICKING_USER_PASSWORD,
    )
}

fn reason(response: rocket::local::blocking::LocalResponse<'_>) -> String {
    let body: Value = response.into_json().unwrap();
    body["reason"].as_str().unwrap().to_string()
}

fn create_user(client: &Client, body: Value) -> rocket::local::blocking::LocalResponse<'_> {
    client
        .post("/v1/users")
        .header(ContentType::JSON)
        .body(body.to_string())
        .dispatch()
}

fn put(client: &Client, uri: String, body: Value) -> rocket::local::blocking::LocalResponse<'_> {
    client
        .put(uri)
        .header(ContentType::JSON)
        .body(body.to_string())
        .dispatch()
}

fn set_role<'c>(
    client: &'c Client,
    user_id: i32,
    role: &str,
) -> rocket::local::blocking::LocalResponse<'c> {
    put(
        client,
        format!("/v1/users/{user_id}/role"),
        json!({ "role": role }),
    )
}

fn set_active(
    client: &Client,
    user_id: i32,
    active: bool,
) -> rocket::local::blocking::LocalResponse<'_> {
    put(
        client,
        format!("/v1/users/{user_id}/active"),
        json!({ "active": active }),
    )
}

fn reset_password<'c>(
    client: &'c Client,
    user_id: i32,
    password: &str,
) -> rocket::local::blocking::LocalResponse<'c> {
    put(
        client,
        format!("/v1/users/{user_id}/password"),
        json!({ "password": password }),
    )
}

fn audit_count(database: &TestDatabase, action: &str, admin_id: i32) -> i64 {
    database.count(&format!(
        "SELECT COUNT(*) AS count FROM performed_actions WHERE action = '{action}' AND user_id = {admin_id}"
    ))
}

#[test]
fn admins_list_all_users_with_role_and_state() {
    let database = TestDatabase::start(0);
    let (admin, admin_name, admin_id) = admin_client(&database);

    let response = admin.get("/v1/users").dispatch();

    assert_eq!(response.status(), Status::Ok);
    let users: Value = response.into_json().unwrap();
    let users = users.as_array().unwrap();
    assert_eq!(users.len(), 2);
    assert!(users.contains(&json!({
        "id": admin_id,
        "username": admin_name,
        "role": "admin",
        "active": true
    })));
    assert!(users.contains(&json!({
        "id": database.picking_user_id,
        "username": database.picking_user,
        "role": "drawer",
        "active": true
    })));
}

#[test]
fn drawers_cannot_manage_users() {
    let database = TestDatabase::start(0);
    let (_, _, admin_id) = admin_client(&database);
    let drawer = logged_in_client(&database);

    assert_eq!(
        drawer.get("/v1/users").dispatch().status(),
        Status::Forbidden
    );
    assert_eq!(
        create_user(
            &drawer,
            json!({ "username": "new", "password": STRONG_PASSWORD, "role": "admin" })
        )
        .status(),
        Status::Forbidden
    );
    assert_eq!(
        set_role(&drawer, admin_id, "drawer").status(),
        Status::Forbidden
    );
    assert_eq!(
        set_active(&drawer, admin_id, false).status(),
        Status::Forbidden
    );
    assert_eq!(
        reset_password(&drawer, admin_id, STRONG_PASSWORD).status(),
        Status::Forbidden
    );
    assert_eq!(
        database.count("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active"),
        1
    );
}

#[test]
fn a_created_user_can_log_in_with_its_role() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);
    let username = unique_username("created");

    let response = create_user(
        &admin,
        json!({ "username": username, "password": STRONG_PASSWORD, "role": "admin" }),
    );

    assert_eq!(response.status(), Status::Created);
    let created: Value = response.into_json().unwrap();
    assert_eq!(created["username"], json!(username));
    assert_eq!(created["role"], json!("admin"));
    assert_eq!(created["active"], json!(true));
    let (status, body) = login(&client(&database), &username, STRONG_PASSWORD);
    assert_eq!(status, Status::Ok);
    assert_eq!(body.unwrap()["role"], json!("admin"));
    assert_eq!(audit_count(&database, "user_created", admin_id), 1);
}

#[test]
fn a_username_can_only_be_taken_once() {
    let database = TestDatabase::start(0);
    let (admin, _, _) = admin_client(&database);

    let response = create_user(
        &admin,
        json!({ "username": database.picking_user, "password": STRONG_PASSWORD, "role": "drawer" }),
    );

    assert_eq!(response.status(), Status::Conflict);
    assert_eq!(reason(response), "username_taken");
}

#[test]
fn invalid_new_users_are_rejected_with_a_reason() {
    let database = TestDatabase::start(0);
    let (admin, _, _) = admin_client(&database);

    for (username, password, expected_reason) in [
        (
            String::new(),
            STRONG_PASSWORD.to_string(),
            "invalid_username",
        ),
        (
            " padded".to_string(),
            STRONG_PASSWORD.to_string(),
            "invalid_username",
        ),
        (
            "x".repeat(65),
            STRONG_PASSWORD.to_string(),
            "invalid_username",
        ),
        (
            "short".to_string(),
            "aB3$".to_string(),
            "password_too_short",
        ),
        (
            "weak".to_string(),
            "aaaaaaaa".to_string(),
            "password_too_weak",
        ),
        (
            "long".to_string(),
            format!("{STRONG_PASSWORD}{}", "x".repeat(60)),
            "password_too_long",
        ),
    ] {
        let response = create_user(
            &admin,
            json!({ "username": username, "password": password, "role": "drawer" }),
        );
        assert_eq!(
            response.status(),
            Status::UnprocessableEntity,
            "{username:?}"
        );
        assert_eq!(reason(response), expected_reason, "{username:?}");
    }
    assert_eq!(
        create_user(
            &admin,
            json!({ "username": "someone", "password": STRONG_PASSWORD, "role": "superuser" })
        )
        .status(),
        Status::UnprocessableEntity
    );
    assert_eq!(database.count("SELECT COUNT(*) AS count FROM users"), 2);
}

#[test]
fn a_promoted_drawer_gets_admin_rights_in_its_running_session() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);
    let drawer = logged_in_client(&database);

    let response = set_role(&admin, database.picking_user_id, "admin");

    assert_eq!(response.status(), Status::Ok);
    assert_eq!(
        response.into_json::<Value>().unwrap()["role"],
        json!("admin")
    );
    assert_eq!(drawer.get("/v1/users").dispatch().status(), Status::Ok);
    assert_eq!(audit_count(&database, "user_role_changed", admin_id), 1);
}

#[test]
fn the_last_active_admin_cannot_be_demoted() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);
    let (_, inactive_admin_id) = database.create_user("admin");
    assert_eq!(
        set_active(&admin, inactive_admin_id, false).status(),
        Status::Ok
    );

    let response = set_role(&admin, admin_id, "drawer");

    assert_eq!(response.status(), Status::Conflict);
    assert_eq!(reason(response), "last_admin");
    assert_eq!(
        database.text(&format!(
            "SELECT role AS value FROM users WHERE id = {admin_id}"
        )),
        "admin"
    );
}

#[test]
fn an_admin_can_demote_another_admin_and_then_itself_not() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);
    let (_, other_admin_id) = database.create_user("admin");

    assert_eq!(
        set_role(&admin, other_admin_id, "drawer").status(),
        Status::Ok
    );
    assert_eq!(
        set_role(&admin, admin_id, "drawer").status(),
        Status::Conflict
    );
}

#[test]
fn two_admins_demoting_each_other_at_once_leave_one_admin() {
    let database = Arc::new(TestDatabase::start(0));
    let (first, first_id) = database.create_user("admin");
    let (second, second_id) = database.create_user("admin");
    let barrier = Arc::new(Barrier::new(2));

    let demotions: Vec<_> = [(first, second_id), (second, first_id)]
        .into_iter()
        .map(|(username, target_id)| {
            let database = Arc::clone(&database);
            let barrier = Arc::clone(&barrier);
            std::thread::spawn(move || {
                let client = client_of(&database, &username);
                barrier.wait();
                set_role(&client, target_id, "drawer").status()
            })
        })
        .collect();
    let statuses: Vec<Status> = demotions
        .into_iter()
        .map(|demotion| demotion.join().unwrap())
        .collect();

    assert!(statuses.contains(&Status::Ok), "{statuses:?}");
    assert!(statuses.contains(&Status::Conflict), "{statuses:?}");
    assert_eq!(
        database.count("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active"),
        1
    );
}

#[test]
fn admins_cannot_deactivate_themselves() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);
    database.create_user("admin");

    let response = set_active(&admin, admin_id, false);

    assert_eq!(response.status(), Status::Conflict);
    assert_eq!(reason(response), "own_account");
}

#[test]
fn a_deactivated_user_loses_its_sessions_and_cannot_log_in_until_reactivated() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);
    let drawer = logged_in_client(&database);

    let response = set_active(&admin, database.picking_user_id, false);
    assert_eq!(response.status(), Status::Ok);
    assert_eq!(
        response.into_json::<Value>().unwrap()["active"],
        json!(false)
    );

    assert_eq!(
        drawer.get("/v1/auth/me").dispatch().status(),
        Status::Forbidden
    );
    assert_eq!(
        login(
            &client(&database),
            &database.picking_user,
            PICKING_USER_PASSWORD
        )
        .0,
        Status::Unauthorized
    );

    assert_eq!(
        set_active(&admin, database.picking_user_id, true).status(),
        Status::Ok
    );
    assert_eq!(
        drawer.get("/v1/auth/me").dispatch().status(),
        Status::Forbidden
    );
    assert_eq!(
        login(
            &client(&database),
            &database.picking_user,
            PICKING_USER_PASSWORD
        )
        .0,
        Status::Ok
    );
    assert_eq!(audit_count(&database, "user_deactivated", admin_id), 1);
    assert_eq!(audit_count(&database, "user_activated", admin_id), 1);
}

#[test]
fn a_password_reset_ends_the_sessions_of_the_user() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);
    let drawer = logged_in_client(&database);

    assert_eq!(
        reset_password(&admin, database.picking_user_id, STRONG_PASSWORD).status(),
        Status::NoContent
    );

    assert_eq!(
        drawer.get("/v1/auth/me").dispatch().status(),
        Status::Forbidden
    );
    assert_eq!(
        login(
            &client(&database),
            &database.picking_user,
            PICKING_USER_PASSWORD
        )
        .0,
        Status::Unauthorized
    );
    assert_eq!(
        login(&client(&database), &database.picking_user, STRONG_PASSWORD).0,
        Status::Ok
    );
    assert_eq!(audit_count(&database, "user_password_reset", admin_id), 1);
    assert_eq!(
        database.count(&format!(
            "SELECT COUNT(*) AS count FROM performed_actions WHERE description LIKE '%{STRONG_PASSWORD}%'"
        )),
        0
    );
}

#[test]
fn a_weak_reset_password_is_rejected() {
    let database = TestDatabase::start(0);
    let (admin, _, _) = admin_client(&database);

    let response = reset_password(&admin, database.picking_user_id, "aaaaaaaa");

    assert_eq!(response.status(), Status::UnprocessableEntity);
    assert_eq!(reason(response), "password_too_weak");
}

#[test]
fn changing_an_unknown_user_is_not_found() {
    let database = TestDatabase::start(0);
    let (admin, _, _) = admin_client(&database);

    assert_eq!(
        set_role(&admin, 999_999, "admin").status(),
        Status::NotFound
    );
    assert_eq!(
        set_active(&admin, 999_999, false).status(),
        Status::NotFound
    );
    assert_eq!(
        reset_password(&admin, 999_999, STRONG_PASSWORD).status(),
        Status::NotFound
    );
}

#[test]
fn admins_reset_their_own_password_in_the_settings_only() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);

    let response = reset_password(&admin, admin_id, STRONG_PASSWORD);

    assert_eq!(response.status(), Status::Conflict);
    assert_eq!(reason(response), "own_account");
    assert_eq!(admin.get("/v1/auth/me").dispatch().status(), Status::Ok);
}

#[test]
fn setting_the_current_role_again_changes_and_audits_nothing() {
    let database = TestDatabase::start(0);
    let (admin, _, admin_id) = admin_client(&database);

    let response = set_role(&admin, database.picking_user_id, "drawer");

    assert_eq!(response.status(), Status::Ok);
    assert_eq!(audit_count(&database, "user_role_changed", admin_id), 0);
}
