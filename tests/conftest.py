import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="tci-test-")
os.environ["DB_PATH"] = os.path.join(_tmp, "test.db")
os.environ["JWT_SECRET"] = "test-secret"
