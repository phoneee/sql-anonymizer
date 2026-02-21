"""
SQL Anonymizer - Ultra-Simple Core with sqlglot
Pure functional implementation - no classes, no state
"""

from typing import Dict, Tuple, Callable, Any
from functools import reduce
import sqlglot
from sqlglot import exp


# ============================================================================
# Pure Functional Core
# ============================================================================

def anonymize(
    sql: str,
    dialect: str = "postgres",
    preserve_comments: bool = True
) -> Tuple[str, Dict[str, str]]:
    """
    Main anonymization function - pure, composable

    Uses sqlglot to:
    1. Parse SQL with all dialects
    2. Detect identifiers automatically
    3. Preserve comments (optional)
    4. Transform AST
    5. Generate anonymized SQL

    Args:
        sql: SQL query string
        dialect: SQL dialect (postgres, mysql, spark, bigquery, etc.)
        preserve_comments: Keep SQL comments in output (default: True)

    Returns:
        (anonymized_sql, mappings_dict)

    Example:
        >>> sql = "SELECT name FROM users -- get user name"
        >>> anon_sql, mappings = anonymize(sql)
        >>> print(anon_sql)
        'SELECT anon_0 FROM anon_1 /* get user name */'
    """
    try:
        # Parse SQL (sqlglot automatically detects and preserves comments)
        ast = sqlglot.parse_one(sql, read=dialect)

        # Extract identifiers (tables, columns, schemas, etc.)
        identifiers = extract_all_identifiers(ast)

        # Generate deterministic mappings
        mappings = generate_mappings(identifiers)

        # Apply transformations while preserving structure
        transformed_ast = apply_mappings(ast, mappings)

        # Generate SQL with optional comment preservation
        anonymized_sql = transformed_ast.sql(
            dialect=dialect,
            pretty=True,
            comments=preserve_comments
        )

        return anonymized_sql, mappings

    except Exception as e:
        raise ValueError(f"Anonymization failed: {str(e)}")


def deanonymize(
    sql: str,
    mappings: Dict[str, str],
    dialect: str = "postgres",
    preserve_comments: bool = True
) -> str:
    """
    Reverse anonymization - pure function

    Uses sqlglot to restore original identifiers while preserving:
    - SQL structure
    - Comments
    - Formatting

    Args:
        sql: Anonymized SQL string
        mappings: Original mappings dictionary
        dialect: SQL dialect
        preserve_comments: Keep SQL comments in output (default: True)

    Returns:
        Original SQL string

    Example:
        >>> original = deanonymize(anon_sql, mappings)
        >>> print(original)
        'SELECT name FROM users -- get user name'
    """
    try:
        # Create reverse mapping
        reverse_map = {v: k for k, v in mappings.items()}

        # Parse anonymized SQL (preserves comments automatically)
        ast = sqlglot.parse_one(sql, read=dialect)

        # Apply reverse transformations
        transformed_ast = apply_mappings(ast, reverse_map)

        # Generate original SQL with comments
        original_sql = transformed_ast.sql(
            dialect=dialect,
            pretty=True,
            comments=preserve_comments
        )

        return original_sql

    except Exception as e:
        raise ValueError(f"Deanonymization failed: {str(e)}")


# ============================================================================
# Identifier Extraction
# ============================================================================

def extract_all_identifiers(ast: exp.Expression) -> set:
    """
    Extract all identifiers from AST - pure function

    Extracts:
    - Table names
    - Column names
    - Schema names
    - Alias names
    - CTE names

    Args:
        ast: sqlglot Expression AST

    Returns:
        Set of identifier strings
    """
    identifiers = set()

    # Tables
    for table in ast.find_all(exp.Table):
        if table.name:
            identifiers.add(table.name)
        if table.db:
            identifiers.add(table.db)

    # Columns
    for column in ast.find_all(exp.Column):
        if column.name and column.name != "*":
            identifiers.add(column.name)

    # Aliases
    for alias in ast.find_all(exp.Alias):
        if alias.alias:
            identifiers.add(alias.alias)

    # CTEs
    for cte in ast.find_all(exp.CTE):
        if cte.alias:
            identifiers.add(cte.alias)

    return identifiers


def generate_mappings(identifiers: set) -> Dict[str, str]:
    """
    Generate anonymous mappings - deterministic

    Args:
        identifiers: Set of identifier strings

    Returns:
        Dictionary mapping original -> anonymous

    Example:
        >>> mappings = generate_mappings({'users', 'name', 'email'})
        >>> print(mappings)
        {'email': 'anon_0', 'name': 'anon_1', 'users': 'anon_2'}
    """
    # Sort for determinism
    sorted_ids = sorted(identifiers)

    # Generate anonymous names
    return {
        original: f"anon_{i}"
        for i, original in enumerate(sorted_ids)
    }


# ============================================================================
# AST Transformation
# ============================================================================

def apply_mappings(
    ast: exp.Expression,
    mappings: Dict[str, str]
) -> exp.Expression:
    """
    Apply mappings to AST - pure transformation

    Args:
        ast: sqlglot Expression AST
        mappings: Dictionary of original -> anonymous

    Returns:
        Transformed AST
    """
    def transform_node(node: exp.Expression) -> exp.Expression:
        """Transform a single AST node"""
        # Transform table names
        if isinstance(node, exp.Table):
            if node.name in mappings:
                node = node.copy()
                node.set("this", mappings[node.name])
            if node.db and node.db in mappings:
                node.set("db", mappings[node.db])

        # Transform column names
        elif isinstance(node, exp.Column):
            if node.name and node.name in mappings:
                node = node.copy()
                node.set("this", mappings[node.name])

        # Transform aliases (TableAlias only, skip CTE which needs special handling)
        elif isinstance(node, exp.Alias) and not isinstance(node.parent, exp.CTE):
            if node.alias and node.alias in mappings:
                node = node.copy()
                node.set("alias", mappings[node.alias])

        # Transform CTE names - use TableAlias child instead of CTE directly
        elif isinstance(node, exp.TableAlias):
            if node.this and node.this.name in mappings:
                node = node.copy()
                node.this.set("this", mappings[node.this.name])

        return node

    # Apply transformation recursively
    return ast.transform(transform_node)


# ============================================================================
# Dialect Support
# ============================================================================

SUPPORTED_DIALECTS = [
    "postgres",
    "mysql",
    "spark",
    "bigquery",
    "snowflake",
    "redshift",
    "oracle",
    "sqlite",
    "tsql",  # SQL Server
    "clickhouse",
    "presto",
    "hive",
]


def get_supported_dialects() -> list:
    """Get list of supported SQL dialects"""
    return SUPPORTED_DIALECTS


def validate_dialect(dialect: str) -> bool:
    """Check if dialect is supported"""
    return dialect.lower() in SUPPORTED_DIALECTS


# ============================================================================
# Mapping Serialization
# ============================================================================

def export_mappings(
    mappings: Dict[str, str],
    format: str = "json"
) -> str:
    """
    Export mappings to string - pure serialization

    Args:
        mappings: Mappings dictionary
        format: "json" or "csv"

    Returns:
        Serialized string
    """
    if format == "json":
        import json
        return json.dumps(mappings, indent=2, sort_keys=True)

    elif format == "csv":
        import csv
        import io
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["original", "anonymous"])
        for orig, anon in sorted(mappings.items()):
            writer.writerow([orig, anon])
        return output.getvalue()

    else:
        raise ValueError(f"Unsupported format: {format}")


def import_mappings(
    data: str,
    format: str = "json"
) -> Dict[str, str]:
    """
    Import mappings from string - pure deserialization

    Args:
        data: Serialized string
        format: "json" or "csv"

    Returns:
        Mappings dictionary
    """
    if format == "json":
        import json
        return json.loads(data)

    elif format == "csv":
        import csv
        import io
        reader = csv.DictReader(io.StringIO(data))
        return {row["original"]: row["anonymous"] for row in reader}

    else:
        raise ValueError(f"Unsupported format: {format}")


# ============================================================================
# Batch Processing
# ============================================================================

def batch_anonymize(
    sql_queries: list,
    dialect: str = "postgres",
    preserve_comments: bool = True,
    share_mappings: bool = False
) -> list:
    """
    Batch anonymize multiple SQL queries

    Args:
        sql_queries: List of SQL query strings
        dialect: SQL dialect
        preserve_comments: Keep SQL comments
        share_mappings: Use consistent mappings across all queries

    Returns:
        List of tuples: [(anonymized_sql, mappings), ...]
    """
    if share_mappings:
        # Collect all identifiers first
        all_identifiers = set()
        for sql in sql_queries:
            ast = sqlglot.parse_one(sql, read=dialect)
            all_identifiers.update(extract_all_identifiers(ast))

        # Generate shared mappings
        shared_map = generate_mappings(all_identifiers)

        # Apply to all queries
        results = []
        for sql in sql_queries:
            ast = sqlglot.parse_one(sql, read=dialect)
            transformed = apply_mappings(ast, shared_map)
            anonymized = transformed.sql(dialect=dialect, pretty=True, comments=preserve_comments)
            results.append((anonymized, shared_map))
        return results
    else:
        # Independent anonymization
        return [anonymize(sql, dialect, preserve_comments) for sql in sql_queries]


# ============================================================================
# Functional Composition Utilities
# ============================================================================

def pipe(*functions: Callable) -> Callable:
    """
    Compose functions left-to-right (Unix pipe style)

    Example:
        >>> f = pipe(parse_sql, extract_identifiers, generate_mappings)
        >>> result = f(sql_string)
    """
    def composed(x: Any) -> Any:
        return reduce(lambda acc, f: f(acc), functions, x)
    return composed


def compose(*functions: Callable) -> Callable:
    """
    Compose functions right-to-left (mathematical composition)

    Example:
        >>> f = compose(generate_sql, apply_mappings, extract_identifiers)
        >>> result = f(sql_string)
    """
    return pipe(*reversed(functions))


# ============================================================================
# Validation
# ============================================================================

def validate_sql(sql: str, dialect: str = "postgres") -> Dict[str, Any]:
    """
    Validate SQL syntax

    Args:
        sql: SQL string
        dialect: SQL dialect

    Returns:
        {
            "valid": bool,
            "error": str or None,
            "line": int or None,
            "column": int or None
        }
    """
    try:
        sqlglot.parse_one(sql, read=dialect)
        return {
            "valid": True,
            "error": None,
            "line": None,
            "column": None
        }
    except Exception as e:
        error_str = str(e)
        return {
            "valid": False,
            "error": error_str,
            "line": None,  # sqlglot doesn't provide line numbers
            "column": None
        }


def get_sql_info(sql: str, dialect: str = "postgres") -> Dict[str, Any]:
    """
    Get information about SQL query

    Returns:
        {
            "tables": [str],
            "columns": [str],
            "has_joins": bool,
            "has_subqueries": bool,
            "has_cte": bool,
            "statement_type": str
        }
    """
    try:
        ast = sqlglot.parse_one(sql, read=dialect)

        return {
            "tables": [t.name for t in ast.find_all(exp.Table) if t.name],
            "columns": [c.name for c in ast.find_all(exp.Column) if c.name and c.name != "*"],
            "has_joins": len(list(ast.find_all(exp.Join))) > 0,
            "has_subqueries": len(list(ast.find_all(exp.Subquery))) > 0,
            "has_cte": len(list(ast.find_all(exp.CTE))) > 0,
            "statement_type": type(ast).__name__
        }
    except Exception:
        return None


# ============================================================================
# Example Usage
# ============================================================================

if __name__ == "__main__":
    # Example 1: Simple query
    sql1 = "SELECT name, email FROM users WHERE status = 'active'"
    anon1, map1 = anonymize(sql1, "postgres")
    print("Example 1 - Simple Query")
    print("Original:", sql1)
    print("Anonymized:", anon1)
    print("Mappings:", map1)
    print()

    # Example 2: Complex query with JOINs
    sql2 = """
    SELECT
        u.user_id,
        u.username,
        o.order_total
    FROM users u
    JOIN orders o ON u.user_id = o.user_id
    WHERE u.country = 'US'
    """
    anon2, map2 = anonymize(sql2, "postgres")
    print("Example 2 - JOIN Query")
    print("Anonymized:", anon2)
    print()

    # Example 3: CTE query
    sql3 = """
    WITH active_users AS (
        SELECT user_id, username
        FROM users
        WHERE status = 'active'
    )
    SELECT * FROM active_users
    """
    anon3, map3 = anonymize(sql3, "postgres")
    print("Example 3 - CTE Query")
    print("Anonymized:", anon3)
    print()

    # Example 4: Reverse mapping
    original = deanonymize(anon1, map1, "postgres")
    print("Example 4 - Reverse Mapping")
    print("Restored:", original)
    print()

    # Example 5: Export mappings
    exported = export_mappings(map1, "json")
    print("Example 5 - Exported Mappings")
    print(exported)