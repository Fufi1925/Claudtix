import base64
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi import FastAPI
from fastapi.testclient import TestClient

from api.dependencies import get_bot
from api.routes import design


def test_large_design_upload_is_owner_only_and_bound_to_server_and_field(monkeypatch):
    owner = design.LARGE_IMAGE_ACTOR
    other = '1303627964734246944'
    assert design._image_limit(owner) == 50 * 1024 * 1024
    assert design._image_limit(other) == 8 * 1024 * 1024
    design._uploads.clear()
    edited = AsyncMock(return_value=None)
    guild = SimpleNamespace(id=123, me=SimpleNamespace(edit=edited, name='Bot'))
    bot = SimpleNamespace(get_guild=lambda guild_id: guild if guild_id == 123 else None)
    monkeypatch.setattr(design, '_db', AsyncMock(return_value=object()))
    monkeypatch.setattr(design.feature_gates, 'has_premium_access', lambda *args, **kwargs: True)
    monkeypatch.setattr(design.store, 'may_edit', AsyncMock(return_value=True))
    monkeypatch.setattr(design.store, 'get', AsyncMock(return_value={'display_name_style': dict(design.store.DEFAULT_STYLE)}))
    monkeypatch.setattr(design.store, 'save', AsyncMock(return_value={}))
    monkeypatch.setattr(design.feature_audit, 'log_action', AsyncMock())
    monkeypatch.setattr(design, '_aktuelles_aussehen', lambda *args: {})
    monkeypatch.setattr(design, '_antwort', AsyncMock(return_value={'ok': True}))
    app = FastAPI()
    @app.middleware('http')
    async def signed_actor(request, call_next):
        request.state.trusted_actor = {'service': 'bff', 'actor': request.headers.get('x-test-actor', owner)}
        return await call_next(request)
    app.include_router(design.router, prefix='/design')
    app.dependency_overrides[get_bot] = lambda: bot
    upload_id = str(uuid.uuid4())
    total = 9 * 1024 * 1024
    part = b'x' * design.CHUNK_BYTES
    data = {'actor': owner, 'upload_id': upload_id, 'field': 'avatar', 'type': 'image/gif', 'size': total,
            'index': 0, 'chunk': base64.b64encode(part).decode()}
    with TestClient(app) as client:
        assert client.post('/design/123/image-chunk', json={**data, 'actor': other}).status_code == 403
        assert client.post('/design/123/image-chunk', json=data, headers={'x-test-actor': other}).status_code == 403
        assert client.post('/design/123/image-chunk', json={**data, 'size': design.LARGE_IMAGE_BYTES + 1}).status_code == 400
        assert client.post('/design/123/image-chunk', json=data).status_code == 200
        assert client.post('/design/123/image-chunk', json=data).status_code == 400
        assert client.post('/design/123', json={'actor': owner, 'avatar': {'upload_id': upload_id}}).status_code == 400
        for index in range(1, total // len(part)):
            response = client.post('/design/123/image-chunk', json={**data, 'index': index})
            assert response.status_code == 200
        assert response.json()['complete'] is True
        assert client.post('/design/123', json={'actor': other, 'avatar': {'upload_id': upload_id}}).status_code == 400
        assert client.post('/design/123', json={'actor': owner, 'banner': {'upload_id': upload_id}}).status_code == 400
        assert client.post('/design/123', json={'actor': owner, 'avatar': {'upload_id': upload_id}}).status_code == 200
        assert edited.await_args.kwargs['avatar'] == b'x' * total
        assert upload_id not in design._uploads
        upload_id = str(uuid.uuid4())
        total = design.LARGE_IMAGE_BYTES
        for offset in range(0, total, len(part)):
            chunk = part[:min(len(part), total - offset)]
            response = client.post('/design/123/image-chunk', json={**data, 'upload_id': upload_id,
                'size': total, 'index': offset // len(part), 'chunk': base64.b64encode(chunk).decode()})
            assert response.status_code == 200
        assert response.json()['complete'] is True
        assert client.post('/design/123', json={'actor': owner, 'avatar': {'upload_id': upload_id}}).status_code == 200
        assert len(edited.await_args.kwargs['avatar']) == total
    design._uploads.clear()
