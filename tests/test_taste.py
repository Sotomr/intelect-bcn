"""The web recommender (web/taste.js) is plain JavaScript: check it with Node when available."""

from pathlib import Path
import shutil
import subprocess

import pytest


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node")
def test_recommender_follows_saves():
    done = subprocess.run(["node", str(Path(__file__).with_name("taste_check.js"))], capture_output=True, text=True, timeout=30)
    assert done.returncode == 0, done.stderr
