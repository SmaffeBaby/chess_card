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
