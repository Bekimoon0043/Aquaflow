"""Alternative launcher: ``python run.py``. Same policy as ``python main.py`` —
production mode (no reload), loopback by default, and a non-loopback bind requires
AQUAFLOW_API_TOKEN (see security/request_guard.py)."""
import multiprocessing
import os
import sys

import uvicorn

from main import app
from security.request_guard import check_bind_exposure


if __name__ == "__main__":
    multiprocessing.freeze_support()

    host = os.getenv("AQUAFLOW_HOST", "127.0.0.1")
    port = int(os.getenv("AQUAFLOW_PORT", "8000"))
    refusal = check_bind_exposure(host)
    if refusal:
        print(f"[startup] FATAL: {refusal}", file=sys.stderr, flush=True)
        raise SystemExit(2)

    uvicorn.run(
        app,
        host=host,
        port=port,
        reload=False,
        workers=1,
    )
