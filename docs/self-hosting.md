# Self-hosting

## Supabase

Основной workflow использует [официальный Docker-набор Supabase](https://supabase.com/docs/guides/self-hosting/docker), закреплённый на `self-hosted/v0.8.6`. `scripts/supabase.py init` скачивает файлы `docker/`, вызывает официальные генераторы legacy и asymmetric ключей, меняет локальные URL и изолирует имена контейнеров.

```sh
make supabase-init
make supabase-up
make migrate
```

Runtime находится в `infra/supabase/runtime/`. Это отдельный Compose-проект `chess-supabase`; приложение — `chess-platform`. Gateway доступен на `127.0.0.1:8000`, session pooler на `127.0.0.1:5432`, transaction pooler на `127.0.0.1:6543`. Для SQLx выбран session pooler. Caddy открывает gateway по `https://localhost:8443`.

Скрипт копирует только публичный ключ в `apps/web/.env`; пароль БД и legacy JWT secret — в корневой `.env`. В браузер запрещено передавать `service_role`, Supabase secret key или пароль PostgreSQL. `VITE_*` включаются в клиентскую сборку и доступны посетителю.

Миграции исполняются через `psql` внутри `db`, каждая в своей транзакции; таблица `chess_migrations.applied` предотвращает повторный запуск. Не изменяйте уже применённую миграцию: добавляйте следующую. В `config.toml` лежит отдельная конфигурация для возможного Supabase CLI; Docker self-hosted её не читает. Не запускайте одновременно CLI и self-hosted на одних портах.

Для резервирования сохраняйте PostgreSQL штатными средствами и файлы Storage, а также секреты, конфигурацию и ключи шифрования. Проверяйте восстановление. `make supabase-down` не удаляет данные; не используйте команды удаления volumes при обычной остановке. Обновляйте закреплённый релиз отдельно, после backup и проверки release notes; повторная инициализация не является обновлением.

Для сервера используйте собственные DNS, TLS, внешние Auth URL, SMTP и правила firewall. Локальные сертификаты mkcert предназначены для разработки. Развёртывание Supabase здесь выполняется отдельным Compose-стеком, не внутри контейнера приложения.

## Production-образ приложения

```sh
docker build --target production \
  --build-arg VITE_SUPABASE_URL=https://supabase.example.com \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_KEY \
  -t chess-platform .
docker run --env-file .env.production -p 127.0.0.1:3000:3000 chess-platform
```

Создайте `.env.production` с серверными `DATABASE_URL`, `SUPABASE_INTERNAL_URL`, `SUPABASE_JWT_ISSUER`, при необходимости `SUPABASE_JWT_SECRET`. `DATABASE_URL` должен указывать на доступный серверу pooler. Для удалённой БД настройте TLS и проверку сертификата. Сборка использует npm/Cargo lockfiles; итоговый контейнер работает без root и отдаёт React SPA, API и WebSocket через один порт.

Поставьте production reverse proxy с публичным сертификатом перед `3000`, сохраняя исходный Host для WebSocket Origin-проверки. Dev Caddyfile направляет frontend на Vite и для production не подходит. Health endpoint — `/api/health`, проверка БД — `/api/ready`. Stockfish установлен в `/usr/games/stockfish`, запускающий его worker пока не написан.

### Автоматическое обновление Deckmate

Workflow `Deploy Deckmate` запускается по push в `main`. GitHub-окружение `production` хранит секрет `DECKMATE_DEPLOY_KEY` и переменную `DECKMATE_KNOWN_HOSTS`. Ключ привязан к пользователю `deckmate-deploy` на VPS и запускает только установленный `/usr/local/sbin/deckmate-deploy`.

Скрипт собирает React и Rust в один образ, применяет новые миграции, обновляет шаблоны писем и пересоздаёт сервис `app`. Caddy, Supabase и их volumes обслуживаются отдельно. При ошибке проверки готовности скрипт восстанавливает предыдущий образ приложения. Уже применённые миграции остаются в БД, поэтому миграции для автоматического деплоя должны быть совместимы с предыдущей версией приложения.

Рабочий каталог на сервере — `/opt/deckmate`. При изменении `scripts/deploy-production.sh` или логики мигратора в `scripts/supabase.py` установите соответствующую версию в `/usr/local/sbin/deckmate-deploy` или `/opt/deckmate/scripts/supabase.py` через административный доступ к VPS.

Перед выбором лицензии проекта учтите лицензии зависимостей: [Shakmaty](https://github.com/niklasf/shakmaty) и [Stockfish](https://github.com/official-stockfish/Stockfish) распространяются под GPL; условия нужно учитывать при распространении backend/контейнера.

## Регистрация и почта

Форма в шапке вызывает Supabase Auth `signUp`, затем `verifyOtp` с шестизначным кодом. Никнейм необязателен; без него профиль называется «Игрок». Пароль — от 8 символов. Подтверждение обязательно: аккаунт получает сессию после ввода кода. Код действует 600 секунд, повторная отправка разрешена через 60 секунд. Auth также ограничивает частоту запросов отправки и проверки.

Серверные `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` и `REGISTRATION_NOTIFY_EMAIL` задаются в корневом `.env` каждого окружения. Для X-Mail используйте `smtp.x-mail.ru`, порт `465`, implicit TLS и полный адрес ящика `info@deckmate.ru` в качестве логина. В `SMTP_PASS` укажите пароль этого ящика. После изменения в локальном окружении:

```sh
python3 scripts/supabase.py configure-mail
python3 scripts/supabase.py migrate
docker compose --project-name chess-supabase --project-directory infra/supabase/runtime up -d --no-deps templates-server auth
docker compose up -d --no-deps --force-recreate server
```

На VPS обновите `/opt/deckmate/.env`, выполните `python3 scripts/supabase.py configure-mail` и перезапустите `auth` той же командой, что и локально. Перечитайте конфигурацию приложения командой `docker compose -f compose.production.yml up -d --no-deps --force-recreate app`.

Дополнение `infra/supabase/auth.compose.yml` подключается через `COMPOSE_FILE` в runtime `.env`. Оно настраивает код и приватный HTTP-сервис шаблонов; письмо находится в `supabase/templates/confirmation.html`. Конфигурация `supabase/config.toml` относится к отдельному CLI workflow.

Миграция `202612120002_registration_notifications.sql` создаёт профиль и запись в закрытой очереди только при первом подтверждении почты. Получатель уведомления задаётся `REGISTRATION_NOTIFY_EMAIL`. Rust проверяет очередь каждые 10 секунд, отправляет никнейм, e-mail и время подтверждения. Пароли, коды и токены в уведомление не входят. При ошибке используется повторная отправка с увеличением задержки; очередь сохраняется при перезапуске сервера. Доставка SMTP имеет семантику «как минимум один раз»: при сбое после принятия письма SMTP-сервером возможен повтор с тем же Message-ID.

Таблица `chess_private.registration_notifications` недоступна `anon` и `authenticated`. В ней `sent_at` означает принятие письма SMTP-сервером, а не прочтение или попадание во входящие. Статус можно проверить SQL-запросом без вывода адресов и содержимого писем:

```sql
select count(*) filter (where sent_at is null) as pending,
       count(*) filter (where sent_at is not null) as sent
from chess_private.registration_notifications;
```

## Игры с другом

Главная содержит переходы `/training` и `/friends`. Тренировка доступна без аккаунта; создание и подключение к игре с другом требуют подтверждённого аккаунта. Создатель выбирает белых, чёрных или случайную сторону. Приглашённый участник занимает противоположное место. Ссылка комнаты имеет вид `/game/<uuid>`; ID также можно вставить на странице игр с другом.

Миграция `202612120003_friend_games.sql` хранит участников, ревизию и закрытое состояние партии в `chess_private.friend_games`. В состояние входят доска, история, захваченные фигуры, карты и состояние генератора перемешивания. Доступ через PostgREST для клиентских ролей запрещён. Серверный API возвращает только публичное представление, без порядка будущих карт и генератора.

HTTP API: `GET/POST /api/rooms`, `GET /api/rooms/{id}`, `POST /api/rooms/{id}/join`. WebSocket `/api/rooms/{id}/ws` принимает JWT первым сообщением `authenticate`, а не в URL. После входа игрок посылает `action` с текущей `revision` и командой. Сервер проверяет участника, сторону, очередь хода и ревизию под блокировкой строки PostgreSQL. Ход сохраняется до отправки обновлений обоим игрокам. История просматривается отдельно для каждого соединения; сброс общей партии и откат ходов соперника недоступны.

Комнаты сохраняются после отключения игроков и перезапуска сервера. Синхронизация WebSocket рассчитана на один процесс Rust; при горизонтальном масштабировании нужен общий канал событий между инстансами, например PostgreSQL LISTEN/NOTIFY или Redis Pub/Sub.

Проверка с временными аккаунтами: `node scripts/friends-smoke.mjs`. Скрипт проверяет выбор стороны, несколько комнат, защиту мест и очереди хода, синхронизацию, личную историю и восстановление после перезапуска сервера. В ходе проверки он перезапускает локальный сервис `server`; учётные записи и их игры удаляются после теста. Настройка тестовых подтверждённых аккаунтов выполняется в транзакции без отправки уведомлений владельцу. Для проверки интерфейса флаг `--keep` сохраняет фикстуры в `/tmp/chess-friend-fixtures.json`; после ручной проверки их нужно удалить через Admin API.

Ссылки на `localhost` открываются только на том же устройстве. Для друзей на других устройствах используйте общий HTTPS-адрес развёрнутого приложения и соответствующие Auth URL; приложение формирует приглашения на текущем origin.
