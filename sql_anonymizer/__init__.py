"""
SQL Anonymizer - Anonymize SQL queries for safe AI collaboration.

Uses sqlglot to parse and transform identifiers while preserving
SQL structure, literals, and logic.
"""

__version__ = "6.0.0"

from .simple_core import (
    anonymize,
    deanonymize,
    extract_all_identifiers,
    SUPPORTED_DIALECTS,
)

__all__ = [
    "anonymize",
    "deanonymize",
    "extract_all_identifiers",
    "SUPPORTED_DIALECTS",
]
