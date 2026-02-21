#!/usr/bin/env python3
"""Build index.html (offline) and index-cdn.html (CDN) from source files."""

from pathlib import Path

SRC = Path(__file__).parent / "src"
OUT = Path(__file__).parent

# Variant-specific configuration
VARIANTS = {
    "cdn": {
        "file": "index-cdn.html",
        "title": "SQL Anonymizer - Safe AI Collaboration (CDN Version)",
        "description": "Anonymize SQL queries with realistic names. CDN version - no HTTP server required, just double-click to open.",
        "header_badge": "CDN Version",
        "pyodide_script": '<script src="https://cdn.jsdelivr.net/pyodide/v0.24.1/full/pyodide.js"></script>',
        "loader": """\
                // CDN Version: Load from jsdelivr CDN
                pyodide = await loadPyodide({
                    indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.24.1/full/'
                });
                setProgress(30, 'Loading micropip...');

                // CDN Version: Install sqlglot via micropip from PyPI
                await pyodide.loadPackage('micropip');
                setProgress(50, 'Installing sqlglot from PyPI...');
                const micropip = pyodide.pyimport('micropip');
                await micropip.install('sqlglot');
                setProgress(70, 'Initializing...');""",
    },
    "offline": {
        "file": "index.html",
        "title": "SQL Anonymizer - Safe AI Collaboration",
        "description": "Anonymize SQL queries with realistic names. 100% offline, zero data transmission.",
        "header_badge": "Offline",
        "pyodide_script": '<script src="./pyodide/pyodide.js"></script>',
        "loader": """\
                pyodide = await loadPyodide({
                    indexURL: './pyodide/'
                });
                setProgress(40, 'Loading sqlglot...');

                // Load sqlglot from local wheel (offline, no network)
                const sqlglotResponse = await fetch('./pyodide/sqlglot.whl');
                const sqlglotBuffer = await sqlglotResponse.arrayBuffer();
                await pyodide.unpackArchive(sqlglotBuffer, 'wheel');
                setProgress(70, 'Initializing...');""",
    },
}

TEMPLATE = """\
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{title}</title>
    <meta name="description" content="{description}">
    <meta name="theme-color" content="#4f46e5">
    <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🔐</text></svg>">
    <style>
{css}
    </style>
</head>
<body>
{body}

    {pyodide_script}
    <script>
{js}
    </script>
</body>
</html>
"""


def build():
    css = (SRC / "style.css").read_text()
    body_html = (SRC / "body.html").read_text()
    python_code = (SRC / "anonymizer.py").read_text()
    app_js = (SRC / "app.js").read_text()

    # Indent CSS to match <style> block
    css_indented = "\n".join(
        "        " + line if line.strip() else "" for line in css.splitlines()
    )

    for name, cfg in VARIANTS.items():
        # Substitute placeholders in body
        body = body_html.replace("{{HEADER_BADGE}}", cfg["header_badge"])

        # Substitute placeholders in JS
        js = app_js.replace("                // {{PYODIDE_LOADER}}", cfg["loader"])
        js = js.replace("{{PYTHON_CODE}}", python_code)

        html = TEMPLATE.format(
            title=cfg["title"],
            description=cfg["description"],
            css=css_indented,
            body=body,
            pyodide_script=cfg["pyodide_script"],
            js=js,
        )

        out_path = OUT / cfg["file"]
        out_path.write_text(html)
        print(f"  {out_path.name} ({len(html):,} bytes)")

    print("Done.")


if __name__ == "__main__":
    build()
