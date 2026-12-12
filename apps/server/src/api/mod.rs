use crate::AppState;
use axum::{Json, extract::State, http::StatusCode};
use serde::Serialize;
use utoipa::{OpenApi, ToSchema};
#[derive(Serialize, ToSchema)]
pub struct Health {
    status: &'static str,
}
#[utoipa::path(get, path = "/api/health", responses((status = 200, body = Health)))]
pub async fn health() -> Json<Health> {
    Json(Health { status: "ok" })
}
#[utoipa::path(get, path = "/api/ready", responses((status = 200, description = "Configured dependencies ready"), (status = 503, description = "Database unavailable")))]
pub async fn ready(State(state): State<AppState>) -> StatusCode {
    if let Some(db) = &state.db {
        if !matches!(
            tokio::time::timeout(std::time::Duration::from_secs(3), database::ready(db)).await,
            Ok(Ok(()))
        ) {
            return StatusCode::SERVICE_UNAVAILABLE;
        }
    }
    StatusCode::OK
}
#[derive(OpenApi)]
#[openapi(
    paths(health, ready, crate::auth::me),
    components(schemas(Health)),
    info(title = "Chess Platform API", version = "0.1.0")
)]
struct ApiDoc;
pub async fn openapi() -> Json<utoipa::openapi::OpenApi> {
    Json(ApiDoc::openapi())
}
