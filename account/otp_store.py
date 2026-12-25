"""In-memory TTL OTP store (mirrors Redis verify_<token> store for SMS mock)."""
import threading
import time
from typing import Dict, Optional


class _MemoryOTPStore:
    def __init__(self):
        self._data: Dict[str, Dict[str, str]] = {}
        self._expires: Dict[str, float] = {}
        self._lock = threading.Lock()

    def _cleanup(self, key: str) -> None:
        exp = self._expires.get(key)
        if exp is not None and time.time() > exp:
            self._data.pop(key, None)
            self._expires.pop(key, None)

    def exists(self, key: str) -> bool:
        with self._lock:
            self._cleanup(key)
            return key in self._data

    def set(self, key: str, mapping: Dict[str, str], ttl_seconds: int = 120) -> None:
        with self._lock:
            self._data[key] = dict(mapping)
            self._expires[key] = time.time() + ttl_seconds

    def get(self, key: str) -> Optional[Dict[str, str]]:
        with self._lock:
            self._cleanup(key)
            entry = self._data.get(key)
            return dict(entry) if entry is not None else None

    def delete(self, key: str) -> None:
        with self._lock:
            self._data.pop(key, None)
            self._expires.pop(key, None)


otp_store = _MemoryOTPStore()
