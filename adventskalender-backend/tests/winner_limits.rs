mod common;

use common::client::{fresh_key_bytes, logged_in_client, logged_in_client_as};
use common::{PICKING_USER_PASSWORD, TestDatabase, current_year, date_this_year};
use rocket::http::{ContentType, Status};
use rocket::local::blocking::Client;
use rocket::serde::json::{Value, json};

fn admin_client(database: &TestDatabase) -> (Client, i32) {
    let (admin, admin_id) = database.create_user("admin");
    (
        logged_in_client_as(database, &fresh_key_bytes(), &admin, PICKING_USER_PASSWORD),
        admin_id,
    )
}

fn limits(client: &Client) -> Value {
    let response = client.get("/v1/winner-limits").dispatch();
    assert_eq!(response.status(), Status::Ok);
    response.into_json().unwrap()
}

fn limit_of_day(limits: &Value, day: u32) -> (i64, bool) {
    let entry = limits["days"]
        .as_array()
        .unwrap()
        .iter()
        .find(|entry| entry["day"] == json!(date_this_year(12, day)))
        .unwrap_or_else(|| panic!("no entry for December {day}"));
    (
        entry["max_winners"].as_i64().unwrap(),
        entry["is_override"].as_bool().unwrap(),
    )
}

fn set_day(client: &Client, day: &str, max_winners: Value) -> Status {
    client
        .put(format!("/v1/winner-limits/days/{day}"))
        .header(ContentType::JSON)
        .body(json!({ "max_winners": max_winners }).to_string())
        .dispatch()
        .status()
}

fn reset_day(client: &Client, day: &str) -> Status {
    client
        .delete(format!("/v1/winner-limits/days/{day}"))
        .dispatch()
        .status()
}

fn set_default(client: &Client, max_winners: Value) -> Status {
    client
        .put("/v1/winner-limits/default")
        .header(ContentType::JSON)
        .body(json!({ "max_winners": max_winners }).to_string())
        .dispatch()
        .status()
}

fn pick(client: &Client, count: usize, day: u32) {
    let response = client
        .post(format!(
            "/v1/participants/pick/{count}/for/{}",
            date_this_year(12, day)
        ))
        .dispatch();
    assert_eq!(response.status(), Status::Ok);
}

#[test]
fn every_advent_day_starts_with_the_default_of_eight_winners() {
    let database = TestDatabase::start(0);
    let drawer = logged_in_client(&database);

    let limits = limits(&drawer);

    assert_eq!(limits["default_max_winners"], json!(8));
    let days = limits["days"].as_array().unwrap();
    assert_eq!(days.len(), 24);
    for (index, entry) in days.iter().enumerate() {
        assert_eq!(entry["day"], json!(date_this_year(12, index as u32 + 1)));
        assert_eq!(entry["max_winners"], json!(8));
        assert_eq!(entry["is_override"], json!(false));
    }
}

#[test]
fn drawers_cannot_change_winner_limits() {
    let database = TestDatabase::start(0);
    let drawer = logged_in_client(&database);
    let day = date_this_year(12, 6);

    assert_eq!(set_day(&drawer, &day, json!(3)), Status::Forbidden);
    assert_eq!(reset_day(&drawer, &day), Status::Forbidden);
    assert_eq!(set_default(&drawer, json!(3)), Status::Forbidden);
    assert_eq!(
        database.count("SELECT COUNT(*) AS count FROM winner_limits"),
        0
    );
}

#[test]
fn a_day_override_wins_over_the_default_until_it_is_reset() {
    let database = TestDatabase::start(0);
    let (admin, _) = admin_client(&database);

    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(3)),
        Status::Ok
    );
    assert_eq!(set_default(&admin, json!(12)), Status::Ok);

    let current = limits(&admin);
    assert_eq!(current["default_max_winners"], json!(12));
    assert_eq!(limit_of_day(&current, 6), (3, true));
    assert_eq!(limit_of_day(&current, 7), (12, false));

    assert_eq!(reset_day(&admin, &date_this_year(12, 6)), Status::Ok);
    assert_eq!(limit_of_day(&limits(&admin), 6), (12, false));
}

#[test]
fn a_changed_limit_is_returned_by_the_write_request() {
    let database = TestDatabase::start(0);
    let (admin, _) = admin_client(&database);

    let response = admin
        .put(format!("/v1/winner-limits/days/{}", date_this_year(12, 24)))
        .header(ContentType::JSON)
        .body(json!({ "max_winners": 24 }).to_string())
        .dispatch();

    assert_eq!(response.status(), Status::Ok);
    assert_eq!(limit_of_day(&response.into_json().unwrap(), 24), (24, true));
}

#[test]
fn limits_from_zero_to_twenty_six_are_accepted() {
    let database = TestDatabase::start(0);
    let (admin, _) = admin_client(&database);

    assert_eq!(
        set_day(&admin, &date_this_year(12, 1), json!(0)),
        Status::Ok
    );
    assert_eq!(
        set_day(&admin, &date_this_year(12, 2), json!(26)),
        Status::Ok
    );
    assert_eq!(set_default(&admin, json!(0)), Status::Ok);
    assert_eq!(set_default(&admin, json!(26)), Status::Ok);

    let current = limits(&admin);
    assert_eq!(limit_of_day(&current, 1), (0, true));
    assert_eq!(limit_of_day(&current, 2), (26, true));
}

#[test]
fn limits_outside_zero_to_twenty_six_are_rejected() {
    let database = TestDatabase::start(0);
    let (admin, _) = admin_client(&database);
    let day = date_this_year(12, 6);

    for invalid in [
        json!(-1),
        json!(27),
        json!(1000),
        json!("3"),
        json!(null),
        json!(2.5),
    ] {
        assert_eq!(
            set_day(&admin, &day, invalid.clone()),
            Status::UnprocessableEntity,
            "day limit {invalid}"
        );
        assert_eq!(
            set_default(&admin, invalid.clone()),
            Status::UnprocessableEntity,
            "default limit {invalid}"
        );
    }
    assert_eq!(limits(&admin)["default_max_winners"], json!(8));
    assert_eq!(limit_of_day(&limits(&admin), 6), (8, false));
}

#[test]
fn limits_can_only_be_set_for_advent_days_of_the_current_year() {
    let database = TestDatabase::start(0);
    let (admin, _) = admin_client(&database);

    for day in [
        date_this_year(11, 30),
        date_this_year(12, 25),
        date_this_year(12, 32),
        format!("{}-12-06", current_year() - 1),
        "yesterday".to_string(),
    ] {
        assert_eq!(set_day(&admin, &day, json!(3)), Status::BadRequest, "{day}");
        assert_eq!(reset_day(&admin, &day), Status::BadRequest, "{day}");
    }
    assert_eq!(
        set_day(&admin, &format!("{}-12-6", current_year()), json!(3)),
        Status::Ok
    );
}

#[test]
fn a_day_limit_cannot_drop_below_the_winners_already_drawn() {
    let database = TestDatabase::start(10);
    let (admin, _) = admin_client(&database);
    pick(&admin, 3, 6);

    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(2)),
        Status::Conflict
    );
    assert_eq!(limit_of_day(&limits(&admin), 6), (8, false));
    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(3)),
        Status::Ok
    );
}

#[test]
fn the_default_cannot_drop_below_the_winners_of_a_day_without_override() {
    let database = TestDatabase::start(10);
    let (admin, _) = admin_client(&database);
    pick(&admin, 3, 6);

    assert_eq!(set_default(&admin, json!(2)), Status::Conflict);
    assert_eq!(limits(&admin)["default_max_winners"], json!(8));

    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(5)),
        Status::Ok
    );
    assert_eq!(set_default(&admin, json!(2)), Status::Ok);
}

#[test]
fn resetting_a_day_is_rejected_if_the_default_is_below_its_winners() {
    let database = TestDatabase::start(10);
    let (admin, _) = admin_client(&database);
    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(5)),
        Status::Ok
    );
    pick(&admin, 4, 6);
    assert_eq!(set_default(&admin, json!(3)), Status::Ok);

    assert_eq!(reset_day(&admin, &date_this_year(12, 6)), Status::Conflict);
    assert_eq!(limit_of_day(&limits(&admin), 6), (5, true));
}

#[test]
fn resetting_a_day_without_override_succeeds() {
    let database = TestDatabase::start(0);
    let (admin, _) = admin_client(&database);

    assert_eq!(reset_day(&admin, &date_this_year(12, 6)), Status::Ok);
    assert_eq!(limit_of_day(&limits(&admin), 6), (8, false));
}

#[test]
fn every_limit_change_is_audited_with_the_admin() {
    let database = TestDatabase::start(0);
    let (admin, admin_id) = admin_client(&database);

    set_day(&admin, &date_this_year(12, 6), json!(3));
    reset_day(&admin, &date_this_year(12, 6));
    set_default(&admin, json!(5));

    for action in [
        "winner_limit_changed",
        "winner_limit_reset",
        "default_winner_limit_changed",
    ] {
        assert_eq!(
            database.count(&format!(
                "SELECT COUNT(*) AS count FROM performed_actions \
                 WHERE action = '{action}' AND user_id = {admin_id}"
            )),
            1,
            "{action}"
        );
    }
}

fn pick_status(client: &Client, count: usize, day: u32) -> Status {
    client
        .post(format!(
            "/v1/participants/pick/{count}/for/{}",
            date_this_year(12, day)
        ))
        .dispatch()
        .status()
}

fn number_of_winners_on(database: &TestDatabase, day: u32) -> i64 {
    database.count(&format!(
        "SELECT COUNT(*) AS count FROM participants WHERE won_on = '{}'",
        date_this_year(12, day)
    ))
}

#[test]
fn picks_stop_at_a_lowered_day_limit() {
    let database = TestDatabase::start(10);
    let (admin, _) = admin_client(&database);
    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(3)),
        Status::Ok
    );

    assert_eq!(pick_status(&admin, 3, 6), Status::Ok);
    assert_eq!(pick_status(&admin, 1, 6), Status::Conflict);
    assert_eq!(number_of_winners_on(&database, 6), 3);
}

#[test]
fn picks_go_beyond_eight_on_a_raised_day_limit() {
    let database = TestDatabase::start(30);
    let (admin, _) = admin_client(&database);
    assert_eq!(
        set_day(&admin, &date_this_year(12, 24), json!(26)),
        Status::Ok
    );

    assert_eq!(pick_status(&admin, 20, 24), Status::Ok);
    assert_eq!(pick_status(&admin, 7, 24), Status::Conflict);
    assert_eq!(pick_status(&admin, 6, 24), Status::Ok);
    assert_eq!(number_of_winners_on(&database, 24), 26);
}

#[test]
fn picks_follow_a_changed_default() {
    let database = TestDatabase::start(10);
    let (admin, _) = admin_client(&database);
    assert_eq!(set_default(&admin, json!(2)), Status::Ok);

    assert_eq!(pick_status(&admin, 3, 6), Status::Conflict);
    assert_eq!(pick_status(&admin, 2, 6), Status::Ok);
    assert_eq!(number_of_winners_on(&database, 6), 2);
}

#[test]
fn a_day_with_a_limit_of_zero_accepts_no_pick() {
    let database = TestDatabase::start(5);
    let (admin, _) = admin_client(&database);
    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(0)),
        Status::Ok
    );

    assert_eq!(pick_status(&admin, 1, 6), Status::Conflict);
    assert_eq!(number_of_winners_on(&database, 6), 0);
}

fn select_package(client: &Client, participant_id: i64, package: &str) -> Status {
    client
        .put(format!("/v1/participants/{participant_id}"))
        .header(ContentType::JSON)
        .body(json!({ "package": package }).to_string())
        .dispatch()
        .status()
}

fn first_winner_on(database: &TestDatabase, day: u32) -> i64 {
    database.count(&format!(
        "SELECT CAST(MIN(id) AS BIGINT) AS count FROM participants WHERE won_on = '{}'",
        date_this_year(12, day)
    ))
}

#[test]
fn packages_run_from_a_up_to_the_limit_of_the_winners_day() {
    let database = TestDatabase::start(5);
    let (admin, _) = admin_client(&database);
    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(3)),
        Status::Ok
    );
    pick(&admin, 1, 6);
    let winner = first_winner_on(&database, 6);

    assert_eq!(
        select_package(&admin, winner, "D"),
        Status::UnprocessableEntity
    );
    assert_eq!(select_package(&admin, winner, "C"), Status::NoContent);
}

#[test]
fn the_letter_z_is_a_package_on_a_day_with_twenty_six_winners() {
    let database = TestDatabase::start(5);
    let (admin, _) = admin_client(&database);
    assert_eq!(
        set_day(&admin, &date_this_year(12, 24), json!(26)),
        Status::Ok
    );
    pick(&admin, 1, 24);
    let winner = first_winner_on(&database, 24);

    assert_eq!(select_package(&admin, winner, "Z"), Status::NoContent);
}

#[test]
fn a_limit_cannot_drop_below_a_package_already_assigned() {
    let database = TestDatabase::start(5);
    let (admin, _) = admin_client(&database);
    pick(&admin, 1, 6);
    let winner = first_winner_on(&database, 6);
    assert_eq!(select_package(&admin, winner, "E"), Status::NoContent);

    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(4)),
        Status::Conflict
    );
    assert_eq!(set_default(&admin, json!(4)), Status::Conflict);
    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(5)),
        Status::Ok
    );
    assert_eq!(set_default(&admin, json!(4)), Status::Ok);
    assert_eq!(reset_day(&admin, &date_this_year(12, 6)), Status::Conflict);
}

#[test]
fn a_day_with_packages_can_allow_twenty_six_winners() {
    let database = TestDatabase::start(5);
    let (admin, _) = admin_client(&database);
    pick(&admin, 1, 6);
    let winner = first_winner_on(&database, 6);
    assert_eq!(select_package(&admin, winner, "A"), Status::NoContent);

    assert_eq!(
        set_day(&admin, &date_this_year(12, 6), json!(26)),
        Status::Ok
    );
    assert_eq!(set_default(&admin, json!(26)), Status::Ok);
    assert_eq!(reset_day(&admin, &date_this_year(12, 6)), Status::Ok);
}

#[test]
fn winners_of_earlier_years_keep_all_package_letters() {
    let database = TestDatabase::start(5);
    let (admin, _) = admin_client(&database);
    assert_eq!(set_default(&admin, json!(3)), Status::Ok);
    database.execute(&format!(
        "UPDATE participants SET won_on = '{}-12-06' WHERE id = (SELECT MIN(id) FROM participants)",
        current_year() - 1
    ));
    let winner = database.count("SELECT CAST(MIN(id) AS BIGINT) AS count FROM participants");

    assert_eq!(select_package(&admin, winner, "H"), Status::NoContent);
}
