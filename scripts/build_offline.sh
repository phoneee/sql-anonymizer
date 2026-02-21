#!/bin/bash
# Build SQL Anonymizer for Offline Use
# Downloads Pyodide runtime and sqlglot for local hosting

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
OUTPUT_DIR="$PROJECT_DIR/static_html/pyodide"

PYODIDE_VERSION="0.25.0"
SQLGLOT_VERSION="28.5.0"

echo "==================================="
echo "SQL Anonymizer - Offline Build"
echo "==================================="
echo "Pyodide version: $PYODIDE_VERSION"
echo "sqlglot version: $SQLGLOT_VERSION"
echo ""

# Check dependencies
if ! command -v curl &> /dev/null; then
    echo "Error: curl is required"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo "Error: npm is required (for downloading Pyodide)"
    exit 1
fi

# Create output directory
echo "Creating output directory..."
rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR"

# Download Pyodide from npm
echo ""
echo "Downloading Pyodide v$PYODIDE_VERSION..."
cd /tmp
rm -rf pyodide-package pyodide-*.tgz
npm pack pyodide@$PYODIDE_VERSION --silent

echo "Extracting Pyodide files..."
tar -xzf pyodide-$PYODIDE_VERSION.tgz

# Copy required files
echo "Copying Pyodide runtime files..."
cp /tmp/package/pyodide.js "$OUTPUT_DIR/"
cp /tmp/package/pyodide.asm.js "$OUTPUT_DIR/"
cp /tmp/package/pyodide.asm.wasm "$OUTPUT_DIR/"
cp /tmp/package/python_stdlib.zip "$OUTPUT_DIR/"
cp /tmp/package/pyodide-lock.json "$OUTPUT_DIR/"

# Download sqlglot wheel from PyPI
echo ""
echo "Downloading sqlglot v$SQLGLOT_VERSION..."
SQLGLOT_URL="https://files.pythonhosted.org/packages/py3/s/sqlglot/sqlglot-${SQLGLOT_VERSION}-py3-none-any.whl"
curl -L "$SQLGLOT_URL" -o "$OUTPUT_DIR/sqlglot.whl" --fail --silent --show-error 2>/dev/null || {
    # Fallback: try to find the wheel URL from PyPI JSON API
    echo "Direct download failed, querying PyPI..."
    WHEEL_URL=$(curl -s "https://pypi.org/pypi/sqlglot/$SQLGLOT_VERSION/json" | grep -o '"url": "[^"]*\.whl"' | head -1 | cut -d'"' -f4)
    if [ -n "$WHEEL_URL" ]; then
        curl -L "$WHEEL_URL" -o "$OUTPUT_DIR/sqlglot.whl" --fail --silent --show-error
    else
        echo "Error: Could not download sqlglot wheel"
        exit 1
    fi
}

# Cleanup
rm -rf /tmp/package /tmp/pyodide-*.tgz

# Show results
echo ""
echo "==================================="
echo "Offline build complete!"
echo "==================================="
echo ""
echo "Files created in: $OUTPUT_DIR"
echo ""
ls -lh "$OUTPUT_DIR"
echo ""

TOTAL_SIZE=$(du -sh "$OUTPUT_DIR" | cut -f1)
echo "Total size: $TOTAL_SIZE"
echo ""
echo "Next steps:"
echo "  1. The index.html has been updated to use local Pyodide"
echo "  2. Test by opening static_html/index.html in a browser"
echo "  3. Verify no network requests to CDN in DevTools"
