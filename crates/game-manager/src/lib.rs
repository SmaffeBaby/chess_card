use chess_core::Board;
use dashmap::DashMap;
use uuid::Uuid;
#[derive(Default)]
pub struct GameManager {
    pub games: DashMap<Uuid, Board>,
}
impl GameManager {
    pub fn create(&self) -> Uuid {
        let id = Uuid::new_v4();
        self.games.insert(id, Board::default());
        id
    }
}
