use super::{PICKING_USER_PASSWORD, TestDatabase};
use adventskalender_backend::build_rocket;
use adventskalender_backend::fairings::BackendConfiguration;
use ring::rand::SystemRandom;
use ring::signature::Ed25519KeyPair;
use rocket::http::{ContentType, Status};
use rocket::local::blocking::Client;
use rocket::serde::json::{Value, json};
use std::collections::HashSet;

pub fn fresh_key_bytes() -> Vec<u8> {
    Ed25519KeyPair::generate_pkcs8(&SystemRandom::new())
        .unwrap()
        .as_ref()
        .to_vec()
}

pub fn configuration_with_key_bytes(key_bytes: &[u8], cookie_secure: bool) -> BackendConfiguration {
    BackendConfiguration::from_pkcs8(
        key_bytes,
        "http://localhost:5479".to_string(),
        "http://localhost:5479/.well-known/jwks.json".to_string(),
        None,
        HashSet::from(["http://localhost:5173".to_string()]),
        cookie_secure,
    )
    .unwrap()
}

pub fn client_with_configuration(
    database: &TestDatabase,
    configuration: BackendConfiguration,
) -> Client {
    let rocket = build_rocket(
        rocket::Config::figment(),
        configuration,
        database.new_connection_pool(),
        adventskalender_backend::cors::Cors::new(["http://localhost:5173"]).unwrap(),
    );
    Client::tracked(rocket).unwrap()
}

pub fn client_with_key_bytes(database: &TestDatabase, key_bytes: &[u8]) -> Client {
    client_with_configuration(database, configuration_with_key_bytes(key_bytes, false))
}

pub fn client(database: &TestDatabase) -> Client {
    client_with_key_bytes(database, &fresh_key_bytes())
}

pub fn login(client: &Client, username: &str, password: &str) -> (Status, Option<Value>) {
    let response = client
        .post("/v1/auth/token")
        .header(ContentType::JSON)
        .body(json!({ "username": username, "password": password }).to_string())
        .dispatch();
    let status = response.status();
    let body = if status == Status::Ok {
        Some(response.into_json().unwrap())
    } else {
        None
    };
    (status, body)
}

pub fn logged_in_client(database: &TestDatabase) -> Client {
    logged_in_client_with_key_bytes(database, &fresh_key_bytes())
}

pub fn logged_in_client_with_key_bytes(database: &TestDatabase, key_bytes: &[u8]) -> Client {
    logged_in_client_as(
        database,
        key_bytes,
        &database.picking_user,
        PICKING_USER_PASSWORD,
    )
}

pub fn logged_in_client_as(
    database: &TestDatabase,
    key_bytes: &[u8],
    username: &str,
    password: &str,
) -> Client {
    let client = client_with_key_bytes(database, key_bytes);
    let (status, body) = login(&client, username, password);
    assert_eq!(status, Status::Ok);
    assert_eq!(
        body.expect("a successful login must return a body")["username"],
        json!(username)
    );
    client
}
