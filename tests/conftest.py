import os
import tempfile

# isolate the database from the real one BEFORE the API is imported
_tmp = tempfile.mkdtemp(prefix="tci-test-")
os.environ["DB_PATH"] = os.path.join(_tmp, "test.db")
os.environ["JWT_SECRET"] = "test-secret"
