use chess_core::CardGame;
use dashmap::DashMap;
use uuid::Uuid;
#[derive(Default)]
pub struct GameManager {
    pub games: DashMap<Uuid, CardGame>,
}
impl GameManager {
    pub fn create(&self) -> Uuid {
        let id = Uuid::new_v4();
        self.games.insert(id, CardGame::default());
        id
    }
}
