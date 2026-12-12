pub type Pool = sqlx::PgPool;
use sqlx::{PgPool, postgres::PgPoolOptions};
pub fn pool(url: &str) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new().max_connections(10).connect_lazy(url)
}
pub async fn ready(pool: &PgPool) -> Result<(), sqlx::Error> {
    sqlx::query("SELECT 1").execute(pool).await?;
    Ok(())
}
