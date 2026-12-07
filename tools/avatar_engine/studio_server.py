"""Local interactive Web Studio UI for storyboard editing, avatar controls, cost estimation, and single-scene regeneration.

Zero external web dependencies (Python stdlib http.server).
"""

from __future__ import annotations

import json
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict
from urllib.parse import urlparse

from .avatar_profile import load_avatar_profile
from .cache_budget import estimate_storyboard_cost
from .pipeline import PROJECTS_AVATAR_DIR, generate_avatar_scenes, render_project
from .schema import load_storyboard, normalize_scene_frames, save_storyboard, validate_storyboard
from .templates import list_templates

STUDIO_HTML = """<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8"/>
<title>LeadUX Motion Avatar Studio</title>
<style>
  :root { --bg:#0B0F17; --card:#131A26; --ink:#F6F6F2; --muted:#94A3B8; --green:#15935D; --red:#DC2626; --line:#233044; }
  * { box-sizing: border-box; }
  body { margin:0; font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; background:var(--bg); color:var(--ink); }
  header { padding:18px 28px; border-bottom:1px solid var(--line); display:flex; justify-content:space-between; align-items:center; }
  h1 { font-size:20px; margin:0; }
  .badge { background:var(--green); color:#fff; padding:4px 10px; border-radius:6px; font-size:12px; font-weight:700; }
  main { display:grid; grid-template-columns: 340px 1fr; gap:20px; padding:20px 28px; max-width:1440px; margin:0 auto; }
  .panel { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:18px; }
  label { display:block; font-size:12px; color:var(--muted); margin-top:12px; margin-bottom:4px; }
  select, input[type=number], input[type=text], input[type=range] { width:100%; padding:8px 10px; background:#0D131F; color:var(--ink); border:1px solid var(--line); border-radius:8px; }
  .row { display:flex; gap:10px; align-items:center; }
  button { background:var(--green); color:#fff; border:none; border-radius:8px; padding:9px 14px; font-weight:700; cursor:pointer; }
  button.sec { background:#1E293B; }
  button.danger { background:var(--red); }
  .scene { border:1px solid var(--line); border-radius:10px; padding:14px; margin-bottom:12px; background:#0F1522; }
  .scene-head { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:8px; }
  .pill { font-size:11px; padding:3px 8px; border-radius:99px; font-weight:700; text-transform:uppercase; }
  .pill.motion { background:#1D4ED8; }
  .pill.avatar { background:#15935D; }
  .pill.hybrid { background:#9333EA; }
  .pill.sticker { background:#D97706; }
  .pill.media { background:#475569; }
  .cost-box { margin-top:14px; padding:12px; border-radius:8px; background:#0B1220; border:1px solid var(--line); font-size:13px; }
  pre { background:#090D14; padding:10px; border-radius:8px; font-size:12px; overflow:auto; max-height:180px; }
</style>
</head>
<body>
<header>
  <h1>LeadUX Motion Avatar Studio</h1>
  <span class="badge">Remotion 4 + InfiniteTalk Ready</span>
</header>
<main>
  <section class="panel">
    <h3 style="margin-top:0">Проект и настройки</h3>
    <label>Проект</label>
    <select id="projectSelect" onchange="loadProject()"></select>

    <label><input type="checkbox" id="enableAvatar"/> Использовать реалистичного аватара</label>
    <label><input type="checkbox" id="enableStickers"/> Использовать стикеры автора</label>
    <label><input type="checkbox" id="autoDirector"/> Автоматическая режиссура</label>

    <label>Доля присутствия аватара (%): <span id="ratioVal">25</span>%</label>
    <input type="range" id="avatarRatio" min="0" max="70" value="25" oninput="document.getElementById('ratioVal').textContent=this.value"/>

    <label>Провайдер / способ генерации</label>
    <select id="provider">
      <option value="local_studio_avatar">Local Studio Photo Avatar (3-state mouth, $0)</option>
      <option value="local_talking_cutout">Local Talking Cutout (WebM Alpha, $0)</option>
      <option value="local_author_video">Local Author Video + Matting ($0)</option>
      <option value="infinitetalk_wavespeed">InfiniteTalk — WaveSpeedAI API ($0.015/s)</option>
      <option value="infinitetalk_kie">InfiniteTalk — Kie.ai API ($0.015/s)</option>
      <option value="remote_worker">Remote GPU Worker (InfiniteTalk)</option>
      <option value="local_infinitetalk">Local GPU InfiniteTalk (CUDA >=12GB)</option>
      <option value="disabled">Отключить аватара</option>
    </select>

    <label>Разрешение аватара</label>
    <select id="resolution">
      <option value="480p">480p (быстрее / дешевле)</option>
      <option value="720p">720p (высокая чёткость)</option>
      <option value="1080p">1080p (нативное)</option>
    </select>

    <label>Шаблон моушен-графики</label>
    <select id="templateSelect"></select>

    <label>Удаление фона (Matting)</label>
    <select id="matting">
      <option value="auto">Auto (RVM ONNX / Passthrough / Soft Matte)</option>
      <option value="rvm_onnx">RobustVideoMatting ONNX</option>
      <option value="rembg_temporal">rembg + Temporal EMA</option>
      <option value="ffmpeg_colorkey">FFmpeg Colorkey + Despill</option>
    </select>

    <label>Лимит бюджета ($ USD)</label>
    <input type="number" id="maxBudget" step="0.1" value="2.0"/>

    <div class="cost-box" id="costBox">Загрузка оценки стоимости...</div>

    <div class="row" style="margin-top:14px">
      <button onclick="saveStoryboard()">Сохранить</button>
      <button class="sec" onclick="generateAll()">Сгенерировать аватары</button>
    </div>
    <div class="row" style="margin-top:8px">
      <button class="sec" onclick="renderVideo(true)">Превью (0.5x)</button>
      <button onclick="renderVideo(false)">Финальный рендер</button>
    </div>
    <pre id="logOut">Готово к работе.</pre>
  </section>

  <section class="panel">
    <div class="scene-head">
      <h3 style="margin:0">Редактор раскадровки (до дорогой генерации)</h3>
      <span id="metaLine" style="color:var(--muted);font-size:13px"></span>
    </div>
    <div id="scenesList"></div>
  </section>
</main>
<script>
let currentProject = null;
let currentSb = null;

async function api(path, opts={}) {
  const r = await fetch(path, opts);
  return await r.json();
}
function log(msg) { document.getElementById('logOut').textContent = typeof msg === 'string' ? msg : JSON.stringify(msg, null, 2); }

async function boot() {
  const tmpls = await api('/api/templates');
  const tSel = document.getElementById('templateSelect');
  tSel.innerHTML = tmpls.map(t => `<option value="${t.id}">${t.title_ru} (${t.id})</option>`).join('');

  const projects = await api('/api/projects');
  const pSel = document.getElementById('projectSelect');
  pSel.innerHTML = projects.map(p => `<option value="${p}">${p}</option>`).join('');
  if (projects.length) { currentProject = projects[0]; await loadProject(); }
}

async function loadProject() {
  currentProject = document.getElementById('projectSelect').value;
  if (!currentProject) return;
  currentSb = await api(`/api/projects/${currentProject}`);
  const st = currentSb.settings || {};
  document.getElementById('enableAvatar').checked = !!st.enableAvatar;
  document.getElementById('enableStickers').checked = !!st.enableStickers;
  document.getElementById('autoDirector').checked = st.autoDirector !== false;
  document.getElementById('avatarRatio').value = Math.round((st.avatarRatioTarget || 0.25) * 100);
  document.getElementById('ratioVal').textContent = document.getElementById('avatarRatio').value;
  document.getElementById('provider').value = st.avatarProvider || 'local_talking_cutout';
  document.getElementById('resolution').value = st.avatarResolution || '480p';
  document.getElementById('templateSelect').value = currentSb.template || 'educational';
  document.getElementById('maxBudget').value = st.maxBudgetUsd ?? 2.0;
  document.getElementById('metaLine').textContent = `${currentSb.format} • ${currentSb.width}×${currentSb.height} • ${currentSb.fps}fps • ${currentSb.duration}s`;
  renderScenes();
  refreshCost();
}

function renderScenes() {
  const host = document.getElementById('scenesList');
  host.innerHTML = currentSb.scenes.map((s, idx) => {
    const av = s.avatar || {};
    return `
      <div class="scene">
        <div class="scene-head">
          <div>
            <strong>${s.id}</strong> (${s.start}s – ${(s.start + s.duration).toFixed(2)}s, ${s.duration.toFixed(1)}s)
            <span class="pill ${s.type}">${s.type}</span>
          </div>
          <div class="row">
            <select onchange="changeSceneType(${idx}, this.value)" style="width:auto">
              ${['motion','avatar','hybrid','sticker','media'].map(t => `<option value="${t}" ${s.type===t?'selected':''}>${t}</option>`).join('')}
            </select>
            ${(s.type==='avatar'||s.type==='hybrid') ? `
              <select onchange="changePlacement(${idx}, this.value)" style="width:auto">
                ${['fullscreen','pip','cutout','split_screen','layered','dynamic'].map(p => `<option value="${p}" ${av.placement===p?'selected':''}>${p}</option>`).join('')}
              </select>
              <button class="sec" onclick="regenScene('${s.id}')">Перегенерировать</button>
            ` : ''}
          </div>
        </div>
        <div style="font-size:14px;margin-bottom:6px"><strong>${(s.visual||{}).headline || ''}</strong></div>
        <div style="font-size:13px;color:var(--muted)">${s.narration || ''}</div>
      </div>`;
  }).join('');
}

function changeSceneType(idx, newType) {
  const s = currentSb.scenes[idx];
  s.type = newType;
  if ((newType === 'avatar' || newType === 'hybrid') && !s.avatar) {
    s.avatar = {
      provider: document.getElementById('provider').value,
      placement: newType === 'avatar' ? 'fullscreen' : 'cutout',
      position: 'bottom-right',
      scale: newType === 'avatar' ? 1.0 : 0.5,
      removeBackground: newType === 'hybrid',
      reference: currentSb.avatarProfile || 'author',
      mood: 'explain',
      audioStart: s.start,
      audioEnd: +(s.start + s.duration).toFixed(3),
      resolution: document.getElementById('resolution').value,
      status: 'pending'
    };
  }
  renderScenes();
  refreshCost();
}

function changePlacement(idx, p) {
  const av = currentSb.scenes[idx].avatar;
  av.placement = p;
  av.removeBackground = ['cutout','layered','dynamic'].includes(p);
  renderScenes();
}

async function refreshCost() {
  const res = await api(`/api/projects/${currentProject}/estimate`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(currentSb)
  });
  document.getElementById('costBox').innerHTML =
    `Аватар-сцен: <strong>${res.total_avatar_scenes}</strong> (${res.total_avatar_sec}s)<br/>` +
    `Оценка стоимости: <strong>$${res.estimated_total_usd}</strong> / лимит $${res.max_budget_usd} ` +
    (res.within_budget ? '✅' : '<span style="color:#DC2626">ПРЕВЫШЕН ЛИМИТ</span>');
}

async function saveStoryboard() {
  currentSb.settings.enableAvatar = document.getElementById('enableAvatar').checked;
  currentSb.settings.enableStickers = document.getElementById('enableStickers').checked;
  currentSb.settings.autoDirector = document.getElementById('autoDirector').checked;
  currentSb.settings.avatarRatioTarget = Number(document.getElementById('avatarRatio').value) / 100;
  currentSb.settings.avatarProvider = document.getElementById('provider').value;
  currentSb.settings.avatarResolution = document.getElementById('resolution').value;
  currentSb.settings.maxBudgetUsd = Number(document.getElementById('maxBudget').value);
  currentSb.template = document.getElementById('templateSelect').value;
  for (const s of currentSb.scenes) {
    if (s.avatar) {
      s.avatar.provider = currentSb.settings.avatarProvider;
      s.avatar.resolution = currentSb.settings.avatarResolution;
    }
  }
  const r = await api(`/api/projects/${currentProject}`, {
    method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(currentSb)
  });
  log(r);
  refreshCost();
}

async function regenScene(sceneId) {
  await saveStoryboard();
  log(`Генерация сцены ${sceneId}...`);
  const r = await api(`/api/projects/${currentProject}/generate`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ scene_id: sceneId, force: true, matting: document.getElementById('matting').value })
  });
  log(r);
}

async function generateAll() {
  await saveStoryboard();
  log('Запуск генерации всех сцен аватара...');
  const r = await api(`/api/projects/${currentProject}/generate`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ matting: document.getElementById('matting').value })
  });
  log(r);
}

async function renderVideo(preview) {
  log(preview ? 'Рендеринг превью...' : 'Финальный рендер...');
  const r = await api(`/api/projects/${currentProject}/render`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ preview })
  });
  log(r);
}

boot();
</script>
</body>
</html>
"""


class StudioHandler(BaseHTTPRequestHandler):
    def _send_json(self, obj: Any, status: int = 200) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> Dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path in ("/", "/index.html"):
            body = STUDIO_HTML.encode("utf-8")
            self.send_response(HTTPStatus.OK)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if parsed.path == "/api/templates":
            self._send_json(list_templates())
            return

        if parsed.path == "/api/profile":
            p = load_avatar_profile()
            self._send_json({"profile_id": p.profile_id, "display_name": p.display_name, "validation": p.validate_assets()})
            return

        if parsed.path == "/api/projects":
            PROJECTS_AVATAR_DIR.mkdir(parents=True, exist_ok=True)
            names = sorted(d.name for d in PROJECTS_AVATAR_DIR.iterdir() if d.is_dir() and (d / "storyboard.json").exists())
            self._send_json(names)
            return

        if parsed.path.startswith("/api/projects/"):
            pid = parsed.path.split("/")[3]
            sb_path = PROJECTS_AVATAR_DIR / pid / "storyboard.json"
            if not sb_path.exists():
                self._send_json({"error": "Not found"}, 404)
                return
            self._send_json(load_storyboard(sb_path))
            return

        self._send_json({"error": "Unknown route"}, 404)

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/projects/"):
            pid = parsed.path.split("/")[3]
            sb = self._read_json()
            sb = normalize_scene_frames(sb)
            ok, errs, warns = validate_storyboard(sb)
            sb["validation"] = {"valid": ok, "errors": errs, "warnings": warns}
            save_storyboard(sb, PROJECTS_AVATAR_DIR / pid / "storyboard.json")
            self._send_json({"saved": True, "validation": sb["validation"]})
            return
        self._send_json({"error": "Unknown route"}, 404)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        parts = [p for p in parsed.path.split("/") if p]
        if len(parts) == 4 and parts[0] == "api" and parts[1] == "projects":
            pid, action = parts[2], parts[3]
            body = self._read_json()
            if action == "estimate":
                self._send_json(estimate_storyboard_cost(body))
                return
            if action == "generate":
                res = generate_avatar_scenes(
                    pid,
                    only_scene_id=body.get("scene_id"),
                    force_regenerate=bool(body.get("force", False)),
                    matting_backend=body.get("matting", "auto"),
                )
                self._send_json(res)
                return
            if action == "render":
                res = render_project(pid, preview=bool(body.get("preview", True)))
                self._send_json(res)
                return
        self._send_json({"error": "Unknown route"}, 404)


def run_studio_server(host: str = "127.0.0.1", port: int = 8765) -> None:
    server = ThreadingHTTPServer((host, port), StudioHandler)
    print(f"LeadUX Motion Avatar Studio running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
