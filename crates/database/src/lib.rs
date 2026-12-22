pub type Pool = sqlx::PgPool;
use sqlx::{PgPool, postgres::PgPoolOptions};
pub fn pool(url: &str) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new().max_connections(10).connect_lazy(url)
}
pub async fn ready(pool: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query("SELECT 1").execute(pool).await?;
    Ok(())
}

#[derive(sqlx::FromRow)]
pub struct RegistrationNotification {
    pub user_id: String,
    pub email: String,
    pub display_name: String,
    pub registered_at: String,
}

/// One atomic claim, safe for several server instances and recoverable after a crash.
pub async fn claim_registration_notification(
    pool: &Pool,
) -> Result<Option<RegistrationNotification>, sqlx::Error> {
    sqlx::query_as::<_, RegistrationNotification>(
        "UPDATE chess_private.registration_notifications SET locked_until = now() + interval '2 minutes', attempts = attempts + 1 \
         WHERE user_id = (SELECT user_id FROM chess_private.registration_notifications \
         WHERE sent_at IS NULL AND next_attempt_at <= now() AND (locked_until IS NULL OR locked_until < now()) \
         ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) \
         RETURNING user_id::text, email, display_name, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS registered_at"
    ).fetch_optional(pool).await
}

pub async fn finish_registration_notification(
    pool: &Pool,
    user_id: &str,
    sent: bool,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "UPDATE chess_private.registration_notifications SET locked_until = NULL, \
         sent_at = CASE WHEN $2 THEN now() ELSE sent_at END, \
         next_attempt_at = now() + interval '1 minute' * power(2, LEAST(attempts, 6)) \
         WHERE user_id = $1::uuid",
    )
    .bind(user_id)
    .bind(sent)
    .execute(pool)
    .await?;
    Ok(())
}

#[derive(sqlx::FromRow)]
pub struct FriendRoom {
    pub id: String,
    pub creator_id: String,
    pub white_id: Option<String>,
    pub black_id: Option<String>,
    pub white_name: Option<String>,
    pub black_name: Option<String>,
    pub state: String,
    pub mode: String,
    pub revision: i64,
    pub finished: bool,
    pub takeback_requested_by: Option<String>,
    pub updated_at: String,
    pub started_at: Option<String>,
    pub finished_at: Option<String>,
    pub expires_at: Option<String>,
    pub duration_seconds: Option<i64>,
    pub timing_estimated: bool,
}
const ROOM_COLUMNS: &str = "id::text, creator_id::text, white_id::text, black_id::text, \
 (select display_name from public.profiles where profiles.id=friend_games.white_id) as white_name, \
 (select display_name from public.profiles where profiles.id=friend_games.black_id) as black_name, \
 state::text, coalesce(state->>'mode', '28card') as mode, revision, finished, takeback_requested_by, to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') as updated_at, \
 to_char(COALESCE(started_at, CASE WHEN white_id IS NOT NULL AND black_id IS NOT NULL THEN created_at END) AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') as started_at, \
 to_char(finished_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') as finished_at, \
 to_char((CASE WHEN finished THEN NULL WHEN white_id IS NULL OR black_id IS NULL THEN created_at + interval '10 minutes' ELSE updated_at + interval '2 days' END) AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') as expires_at, \
 CASE WHEN finished_at IS NOT NULL THEN GREATEST(0, floor(extract(epoch from (finished_at - COALESCE(started_at,created_at))))::bigint) END AS duration_seconds, \
 (started_at IS NULL AND white_id IS NOT NULL AND black_id IS NOT NULL) AS timing_estimated";
const ROOM_EXPIRED: &str = "(NOT finished AND (( (white_id IS NULL OR black_id IS NULL) AND created_at <= clock_timestamp() - interval '10 minutes') OR (white_id IS NOT NULL AND black_id IS NOT NULL AND updated_at <= clock_timestamp() - interval '2 days')))";

pub async fn create_friend_room(
    pool: &Pool,
    owner: &str,
    color: &str,
    state: &str,
) -> Result<FriendRoom, sqlx::Error> {
    let id: String = sqlx::query_scalar("INSERT INTO chess_private.friend_games(creator_id,white_id,black_id,state) VALUES($1::uuid,CASE WHEN $2='white' THEN $1::uuid END,CASE WHEN $2='black' THEN $1::uuid END,$3::jsonb) RETURNING id::text")
        .bind(owner).bind(color).bind(state).fetch_one(pool).await?;
    get_friend_room(pool, &id)
        .await?
        .ok_or(sqlx::Error::RowNotFound)
}
pub async fn get_friend_room(pool: &Pool, id: &str) -> Result<Option<FriendRoom>, sqlx::Error> {
    sqlx::query_as(&format!(
        "SELECT {ROOM_COLUMNS} FROM chess_private.friend_games WHERE id=$1::uuid AND NOT {ROOM_EXPIRED}"
    ))
    .bind(id)
    .fetch_optional(pool)
    .await
}
pub async fn list_friend_rooms(pool: &Pool, user: &str) -> Result<Vec<FriendRoom>, sqlx::Error> {
    sqlx::query_as(&format!("SELECT {ROOM_COLUMNS} FROM chess_private.friend_games WHERE (white_id=$1::uuid OR black_id=$1::uuid) AND NOT finished AND NOT {ROOM_EXPIRED} ORDER BY updated_at DESC LIMIT 100"))
        .bind(user).fetch_all(pool).await
}
pub async fn lock_friend_room(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: &str,
) -> Result<Option<FriendRoom>, sqlx::Error> {
    sqlx::query_as(&format!(
        "SELECT {ROOM_COLUMNS} FROM chess_private.friend_games WHERE id=$1::uuid AND NOT {ROOM_EXPIRED} FOR UPDATE"
    ))
    .bind(id)
    .fetch_optional(&mut **tx)
    .await
}
pub async fn join_friend_room(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: &str,
    user: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE chess_private.friend_games SET white_id=CASE WHEN white_id IS NULL THEN $2::uuid ELSE white_id END, black_id=CASE WHEN white_id IS NOT NULL AND black_id IS NULL THEN $2::uuid ELSE black_id END,started_at=COALESCE(started_at,now()),revision=revision+1,updated_at=now() WHERE id=$1::uuid")
        .bind(id).bind(user).execute(&mut **tx).await?;
    Ok(())
}
pub async fn save_friend_room(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: &str,
    state: &str,
    finished: bool,
) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE chess_private.friend_games SET state=$2::jsonb,finished=$3,finished_at=CASE WHEN $3 THEN COALESCE(finished_at,now()) ELSE NULL END,takeback_requested_by=NULL,revision=revision+1,updated_at=now() WHERE id=$1::uuid")
        .bind(id).bind(state).bind(finished).execute(&mut **tx).await?;
    Ok(())
}

pub async fn set_takeback_request(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: &str,
    requester: Option<&str>,
) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE chess_private.friend_games SET takeback_requested_by=$2,revision=revision+1,updated_at=now() WHERE id=$1::uuid")
        .bind(id).bind(requester).execute(&mut **tx).await?;
    Ok(())
}

pub async fn delete_waiting_room(pool: &Pool, id: &str, user: &str) -> Result<bool, sqlx::Error> {
    let deleted = sqlx::query("DELETE FROM chess_private.friend_games WHERE id=$1::uuid AND creator_id=$2::uuid AND NOT finished AND (white_id IS NULL OR black_id IS NULL)")
        .bind(id).bind(user).execute(pool).await?;
    Ok(deleted.rows_affected() != 0)
}

pub async fn expire_friend_rooms(pool: &Pool) -> Result<Vec<String>, sqlx::Error> {
    sqlx::query_scalar(&format!(
        "DELETE FROM chess_private.friend_games WHERE {ROOM_EXPIRED} RETURNING id::text"
    ))
    .fetch_all(pool)
    .await
}

pub async fn finished_friend_rooms(
    pool: &Pool,
    user: &str,
) -> Result<Vec<FriendRoom>, sqlx::Error> {
    sqlx::query_as(&format!("SELECT {ROOM_COLUMNS} FROM chess_private.friend_games WHERE finished AND (white_id=$1::uuid OR black_id=$1::uuid) AND white_id IS NOT NULL AND black_id IS NOT NULL ORDER BY finished_at DESC NULLS LAST, id"))
        .bind(user).fetch_all(pool).await
}
