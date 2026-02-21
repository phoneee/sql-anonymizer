"""
Integration tests for CLI tool (sql_anonymizer/cli.py)

Tests all CLI commands: anonymize, deanonymize, batch, validate, dialects
"""

import json
import pytest
import tempfile
from pathlib import Path
import subprocess
import sys


@pytest.fixture
def temp_dir():
    """Create temporary directory for test files"""
    with tempfile.TemporaryDirectory() as tmpdir:
        yield Path(tmpdir)


@pytest.fixture
def sample_sql():
    """Sample SQL query for testing"""
    return """
    SELECT customer_id, customer_name, email
    FROM customers
    WHERE region = 'US'
    """


@pytest.fixture
def sample_mappings():
    """Sample mappings dictionary"""
    return {
        "tables": {"customers": "anon_0"},
        "columns": {
            "customer_id": "anon_1",
            "customer_name": "anon_2",
            "email": "anon_3",
            "region": "anon_4"
        }
    }


class TestCLIAnonymize:
    """Test sql-anon anonymize command"""

    def test_anonymize_file(self, temp_dir, sample_sql):
        """Test anonymizing a SQL file"""
        # Setup
        input_file = temp_dir / "query.sql"
        output_file = temp_dir / "anonymized.sql"
        mappings_file = temp_dir / "mappings.json"

        input_file.write_text(sample_sql)

        # Execute
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "anonymize", str(input_file),
             "-o", str(output_file),
             "-m", str(mappings_file)],
            capture_output=True,
            text=True
        )

        # Verify
        assert result.returncode == 0
        assert output_file.exists()
        assert mappings_file.exists()

        # Check anonymized content
        anonymized = output_file.read_text()
        assert "anon_" in anonymized
        assert "customers" not in anonymized.lower()
        assert "customer_id" not in anonymized

        # Check mappings
        mappings = json.loads(mappings_file.read_text())
        assert "tables" in mappings
        assert "columns" in mappings

    def test_anonymize_with_dialect(self, temp_dir, sample_sql):
        """Test anonymizing with specific dialect"""
        input_file = temp_dir / "query.sql"
        output_file = temp_dir / "anonymized.sql"

        input_file.write_text(sample_sql)

        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "anonymize", str(input_file),
             "-o", str(output_file),
             "-d", "spark"],
            capture_output=True,
            text=True
        )

        assert result.returncode == 0
        assert output_file.exists()

    def test_anonymize_stdin(self, sample_sql):
        """Test anonymizing from stdin"""
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "anonymize", "-"],
            input=sample_sql,
            capture_output=True,
            text=True
        )

        assert result.returncode == 0
        assert "anon_" in result.stdout

    def test_anonymize_verbose(self, temp_dir, sample_sql):
        """Test verbose output with statistics"""
        input_file = temp_dir / "query.sql"
        output_file = temp_dir / "anonymized.sql"

        input_file.write_text(sample_sql)

        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "anonymize", str(input_file),
             "-o", str(output_file),
             "-v"],
            capture_output=True,
            text=True
        )

        assert result.returncode == 0
        assert "Statistics:" in result.stdout or "Tables:" in result.stdout


class TestCLIDeanonymize:
    """Test sql-anon deanonymize command"""

    def test_deanonymize_file(self, temp_dir):
        """Test deanonymizing a SQL file"""
        # Setup anonymized SQL
        anonymized_sql = "SELECT anon_1, anon_2 FROM anon_0"
        mappings = {
            "tables": {"customers": "anon_0"},
            "columns": {"customer_id": "anon_1", "customer_name": "anon_2"}
        }

        anon_file = temp_dir / "anonymized.sql"
        mappings_file = temp_dir / "mappings.json"
        output_file = temp_dir / "original.sql"

        anon_file.write_text(anonymized_sql)
        mappings_file.write_text(json.dumps(mappings))

        # Execute
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "deanonymize", str(anon_file),
             "-m", str(mappings_file),
             "-o", str(output_file)],
            capture_output=True,
            text=True
        )

        # Verify
        assert result.returncode == 0
        assert output_file.exists()

        restored = output_file.read_text()
        assert "customers" in restored
        assert "customer_id" in restored
        assert "anon_" not in restored

    def test_deanonymize_stdin(self):
        """Test deanonymizing from stdin"""
        anonymized_sql = "SELECT anon_1 FROM anon_0"
        mappings = {
            "tables": {"users": "anon_0"},
            "columns": {"user_id": "anon_1"}
        }

        with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
            f.write(json.dumps(mappings))
            mappings_file = f.name

        try:
            result = subprocess.run(
                [sys.executable, "-m", "sql_anonymizer.cli",
                 "deanonymize", "-",
                 "-m", mappings_file],
                input=anonymized_sql,
                capture_output=True,
                text=True
            )

            assert result.returncode == 0
            assert "users" in result.stdout
        finally:
            Path(mappings_file).unlink()


class TestCLIBatch:
    """Test sql-anon batch command"""

    def test_batch_process_directory(self, temp_dir):
        """Test batch processing entire directory"""
        # Setup input directory with multiple SQL files
        input_dir = temp_dir / "sql_files"
        output_dir = temp_dir / "anonymized"
        input_dir.mkdir()

        sql_files = {
            "query1.sql": "SELECT user_id FROM users",
            "query2.sql": "SELECT product_id FROM products",
            "query3.sql": "SELECT order_id FROM orders"
        }

        for filename, content in sql_files.items():
            (input_dir / filename).write_text(content)

        # Execute
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "batch", str(input_dir),
             "-o", str(output_dir),
             "--share-mappings"],
            capture_output=True,
            text=True
        )

        # Verify
        assert result.returncode == 0
        assert output_dir.exists()

        # Check all files were processed
        for filename in sql_files.keys():
            assert (output_dir / filename).exists()

        # Check shared mappings
        shared_mappings = output_dir / "shared_mappings.json"
        assert shared_mappings.exists()

        mappings = json.loads(shared_mappings.read_text())
        assert "tables" in mappings
        assert "users" in mappings["tables"] or "anon_0" in mappings["tables"].values()

    def test_batch_with_pattern(self, temp_dir):
        """Test batch processing with file pattern"""
        input_dir = temp_dir / "mixed_files"
        output_dir = temp_dir / "output"
        input_dir.mkdir()

        # Create SQL and non-SQL files
        (input_dir / "query.sql").write_text("SELECT * FROM users")
        (input_dir / "data.txt").write_text("not sql")
        (input_dir / "script.py").write_text("print('hello')")

        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "batch", str(input_dir),
             "-o", str(output_dir),
             "-p", "*.sql"],
            capture_output=True,
            text=True
        )

        assert result.returncode == 0
        assert (output_dir / "query.sql").exists()
        assert not (output_dir / "data.txt").exists()


class TestCLIValidate:
    """Test sql-anon validate command"""

    def test_validate_valid_sql(self, temp_dir):
        """Test validating syntactically correct SQL"""
        sql_file = temp_dir / "valid.sql"
        sql_file.write_text("SELECT id, name FROM users WHERE active = true")

        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "validate", str(sql_file)],
            capture_output=True,
            text=True
        )

        assert result.returncode == 0
        assert "valid" in result.stdout.lower() or "✅" in result.stdout

    def test_validate_with_dialect(self, temp_dir):
        """Test validation with specific dialect"""
        sql_file = temp_dir / "postgres.sql"
        sql_file.write_text("SELECT * FROM users LIMIT 10")

        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "validate", str(sql_file),
             "-d", "postgres"],
            capture_output=True,
            text=True
        )

        assert result.returncode == 0


class TestCLIDialects:
    """Test sql-anon dialects command"""

    def test_list_dialects(self):
        """Test listing supported dialects"""
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "dialects"],
            capture_output=True,
            text=True
        )

        assert result.returncode == 0

        # Check for common dialects
        output = result.stdout.lower()
        assert "postgres" in output or "postgresql" in output
        assert "mysql" in output
        assert "spark" in output or "sparksql" in output


class TestCLIHelp:
    """Test CLI help and version information"""

    def test_help_command(self):
        """Test --help flag"""
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli", "--help"],
            capture_output=True,
            text=True
        )

        assert result.returncode == 0
        assert "anonymize" in result.stdout
        assert "deanonymize" in result.stdout
        assert "batch" in result.stdout

    def test_version_command(self):
        """Test --version flag"""
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli", "--version"],
            capture_output=True,
            text=True
        )

        # Should either succeed or show version info
        assert result.returncode == 0 or "version" in result.stdout.lower()


class TestCLIErrorHandling:
    """Test CLI error handling"""

    def test_missing_input_file(self):
        """Test error when input file doesn't exist"""
        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "anonymize", "nonexistent.sql"],
            capture_output=True,
            text=True
        )

        assert result.returncode != 0
        assert "error" in result.stderr.lower() or "not found" in result.stderr.lower()

    def test_invalid_dialect(self, temp_dir):
        """Test error with invalid dialect"""
        sql_file = temp_dir / "query.sql"
        sql_file.write_text("SELECT * FROM users")

        result = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "anonymize", str(sql_file),
             "-d", "invalid_dialect_xyz"],
            capture_output=True,
            text=True
        )

        # Should either fail or warn about invalid dialect
        # (implementation may handle gracefully)
        assert result.returncode != 0 or "warning" in result.stderr.lower()


class TestCLIRoundTrip:
    """Test complete anonymize → deanonymize round trip"""

    def test_complete_roundtrip(self, temp_dir):
        """Test full cycle: original → anonymized → restored"""
        original_sql = """
        SELECT
            customer_id,
            customer_name,
            email,
            phone
        FROM customers
        JOIN orders ON customers.customer_id = orders.customer_id
        WHERE region = 'APAC'
        """

        # Setup files
        original_file = temp_dir / "original.sql"
        anon_file = temp_dir / "anonymized.sql"
        mappings_file = temp_dir / "mappings.json"
        restored_file = temp_dir / "restored.sql"

        original_file.write_text(original_sql)

        # Step 1: Anonymize
        result1 = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "anonymize", str(original_file),
             "-o", str(anon_file),
             "-m", str(mappings_file)],
            capture_output=True,
            text=True
        )
        assert result1.returncode == 0

        # Step 2: Verify anonymization
        anonymized = anon_file.read_text()
        assert "customers" not in anonymized.lower()
        assert "anon_" in anonymized

        # Step 3: Deanonymize
        result2 = subprocess.run(
            [sys.executable, "-m", "sql_anonymizer.cli",
             "deanonymize", str(anon_file),
             "-m", str(mappings_file),
             "-o", str(restored_file)],
            capture_output=True,
            text=True
        )
        assert result2.returncode == 0

        # Step 4: Verify restoration
        restored = restored_file.read_text()
        assert "customers" in restored
        assert "customer_id" in restored
        assert "orders" in restored

        # Semantic equivalence (structure should match)
        # Note: Exact string match may differ due to formatting
        assert "JOIN" in restored
        assert "WHERE" in restored
