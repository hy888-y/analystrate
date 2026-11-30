from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


db = SQLAlchemy(model_class=Base)


def json_safe(v):
    """Make a value storable in a JSON column on every database: NaN/inf -> None, numpy -> Python.
    (SQLite accepts NaN inside JSON, PostgreSQL rejects it.)"""
    import math

    import numpy as np
    if isinstance(v, dict):
        return {str(k): json_safe(x) for k, x in v.items()}
    if isinstance(v, (list, tuple)):
        return [json_safe(x) for x in v]
    if isinstance(v, np.generic):
        v = v.item()
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    return v


def ensure_price_ohlc(engine) -> None:
    """Add the optional open/high/low columns to an existing `price` table (create_all never alters
    a table that already exists). Safe to run every start-up: it only adds what is missing."""
    from sqlalchemy import inspect, text
    insp = inspect(engine)
    if "price" not in insp.get_table_names():
        return
    have = {c["name"] for c in insp.get_columns("price")}
    with engine.begin() as con:
        for col in ("open_px", "high_px", "low_px"):
            if col not in have:
                con.execute(text(f"ALTER TABLE price ADD COLUMN {col} FLOAT"))
