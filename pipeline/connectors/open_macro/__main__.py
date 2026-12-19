import datetime as dt
import logging
import sys
from pathlib import Path

from pipeline.connectors.open_macro import download

if len(sys.argv) != 2:
    sys.exit("usage: python -m pipeline.connectors.open_macro <output dir>")
logging.basicConfig(level=logging.INFO)
if failed := download(Path(sys.argv[1]), dt.datetime.now(dt.UTC).date()):
    sys.exit(f"failed: {', '.join(failed)}")
