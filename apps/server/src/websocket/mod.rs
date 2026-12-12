use crate::AppState;
use axum::{
    extract::{
        State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    http::{HeaderMap, StatusCode},
    response::Response,
};
use protocol::{ClientMessage, ServerMessage};
pub async fn upgrade(
    State(state): State<AppState>,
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
        .on_upgrade(move |socket| session(socket, state)))
}
async fn session(mut socket: WebSocket, state: AppState) {
    let id = state.games.create();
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
                Ok(ClientMessage::Move { uci }) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    match board.play(&uci) {
                        Ok(()) => position_message(&board),
                        Err(message) => ServerMessage::Error { message },
                    }
                }
                Ok(ClientMessage::Reset) => {
                    let mut board = state.games.games.get_mut(&id).unwrap();
                    *board = Default::default();
                    position_message(&board)
                }
                Ok(ClientMessage::Ping) => ServerMessage::Pong,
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
fn position_message(board: &chess_core::Board) -> ServerMessage {
    ServerMessage::Position {
        fen: board.fen(),
        legal_moves: board.legal_moves(),
        can_undo: board.can_undo(),
        can_redo: board.can_redo(),
    }
}
async fn send(socket: &mut WebSocket, message: ServerMessage) -> Result<(), axum::Error> {
    socket
        .send(Message::Text(
            serde_json::to_string(&message).unwrap().into(),
        ))
        .await
}
