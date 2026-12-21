from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import rute as auth
from app.datoteke import rute as datoteke
from app.jezgra.baza import get_db
from app.jezgra.middleware import setup_cors, setup_session
from app.portfolio import art
from app.portfolio import rute as portfolio
from app.prijave import rute as prijave
from app.prilike import rute as prilike
from app.profili import organizatori, umjetnici
from app.sifrarnici import podrucja

app = FastAPI(title="ArtConnect API")
setup_cors(app)
setup_session(app)
app.include_router(auth.router)
app.include_router(art.router)
app.include_router(podrucja.router)
app.include_router(datoteke.router)
app.include_router(umjetnici.router)
app.include_router(organizatori.router)
app.include_router(portfolio.router)
app.include_router(prilike.router)
app.include_router(prijave.router)

# testne rute za provjeru povezanosti sa backendom / bazom
@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/health/db")
def health_db(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"db": "ok"}
