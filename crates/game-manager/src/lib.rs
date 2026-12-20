use chess_core::{Game, GameMode};
use dashmap::DashMap;
use uuid::Uuid;
#[derive(Default)]
pub struct GameManager {
    pub games: DashMap<Uuid, Game>,
}
impl GameManager {
    pub fn create(&self, mode: GameMode) -> Uuid {
        let id = Uuid::new_v4();
        self.games.insert(id, Game::new(mode));
        id
    }
}
