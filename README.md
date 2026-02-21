# SQL Anonymizer

Anonymize SQL identifiers (tables, columns, schemas) for safe sharing with AI assistants.
All processing is local — no data leaves your machine.

## Web UI

Two self-contained HTML files that run Python in the browser via Pyodide.
No server or installation needed.

| Version | File | How to open | Internet |
|---------|------|-------------|----------|
| **CDN** | `static_html/index-cdn.html` | Double-click | First load only |
| **Offline** | `static_html/index.html` | HTTP server (see below) | Never |

The CDN version loads Pyodide (~13 MB) from `cdn.jsdelivr.net` on first open, then caches it.
The offline version bundles Pyodide locally — build it first.

### Build the offline version

Requirements: `curl`, `npm`

```bash
./scripts/build_offline.sh
```

This downloads Pyodide + sqlglot into `static_html/pyodide/` (~13 MB).
Then serve it:

```bash
cd static_html && python3 -m http.server 8080
# open http://localhost:8080
```

## Python library

```bash
pip install sqlglot
```

```python
from sql_anonymizer import anonymize, deanonymize

sql = "SELECT name, email FROM users WHERE status = 'active'"
anonymized, mappings = anonymize(sql, dialect="postgres")
# SELECT anon_1, anon_0 FROM anon_3 WHERE anon_2 = 'active'

original = deanonymize(anonymized, mappings, dialect="postgres")
```

## CLI

```bash
pip install -e .

# Anonymize a file
sql-anon anonymize query.sql -o anon.sql -m mappings.json -d spark

# Restore original names
sql-anon deanonymize anon.sql -m mappings.json -o restored.sql

# Batch process a directory
sql-anon batch ./queries/ -o ./anonymized/ --share-mappings

# Validate SQL syntax
sql-anon validate query.sql -d postgres

# Pipe from stdin
cat query.sql | sql-anon anonymize - -d mysql
```

## What gets anonymized

| Anonymized | Preserved |
|------------|-----------|
| Table names | SQL keywords (`SELECT`, `WHERE`, `JOIN`) |
| Column names | String literals (`'active'`, `'pending'`) |
| Schema names | Numeric values (`100`, `3.14`) |
| Alias names | Functions (`SUM()`, `COUNT()`) |
| CTE names | Operators and structure |

## Supported dialects

postgres, mysql, spark, bigquery, snowflake, redshift, oracle, sqlite, tsql, clickhouse, presto, hive

## Security

**Do:**
- Anonymize before sharing SQL with external AI
- Review output — check that all identifiers are `anon_N`
- Keep mapping files internal

**Don't:**
- Share raw SQL with external AI
- Share mapping dictionaries externally
- Include credentials or internal URLs in queries

## Development

Source files are in `static_html/src/`. Edit them, then rebuild:

```bash
cd static_html && python3 build.py
```

This generates `index.html` (offline) and `index-cdn.html` (CDN) from:

- `src/style.css` — all CSS
- `src/body.html` — HTML markup
- `src/anonymizer.py` — Python anonymization engine (runs in Pyodide)
- `src/app.js` — JavaScript UI logic

## Project structure

```
sql_anonymizer/
  __init__.py
  simple_core.py      # Core engine (~530 LOC)
  cli.py              # CLI tool
static_html/
  build.py            # Assembles src/ → index.html + index-cdn.html
  src/
    style.css         # CSS
    body.html         # HTML markup
    anonymizer.py     # Python engine (embedded in HTML via Pyodide)
    app.js            # JavaScript UI
  index-cdn.html      # Built: Web UI (CDN, double-click)
  index.html          # Built: Web UI (offline, needs pyodide/)
scripts/
  build_offline.sh    # Download pyodide bundle for offline use
  build_offline.ps1   # Windows version
```

## License

MIT License. Built with [sqlglot](https://github.com/tobymao/sqlglot) (MIT) and [Pyodide](https://pyodide.org/) (MPL-2.0).
