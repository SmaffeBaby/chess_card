use crate::AppState;
use axum::{
    extract::{
        Query, State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, StatusCode},
    response::Response,
};
use chess_core::GameMode;
use protocol::{ClientMessage, ServerMessage};
use serde::Deserialize;

#[derive(Deserialize)]
pub struct TrainingQuery {
    #[serde(default)]
    mode: GameMode,
}
pub async fn upgrade(
    State(state): State<AppState>,
    Query(query): Query<TrainingQuery>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Result<Response, StatusCode> {
    // Browser sockets are same-origin. Native clients may omit Origin.
    if let Some(origin) = headers.get("origin") {
        let origin = origin.to_str().map_err(|_| StatusCode::FORBIDDEN)?;
        let host = headers
            .get("host")
            .and_then(|h| h.to_str().ok())
            .ok_or(StatusCode::FORBIDDEN)?;
        if origin != format!("https://{host}") && origin != format!("http://{host}") {
            return Err(StatusCode::FORBIDDEN);
        }
    }
    Ok(ws
        .max_message_size(4096)
        .max_frame_size(4096)
        .on_upgrade(move |socket| session(socket, state, query.mode)))
}
async fn session(mut socket: WebSocket, state: AppState, mode: GameMode) {
    let id = state.games.create(mode);
    let initial = position_message(&state.games.games.get(&id).unwrap());
    if send(&mut socket, initial).await.is_err() {
        state.games.games.remove(&id);
        return;
    }
    // Each socket owns an isolated training board. No shared multiplayer commands yet.
    while let Ok(Some(message)) =
        tokio::time::timeout(std::time::Duration::from_secs(600), socket.recv()).await
    {
        let message = match message {
            Ok(m) => m,
            Err(_) => break,
        };
        let response = match message {
            Message::Text(text) => match serde_json::from_str::<ClientMessage>(&text) {
                Ok(ClientMessage::Move { uci, confirm_check }) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.play(&uci, confirm_check) {
                        Ok(None) => position_message(&board),
                        Ok(Some(confirmation)) => ServerMessage::CheckConfirmation {
                            uci,
                            forfeited_moves: confirmation.forfeited_moves,
                            reason: confirmation.reason,
                        },
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::DrawCard) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.draw_card() {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::RedrawCard) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.redraw_card() {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::ExchangeHand { cards }) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.exchange_hand(&cards) {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::PlayHandCard { card }) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.play_hand_card(card) {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::EndSeries) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.end_series() {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::Restore { role, square }) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.restore(&role, &square) {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::Reset) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    board.reset();
                    position_message(&board)
                }
                Ok(ClientMessage::Resign) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.resign_current() {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::Ping) => ServerMessage::Pong,
                Ok(ClientMessage::Seek { index }) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.seek(index) {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::Undo) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    board.undo();
                    position_message(&board)
                }
                Ok(ClientMessage::Redo) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    board.redo();
                    position_message(&board)
                }
                Ok(
                    ClientMessage::RequestTakeback
                    | ClientMessage::RespondTakeback { .. }
                    | ClientMessage::CancelTakeback,
                ) => ServerMessage::Error {
                    message: "Запрос возврата доступен в игре с другом".into(),
                },
                Err(_) => ServerMessage::Error {
                    message: "Неизвестный формат сообщения".into(),
                },
            },
            Message::Close(_) => break,
            _ => continue,
        };
        if send(&mut socket, response).await.is_err() {
            break;
        }
    }
    state.games.games.remove(&id);
}
fn position_message(board: &chess_core::Game) -> ServerMessage {
    ServerMessage::Position {
        game: board.training_view(),
    }
}
async fn send(socket: &mut WebSocket, message: ServerMessage) -> Result<(), axum::Error> {
    socket
        .send(Message::Text(
            serde_json::to_string(&message).unwrap().into(),
        ))
        .await
}
