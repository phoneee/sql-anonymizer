"""
Integration tests for Batch Processing

Tests batch_anonymize() function and batch workflows
"""

import pytest
from sql_anonymizer.simple_core import (
    anonymize,
    deanonymize,
    batch_anonymize,
    export_mappings,
    import_mappings
)


@pytest.fixture
def sample_queries():
    """Sample SQL queries for batch testing"""
    return [
        "SELECT customer_id, customer_name FROM customers WHERE region = 'US'",
        "SELECT product_id, product_name, price FROM products WHERE category = 'Electronics'",
        "SELECT order_id, order_date, total_amount FROM orders WHERE status = 'COMPLETED'",
        "SELECT user_id, email, phone FROM users WHERE active = true",
        "SELECT transaction_id, amount, currency FROM transactions WHERE date > '2024-01-01'"
    ]


@pytest.fixture
def complex_queries():
    """Complex SQL queries with JOINs and CTEs"""
    return [
        """
        WITH customer_orders AS (
            SELECT customer_id, COUNT(*) as order_count
            FROM orders
            GROUP BY customer_id
        )
        SELECT c.customer_name, co.order_count
        FROM customers c
        JOIN customer_orders co ON c.customer_id = co.customer_id
        WHERE co.order_count > 5
        """,
        """
        SELECT
            u.user_id,
            u.username,
            p.product_name,
            o.order_date
        FROM users u
        JOIN orders o ON u.user_id = o.user_id
        JOIN products p ON o.product_id = p.product_id
        WHERE o.order_date > '2024-01-01'
        """
    ]


class TestBatchAnonymize:
    """Test batch_anonymize() function"""

    def test_batch_anonymize_basic(self, sample_queries):
        """Test basic batch anonymization"""
        results = batch_anonymize(sample_queries, dialect="postgres")

        assert len(results) == len(sample_queries)

        # Each result should be (anonymized_sql, mappings) tuple
        for anon_sql, mappings in results:
            assert isinstance(anon_sql, str)
            assert isinstance(mappings, dict)
            assert "tables" in mappings
            assert "columns" in mappings
            assert "anon_" in anon_sql

    def test_batch_anonymize_separate_mappings(self, sample_queries):
        """Test batch processing with separate mappings per query"""
        results = batch_anonymize(
            sample_queries,
            dialect="postgres",
            share_mappings=False
        )

        # Each query should have independent mappings
        mappings_list = [m for _, m in results]

        # Mappings might differ (different anon_N for same identifier)
        # Example: "customers" might be anon_0 in first query, anon_5 in another
        assert len(mappings_list) == len(sample_queries)

    def test_batch_anonymize_shared_mappings(self, sample_queries):
        """Test batch processing with shared mappings"""
        results = batch_anonymize(
            sample_queries,
            dialect="postgres",
            share_mappings=True
        )

        # All results should use consistent mappings
        # Example: "customers" should always map to same anon_N across all queries
        anonymized_sqls = [sql for sql, _ in results]

        # Check first occurrence of a common table
        # If "customers" appears in multiple queries, it should have same anon_N
        customers_mappings = []
        for _, mappings in results:
            if "customers" in mappings.get("tables", {}):
                customers_mappings.append(mappings["tables"]["customers"])

        # All should be the same
        if len(customers_mappings) > 1:
            assert all(m == customers_mappings[0] for m in customers_mappings)

    def test_batch_anonymize_with_dialect(self, sample_queries):
        """Test batch processing with specific dialect"""
        # Spark dialect
        results_spark = batch_anonymize(sample_queries, dialect="spark")
        assert len(results_spark) == len(sample_queries)

        # MySQL dialect
        results_mysql = batch_anonymize(sample_queries, dialect="mysql")
        assert len(results_mysql) == len(sample_queries)

    def test_batch_anonymize_preserve_comments(self):
        """Test batch processing with comment preservation"""
        queries_with_comments = [
            "-- Get all customers\nSELECT * FROM customers",
            "/* Query orders */\nSELECT * FROM orders"
        ]

        results = batch_anonymize(
            queries_with_comments,
            preserve_comments=True
        )

        # Comments should be preserved
        for anon_sql, _ in results:
            assert "--" in anon_sql or "/*" in anon_sql

    def test_batch_anonymize_empty_list(self):
        """Test batch processing with empty query list"""
        results = batch_anonymize([])

        assert results == []

    def test_batch_anonymize_single_query(self):
        """Test batch processing with single query"""
        results = batch_anonymize(
            ["SELECT * FROM users"],
            share_mappings=True
        )

        assert len(results) == 1
        anon_sql, mappings = results[0]
        assert "anon_" in anon_sql
        assert "users" in mappings["tables"]


class TestBatchRoundTrip:
    """Test batch anonymization and restoration"""

    def test_batch_roundtrip_shared_mappings(self, sample_queries):
        """Test complete batch anonymize → deanonymize with shared mappings"""
        # Anonymize
        results = batch_anonymize(
            sample_queries,
            dialect="postgres",
            share_mappings=True
        )

        # Get shared mappings (all should be the same)
        _, shared_mappings = results[0]

        # Deanonymize each
        restored_queries = []
        for anon_sql, _ in results:
            restored = deanonymize(anon_sql, shared_mappings)
            restored_queries.append(restored)

        # Check restoration
        for original, restored in zip(sample_queries, restored_queries):
            # Normalize whitespace for comparison
            original_normalized = " ".join(original.split())
            restored_normalized = " ".join(restored.split())

            # Key identifiers should match
            assert "customers" in original.lower() and "customers" in restored.lower() or \
                   "products" in original.lower() and "products" in restored.lower() or \
                   "orders" in original.lower() and "orders" in restored.lower() or \
                   "users" in original.lower() and "users" in restored.lower() or \
                   "transactions" in original.lower() and "transactions" in restored.lower()

    def test_batch_roundtrip_separate_mappings(self, sample_queries):
        """Test batch anonymize → deanonymize with separate mappings"""
        # Anonymize with separate mappings
        results = batch_anonymize(
            sample_queries,
            share_mappings=False
        )

        # Deanonymize using corresponding mappings
        for i, (anon_sql, mappings) in enumerate(results):
            restored = deanonymize(anon_sql, mappings)

            # Original identifiers should be restored
            original = sample_queries[i]
            assert ("customers" in original.lower() and "customers" in restored.lower()) or \
                   ("products" in original.lower() and "products" in restored.lower()) or \
                   ("orders" in original.lower() and "orders" in restored.lower()) or \
                   ("users" in original.lower() and "users" in restored.lower()) or \
                   ("transactions" in original.lower() and "transactions" in restored.lower())


class TestBatchComplexQueries:
    """Test batch processing with complex SQL"""

    def test_batch_with_joins(self, complex_queries):
        """Test batch processing queries with JOINs"""
        results = batch_anonymize(
            complex_queries,
            dialect="postgres",
            share_mappings=True
        )

        # All JOINs should be preserved
        for anon_sql, _ in results:
            assert "JOIN" in anon_sql.upper()

    def test_batch_with_ctes(self, complex_queries):
        """Test batch processing queries with CTEs"""
        results = batch_anonymize(
            complex_queries,
            share_mappings=True
        )

        # CTEs should be anonymized
        for anon_sql, _ in results:
            if "WITH" in complex_queries[0]:
                assert "WITH" in anon_sql.upper()

    def test_batch_shared_mappings_consistency(self, complex_queries):
        """Test that shared mappings are consistent across complex queries"""
        results = batch_anonymize(
            complex_queries,
            share_mappings=True
        )

        # Collect all table mappings
        all_mappings = [m for _, m in results]

        # Check that common tables have same anonymization
        common_tables = set()
        for mappings in all_mappings:
            common_tables.update(mappings.get("tables", {}).keys())

        # For each common table, check consistency
        for table in common_tables:
            anon_values = [
                m["tables"].get(table)
                for m in all_mappings
                if table in m.get("tables", {})
            ]

            if len(anon_values) > 1:
                # All should be the same
                assert all(v == anon_values[0] for v in anon_values), \
                    f"Table '{table}' has inconsistent mappings: {anon_values}"


class TestBatchMappingsExport:
    """Test exporting and using batch mappings"""

    def test_export_shared_mappings_json(self, sample_queries):
        """Test exporting shared mappings to JSON"""
        results = batch_anonymize(
            sample_queries,
            share_mappings=True
        )

        # Get shared mappings
        _, shared_mappings = results[0]

        # Export to JSON
        json_str = export_mappings(shared_mappings, format="json")

        assert isinstance(json_str, str)
        assert '"tables"' in json_str
        assert '"columns"' in json_str

    def test_import_and_use_shared_mappings(self, sample_queries):
        """Test importing shared mappings and using for deanonymization"""
        # Anonymize
        results = batch_anonymize(
            sample_queries,
            share_mappings=True
        )

        _, shared_mappings = results[0]

        # Export and reimport
        json_str = export_mappings(shared_mappings, format="json")
        reimported_mappings = import_mappings(json_str, format="json")

        # Use reimported mappings for deanonymization
        for anon_sql, _ in results:
            restored = deanonymize(anon_sql, reimported_mappings)
            assert "anon_" not in restored


class TestBatchPerformance:
    """Test batch processing performance characteristics"""

    def test_batch_large_query_set(self):
        """Test batch processing with large number of queries"""
        # Generate 50 queries
        large_query_set = [
            f"SELECT col{i} FROM table{i} WHERE id = {i}"
            for i in range(50)
        ]

        results = batch_anonymize(
            large_query_set,
            share_mappings=True
        )

        assert len(results) == 50

        # All should be successfully anonymized
        for anon_sql, mappings in results:
            assert "anon_" in anon_sql
            assert "tables" in mappings

    def test_batch_shared_vs_separate_mappings(self, sample_queries):
        """Compare shared vs separate mappings behavior"""
        # Shared mappings
        results_shared = batch_anonymize(
            sample_queries,
            share_mappings=True
        )

        # Separate mappings
        results_separate = batch_anonymize(
            sample_queries,
            share_mappings=False
        )

        # Both should work correctly
        assert len(results_shared) == len(sample_queries)
        assert len(results_separate) == len(sample_queries)

        # Shared should have consistent table names
        shared_tables = set()
        for _, m in results_shared:
            shared_tables.update(m["tables"].keys())

        # Each table should map to same anon_N in shared mode
        for table in shared_tables:
            anon_names = [
                m["tables"][table]
                for _, m in results_shared
                if table in m["tables"]
            ]
            if len(anon_names) > 1:
                assert len(set(anon_names)) == 1  # All should be same


class TestBatchErrorHandling:
    """Test batch processing error handling"""

    def test_batch_with_invalid_sql(self):
        """Test batch processing with some invalid SQL"""
        queries = [
            "SELECT * FROM users",  # Valid
            "INVALID SQL QUERY HERE",  # Invalid
            "SELECT * FROM products"  # Valid
        ]

        # Should handle gracefully or raise clear error
        try:
            results = batch_anonymize(queries)
            # If it succeeds, check results
            assert len(results) <= len(queries)
        except Exception as e:
            # If it fails, should have clear error message
            assert "SQL" in str(e) or "parse" in str(e).lower()

    def test_batch_with_mixed_dialects_explicit(self):
        """Test batch processing specifying dialect explicitly"""
        queries = [
            "SELECT * FROM users LIMIT 10",  # Works in most dialects
            "SELECT TOP 10 * FROM products"   # SQL Server specific
        ]

        # Specify dialect - should work for compatible queries
        results_postgres = batch_anonymize(queries, dialect="postgres")

        # At least some should succeed
        assert len(results_postgres) > 0

    def test_batch_empty_queries(self):
        """Test batch processing with empty/whitespace queries"""
        queries = [
            "",
            "   ",
            "\n\n",
            "SELECT * FROM users"  # One valid
        ]

        results = batch_anonymize(queries)

        # Should handle empty queries gracefully
        # Either skip them or handle as errors
        assert isinstance(results, list)


class TestBatchWorkflows:
    """Test realistic batch processing workflows"""

    def test_organization_wide_batch_workflow(self):
        """Test typical organization batch workflow"""
        # Scenario: Multiple teams submit queries for anonymization

        team_a_queries = [
            "SELECT customer_id, revenue FROM sales",
            "SELECT customer_id, segment FROM customers"
        ]

        team_b_queries = [
            "SELECT product_id, inventory FROM warehouse",
            "SELECT order_id, status FROM orders"
        ]

        # Each team processes separately
        team_a_results = batch_anonymize(team_a_queries, share_mappings=True)
        team_b_results = batch_anonymize(team_b_queries, share_mappings=True)

        # Both teams should have working anonymized queries
        assert len(team_a_results) == 2
        assert len(team_b_results) == 2

        # Each team can restore their own queries
        _, team_a_mappings = team_a_results[0]
        _, team_b_mappings = team_b_results[0]

        team_a_restored = [
            deanonymize(sql, team_a_mappings)
            for sql, _ in team_a_results
        ]

        team_b_restored = [
            deanonymize(sql, team_b_mappings)
            for sql, _ in team_b_results
        ]

        assert "sales" in team_a_restored[0]
        assert "warehouse" in team_b_restored[0]

    def test_incremental_batch_processing(self):
        """Test processing queries incrementally with shared mappings"""
        # First batch
        batch1 = ["SELECT * FROM users", "SELECT * FROM orders"]
        results1 = batch_anonymize(batch1, share_mappings=True)
        _, mappings1 = results1[0]

        # Second batch - new queries
        batch2 = ["SELECT * FROM products", "SELECT * FROM inventory"]
        results2 = batch_anonymize(batch2, share_mappings=True)

        # Each batch works independently
        assert len(results1) == 2
        assert len(results2) == 2
