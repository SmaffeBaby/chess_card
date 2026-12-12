use crate::AppState;
use axum::{
    Json,
    extract::State,
    http::{HeaderMap, StatusCode},
};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header, jwk::JwkSet};
use serde::{Deserialize, Serialize};
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Claims {
    pub sub: String,
    pub exp: u64,
    pub role: String,
}
#[utoipa::path(get, path = "/api/me", responses((status = 200, description = "Verified user claims"), (status = 401, description = "Invalid token"), (status = 503, description = "Auth not configured or unavailable")), params(("Authorization" = String, Header, description = "Bearer access token")))]
pub async fn me(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Json<Claims>, StatusCode> {
    let token = headers
        .get("authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or(StatusCode::UNAUTHORIZED)?;
    let claims = verify(&state, token).await?;
    Ok(Json(claims))
}
pub(crate) async fn verify(state: &AppState, token: &str) -> Result<Claims, StatusCode> {
    let invalid = StatusCode::UNAUTHORIZED;
    let header = decode_header(token).map_err(|_| invalid)?;
    let key = match header.alg {
        Algorithm::HS256 => {
            let secret = std::env::var("SUPABASE_JWT_SECRET")
                .ok()
                .filter(|s| !s.is_empty())
                .ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
            DecodingKey::from_secret(secret.as_bytes())
        }
        Algorithm::ES256 => {
            let url = std::env::var("SUPABASE_INTERNAL_URL")
                .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
            let jwks: JwkSet = state
                .http
                .get(format!(
                    "{}/auth/v1/.well-known/jwks.json",
                    url.trim_end_matches('/')
                ))
                .send()
                .await
                .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?
                .error_for_status()
                .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?
                .json()
                .await
                .map_err(|_| StatusCode::SERVICE_UNAVAILABLE)?;
            let jwk = jwks
                .find(header.kid.as_deref().ok_or(invalid)?)
                .ok_or(invalid)?;
            DecodingKey::from_jwk(jwk).map_err(|_| invalid)?
        }
        _ => return Err(invalid),
    };
    let issuer = std::env::var("SUPABASE_JWT_ISSUER")
        .ok()
        .filter(|v| !v.is_empty())
        .ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
    decode_claims(token, &key, header.alg, &issuer)
}
fn decode_claims(
    token: &str,
    key: &DecodingKey,
    algorithm: Algorithm,
    issuer: &str,
) -> Result<Claims, StatusCode> {
    let invalid = StatusCode::UNAUTHORIZED;
    let mut validation = Validation::new(algorithm);
    validation.set_audience(&["authenticated"]);
    validation.set_issuer(&[issuer]);
    validation.set_required_spec_claims(&["exp", "sub", "aud", "iss"]);
    let claims = decode::<Claims>(token, key, &validation)
        .map_err(|_| invalid)?
        .claims;
    if claims.role != "authenticated" || claims.sub.is_empty() {
        return Err(invalid);
    }
    Ok(claims)
}

#[cfg(test)]
mod tests {
    use super::*;
    use jsonwebtoken::{EncodingKey, Header, encode};
    use serde_json::json;
    fn token(overrides: serde_json::Value, secret: &[u8]) -> String {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_secs();
        let mut claims = json!({"sub":"test-user","exp":now+3600,"iss":"https://localhost:8443","aud":"authenticated","role":"authenticated"});
        for (k, v) in overrides.as_object().unwrap() {
            claims[k] = v.clone();
        }
        encode(
            &Header::new(Algorithm::HS256),
            &claims,
            &EncodingKey::from_secret(secret),
        )
        .unwrap()
    }
    #[test]
    fn rejects_wrong_signature_expiry_issuer_audience_and_role() {
        let key = DecodingKey::from_secret(b"test-secret");
        let check = |t: &str| decode_claims(t, &key, Algorithm::HS256, "https://localhost:8443");
        assert!(check(&token(json!({}), b"test-secret")).is_ok());
        assert!(check(&token(json!({}), b"wrong-secret")).is_err());
        for bad in [
            json!({"exp":1}),
            json!({"iss":"https://other"}),
            json!({"aud":"anon"}),
            json!({"role":"service_role"}),
            json!({"sub":""}),
        ] {
            assert!(check(&token(bad, b"test-secret")).is_err());
        }
    }
}
