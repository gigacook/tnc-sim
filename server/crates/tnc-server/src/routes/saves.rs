//! `/saves` — the kit's save rows (gigacook kit, P1 1d) for the `tnc-server` account adapter
//! (`web/src/kit-tnc/server-adapter.ts`). Rows are only ever added: there is no update and no delete route.
//! The server stores the row as the kit sends it and sets id, user and time itself.

use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::auth::CurrentUser;
use crate::error::{ApiResult, AppError};
use crate::state::AppState;
use crate::util;

pub fn routes() -> Router<AppState> {
    Router::new().route("/saves", get(list).post(append)).route("/saves/{id}", get(load))
}

/// One row is at most 256 kB of JSON; one user at most 10,000 rows.
const MAX_ROW: usize = 256 << 10;
const MAX_ROWS: i64 = 10_000;

fn short_text(v: &Value) -> bool {
    v.as_str().is_some_and(|s| !s.trim().is_empty() && s.chars().count() <= 200)
}

/// The same checks as the kit's `checkSaveInput`; the clean row keeps only the save fields.
fn check(v: &Value) -> ApiResult<Map<String, Value>> {
    let o = v.as_object().ok_or_else(|| AppError::bad("a save is a JSON object"))?;
    let mut out = Map::new();
    for k in ["product", "scenario", "unit", "version"] {
        let f = o.get(k).unwrap_or(&Value::Null);
        if !short_text(f) {
            return Err(AppError::bad(format!("{k} must be a short text")));
        }
        out.insert(k.into(), f.clone());
    }
    let seed = o.get("seed").and_then(Value::as_i64).ok_or_else(|| AppError::bad("seed must be a whole number"))?;
    out.insert("seed".into(), json!(seed));
    o.get("score").and_then(Value::as_f64).filter(|x| x.is_finite()).ok_or_else(|| AppError::bad("score must be a number"))?;
    out.insert("score".into(), o["score"].clone());
    let ds = o.get("decisions").and_then(Value::as_array).ok_or_else(|| AppError::bad("decisions must be a list"))?;
    for d in ds {
        let ok = d.get("at").and_then(Value::as_f64).is_some_and(f64::is_finite) && d.get("kind").is_some_and(short_text);
        if !ok {
            return Err(AppError::bad("each decision needs at (a number) and kind (a text)"));
        }
    }
    out.insert("decisions".into(), Value::Array(ds.clone()));
    Ok(out)
}

fn row(id: String, user: &str, time: String, data: &str) -> ApiResult<Value> {
    let mut v: Map<String, Value> = serde_json::from_str(data)?;
    v.insert("id".into(), json!(id));
    v.insert("user".into(), json!(user));
    v.insert("time".into(), json!(time));
    Ok(Value::Object(v))
}

#[derive(Deserialize)]
struct Filter {
    product: Option<String>,
    scenario: Option<String>,
    /// `full=1`: whole rows (export); otherwise summaries
    full: Option<u8>,
}

/// Oldest first. Summaries: id, product, scenario, unit, score, time.
async fn list(State(st): State<AppState>, CurrentUser(u): CurrentUser, Query(f): Query<Filter>) -> ApiResult<Json<Vec<Value>>> {
    let rows: Vec<(String, String, String, String, String)> = sqlx::query_as(
        "SELECT id, product, scenario, data, created_at FROM saves WHERE owner_id = ? AND (? IS NULL OR product = ?) AND (? IS NULL OR scenario = ?) ORDER BY seq",
    )
    .bind(&u.id)
    .bind(&f.product)
    .bind(&f.product)
    .bind(&f.scenario)
    .bind(&f.scenario)
    .fetch_all(&st.db)
    .await?;
    let full = f.full == Some(1);
    let mut out = Vec::with_capacity(rows.len());
    for (id, _, _, data, time) in rows {
        let r = row(id, &u.id, time, &data)?;
        out.push(if full {
            r
        } else {
            json!({ "id": r["id"], "product": r["product"], "scenario": r["scenario"], "unit": r["unit"], "score": r["score"], "time": r["time"] })
        });
    }
    Ok(Json(out))
}

async fn load(State(st): State<AppState>, CurrentUser(u): CurrentUser, Path(id): Path<String>) -> ApiResult<Json<Value>> {
    let r: Option<(String, String)> = sqlx::query_as("SELECT data, created_at FROM saves WHERE owner_id = ? AND id = ?")
        .bind(&u.id)
        .bind(&id)
        .fetch_optional(&st.db)
        .await?;
    let (data, time) = r.ok_or(AppError::NotFound)?;
    Ok(Json(row(id, &u.id, time, &data)?))
}

#[derive(Deserialize)]
struct Append {
    /// set by import (a row from a save file keeps its id); a new save leaves it out
    id: Option<String>,
    time: Option<String>,
    #[serde(flatten)]
    rest: Value,
}

/// Adds one row. With `id` (import): a row this user already has is skipped, answered 200 with `skipped: true`.
async fn append(State(st): State<AppState>, CurrentUser(u): CurrentUser, Json(b): Json<Append>) -> ApiResult<(StatusCode, Json<Value>)> {
    let clean = check(&b.rest)?;
    let data = serde_json::to_string(&clean)?;
    if data.len() > MAX_ROW {
        return Err(AppError::bad("a save row is larger than 256 kB"));
    }
    let n: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM saves WHERE owner_id = ?").bind(&u.id).fetch_one(&st.db).await?;
    if n >= MAX_ROWS {
        return Err(AppError::bad("this account has 10,000 saves, the most it can hold"));
    }
    let id = match b.id {
        Some(id) if !id.trim().is_empty() && id.len() <= 64 => {
            let have: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM saves WHERE owner_id = ? AND id = ?").bind(&u.id).bind(&id).fetch_one(&st.db).await?;
            if have > 0 {
                return Ok((StatusCode::OK, Json(json!({ "id": id, "skipped": true }))));
            }
            id
        }
        Some(_) => return Err(AppError::bad("id must be a short text")),
        None => util::new_id(),
    };
    let time = b.time.filter(|t| short_text(&json!(t))).unwrap_or_else(util::now);
    sqlx::query("INSERT INTO saves (id, owner_id, product, scenario, data, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(&id)
        .bind(&u.id)
        .bind(clean["product"].as_str())
        .bind(clean["scenario"].as_str())
        .bind(&data)
        .bind(&time)
        .execute(&st.db)
        .await?;
    Ok((StatusCode::CREATED, Json(row(id, &u.id, time, &data)?)))
}
