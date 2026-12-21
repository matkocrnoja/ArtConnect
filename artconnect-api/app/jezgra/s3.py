import mimetypes
import uuid
from functools import lru_cache

import boto3
from fastapi import HTTPException, status

from app.jezgra.postavke import get_settings

@lru_cache
def get_s3():
    postavke = get_settings()
    if not postavke.s3_bucket:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "s3_nije_konfiguriran")

    tajni_kljuc = postavke.s3_secret_access_key
    return boto3.client(
        "s3",
        region_name=postavke.s3_region,
        endpoint_url=postavke.s3_endpoint_url,
        aws_access_key_id=postavke.s3_access_key_id,
        aws_secret_access_key=tajni_kljuc.get_secret_value() if tajni_kljuc else None,
    )


def get_bucket() -> str:
    get_s3()  # baca 503 ako S3 nije konfiguriran
    return get_settings().s3_bucket


def ekstenzija(mime_tip: str) -> str:
    # Kako guess_extension na win64 sustavima za content_type="image/webp" vraća None
    # napravljen je fallback koji "image/webp" rastavlja na listu ["image", "webp"] i bira
    # zadnji dio (-1.) liste - što je upravo "webp"
    return mimetypes.guess_extension(mime_tip) or "." + mime_tip.split("/")[-1]


def kljuc_datoteke_djela(
    umjetnik_id: uuid.UUID, djelo_id: uuid.UUID, datoteka_id: uuid.UUID, mime_tip: str
) -> str:
    return f"djela/{umjetnik_id}/{djelo_id}/{datoteka_id}{ekstenzija(mime_tip)}"


# privitci prilika su u istom bucketu pa mapi "prilike" (vidi datoteke_prilike u 4_prilike.sql)
def kljuc_datoteke_prilike(
    organizator_id: uuid.UUID, prilika_id: uuid.UUID, datoteka_id: uuid.UUID, mime_tip: str
) -> str:
    return f"prilike/{organizator_id}/{prilika_id}/{datoteka_id}{ekstenzija(mime_tip)}"


# privitci prijava su u istom bucketu u mapi "prijave"
def kljuc_datoteke_prijave(
    prilika_id: uuid.UUID, prijava_id: uuid.UUID, datoteka_id: uuid.UUID, mime_tip: str
) -> str:
    return f"prijave/{prilika_id}/{prijava_id}/{datoteka_id}{ekstenzija(mime_tip)}"