// @generated automatically by Diesel CLI.

diesel::table! {
    default_winner_limit (id) {
        id -> Bool,
        max_winners -> Int2,
    }
}

diesel::table! {
    participants (id) {
        id -> Int4,
        #[max_length = 32]
        first_name -> Varchar,
        #[max_length = 32]
        last_name -> Varchar,
        won_on -> Nullable<Date>,
        picked_by -> Nullable<Int4>,
        picking_time -> Nullable<Timestamp>,
        #[max_length = 1]
        present_identifier -> Nullable<Varchar>,
    }
}

diesel::table! {
    performed_actions (id) {
        id -> Int4,
        time_of_action -> Timestamp,
        user_id -> Nullable<Int4>,
        #[max_length = 32]
        action -> Varchar,
        description -> Nullable<Text>,
    }
}

diesel::table! {
    users (id) {
        id -> Int4,
        #[max_length = 64]
        username -> Varchar,
        #[max_length = 255]
        password_hash -> Varchar,
        session_epoch -> Int4,
        #[max_length = 16]
        role -> Varchar,
        active -> Bool,
    }
}

diesel::table! {
    winner_limits (day) {
        day -> Date,
        max_winners -> Int2,
    }
}

diesel::joinable!(participants -> users (picked_by));
diesel::joinable!(performed_actions -> users (user_id));

diesel::allow_tables_to_appear_in_same_query!(
    default_winner_limit,
    participants,
    performed_actions,
    users,
    winner_limits,
);
