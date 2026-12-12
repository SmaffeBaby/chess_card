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

Перед выбором лицензии проекта учтите лицензии зависимостей: [Shakmaty](https://github.com/niklasf/shakmaty) и [Stockfish](https://github.com/official-stockfish/Stockfish) распространяются под GPL; условия нужно учитывать при распространении backend/контейнера.
