# Adventskalender (Swedish for _advent calendar_)
[![Build and test backend](https://github.com/flying7eleven/adventskalender/actions/workflows/build_backend.yml/badge.svg)](https://github.com/flying7eleven/adventskalender/actions/workflows/build_backend.yml)
[![Build and test frontend](https://github.com/flying7eleven/adventskalender/actions/workflows/build_frontend.yml/badge.svg)](https://github.com/flying7eleven/adventskalender/actions/workflows/build_frontend.yml)
[![MIT License](http://img.shields.io/badge/license-MIT-9370d8.svg?style=flat)](http://opensource.org/licenses/MIT)

This repository contains a quite simple setup for running a raffle for the first twenty-four days of
december (advent calender-like). Therefore, a list of names is stored in a database from which a
number of people are randomly selected for a day as winners.

## Building and running it locally
1. Build the backend container by going into the root directory of the repository and typing the following command: `docker buildx build -f adventskalender-backend/Dockerfile -t adventskalender-backend:local .`
2. Build the frontend container by going into the root directory of the repository and typing the following command: `docker buildx build -t adventskalender-frontend:local adventskalender-frontend`
3. Type `docker-compose up -d` for stating up the debug database and the backend which connects to it
4. Import `adventskalender-backend/example_data.sql` to the database used by the backend

## Running the tests
The backend tests start their own PostgreSQL container, so Docker must be running before calling `cargo test` in `adventskalender-backend`.

## Authenticate against the backend
The backend answers a successful login, a refresh and `GET /v1/auth/me` with the username, the role and the remaining token lifetime in seconds, and returns the token as the HTTP-only cookie `auth_token`; only this cookie is accepted, an `Authorization` header is ignored. The token is valid for one hour and can be refreshed until the session reaches its absolute lifetime of 12 hours after the original login, which also bounds a single token.

A logout and a password change end all sessions of the user: every token carries the id and the session epoch of its user, and both bump the epoch, so all previously issued tokens are rejected, also on refresh. A logout with a token which is already past its expiry, but still within the 5 second validation leeway, only removes the cookie and keeps the other sessions. A token is also rejected once its user was deleted, even if a new user with the same name was created. The session which changed the password receives a new cookie and stays logged in.

Usernames longer than 64 characters are rejected with `400 Bad Request`, and new passwords longer than 72 bytes (the bcrypt limit) are refused. A login accepts longer existing passwords, of which bcrypt only checks the first 72 bytes. JSON request bodies are limited to 16 KiB. Logins are rate limited to 5 attempts per client IP and 20 attempts per username within 15 minutes; IPv6 clients are grouped by their /64 prefix. The limiter tracks at most 100,000 keys; when it is full and no entry has expired, logins with untracked keys are rate limited until entries expire.

Store the cookie in a cookie jar and pass that jar to all following requests:
```shell
curl --cookie-jar cookies.txt --header "Content-Type: application/json" --request POST --data '{"username":"demouser","password":"demopassword"}' http://localhost:5479/v1/auth/token
curl --cookie cookies.txt http://localhost:5479/v1/participants/count
```

## Roles
Every user is either a `drawer` or an `admin`. Drawers pick, edit and remove winners and change their own password. Admins can do the same and additionally configure the raffle and manage users; admin routes answer `403 Forbidden` for drawers. The role is not part of the token but read on every request, so a role change applies to existing sessions immediately. Users created without a role are drawers.

## User management
Admins manage users with `GET /v1/users`, `POST /v1/users` (body `{"username", "password", "role"}`), `PUT /v1/users/<id>/role` (`{"role"}`), `PUT /v1/users/<id>/password` (`{"password"}`) and `PUT /v1/users/<id>/active` (`{"active"}`). New passwords follow the rules of a password change. Users are never deleted, since winners and audit entries reference them: a deactivated user cannot log in, and deactivating or resetting the password ends all sessions of the user. The last active admin cannot be demoted or deactivated, and admins neither deactivate themselves nor reset their own password here (they change it in the settings, which keeps their session); rejected requests answer with a JSON body `{"reason": "..."}`.

## Winner limits
Each advent day allows 0 to 26 winners; 0 means that no winners are drawn on that day, and the packages of a day are the letters A up to its number of winners. Picks and package selections beyond that are rejected; winners of earlier years keep all letters A to Z. Days without an own number use the default, which starts at 8. `GET /v1/winner-limits` lists the default and the effective number of every advent day of the current year for every user. Admins change them with `PUT /v1/winner-limits/default`, `PUT /v1/winner-limits/days/<YYYY-MM-DD>` (both with the body `{"max_winners": <n>}`) and `DELETE /v1/winner-limits/days/<YYYY-MM-DD>`, which returns a day to the default. A change which would leave a day with more winners than it allows, or with a package beyond its letters, is rejected with `409 Conflict`.

## Create a password hash for database users
The application uses bcrypt with a cost factor of 10 to hash passwords. Admins create users and reset passwords in the application; the database is only needed to create the first admin or to regain access without one. Both need a bcrypt hash.

### Using Python
```shell
python3 -c "import bcrypt; print(bcrypt.hashpw(b'your_password_here', bcrypt.gensalt(rounds=10)).decode())"
```

If bcrypt is not installed, install it first:
```shell
pip3 install bcrypt
```

### Using htpasswd (if available)
```shell
htpasswd -nbB -C 10 username your_password_here | cut -d: -f2
```

### Example
To create an admin with username `admin` and password `SecurePassword123` (leave out the role for a drawer):
```shell
# Generate the hash
python3 -c "import bcrypt; print(bcrypt.hashpw(b'SecurePassword123', bcrypt.gensalt(rounds=10)).decode())"

# Insert into database (example output: $2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy)
psql -h localhost -U adventskalender -d adventskalender -c \
  "INSERT INTO users (username, password_hash, role) VALUES ('admin', '\$2b\$10\$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'admin');"
```

To set a new password for an existing user, also bump the session epoch, so that all sessions of the user end like after a password change in the application:
```shell
psql -h localhost -U adventskalender -d adventskalender -c \
  "UPDATE users SET password_hash = '\$2b\$10\$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', session_epoch = session_epoch + 1 WHERE username = 'admin';"
```

**Note**: The example hash above is for demonstration only. Always generate a fresh hash for your actual password.

## Reverse proxy requirement in production
The backend takes the client IP for the login rate limit from the `X-Real-IP` header (via Rocket's `client_ip()`). In production, the backend must therefore only be reachable through the nginx of the frontend container, which proxies `/api/` and `/.well-known/` to the backend and sets this header, since otherwise clients could spoof their IP and bypass the rate limit.

The frontend container runs behind an outer reverse proxy which terminates TLS. This outer proxy must append the client IP to the `X-Forwarded-For` header (e.g. nginx `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`). The frontend nginx trusts `X-Forwarded-For` only from the peers listed in the environment variable `NGINX_TRUSTED_PROXIES`, takes the rightmost address outside this list as the client IP and passes it to the backend as `X-Real-IP`. For any other peer, the peer address itself is the client IP. The outer proxy must therefore reach the frontend container from a listed address, and clients must not reach the frontend container directly from a listed address, since they could spoof `X-Forwarded-For`.

`NGINX_TRUSTED_PROXIES` takes IP addresses and CIDR ranges separated by spaces or commas (e.g. `NGINX_TRUSTED_PROXIES=172.18.0.0/16`); the container refuses to start if an entry is neither. If the variable is unset, the frontend nginx trusts the loopback and private ranges `127.0.0.1`, `::1`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` and `fc00::/7`. Clients often sit in exactly these ranges, so narrow the list to the address or network from which the outer proxy reaches the frontend container. If the variable is set but empty, the frontend nginx trusts no peer, as in the local `docker-compose.yml` which has no outer proxy.

## Local diesel usage
For running `diesel` commands locally, create the configuration file first: `cp adventskalender-backend/.env.example adventskalender-backend/.env`.

## Backend configuration
The backend reads its configuration from environment variables and refuses to start if a required variable is missing or empty, or if a value is invalid.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `ADVENTSKALENDER_API_HOST` | yes | – | Base URL of the API without a path (e.g. `https://adventskalender.example.com`). It is the issuer of the tokens and the base of the advertised OpenID configuration and JWKS URL. |
| `ADVENTSKALENDER_DB_CONNECTION` | yes | – | PostgreSQL connection URL (e.g. `postgres://user:password@host/adventskalender`). |
| `ADVENTSKALENDER_TOKEN_AUDIENCE` | yes | – | Comma-separated audience of the issued tokens (whitespace around entries is ignored); incoming tokens must carry one of them. |
| `ADVENTSKALENDER_CORS_ORIGINS` | yes | – | Comma-separated origins (scheme, host and port, e.g. `https://adventskalender.example.com`) which may call the API. |
| `ADVENTSKALENDER_HEALTHCHECK_IO_PROJECT` | no | – | UUID of the healthchecks.io check which the health endpoint pings. Unset or empty disables the pings; any other value which is not a UUID prevents the start. |
| `ADVENTSKALENDER_COOKIE_SECURE` | no | `true` | `true` or `false`; whether the `auth_token` cookie carries the `Secure` attribute. Set it to `false` only for local setups served over plain HTTP. |
| `ADVENTSKALENDER_KEY_FILE_PATH` | no | `/data/adventskalender_ed25519.key` | Location of the token signing key, see below. |
| `ADVENTSKALENDER_LOGGING_LEVEL` | no | `info` | One of `trace`, `debug`, `info`, `warn` or `error`. |

`ADVENTSKALENDER_CORS_ORIGINS` doubles as the CSRF protection: the backend rejects every request whose `Origin` header is not listed with `403 Forbidden`. Browsers send `Origin` also on same-origin `POST`, `PUT` and `DELETE` requests, so the list must contain the public origin under which the frontend is served, otherwise the login and every change fail.

Release builds of the backend send `Strict-Transport-Security: max-age=31536000` on every response, without `includeSubDomains` and `preload`.

## Token signing key
The backend signs its tokens with an Ed25519 key in the PKCS#8 DER format stored at `ADVENTSKALENDER_KEY_FILE_PATH`. Only if the file does not exist, the backend generates a new key on startup and stores it there with permissions for the owner only; the key is written to a temporary file next to it and renamed into place, so an interrupted start never leaves a partial key behind. If the file exists but cannot be read or does not contain a valid key (e.g. a PEM file or wrong permissions), the backend refuses to start and leaves the file untouched. Keep the file on a persistent volume, since a new key invalidates all previously issued tokens.
