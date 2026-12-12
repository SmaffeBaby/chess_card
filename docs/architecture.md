# Архитектура

```mermaid
flowchart TD
  B[Браузер: React / TypeScript / react-chessboard]
  C[Caddy: HTTPS и WSS]
  V[Vite: dev + HMR]
  A[Rust / Axum / Tokio]
  B --> C
  C --> V
  C -->|REST / WebSocket| A
  C -->|Auth / Storage / Realtime| S[Supabase API gateway]
  A --> J[jsonwebtoken: проверка JWT]
  J -->|ES256 JWKS| S
  A --> G[Game Manager / DashMap]
  G --> L[Chess Core / Shakmaty]
  A --> D[SQLx]
  D -->|session pooler| P[(Supabase PostgreSQL)]
  S --> P
  G -. будущие очереди и Pub/Sub .-> R[(Redis: optional)]
  A -. будущий UCI worker .-> F[Stockfish]
  A -. следующий этап .-> M[Matchmaking / Clock / Rating]
```

Сплошные линии показывают подготовленные соединения и сервисы; пунктир — будущие подсистемы. Регистрация с подтверждением почты шестизначным кодом, вход и выход используют Supabase Auth. SQLx проверяет готовность базы и обслуживает закрытую очередь уведомлений о подтверждённых регистрациях. Тренировочные доски живут в памяти соединения. Игры с другом сохраняются в PostgreSQL вместе с участниками, историей и колодой.

## Ответственность Rust

| Библиотека | Ответственность |
| --- | --- |
| axum | HTTP и WebSocket маршруты |
| tokio | runtime, задачи, I/O, таймауты |
| shakmaty | правила шахмат, FEN, SAN, UCI; сейчас используется FEN/UCI |
| sqlx | PostgreSQL, pool, проверка доступности и очередь уведомлений |
| serde | типизированный JSON-протокол |
| jsonwebtoken | подпись, срок, audience, issuer и роль JWT |
| dashmap | активные изолированные тренировочные доски |
| tracing | структурированные логи |
| tower-http | HTTP tracing, CORS и статические файлы |
| utoipa | OpenAPI из кода |

Браузер обращается к API того же origin. CORS по умолчанию не разрешает чужие origin, WebSocket проверяет Origin относительно Host. `/api/me` принимает `Authorization: Bearer <access_token>`. Для ES256 сервер получает публичный JWKS из внутреннего Supabase; HS256 допускается только при явно заданном legacy secret. Проверяются `exp`, `aud=authenticated`, `iss`, `sub`, `role=authenticated`. Публичные anon/publishable ключи не являются пользовательскими access token.

`/api/ws` намеренно публичный: каждому соединению выделяется отдельная доска, доступ к чужим партиям отсутствует. Клиент отправляет `{"type":"move","uci":"e2e4"}`, `{"type":"reset"}` или `{"type":"ping"}`. Сервер возвращает `position` с FEN, `error` с сообщением или `pong`. Соединение закрывается после 10 минут без сообщений; максимальный входящий frame — 4 KiB. Подготовленный протокол не является API совместной партии.

Для multiplayer потребуется ввести серверные комнаты, проверку участника и очередности, серверные часы, идемпотентность ходов и восстановление соединения. Ходы валидирует и фиксирует Rust. Supabase Realtime пригодится для лобби, профилей и уведомлений. Redis нужен при распределённых очередях или нескольких экземплярах API; DashMap не обеспечивает общее состояние нескольких серверов.

Stockfish будет отдельным UCI worker с лимитами времени и ресурсов. Вычисления анализа не должны блокировать обработчики WebSocket. Крейт `rating` и модуль `matchmaking` пока содержат только места для реализации.
