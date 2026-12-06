"""A tiny error type shared by services and routes.

Services raise AppError(message, status_code). main.py turns it into a JSON
response like {"detail": "message"}. Keeping this separate from FastAPI means
the service code can be tested without FastAPI installed.
"""
from __future__ import annotations


class AppError(Exception):
    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
