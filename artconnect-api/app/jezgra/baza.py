from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.jezgra.postavke import get_settings

settings = get_settings()
# postavljanje obaveznih parametara
engine = create_engine(
    settings.database_url.get_secret_value(),
    pool_size=settings.db_pool_size,
    max_overflow=settings.db_max_overflow,
    pool_pre_ping=True,
)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
