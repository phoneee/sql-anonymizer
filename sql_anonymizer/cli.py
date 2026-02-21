#!/usr/bin/env python3
"""
SQL Anonymizer - Command Line Interface
Simple CLI for anonymizing SQL files
"""

import sys
import json
import argparse
from pathlib import Path
from typing import Optional

from .simple_core import (
    anonymize,
    deanonymize,
    batch_anonymize,
    get_supported_dialects,
    validate_sql,
    get_sql_info,
    export_mappings,
    import_mappings,
)


def anonymize_command(args):
    """Anonymize SQL file or stdin"""
    try:
        # Read input
        if args.input == '-':
            sql = sys.stdin.read()
            input_path = None
        else:
            input_path = Path(args.input)
            if not input_path.exists():
                print(f"Error: File not found: {args.input}", file=sys.stderr)
                return 1
            sql = input_path.read_text(encoding='utf-8')

        # Anonymize
        anonymized, mappings = anonymize(
            sql,
            dialect=args.dialect,
            preserve_comments=args.comments
        )

        # Write output
        if args.output == '-':
            print(anonymized)
        else:
            output_path = Path(args.output)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_text(anonymized, encoding='utf-8')
            print(f"✅ Anonymized SQL written to: {args.output}")

        # Save mappings
        if args.mappings:
            mappings_path = Path(args.mappings)
            mappings_path.parent.mkdir(parents=True, exist_ok=True)
            mappings_json = export_mappings(mappings, format='json')
            mappings_path.write_text(mappings_json, encoding='utf-8')
            print(f"✅ Mappings saved to: {args.mappings}")

        # Show stats
        if args.verbose:
            info = get_sql_info(sql, args.dialect)
            print(f"\n📊 Statistics:")
            print(f"   Tables: {len(info['tables'])}")
            print(f"   Columns: {len(info['columns'])}")
            print(f"   Identifiers anonymized: {len(mappings)}")
            print(f"   JOINs: {'Yes' if info['has_joins'] else 'No'}")
            print(f"   CTEs: {'Yes' if info['has_cte'] else 'No'}")

        return 0

    except Exception as e:
        print(f"❌ Error: {str(e)}", file=sys.stderr)
        return 1


def deanonymize_command(args):
    """Restore original SQL from anonymized version"""
    try:
        # Read input
        if args.input == '-':
            sql = sys.stdin.read()
        else:
            input_path = Path(args.input)
            if not input_path.exists():
                print(f"Error: File not found: {args.input}", file=sys.stderr)
                return 1
            sql = input_path.read_text(encoding='utf-8')

        # Read mappings
        mappings_path = Path(args.mappings)
        if not mappings_path.exists():
            print(f"Error: Mappings file not found: {args.mappings}", file=sys.stderr)
            return 1

        mappings_json = mappings_path.read_text(encoding='utf-8')
        mappings = import_mappings(mappings_json, format='json')

        # Deanonymize
        original = deanonymize(
            sql,
            mappings,
            dialect=args.dialect,
            preserve_comments=args.comments
        )

        # Write output
        if args.output == '-':
            print(original)
        else:
            output_path = Path(args.output)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_text(original, encoding='utf-8')
            print(f"✅ Original SQL written to: {args.output}")

        return 0

    except Exception as e:
        print(f"❌ Error: {str(e)}", file=sys.stderr)
        return 1


def batch_command(args):
    """Batch anonymize multiple SQL files"""
    try:
        # Find SQL files
        input_dir = Path(args.input_dir)
        if not input_dir.exists():
            print(f"Error: Directory not found: {args.input_dir}", file=sys.stderr)
            return 1

        sql_files = list(input_dir.glob(args.pattern))
        if not sql_files:
            print(f"Warning: No files found matching: {args.pattern}")
            return 0

        print(f"📂 Found {len(sql_files)} SQL files")

        # Read all files
        queries = []
        for file_path in sql_files:
            try:
                sql = file_path.read_text(encoding='utf-8')
                queries.append((file_path, sql))
            except Exception as e:
                print(f"⚠️  Skipping {file_path.name}: {str(e)}")

        # Batch anonymize
        print(f"🔄 Processing {len(queries)} files...")
        sql_list = [sql for _, sql in queries]
        results = batch_anonymize(
            sql_list,
            dialect=args.dialect,
            preserve_comments=args.comments,
            share_mappings=args.share_mappings
        )

        # Create output directory
        output_dir = Path(args.output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)

        # Write results
        shared_mappings = None
        for (file_path, _), (anonymized, mappings) in zip(queries, results):
            # Write anonymized SQL
            output_file = output_dir / file_path.name
            output_file.write_text(anonymized, encoding='utf-8')

            # Save individual mappings if not shared
            if not args.share_mappings:
                mappings_file = output_dir / f"{file_path.stem}_mappings.json"
                mappings_json = export_mappings(mappings, format='json')
                mappings_file.write_text(mappings_json, encoding='utf-8')
            else:
                shared_mappings = mappings

        # Save shared mappings
        if args.share_mappings and shared_mappings:
            mappings_file = output_dir / "shared_mappings.json"
            mappings_json = export_mappings(shared_mappings, format='json')
            mappings_file.write_text(mappings_json, encoding='utf-8')
            print(f"✅ Shared mappings saved to: {mappings_file}")

        print(f"✅ Processed {len(results)} files → {output_dir}")
        return 0

    except Exception as e:
        print(f"❌ Error: {str(e)}", file=sys.stderr)
        return 1


def validate_command(args):
    """Validate SQL syntax"""
    try:
        # Read input
        if args.input == '-':
            sql = sys.stdin.read()
        else:
            input_path = Path(args.input)
            if not input_path.exists():
                print(f"Error: File not found: {args.input}", file=sys.stderr)
                return 1
            sql = input_path.read_text(encoding='utf-8')

        # Validate
        result = validate_sql(sql, args.dialect)

        if result['valid']:
            print("✅ SQL syntax is valid")

            # Show info
            info = get_sql_info(sql, args.dialect)
            print(f"\n📊 Query Information:")
            print(f"   Type: {info['statement_type']}")
            print(f"   Tables: {', '.join(info['tables']) if info['tables'] else 'None'}")
            print(f"   Columns: {len(info['columns'])}")
            print(f"   JOINs: {'Yes' if info['has_joins'] else 'No'}")
            print(f"   Subqueries: {'Yes' if info['has_subqueries'] else 'No'}")
            print(f"   CTEs: {'Yes' if info['has_cte'] else 'No'}")
            return 0
        else:
            print("❌ SQL syntax is invalid")
            print(f"\nError: {result['error']}")
            return 1

    except Exception as e:
        print(f"❌ Error: {str(e)}", file=sys.stderr)
        return 1


def dialects_command(args):
    """List supported SQL dialects"""
    dialects = get_supported_dialects()
    print("🌍 Supported SQL Dialects:")
    print()
    for dialect in dialects:
        print(f"   • {dialect}")
    print()
    print(f"Total: {len(dialects)} dialects")
    return 0


def main():
    """Main CLI entry point"""
    parser = argparse.ArgumentParser(
        description='SQL Anonymizer - Secure SQL anonymization for AI collaboration',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Anonymize SQL file
  sql-anon anonymize query.sql -o anonymized.sql -m mappings.json

  # From stdin
  cat query.sql | sql-anon anonymize - -o anonymized.sql

  # Restore original
  sql-anon deanonymize anonymized.sql -m mappings.json -o original.sql

  # Batch process directory
  sql-anon batch sql_files/ -o anonymized/ --share-mappings

  # Validate SQL
  sql-anon validate query.sql --dialect spark

  # List dialects
  sql-anon dialects
        """
    )

    parser.add_argument('--version', action='version', version='SQL Anonymizer 1.0.0')

    subparsers = parser.add_subparsers(dest='command', help='Available commands')

    # Anonymize command
    anon_parser = subparsers.add_parser('anonymize', help='Anonymize SQL file')
    anon_parser.add_argument('input', help='Input SQL file (use - for stdin)')
    anon_parser.add_argument('-o', '--output', default='-',
                            help='Output file (default: stdout)')
    anon_parser.add_argument('-m', '--mappings',
                            help='Save mappings to file (JSON)')
    anon_parser.add_argument('-d', '--dialect', default='postgres',
                            choices=get_supported_dialects(),
                            help='SQL dialect (default: postgres)')
    anon_parser.add_argument('--no-comments', dest='comments', action='store_false',
                            help='Remove comments from output')
    anon_parser.add_argument('-v', '--verbose', action='store_true',
                            help='Show statistics')
    anon_parser.set_defaults(func=anonymize_command)

    # Deanonymize command
    deanon_parser = subparsers.add_parser('deanonymize', help='Restore original SQL')
    deanon_parser.add_argument('input', help='Anonymized SQL file (use - for stdin)')
    deanon_parser.add_argument('-m', '--mappings', required=True,
                               help='Mappings file (JSON)')
    deanon_parser.add_argument('-o', '--output', default='-',
                               help='Output file (default: stdout)')
    deanon_parser.add_argument('-d', '--dialect', default='postgres',
                               choices=get_supported_dialects(),
                               help='SQL dialect (default: postgres)')
    deanon_parser.add_argument('--no-comments', dest='comments', action='store_false',
                               help='Remove comments from output')
    deanon_parser.set_defaults(func=deanonymize_command)

    # Batch command
    batch_parser = subparsers.add_parser('batch', help='Batch anonymize directory')
    batch_parser.add_argument('input_dir', help='Input directory')
    batch_parser.add_argument('-o', '--output-dir', required=True,
                             help='Output directory')
    batch_parser.add_argument('-p', '--pattern', default='*.sql',
                             help='File pattern (default: *.sql)')
    batch_parser.add_argument('-d', '--dialect', default='postgres',
                             choices=get_supported_dialects(),
                             help='SQL dialect (default: postgres)')
    batch_parser.add_argument('--share-mappings', action='store_true',
                             help='Use shared mappings for all files')
    batch_parser.add_argument('--no-comments', dest='comments', action='store_false',
                             help='Remove comments from output')
    batch_parser.set_defaults(func=batch_command)

    # Validate command
    validate_parser = subparsers.add_parser('validate', help='Validate SQL syntax')
    validate_parser.add_argument('input', help='SQL file (use - for stdin)')
    validate_parser.add_argument('-d', '--dialect', default='postgres',
                                choices=get_supported_dialects(),
                                help='SQL dialect (default: postgres)')
    validate_parser.set_defaults(func=validate_command)

    # Dialects command
    dialects_parser = subparsers.add_parser('dialects', help='List supported dialects')
    dialects_parser.set_defaults(func=dialects_command)

    # Parse arguments
    args = parser.parse_args()

    # Show help if no command
    if not args.command:
        parser.print_help()
        return 0

    # Execute command
    return args.func(args)


if __name__ == '__main__':
    sys.exit(main())
