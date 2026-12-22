use crate::{AppState, auth};
use axum::{
    Json,
    extract::{
        Path, State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, StatusCode},
    response::Response,
};
use chess_core::{Game, GameMode};
use database::FriendRoom;
use protocol::{ClientMessage, ServerMessage};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tokio::sync::broadcast;
use uuid::Uuid;

#[derive(Default)]
pub struct RoomHub(Mutex<HashMap<String, broadcast::Sender<()>>>);
impl RoomHub {
    fn subscribe(&self, id: &str) -> broadcast::Receiver<()> {
        self.0
            .lock()
            .unwrap()
            .entry(id.into())
            .or_insert_with(|| broadcast::channel(32).0)
            .subscribe()
    }
    fn notify(&self, id: &str) {
        if let Some(sender) = self.0.lock().unwrap().get(id) {
            let _ = sender.send(());
        }
    }
    fn cleanup(&self, id: &str) {
        let mut rooms = self.0.lock().unwrap();
        if rooms
            .get(id)
            .is_some_and(|sender| sender.receiver_count() == 0)
        {
            rooms.remove(id);
        }
    }
}
#[derive(Serialize)]
pub struct ErrorBody {
    message: String,
}
type ApiError = (StatusCode, Json<ErrorBody>);
fn error(status: StatusCode, message: &str) -> ApiError {
    (
        status,
        Json(ErrorBody {
            message: message.into(),
        }),
    )
}
fn unavailable(_: impl std::fmt::Debug) -> ApiError {
    error(
        StatusCode::SERVICE_UNAVAILABLE,
        "Не удалось загрузить игру. Попробуйте ещё раз.",
    )
}
fn pool(state: &AppState) -> Result<&database::Pool, ApiError> {
    state.db.as_ref().ok_or_else(|| unavailable(()))
}
fn valid_id(id: &str) -> Result<(), ApiError> {
    Uuid::parse_str(id)
        .map(|_| ())
        .map_err(|_| error(StatusCode::NOT_FOUND, "Игра не найдена"))
}
async fn user(state: &AppState, headers: &HeaderMap) -> Result<String, ApiError> {
    let token = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or_else(|| {
            error(
                StatusCode::UNAUTHORIZED,
                "Войдите в аккаунт, чтобы играть с другом",
            )
        })?;
    let claims = auth::verify(state, token)
        .await
        .map_err(|status| error(status, "Войдите в аккаунт ещё раз"))?;
    Uuid::parse_str(&claims.sub)
        .map_err(|_| error(StatusCode::UNAUTHORIZED, "Некорректный аккаунт"))?;
    Ok(claims.sub)
}
fn side(room: &FriendRoom, user: &str) -> Option<&'static str> {
    if room.white_id.as_deref() == Some(user) {
        Some("white")
    } else if room.black_id.as_deref() == Some(user) {
        Some("black")
    } else {
        None
    }
}
#[derive(Serialize)]
pub struct RoomInfo {
    id: String,
    mode: String,
    your_color: Option<&'static str>,
    white_name: Option<String>,
    black_name: Option<String>,
    waiting: bool,
    finished: bool,
    updated_at: String,
    started_at: Option<String>,
    finished_at: Option<String>,
    expires_at: Option<String>,
    timing_estimated: bool,
    revision: i64,
}
fn info(room: &FriendRoom, user: &str) -> RoomInfo {
    RoomInfo {
        id: room.id.clone(),
        mode: room.mode.clone(),
        your_color: side(room, user),
        white_name: room
            .white_id
            .as_ref()
            .map(|_| room.white_name.clone().unwrap_or_else(|| "Игрок".into())),
        black_name: room
            .black_id
            .as_ref()
            .map(|_| room.black_name.clone().unwrap_or_else(|| "Игрок".into())),
        waiting: room.white_id.is_none() || room.black_id.is_none(),
        finished: room.finished,
        updated_at: room.updated_at.clone(),
        started_at: room.started_at.clone(),
        finished_at: room.finished_at.clone(),
        expires_at: room.expires_at.clone(),
        timing_estimated: room.timing_estimated,
        revision: room.revision,
    }
}
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ColorChoice {
    White,
    Black,
    Random,
}
#[derive(Deserialize)]
pub struct CreateRoom {
    color: ColorChoice,
    #[serde(default)]
    mode: GameMode,
}
pub async fn create(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(request): Json<CreateRoom>,
) -> Result<Json<RoomInfo>, ApiError> {
    let user = user(&state, &headers).await?;
    let color = match request.color {
        ColorChoice::White => "white",
        ColorChoice::Black => "black",
        ColorChoice::Random => {
            if Uuid::new_v4().as_bytes()[0] & 1 == 0 {
                "white"
            } else {
                "black"
            }
        }
    };
    let game = serde_json::to_string(&Game::new(request.mode)).map_err(unavailable)?;
    let room = database::create_friend_room(pool(&state)?, &user, color, &game)
        .await
        .map_err(unavailable)?;
    Ok(Json(info(&room, &user)))
}
pub async fn list(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Vec<RoomInfo>>, ApiError> {
    let user = user(&state, &headers).await?;
    let rooms = database::list_friend_rooms(pool(&state)?, &user)
        .await
        .map_err(unavailable)?;
    Ok(Json(rooms.iter().map(|room| info(room, &user)).collect()))
}
pub async fn get(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<RoomInfo>, ApiError> {
    valid_id(&id)?;
    let id = id.to_ascii_lowercase();
    let user = user(&state, &headers).await?;
    let room = database::get_friend_room(pool(&state)?, &id)
        .await
        .map_err(unavailable)?
        .ok_or_else(|| error(StatusCode::NOT_FOUND, "Игра не найдена"))?;
    Ok(Json(info(&room, &user)))
}
pub async fn join(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Json<RoomInfo>, ApiError> {
    valid_id(&id)?;
    let id = id.to_ascii_lowercase();
    let user = user(&state, &headers).await?;
    let db = pool(&state)?;
    let mut tx = db.begin().await.map_err(unavailable)?;
    let room = database::lock_friend_room(&mut tx, &id)
        .await
        .map_err(unavailable)?
        .ok_or_else(|| error(StatusCode::NOT_FOUND, "Игра не найдена"))?;
    if side(&room, &user).is_none() {
        if room.finished || (room.white_id.is_some() && room.black_id.is_some()) {
            return Err(error(
                StatusCode::CONFLICT,
                "В этой игре уже заняты оба места",
            ));
        }
        database::join_friend_room(&mut tx, &id, &user)
            .await
            .map_err(unavailable)?;
    }
    tx.commit().await.map_err(unavailable)?;
    state.rooms.notify(&id);
    let room = database::get_friend_room(db, &id)
        .await
        .map_err(unavailable)?
        .ok_or_else(|| error(StatusCode::NOT_FOUND, "Игра не найдена"))?;
    Ok(Json(info(&room, &user)))
}
pub async fn delete(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<StatusCode, ApiError> {
    valid_id(&id)?;
    let id = id.to_ascii_lowercase();
    let user = user(&state, &headers).await?;
    if !database::delete_waiting_room(pool(&state)?, &id, &user)
        .await
        .map_err(unavailable)?
    {
        return Err(error(
            StatusCode::CONFLICT,
            "Приглашение уже истекло или игра началась. Обновите список игр.",
        ));
    }
    state.rooms.notify(&id);
    Ok(StatusCode::NO_CONTENT)
}

pub async fn profile(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<crate::profile::ProfileStats>, ApiError> {
    let user = user(&state, &headers).await?;
    let rooms = database::finished_friend_rooms(pool(&state)?, &user)
        .await
        .map_err(unavailable)?;
    let profile = tokio::task::spawn_blocking(move || crate::profile::calculate(&rooms, &user))
        .await
        .map_err(unavailable)?
        .map_err(unavailable)?;
    Ok(Json(profile))
}

pub fn start_expiration(state: AppState) {
    let Some(db) = state.db.clone() else {
        return;
    };
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(10));
        loop {
            interval.tick().await;
            match database::expire_friend_rooms(&db).await {
                Ok(ids) => {
                    for id in ids {
                        state.rooms.notify(&id);
                    }
                }
                Err(error) => tracing::warn!(%error, "room expiration failed"),
            }
        }
    });
}

pub async fn upgrade(
    State(state): State<AppState>,
    Path(id): Path<String>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Result<Response, StatusCode> {
    let id = Uuid::parse_str(&id)
        .map_err(|_| StatusCode::NOT_FOUND)?
        .to_string();
    if let Some(origin) = headers.get("origin") {
        let origin = origin.to_str().map_err(|_| StatusCode::FORBIDDEN)?;
        let host = headers
            .get("host")
            .and_then(|v| v.to_str().ok())
            .ok_or(StatusCode::FORBIDDEN)?;
        if origin != format!("https://{host}") && origin != format!("http://{host}") {
            return Err(StatusCode::FORBIDDEN);
        }
    }
    Ok(ws
        .max_message_size(8192)
        .max_frame_size(8192)
        .on_upgrade(move |socket| session(socket, state, id)))
}
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum RoomMessage {
    Authenticate {
        token: String,
    },
    Action {
        revision: i64,
        command: ClientMessage,
    },
}
async fn send_json(socket: &mut WebSocket, value: &impl Serialize) -> Result<(), axum::Error> {
    socket
        .send(Message::Text(serde_json::to_string(value).unwrap().into()))
        .await
}
async fn send_error(socket: &mut WebSocket, message: &str) -> Result<(), axum::Error> {
    send_json(
        socket,
        &ServerMessage::Error {
            message: message.into(),
        },
    )
    .await
}
fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
async fn snapshot(
    socket: &mut WebSocket,
    state: &AppState,
    id: &str,
    user: &str,
    preview: &mut Option<usize>,
) -> Result<(), ()> {
    let db = state.db.as_ref().ok_or(())?;
    let room = database::get_friend_room(db, id)
        .await
        .map_err(|_| ())?
        .ok_or(())?;
    let Some(color) = side(&room, user) else {
        return Err(());
    };
    let mut game: Game = serde_json::from_str(&room.state).map_err(|_| ())?;
    let latest = game.view().history_length;
    let can_request = game.takeback_target(color).is_some() && !room.finished;
    if preview.is_some_and(|index| index >= latest) {
        *preview = None;
    }
    if let Some(index) = *preview {
        game.seek(index).map_err(|_| ())?;
    }
    let view = game.room_view(color);
    let descriptor = info(&room, user);
    let turn = if view.fen.split_whitespace().nth(1) == Some("w") {
        "white"
    } else {
        "black"
    };
    let can_act = preview.is_none()
        && !descriptor.waiting
        && room.takeback_requested_by.is_none()
        && !descriptor.finished
        && descriptor.your_color == Some(turn);
    let mut value = serde_json::to_value(view).map_err(|_| ())?;
    value["type"] = "position".into();
    value["room"] = serde_json::to_value(&descriptor).map_err(|_| ())?;
    value["room"]["can_act"] = can_act.into();
    value["room"]["can_request_takeback"] = (preview.is_none()
        && can_request
        && !descriptor.waiting
        && room.takeback_requested_by.is_none())
    .into();
    value["room"]["takeback_requested_by"] =
        serde_json::to_value(&room.takeback_requested_by).map_err(|_| ())?;
    value["room"]["reviewing"] = preview.is_some().into();
    send_json(socket, &value).await.map_err(|_| ())
}
async fn session(mut socket: WebSocket, state: AppState, id: String) {
    // Tokens are sent in the first encrypted frame, never in URLs or access logs.
    let auth = tokio::time::timeout(Duration::from_secs(10), socket.recv()).await;
    let Ok(Some(Ok(Message::Text(text)))) = auth else {
        return;
    };
    let Ok(RoomMessage::Authenticate { token }) = serde_json::from_str(&text) else {
        let _ = send_error(&mut socket, "Сначала войдите в аккаунт").await;
        return;
    };
    let Ok(claims) = auth::verify(&state, &token).await else {
        let _ = send_error(&mut socket, "Сессия истекла. Войдите в аккаунт ещё раз.").await;
        return;
    };
    let mut updates = state.rooms.subscribe(&id);
    let mut preview = None;
    if snapshot(&mut socket, &state, &id, &claims.sub, &mut preview)
        .await
        .is_err()
    {
        let _ = send_error(
            &mut socket,
            "Игра недоступна. Сначала присоединитесь к комнате.",
        )
        .await;
    } else {
        let mut expiry = tokio::time::interval(Duration::from_secs(30));
        loop {
            if now() >= claims.exp {
                let _ = send_error(&mut socket, "Сессия истекла. Подключитесь снова.").await;
                break;
            }
            tokio::select! {
                _ = expiry.tick() => {},
                update = updates.recv() => {
                    if matches!(update, Err(broadcast::error::RecvError::Closed)) || snapshot(&mut socket, &state, &id, &claims.sub, &mut preview).await.is_err() { break; }
                },
                message = socket.recv() => {
                    let Some(Ok(message)) = message else { break; };
                    let Message::Text(text) = message else { if matches!(message, Message::Close(_)) { break; } continue; };
                    let parsed = serde_json::from_str::<RoomMessage>(&text);
                    let result = match parsed {
                        Ok(RoomMessage::Action { revision, command }) => handle(&mut socket, &state, &id, &claims.sub, &mut preview, revision, command).await,
                        _ => send_error(&mut socket, "Неизвестный формат команды").await.map_err(|_| ()),
                    };
                    if result.is_err() { break; }
                }
            }
        }
    }
    drop(updates);
    state.rooms.cleanup(&id);
}
async fn handle(
    socket: &mut WebSocket,
    state: &AppState,
    id: &str,
    user: &str,
    preview: &mut Option<usize>,
    revision: i64,
    command: ClientMessage,
) -> Result<(), ()> {
    let db = state.db.as_ref().ok_or(())?;
    let mut tx = db.begin().await.map_err(|_| ())?;
    let room = database::lock_friend_room(&mut tx, id)
        .await
        .map_err(|_| ())?
        .ok_or(())?;
    let Some(color) = side(&room, user) else {
        return send_error(socket, "Вы не участник этой игры")
            .await
            .map_err(|_| ());
    };
    let mut game: Game = serde_json::from_str(&room.state).map_err(|_| ())?;
    let latest = game.view().history_length;
    let index = match command {
        ClientMessage::Seek { index } => Some(index),
        ClientMessage::Undo => Some(preview.unwrap_or(latest).saturating_sub(1)),
        ClientMessage::Redo => Some((preview.unwrap_or(latest) + 1).min(latest)),
        _ => None,
    };
    if let Some(index) = index {
        tx.rollback().await.map_err(|_| ())?;
        if index > latest {
            return send_error(socket, "Такого шага в истории нет")
                .await
                .map_err(|_| ());
        }
        *preview = if index == latest { None } else { Some(index) };
        return snapshot(socket, state, id, user, preview).await;
    }
    if matches!(command, ClientMessage::Ping) {
        return send_json(socket, &ServerMessage::Pong)
            .await
            .map_err(|_| ());
    }
    if matches!(command, ClientMessage::Reset) {
        return send_error(socket, "Сброс доступен только в тренировке")
            .await
            .map_err(|_| ());
    }
    if matches!(
        command,
        ClientMessage::RequestTakeback
            | ClientMessage::RespondTakeback { .. }
            | ClientMessage::CancelTakeback
    ) {
        let requester = room.takeback_requested_by.as_deref();
        let change = match command {
            _ if revision != room.revision => Err("Позиция уже изменилась. Повторите действие."),
            ClientMessage::RequestTakeback
                if requester.is_none()
                    && preview.is_none()
                    && !room.finished
                    && room.white_id.is_some()
                    && room.black_id.is_some()
                    && game.takeback_target(color).is_some() =>
            {
                database::set_takeback_request(&mut tx, id, Some(color))
                    .await
                    .map_err(|_| ())?;
                Ok(())
            }
            ClientMessage::CancelTakeback if requester == Some(color) => {
                database::set_takeback_request(&mut tx, id, None)
                    .await
                    .map_err(|_| ())?;
                Ok(())
            }
            ClientMessage::RespondTakeback { accept }
                if requester.is_some_and(|other| other != color) =>
            {
                if accept {
                    if let Err(message) = game.takeback_last_move(requester.unwrap()) {
                        tx.rollback().await.map_err(|_| ())?;
                        return send_error(socket, &message).await.map_err(|_| ());
                    }
                    let saved = serde_json::to_string(&game).map_err(|_| ())?;
                    database::save_friend_room(&mut tx, id, &saved, false)
                        .await
                        .map_err(|_| ())?;
                } else {
                    database::set_takeback_request(&mut tx, id, None)
                        .await
                        .map_err(|_| ())?;
                }
                Ok(())
            }
            _ => Err("Запрос возврата сейчас недоступен"),
        };
        if let Err(message) = change {
            tx.rollback().await.map_err(|_| ())?;
            return send_error(socket, message).await.map_err(|_| ());
        }
        tx.commit().await.map_err(|_| ())?;
        state.rooms.notify(id);
        return Ok(());
    }
    let view = game.view();
    let turn = if view.fen.split_whitespace().nth(1) == Some("w") {
        "white"
    } else {
        "black"
    };
    let resigning = matches!(command, ClientMessage::Resign);
    let reason = if preview.is_some() {
        Some("Вернитесь к последней позиции, чтобы продолжить игру")
    } else if room.white_id.is_none() || room.black_id.is_none() {
        Some("Дождитесь, пока друг присоединится к игре")
    } else if room.finished {
        Some("Партия завершена")
    } else if room.takeback_requested_by.is_some() && !resigning {
        Some("Сначала решите вопрос о возврате хода")
    } else if color != turn && !resigning {
        Some("Сейчас ход соперника")
    } else if revision != room.revision {
        Some("Позиция уже изменилась. Повторите действие.")
    } else {
        None
    };
    if let Some(reason) = reason {
        tx.rollback().await.map_err(|_| ())?;
        send_error(socket, reason).await.map_err(|_| ())?;
        return snapshot(socket, state, id, user, preview).await;
    }
    let result = match command {
        ClientMessage::Resign => game.resign(color),
        ClientMessage::DrawCard => game.draw_card(),
        ClientMessage::RedrawCard => game.redraw_card(),
        ClientMessage::ExchangeHand { cards } => game.exchange_hand(&cards),
        ClientMessage::PlayHandCard { card } => game.play_hand_card(card),
        ClientMessage::EndSeries => game.end_series(),
        ClientMessage::Restore { role, square } => game.restore(&role, &square),
        ClientMessage::Move { uci, confirm_check } => match game.play(&uci, confirm_check) {
            Ok(None) => Ok(()),
            Ok(Some(confirmation)) => {
                tx.rollback().await.map_err(|_| ())?;
                return send_json(
                    socket,
                    &ServerMessage::CheckConfirmation {
                        uci,
                        forfeited_moves: confirmation.forfeited_moves,
                        reason: confirmation.reason,
                    },
                )
                .await
                .map_err(|_| ());
            }
            Err(message) => Err(message),
        },
        _ => Err("Команда недоступна в игре с другом".into()),
    };
    if let Err(message) = result {
        return send_error(socket, &message).await.map_err(|_| ());
    }
    let finished = game.view().outcome.is_some();
    let serialized = serde_json::to_string(&game).map_err(|_| ())?;
    database::save_friend_room(&mut tx, id, &serialized, finished)
        .await
        .map_err(|_| ())?;
    tx.commit().await.map_err(|_| ())?;
    state.rooms.notify(id);
    Ok(())
}
