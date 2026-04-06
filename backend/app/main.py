from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.config import get_settings
from app.database import Base, engine

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.async_database_url.startswith("sqlite"):
        import app.models  # noqa: F401 — register all models
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

        # Seed admin user if configured
        if settings.admin_email and settings.admin_password:
            from sqlalchemy import select
            from app.database import async_session
            from app.models.user import User
            from app.services.auth_service import hash_password

            async with async_session() as db:
                result = await db.execute(select(User).where(User.email == settings.admin_email))
                if not result.scalar_one_or_none():
                    admin = User(
                        email=settings.admin_email,
                        password_hash=hash_password(settings.admin_password),
                        name=settings.admin_name,
                    )
                    db.add(admin)
                    await db.commit()
    yield


app = FastAPI(title="ChooseYourAgent", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SlowAPIMiddleware)
app.state.limiter = __import__("slowapi").Limiter(key_func=__import__("slowapi.util", fromlist=["get_remote_address"]).get_remote_address)
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

from app.routers import auth, chat, conversations, models, users  # noqa: E402

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(conversations.router)
app.include_router(chat.router)
app.include_router(models.router)


@app.get("/health")
async def health():
    return {"status": "ok"}
