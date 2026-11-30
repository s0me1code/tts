"""FastAPI entrypoint: health, models, hardware, jobs, synthesize."""

from __future__ import annotations

import json
import queue
import threading
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from app.content import ContentError, fetch_chapter, fetch_languages, search_novels
from app.content.http import HttpError
from app.translate import TranslationError, translate_text
from app.engines import chatterbox as chatterbox_engine
from app.engines.common import AlignerNotInstalledError, UnknownVoiceError
from app.hardware import hardware_snapshot, set_force_cpu, resolve_selected, torch_device_for_backend
from app.jobs import (
    JobValidationError,
    enqueue_job,
    get_job,
    is_paused,
    list_jobs,
    pause_queue,
    remove_job,
    resume_queue,
    retry_job,
    stop_job,
    synthesize_for_model,
)
from app.meta import helper_channel, helper_version
from app.cloud_credentials import (
    clear_cloud_credentials,
    ensure_cloud_credentials_table,
    list_cloud_credential_status,
    set_cloud_credentials,
)
from app.models_registry import (
    CHATTERBOX_MODEL_ID,
    KOKORO_MODEL_ID,
    ModelNotInstalledError,
    install_model,
    list_installed,
    uninstall_model,
)
from app import playlists as playlists_api
from app import youtube_auth
from app import youtube_export
from app.caption_style import DEFAULT_STYLE, normalize_style
from app.processing_runs import (
    delete_processing_run,
    get_processing_run,
    list_processed,
    read_timeline,
    voice_speed_sec_per_1k,
)
from app.storage import (
    delete_voice_sample,
    list_processed_with_size,
    list_voice_samples,
    storage_summary,
)
from app.voice_samples import (
    VoiceSampleError,
    install_sample,
    is_installed,
    sample_path,
)

app = FastAPI(title="TTS Helper", version=helper_version())

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://tts-some1code-projects.vercel.app",
        "https://tts-gamma-peach.vercel.app",
    ],
    allow_methods=["GET", "POST", "DELETE", "PUT", "PATCH"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    ensure_cloud_credentials_table()


class InstallBody(BaseModel):
    model_id: str = Field(min_length=1)


class CloudCredentialsBody(BaseModel):
    provider: str = Field(min_length=1)
    fields: dict[str, str]


class SynthesizeBody(BaseModel):
    text: str = Field(min_length=1)
    engine_voice_id: str = Field(min_length=1)
    model_id: str = KOKORO_MODEL_ID
    word_timestamps: bool = False


class ForceCpuBody(BaseModel):
    force_cpu: bool


class JobBody(BaseModel):
    text: str = Field(min_length=1)
    voice_id: str = Field(min_length=1)
    engine_voice_id: str = Field(min_length=1)
    model_id: str = Field(min_length=1)
    source_id: str | None = None
    saved_pick_id: str | None = None
    chapter: int | None = None
    playlist_id: str | None = None
    word_timestamps: bool = False


class ContentSearchBody(BaseModel):
    adapter: dict
    query: str = Field(min_length=1)
    page: int = 1
    # Phoenix country_id / site language filter value.
    languageFilter: str | None = None


class ContentChapterBody(BaseModel):
    adapter: dict
    novelKey: str = Field(min_length=1)
    chapter: int = Field(ge=1)
    # When set (langselector / Google target), scrape then translateHtml.
    languageCode: str | None = None


class ContentLanguagesBody(BaseModel):
    adapter: dict
    novelKey: str = Field(min_length=1)
    chapter: int = Field(default=1, ge=1)


class TranslateBody(BaseModel):
    text: str = Field(min_length=1)
    languageCode: str = Field(min_length=1)


@app.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "channel": helper_channel(),
        "version": helper_version(),
    }


@app.get("/hardware")
def hardware() -> dict:
    return hardware_snapshot()


@app.put("/hardware/force-cpu")
def hardware_force_cpu(body: ForceCpuBody) -> dict:
    set_force_cpu(body.force_cpu)
    return hardware_snapshot()


@app.get("/models")
def models() -> dict[str, list[dict[str, str]]]:
    return {"installed": list_installed()}


@app.post("/models/install")
def models_install(body: InstallBody) -> StreamingResponse:
    """NDJSON progress stream, then a final `{done, path}` or `{error}` line."""
    events: queue.Queue[tuple[str, object, str]] = queue.Queue()

    def on_progress(value: float, detail: str = "") -> None:
        events.put(("progress", float(value), detail))

    def worker() -> None:
        try:
            path = install_model(body.model_id, on_progress=on_progress)
            events.put(("done", str(path), ""))
        except ValueError as exc:
            events.put(("error", str(exc), ""))
        except Exception as exc:  # noqa: BLE001 — surface to client stream
            events.put(("error", str(exc), ""))

    threading.Thread(target=worker, name=f"install-{body.model_id}", daemon=True).start()

    def generate():
        while True:
            kind, payload, detail = events.get()
            if kind == "progress":
                yield (
                    json.dumps(
                        {
                            "progress": payload,
                            "detail": detail,
                            "model_id": body.model_id,
                        }
                    )
                    + "\n"
                )
            elif kind == "done":
                yield (
                    json.dumps(
                        {
                            "done": True,
                            "path": payload,
                            "progress": 1.0,
                            "model_id": body.model_id,
                        }
                    )
                    + "\n"
                )
                break
            else:
                yield (
                    json.dumps(
                        {
                            "error": payload,
                            "model_id": body.model_id,
                        }
                    )
                    + "\n"
                )
                break

    return StreamingResponse(generate(), media_type="application/x-ndjson")


@app.delete("/models/{model_id}")
def models_uninstall(model_id: str) -> dict[str, str]:
    uninstall_model(model_id)
    return {"model_id": model_id, "status": "removed"}


@app.get("/cloud-credentials")
def cloud_credentials_status() -> dict:
    return {"providers": list_cloud_credential_status()}


@app.put("/cloud-credentials")
def cloud_credentials_put(body: CloudCredentialsBody) -> dict:
    try:
        set_cloud_credentials(body.provider, body.fields)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"provider": body.provider, "configured": True}


@app.delete("/cloud-credentials/{provider}")
def cloud_credentials_delete(provider: str) -> dict[str, str]:
    clear_cloud_credentials(provider)
    return {"provider": provider, "status": "removed"}


@app.post("/synthesize")
def synthesize_route(body: SynthesizeBody) -> dict[str, str]:
    selected = resolve_selected()
    device = torch_device_for_backend(selected["compute_backend"])
    try:
        result = synthesize_for_model(
            model_id=body.model_id,
            text=body.text,
            engine_voice_id=body.engine_voice_id,
            device=device,
            outfile_name=None,
            should_cancel=None,
            on_progress=None,
            word_timestamps=body.word_timestamps,
        )
    except ModelNotInstalledError as exc:
        raise HTTPException(
            status_code=409,
            detail={"error": "model_not_installed", "model_id": exc.model_id},
        ) from exc
    except AlignerNotInstalledError as exc:
        raise HTTPException(
            status_code=409,
            detail={"error": "aligner_not_installed", "model_id": exc.model_id},
        ) from exc
    except UnknownVoiceError as exc:
        raise HTTPException(
            status_code=400,
            detail={"error": "unknown_voice", "engine_voice_id": exc.engine_voice_id},
        ) from exc
    except JobValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "path": str(result.path),
        "timeline_path": str(result.timeline_path) if result.timeline_path else "",
    }


@app.post("/clone-voice")
async def clone_voice_route(
    reference: UploadFile = File(...),
    language: str = Form(...),
    name: str = Form(""),
    sample_text: str = Form(""),
) -> dict[str, str]:
    """Create a Chatterbox clone from a reference clip and one sample only."""
    selected = resolve_selected()
    device = torch_device_for_backend(selected["compute_backend"])
    data = await reference.read()
    if not data:
        raise HTTPException(status_code=400, detail="empty reference audio")
    try:
        result = chatterbox_engine.clone_voice(
            data,
            language_id=language,
            sample_text=sample_text.strip() or None,
            device=device,
            name_hint=name.strip() or None,
        )
    except ModelNotInstalledError as exc:
        raise HTTPException(
            status_code=409,
            detail={"error": "model_not_installed", "model_id": exc.model_id},
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except UnknownVoiceError as exc:
        raise HTTPException(
            status_code=400,
            detail={"error": "unknown_voice", "engine_voice_id": exc.engine_voice_id},
        ) from exc
    engine_voice_id = result["engine_voice_id"]
    return {
        "engine_voice_id": engine_voice_id,
        "language_id": result["language_id"],
        "model_id": CHATTERBOX_MODEL_ID,
        "sample_url": f"/clone-voice/{engine_voice_id}/sample",
        "ref_url": f"/clone-voice/{engine_voice_id}/ref",
    }


@app.get("/clone-voice/{engine_voice_id}/sample")
def clone_voice_sample(engine_voice_id: str) -> FileResponse:
    from app.paths import kind_dir

    candidate = kind_dir("audio") / f"clone-sample-{engine_voice_id}.wav"
    if not candidate.is_file():
        raise HTTPException(status_code=404, detail="sample not found")
    return FileResponse(
        path=str(candidate),
        media_type="audio/wav",
        filename=candidate.name,
    )


@app.get("/clone-voice/{engine_voice_id}/ref")
def clone_voice_ref(engine_voice_id: str) -> FileResponse:
    from app.engines.chatterbox import _ref_path

    path = _ref_path(engine_voice_id)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="ref not found")
    return FileResponse(
        path=str(path),
        media_type="audio/wav",
        filename=path.name,
    )


@app.put("/clone-voice/{engine_voice_id}/ref")
async def clone_voice_install_ref(
    engine_voice_id: str,
    reference: UploadFile = File(...),
) -> dict[str, str]:
    """Install a clone reference wav on this helper (for Kitchen synth)."""
    data = await reference.read()
    if not data:
        raise HTTPException(status_code=400, detail="empty reference audio")
    if not engine_voice_id.startswith("cb_"):
        raise HTTPException(status_code=400, detail="not a clone voice id")
    path = chatterbox_engine.ensure_ref_from_bytes(engine_voice_id, data)
    return {"engine_voice_id": engine_voice_id, "ref_path": str(path)}


@app.get("/jobs")
def jobs_list() -> dict:
    return {"jobs": list_jobs(), "paused": is_paused()}


@app.post("/jobs/pause")
def jobs_pause() -> dict:
    return {"jobs": list_jobs(), "paused": pause_queue()}


@app.post("/jobs/resume")
def jobs_resume() -> dict:
    return {"jobs": list_jobs(), "paused": resume_queue()}


@app.post("/content/search")
def content_search(body: ContentSearchBody) -> dict:
    try:
        results = search_novels(
            body.adapter,
            body.query,
            body.page,
            language_filter=body.languageFilter,
        )
    except ContentError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HttpError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"results": results}


@app.post("/content/chapter")
def content_chapter(body: ContentChapterBody) -> dict:
    try:
        return fetch_chapter(
            body.adapter,
            body.novelKey,
            body.chapter,
            language_code=body.languageCode,
        )
    except ContentError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except TranslationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HttpError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@app.post("/content/languages")
def content_languages(body: ContentLanguagesBody) -> dict:
    try:
        languages = fetch_languages(body.adapter, body.novelKey, body.chapter)
    except ContentError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HttpError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"languages": languages}


@app.post("/content/translate")
def content_translate(body: TranslateBody) -> dict:
    try:
        text = translate_text(body.text, body.languageCode)
    except TranslationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"text": text, "languageCode": body.languageCode}


@app.post("/jobs")
def jobs_create(body: JobBody) -> dict:
    try:
        return enqueue_job(
            text=body.text,
            voice_id=body.voice_id,
            engine_voice_id=body.engine_voice_id,
            model_id=body.model_id,
            source_id=body.source_id,
            saved_pick_id=body.saved_pick_id,
            chapter=body.chapter,
            playlist_id=body.playlist_id,
            word_timestamps=body.word_timestamps,
        )
    except JobValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/jobs/{job_id}")
def jobs_get(job_id: str) -> dict:
    job = get_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="job not found")
    return job


@app.get("/jobs/{job_id}/audio")
def jobs_audio(job_id: str) -> FileResponse:
    job = get_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="job not found")
    if job.get("status") != "succeeded":
        raise HTTPException(status_code=409, detail="audio not ready")
    audio_path = job.get("audio_path")
    if not isinstance(audio_path, str) or not audio_path:
        raise HTTPException(status_code=404, detail="audio not found")
    path = Path(audio_path)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="audio not found")
    return FileResponse(
        path,
        media_type="audio/wav",
        filename=path.name,
    )


@app.post("/jobs/{job_id}/stop")
def jobs_stop(job_id: str) -> dict:
    try:
        return stop_job(job_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="job not found") from exc


@app.post("/jobs/{job_id}/retry")
def jobs_retry(job_id: str) -> dict:
    try:
        return retry_job(job_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="job not found") from exc
    except JobValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/jobs/{job_id}")
def jobs_remove(job_id: str) -> dict:
    try:
        return remove_job(job_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="job not found") from exc


class PlaylistCreateBody(BaseModel):
    name: str = Field(min_length=1)


class PlaylistUpdateBody(BaseModel):
    name: str = Field(min_length=1)


class PlaylistItemBody(BaseModel):
    run_id: str = Field(min_length=1)


class PlaylistReorderBody(BaseModel):
    run_ids: list[str]


@app.get("/processed")
def processed_list(limit: int = 100) -> dict:
    return {"items": list_processed(limit=limit)}


@app.get("/processed/{run_id}")
def processed_get(run_id: str) -> dict:
    run = get_processing_run(run_id)
    if run is None or run.get("status") != "succeeded":
        raise HTTPException(status_code=404, detail="processed item not found")
    audio_path = run.get("audio_path")
    if not isinstance(audio_path, str) or not audio_path:
        raise HTTPException(status_code=404, detail="processed item not found")
    return run


@app.get("/processed/{run_id}/audio")
def processed_audio(run_id: str) -> FileResponse:
    run = get_processing_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="processed item not found")
    if run.get("status") != "succeeded":
        raise HTTPException(status_code=409, detail="audio not ready")
    audio_path = run.get("audio_path")
    if not isinstance(audio_path, str) or not audio_path:
        raise HTTPException(status_code=404, detail="audio not found")
    path = Path(audio_path)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="audio not found")
    return FileResponse(
        path,
        media_type="audio/wav",
        filename=path.name,
    )


@app.get("/processed/{run_id}/timeline")
def processed_timeline(run_id: str) -> dict:
    run = get_processing_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="processed item not found")
    timeline = read_timeline(run_id)
    if timeline is None:
        raise HTTPException(status_code=404, detail="timeline not found")
    return timeline


@app.delete("/processed/{run_id}")
def processed_delete(run_id: str) -> dict[str, str]:
    if not delete_processing_run(run_id):
        raise HTTPException(status_code=404, detail="processed item not found")
    return {"id": run_id, "status": "deleted"}


@app.get("/playlists")
def playlists_list() -> dict:
    return {"items": playlists_api.list_playlists()}


@app.post("/playlists")
def playlists_create(body: PlaylistCreateBody) -> dict:
    try:
        return playlists_api.create_playlist(name=body.name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/playlists/{playlist_id}")
def playlists_get(playlist_id: str) -> dict:
    playlist = playlists_api.get_playlist(playlist_id)
    if playlist is None:
        raise HTTPException(status_code=404, detail="playlist not found")
    items = playlists_api.list_playlist_items(playlist_id) or []
    return {**playlist, "items": items}


@app.patch("/playlists/{playlist_id}")
def playlists_update(playlist_id: str, body: PlaylistUpdateBody) -> dict:
    try:
        playlist = playlists_api.update_playlist(playlist_id, name=body.name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if playlist is None:
        raise HTTPException(status_code=404, detail="playlist not found")
    return playlist


@app.delete("/playlists/{playlist_id}")
def playlists_delete(playlist_id: str) -> dict[str, str]:
    if not playlists_api.delete_playlist(playlist_id):
        raise HTTPException(status_code=404, detail="playlist not found")
    return {"id": playlist_id, "status": "deleted"}


@app.get("/playlists/{playlist_id}/items")
def playlists_items(playlist_id: str) -> dict:
    items = playlists_api.list_playlist_items(playlist_id)
    if items is None:
        raise HTTPException(status_code=404, detail="playlist not found")
    return {"items": items}


@app.post("/playlists/{playlist_id}/items")
def playlists_add_item(playlist_id: str, body: PlaylistItemBody) -> dict:
    try:
        item = playlists_api.add_playlist_item(playlist_id, body.run_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if item is None:
        raise HTTPException(status_code=404, detail="playlist not found")
    return item


@app.delete("/playlists/{playlist_id}/items/{run_id}")
def playlists_remove_item(playlist_id: str, run_id: str) -> dict[str, str]:
    if not playlists_api.remove_playlist_item(playlist_id, run_id):
        raise HTTPException(status_code=404, detail="playlist item not found")
    return {"playlist_id": playlist_id, "run_id": run_id, "status": "removed"}


@app.put("/playlists/{playlist_id}/items")
def playlists_reorder(playlist_id: str, body: PlaylistReorderBody) -> dict:
    try:
        items = playlists_api.reorder_playlist_items(playlist_id, body.run_ids)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if items is None:
        raise HTTPException(status_code=404, detail="playlist not found")
    return {"items": items}


@app.get("/voices/{voice_id}/speed")
def voice_speed(voice_id: str, compute_backend: str | None = None) -> dict:
    speed = voice_speed_sec_per_1k(voice_id, compute_backend=compute_backend)
    return {"voice_id": voice_id, "sec_per_1k_words": speed, "compute_backend": compute_backend}


class VoiceSampleInstallBody(BaseModel):
    voice_id: str = Field(min_length=1)
    kind: str = Field(min_length=1)
    source_url: str = Field(min_length=1)


@app.get("/storage/summary")
def storage_summary_route() -> dict:
    return storage_summary()


@app.get("/storage/processed")
def storage_processed(limit: int = 100) -> dict:
    return {"items": list_processed_with_size(limit=limit)}


@app.get("/storage/voice-samples")
def storage_voice_samples() -> dict:
    return {"items": list_voice_samples()}


@app.delete("/storage/voice-samples/{voice_id}/{kind}")
def storage_delete_voice_sample(voice_id: str, kind: str) -> dict[str, str]:
    try:
        removed = delete_voice_sample(voice_id, kind)
    except VoiceSampleError as exc:
        raise HTTPException(status_code=400, detail=exc.message) from exc
    if not removed:
        raise HTTPException(status_code=404, detail="sample not installed")
    return {"voice_id": voice_id, "kind": kind, "status": "removed"}


@app.get("/voice-samples/{voice_id}/{kind}")
def voice_sample_get(voice_id: str, kind: str) -> FileResponse:
    try:
        path = sample_path(voice_id, kind)
    except VoiceSampleError as exc:
        raise HTTPException(status_code=400, detail=exc.message) from exc
    if not path.is_file():
        raise HTTPException(status_code=404, detail="sample not installed")
    return FileResponse(
        path,
        media_type="audio/mpeg",
        filename=path.name,
    )


@app.post("/voice-samples/install")
def voice_sample_install(body: VoiceSampleInstallBody) -> dict[str, str]:
    try:
        already = is_installed(body.voice_id, body.kind)
        path = install_sample(body.voice_id, body.kind, body.source_url)
    except VoiceSampleError as exc:
        raise HTTPException(status_code=400, detail=exc.message) from exc
    return {
        "status": "installed",
        "path": str(path),
        "voice_id": body.voice_id,
        "kind": body.kind,
        "cached": "true" if already else "false",
    }


class YoutubeExportBody(BaseModel):
    playlist_id: str | None = None
    run_ids: list[str] = Field(min_length=1)
    style: dict | None = None
    title: str = Field(min_length=1)
    description: str = ""


@app.get("/youtube/auth")
def youtube_auth_status() -> dict:
    return youtube_auth.auth_status()


@app.post("/youtube/auth")
def youtube_auth_start() -> dict:
    try:
        return youtube_auth.start_auth()
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/youtube/auth")
def youtube_auth_disconnect() -> dict:
    youtube_auth.disconnect()
    return youtube_auth.auth_status()


@app.get("/youtube/style-default")
def youtube_style_default() -> dict:
    return {"style": DEFAULT_STYLE}


@app.post("/youtube/exports")
def youtube_exports_create(body: YoutubeExportBody) -> dict:
    youtube_export.ensure_worker()
    try:
        style = normalize_style(body.style) if body.style is not None else None
        return youtube_export.enqueue_export(
            playlist_id=body.playlist_id,
            run_ids=body.run_ids,
            style=style,
            title=body.title,
            description=body.description,
        )
    except youtube_export.ExportValidationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/youtube/exports")
def youtube_exports_list(limit: int = 50) -> dict:
    youtube_export.ensure_worker()
    return {"items": youtube_export.list_exports(limit=limit)}


@app.get("/youtube/exports/{export_id}")
def youtube_exports_get(export_id: str) -> dict:
    youtube_export.ensure_worker()
    item = youtube_export.get_export(export_id)
    if item is None:
        raise HTTPException(status_code=404, detail="export not found")
    return item


@app.post("/youtube/exports/{export_id}/cancel")
def youtube_exports_cancel(export_id: str) -> dict:
    youtube_export.ensure_worker()
    item = youtube_export.cancel_export(export_id)
    if item is None:
        raise HTTPException(status_code=404, detail="export not found")
    return item
