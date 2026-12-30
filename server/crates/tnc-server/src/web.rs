//! Pages: the web app (web/dist, a single-page app) at `/`, the single-file simulator at `/sim/`.

use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::response::{Html, IntoResponse, Redirect, Response};
use axum::routing::get;
use axum::Router;
use tower::ServiceExt;
use tower_http::services::ServeDir;

use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/sim", get(|| async { Redirect::permanent("/sim/") }))
        .route("/sim/", get(sim))
        .route("/sim/index.html", get(sim))
        .fallback(app)
}

/// Tells bridge.js it is served by this server (API + AI proxy paths). Only this server injects it:
/// the GitHub Pages copy of the same file never sees it and stays fully standalone.
const INJECT: &str = r#"<script>window.TNC_BACKEND={api:"/api/v1",ai:"/api/ai/v1"};</script>"#;

/// The simulator page as it is sent: read, given the backend marker and compressed once for each version of the file.
/// Measured before this: every request read the 2.9 MB file and compressed it again (90 ms), and a reload fetched
/// all of it because the answer had no validator. Now the page comes from memory and a reload is a 304.
pub struct SimPage {
    /// the file's modification time and length when it was read
    stamp: (std::time::SystemTime, u64),
    plain: bytes::Bytes,
    gzip: bytes::Bytes,
    etag: HeaderValue,
}

async fn sim_page(st: &AppState) -> std::io::Result<Arc<SimPage>> {
    let meta = tokio::fs::metadata(&st.cfg.sim_file).await?;
    let stamp = (meta.modified()?, meta.len());
    if let Some(p) = st.sim_page.read().await.as_ref() {
        if p.stamp == stamp {
            return Ok(p.clone());
        }
    }
    let html = tokio::fs::read_to_string(&st.cfg.sim_file).await?;
    let page = tokio::task::spawn_blocking(move || -> std::io::Result<SimPage> {
        use sha2::Digest;
        use std::io::Write;
        let html = match html.find("</head>") {
            Some(i) => format!("{}{INJECT}{}", &html[..i], &html[i..]),
            None => format!("{INJECT}{html}"),
        };
        let mut enc = flate2::write::GzEncoder::new(Vec::with_capacity(html.len() / 3), flate2::Compression::best());
        enc.write_all(html.as_bytes())?;
        let gzip = enc.finish()?;
        let tag: String = sha2::Sha256::digest(html.as_bytes())[..8].iter().map(|b| format!("{b:02x}")).collect();
        // weak: the same tag stands for the plain and the compressed body
        let etag = HeaderValue::from_str(&format!("W/\"{tag}\"")).map_err(std::io::Error::other)?;
        Ok(SimPage { stamp, plain: html.into(), gzip: gzip.into(), etag })
    })
    .await
    .map_err(std::io::Error::other)??;
    let page = Arc::new(page);
    *st.sim_page.write().await = Some(page.clone());
    Ok(page)
}

/// If-None-Match names this tag (weak comparison: W/ is ignored), or is "*"
fn same_tag(headers: &HeaderMap, etag: &HeaderValue) -> bool {
    let bare = |s: &str| s.trim().trim_start_matches("W/").to_owned();
    let Ok(mine) = etag.to_str().map(bare) else { return false };
    headers.get_all(header::IF_NONE_MATCH).iter().filter_map(|v| v.to_str().ok()).flat_map(|v| v.split(',')).any(|t| t.trim() == "*" || bare(t) == mine)
}

/// Accept-Encoding lists gzip and does not switch it off with q=0
fn takes_gzip(headers: &HeaderMap) -> bool {
    headers.get_all(header::ACCEPT_ENCODING).iter().filter_map(|v| v.to_str().ok()).flat_map(|v| v.split(',')).any(|e| {
        let mut parts = e.split(';').map(str::trim);
        let name = parts.next().unwrap_or("");
        let off = parts.any(|p| p.strip_prefix("q=").is_some_and(|q| q.parse::<f32>().is_ok_and(|q| q == 0.0)));
        (name.eq_ignore_ascii_case("gzip") || name.eq_ignore_ascii_case("x-gzip")) && !off
    })
}

async fn sim(State(st): State<AppState>, headers: HeaderMap) -> Response {
    let page = match sim_page(&st).await {
        Ok(p) => p,
        Err(_) => {
            return (
                StatusCode::NOT_FOUND,
                format!("simulator page not found at {} — run python3 build.py in the repo root", st.cfg.sim_file.display()),
            )
                .into_response()
        }
    };
    // no-cache: the browser keeps the page but asks each time whether it is still the one (a 304 when it is)
    let mut res = if same_tag(&headers, &page.etag) {
        StatusCode::NOT_MODIFIED.into_response()
    } else if page.gzip.len() < page.plain.len() && takes_gzip(&headers) {
        ([(header::CONTENT_ENCODING, "gzip")], Html(page.gzip.clone())).into_response()
    } else {
        Html(page.plain.clone()).into_response()
    };
    let h = res.headers_mut();
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    h.insert(header::ETAG, page.etag.clone());
    if page.gzip.len() < page.plain.len() {
        h.insert(header::VARY, HeaderValue::from_static("accept-encoding"));
    }
    res
}

/// Files from web/dist; any other path gets index.html so client-side routes (/programs/…, /s/…) load.
async fn app(State(st): State<AppState>, req: Request) -> Response {
    if req.uri().path().starts_with("/api/") {
        return (StatusCode::NOT_FOUND, axum::Json(serde_json::json!({ "error": { "code": "not_found", "message": "no such API route" } }))).into_response();
    }
    let dir = &st.cfg.web_dir;
    let index = dir.join("index.html");
    if !index.exists() {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            Html(format!(
                "<!doctype html><meta charset=utf-8><title>TNC server</title><body style=\"font:15px system-ui;padding:2em\">\
                 <h1>TNC server is running</h1><p>The web app is not built at <code>{}</code>. Run <code>npm run build</code> in <code>web/</code>.</p>\
                 <p>The simulator is at <a href=\"/sim/\">/sim/</a>. The API is at <code>/api/v1</code>.</p>",
                dir.display()
            )),
        )
            .into_response();
    }
    let is_asset = req.uri().path().starts_with("/assets/");
    let res = ServeDir::new(dir).fallback(tower::service_fn({
        let index = index.clone();
        move |_req: Request| {
            let index = index.clone();
            async move {
                let body = tokio::fs::read_to_string(&index).await.unwrap_or_default();
                Ok::<_, std::convert::Infallible>(([(header::CACHE_CONTROL, "no-cache")], Html(body)).into_response())
            }
        }
    }));
    match res.oneshot(req).await {
        Ok(mut r) => {
            // Vite puts a content hash in every asset name: cache those for good
            if is_asset && r.status().is_success() {
                r.headers_mut().insert(header::CACHE_CONTROL, header::HeaderValue::from_static("public, max-age=31536000, immutable"));
            }
            r.into_response()
        }
        Err(e) => match e {},
    }
}
