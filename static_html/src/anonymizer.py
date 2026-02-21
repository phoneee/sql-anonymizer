import sqlglot
from sqlglot import exp
import json

# Built-in SQL functions that should NOT be anonymized
SQL_FUNCTIONS = {
    'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'NULLIF', 'CAST', 'CONVERT',
    'DATE', 'DATETIME', 'TIMESTAMP', 'YEAR', 'MONTH', 'DAY', 'HOUR', 'MINUTE', 'SECOND',
    'DATE_TRUNC', 'DATE_ADD', 'DATE_SUB', 'DATEDIFF', 'DATEADD', 'DATEPART',
    'CONCAT', 'SUBSTRING', 'SUBSTR', 'TRIM', 'LTRIM', 'RTRIM', 'UPPER', 'LOWER', 'LENGTH', 'LEN',
    'ROUND', 'FLOOR', 'CEIL', 'CEILING', 'ABS', 'MOD', 'POWER', 'SQRT',
    'NVL', 'NVL2', 'DECODE', 'IIF', 'IF', 'IFNULL', 'ISNULL',
    'ROW_NUMBER', 'RANK', 'DENSE_RANK', 'NTILE', 'LAG', 'LEAD', 'FIRST_VALUE', 'LAST_VALUE',
    'PERCENTILE_CONT', 'PERCENTILE_DISC', 'LISTAGG', 'STRING_AGG', 'GROUP_CONCAT',
    'JSON_VALUE', 'JSON_QUERY', 'JSON_EXTRACT', 'PARSE_JSON', 'TO_JSON',
    'GETDATE', 'SYSDATE', 'NOW', 'CURRENT_DATE', 'CURRENT_TIMESTAMP', 'CURRENT_USER',
    'UNNEST', 'EXPLODE', 'FLATTEN', 'ARRAY_AGG', 'COLLECT_LIST', 'COLLECT_SET'
}

def extract_identifiers(ast):
    tables = set()
    columns = set()
    schemas = set()
    aliases = set()
    indexes = set()
    constraints = set()

    # Tables (including from DELETE, UPDATE, MERGE, TRUNCATE)
    for t in ast.find_all(exp.Table):
        if t.name: tables.add(t.name)
        if hasattr(t, 'db') and t.db: schemas.add(t.db)
        if hasattr(t, 'catalog') and t.catalog: schemas.add(t.catalog)

    # Columns
    for c in ast.find_all(exp.Column):
        if c.name: columns.add(c.name)

    # Column definitions (CREATE TABLE, ALTER TABLE)
    for coldef in ast.find_all(exp.ColumnDef):
        if coldef.name: columns.add(coldef.name)

    # Index names (CREATE INDEX)
    for idx in ast.find_all(exp.Index):
        if hasattr(idx, 'this') and idx.this:
            idx_name = idx.this.name if hasattr(idx.this, 'name') else str(idx.this)
            if idx_name: indexes.add(idx_name)

    # Constraint names (CONSTRAINT fk_name, PRIMARY KEY, etc.)
    for node in ast.walk():
        # Check for constraint property
        if hasattr(node, 'args'):
            for key, val in node.args.items():
                if key == 'constraints' and val:
                    for constraint in val if isinstance(val, list) else [val]:
                        if hasattr(constraint, 'this') and constraint.this:
                            cname = str(constraint.this)
                            if cname: constraints.add(cname)

    # Aliases and CTEs
    for a in ast.find_all(exp.Alias):
        if a.alias: aliases.add(a.alias)

    for cte in ast.find_all(exp.CTE):
        if cte.alias: aliases.add(cte.alias)

    # TableAlias (for MERGE AS target, etc.)
    for ta in ast.find_all(exp.TableAlias):
        if ta.this: aliases.add(str(ta.this))

    return {
        'tables': list(tables),
        'columns': list(columns),
        'schemas': list(schemas),
        'aliases': list(aliases),
        'indexes': list(indexes),
        'constraints': list(constraints)
    }

def apply_mappings(sql, mappings, dialect, keep_comments):
    ast = sqlglot.parse_one(sql, read=dialect)

    def transform(node):
        # Tables
        if isinstance(node, exp.Table):
            if node.name in mappings:
                node.set("this", exp.to_identifier(mappings[node.name]))
            if hasattr(node, 'db') and node.db and node.db in mappings:
                node.set("db", exp.to_identifier(mappings[node.db]))
            if hasattr(node, 'catalog') and node.catalog and node.catalog in mappings:
                node.set("catalog", exp.to_identifier(mappings[node.catalog]))
        # Columns
        elif isinstance(node, exp.Column):
            if node.name in mappings:
                node.set("this", exp.to_identifier(mappings[node.name]))
            if node.table and node.table in mappings:
                node.set("table", exp.to_identifier(mappings[node.table]))
        # Column definitions
        elif isinstance(node, exp.ColumnDef):
            if node.name in mappings:
                node.set("this", exp.to_identifier(mappings[node.name]))
        # Aliases and CTEs
        elif isinstance(node, (exp.Alias, exp.CTE)):
            alias = node.alias if hasattr(node, 'alias') else None
            if alias and alias in mappings:
                node.set("alias", exp.to_identifier(mappings[alias]))
        # TableAlias (MERGE AS target)
        elif isinstance(node, exp.TableAlias):
            if node.this and str(node.this) in mappings:
                node.set("this", exp.to_identifier(mappings[str(node.this)]))
        # Index names
        elif isinstance(node, exp.Index):
            if hasattr(node, 'this') and node.this:
                idx_name = node.this.name if hasattr(node.this, 'name') else str(node.this)
                if idx_name in mappings:
                    node.set("this", exp.to_identifier(mappings[idx_name]))
        return node

    result = ast.transform(transform)
    return result.sql(dialect=dialect, pretty=True, comments=keep_comments)

def get_info(sql, dialect):
    try:
        ast = sqlglot.parse_one(sql, read=dialect)
        # Detect statement type
        stmt_type = type(ast).__name__
        return {
            'tables': list(set(t.name for t in ast.find_all(exp.Table) if t.name)),
            'columns': list(set(c.name for c in ast.find_all(exp.Column) if c.name)),
            'joins': bool(list(ast.find_all(exp.Join))),
            'cte': bool(list(ast.find_all(exp.CTE))),
            'stmt_type': stmt_type
        }
    except:
        return {}

def parse_and_extract(sql, dialect):
    try:
        ast = sqlglot.parse_one(sql, read=dialect)
        ids = extract_identifiers(ast)
        stmt_type = type(ast).__name__
        info = {
            'tables': ids['tables'],
            'columns': ids['columns'],
            'joins': bool(list(ast.find_all(exp.Join))),
            'cte': bool(list(ast.find_all(exp.CTE))),
            'has_index': len(ids.get('indexes', [])) > 0,
            'has_constraint': len(ids.get('constraints', [])) > 0,
            'stmt_type': stmt_type
        }
        return json.dumps({'identifiers': ids, 'info': info, 'error': None})
    except Exception as e:
        return json.dumps({'error': str(e)})
