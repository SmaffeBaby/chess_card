mod api;
mod auth;
mod matchmaking;
mod profile;
mod registration_mail;
mod rooms;
mod websocket;
use axum::{
    Router,
    routing::{any, get, post},
};
use game_manager::GameManager;
use std::{sync::Arc, time::Duration};
use tower_http::{
    cors::CorsLayer,
    services::{ServeDir, ServeFile},
    trace::TraceLayer,
};
use tracing_subscriber::EnvFilter;
#[derive(Clone)]
pub struct AppState {
    pub games: Arc<GameManager>,
    pub db: Option<database::Pool>,
    pub http: reqwest::Client,
    pub rooms: Arc<rooms::RoomHub>,
}
#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();
    let db = std::env::var("DATABASE_URL")
        .ok()
        .filter(|v| !v.is_empty())
        .map(|url| database::pool(&url).expect("Invalid DATABASE_URL"));
    let state = AppState {
        games: Arc::default(),
        rooms: Arc::default(),
        db,
        http: reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
            .unwrap(),
    };
    let static_dir = std::env::var("STATIC_DIR").unwrap_or_else(|_| "apps/web/dist".into());
    registration_mail::start(state.db.clone());
    rooms::start_expiration(state.clone());
    let app = Router::new()
        .route("/api/health", get(api::health))
        .route("/api/ready", get(api::ready))
        .route("/api/me", get(auth::me))
        .route("/api/openapi.json", get(api::openapi))
        .route("/api/ws", any(websocket::upgrade))
        .route("/api/rooms", get(rooms::list).post(rooms::create))
        .route("/api/rooms/{id}", get(rooms::get).delete(rooms::delete))
        .route("/api/profile", get(rooms::profile))
        .route("/api/rooms/{id}/join", post(rooms::join))
        .route("/api/rooms/{id}/ws", any(rooms::upgrade))
        .route(
            "/api/{*path}",
            any(|| async { axum::http::StatusCode::NOT_FOUND }),
        )
        .fallback_service(
            ServeDir::new(&static_dir)
                .not_found_service(ServeFile::new(format!("{static_dir}/index.html"))),
        )
        .layer(CorsLayer::new())
        .layer(TraceLayer::new_for_http())
        .with_state(state);
    let port: u16 = std::env::var("PORT")
        .unwrap_or_else(|_| "3000".into())
        .parse()
        .expect("Invalid PORT");
    let listener = tokio::net::TcpListener::bind((std::net::Ipv4Addr::UNSPECIFIED, port))
        .await
        .unwrap();
    tracing::info!(port, "server listening");
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let mut terminate =
                tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
                    .expect("SIGTERM handler");
            tokio::select! { _ = tokio::signal::ctrl_c() => {}, _ = terminate.recv() => {} }
        })
        .await
        .unwrap();
}
