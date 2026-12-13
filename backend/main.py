import ipaddress
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlparse

import aiohttp
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from config import TV_IP
from tv.connection import tv
from tv.navigation import press_button

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@asynccontextmanager
async def lifespan(app: FastAPI):
    await tv.connect()

    yield

    await tv.disconnect()


app = FastAPI(
    title="LG Web Controller",
    lifespan=lifespan
)


# Request models
class KeyboardInput(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class PointerMove(BaseModel):
    dx: int
    dy: int


# Local network restriction

@app.middleware("http")
async def local_network_only(request: Request, call_next):
    host = request.client.host if request.client else ""

    try:
        address = ipaddress.ip_address(host)

        if not (address.is_private or address.is_loopback):
            return JSONResponse(
                status_code=403,
                content={"detail": "Local network only"}
            )

    except ValueError:
        return JSONResponse(
            status_code=403,
            content={"detail": "Invalid client address"}
        )

    return await call_next(request)


# Static frontend

app.mount(
    "/static",
    StaticFiles(directory=FRONTEND_DIR),
    name="static"
)


@app.get("/")
async def index():
    return FileResponse(FRONTEND_DIR / "index.html")


# Connection

@app.get("/api/status")
async def status():
    return {
        "connected": tv.connected
    }


# Navigation

@app.post("/api/navigation/{button}")
async def navigation(button: str):
    try:
        await press_button(button)

        return {
            "success": True,
            "button": button
        }

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail=str(error)
        )


# Volume

@app.post("/api/volume/{action}")
async def volume(action: str):
    if not tv.connected:
        raise HTTPException(status_code=503, detail="TV disconnected")

    try:
        if action == "up":
            await tv.client.volume_up()

        elif action == "down":
            await tv.client.volume_down()

        else:
            raise HTTPException(status_code=400, detail="Invalid volume action")

        return {"success": True}

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error))


# Keyboard

@app.post("/api/keyboard/text")
async def keyboard(data: KeyboardInput):
    if not tv.connected:
        raise HTTPException(status_code=503, detail="TV disconnected")

    try:
        await tv.client.request(
            "com.webos.service.ime/insertText",
            {
                "text": data.text,
                "replace": False
            }
        )

        return {"success": True}

    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error))


# Applications


@app.get("/api/apps")
async def applications():
    if not tv.connected:
        raise HTTPException(status_code=503, detail="TV disconnected")

    try:
        apps = await tv.client.get_apps()

        return {
            "apps": [
                {
                    "id": app["id"],
                    "title": app.get("title", app["id"]),
                    "icon_available": bool(
                        app.get("icon") or app.get("largeIcon")
                    )
                }
                for app in (apps or [])
            ]
        }

    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error))


@app.get("/api/apps/{app_id}/icon")
async def application_icon(app_id: str):
    if not tv.connected:
        raise HTTPException(status_code=503, detail="TV disconnected")

    try:
        apps = await tv.client.get_apps()

        app = next(
            (item for item in (apps or []) if item["id"] == app_id),
            None
        )

        if not app:
            raise HTTPException(
                status_code=404,
                detail="Application not found"
            )

        icon_url = app.get("icon") or app.get("largeIcon")

        if not icon_url:
            raise HTTPException(status_code=404, detail="Icon not available")

        parsed = urlparse(icon_url)

        # Only allow resources hosted by our television.
        if parsed.hostname != TV_IP:
            raise HTTPException(status_code=403, detail="Invalid icon host")

        if parsed.port not in (3000, 3001):
            raise HTTPException(status_code=403, detail="Invalid icon port")

        if not parsed.path.startswith("/resources/"):
            raise HTTPException(status_code=403, detail="Invalid icon path")

        async with aiohttp.ClientSession() as session:
            async with session.get(
                icon_url,
                ssl=False,
                timeout=aiohttp.ClientTimeout(total=10)
            ) as response:

                if response.status != 200:
                    raise HTTPException(
                        status_code=404,
                        detail="Unable to retrieve application icon"
                    )

                image_data = await response.read()

                if not image_data.startswith(
                    (b"\x89PNG", b"\xff\xd8\xff", b"GIF8", b"RIFF")
                ):
                    raise HTTPException(
                        status_code=502,
                        detail="Invalid image data"
                    )

                media_type = (
                    "image/png" if image_data.startswith(b"\x89PNG")
                    else "image/jpeg" if image_data.startswith(b"\xff\xd8\xff")
                    else "image/gif" if image_data.startswith(b"GIF8")
                    else "image/webp"
                )

                return Response(
                    content=image_data,
                    media_type=media_type
                )

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error))


@app.post("/api/apps/{app_id}/launch")
async def launch_application(app_id: str):
    if not tv.connected:
        raise HTTPException(status_code=503, detail="TV disconnected")

    try:
        await tv.client.launch_app(app_id)

        return {
            "success": True,
            "app_id": app_id
        }

    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error))


@app.post("/api/pointer/move")
async def pointer_move(data: PointerMove):
    if not tv.connected:
        raise HTTPException(status_code=503, detail="TV disconnected")

    try:
        await tv.client.move(data.dx, data.dy)

        return {"success": True}

    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error))


@app.post("/api/pointer/click")
async def pointer_click():
    if not tv.connected:
        raise HTTPException(status_code=503, detail="TV disconnected")

    try:
        await tv.client.click()

        return {"success": True}

    except Exception as error:
        raise HTTPException(status_code=503, detail=str(error))
