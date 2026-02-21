from setuptools import setup, find_packages
from pathlib import Path

readme = Path(__file__).parent / "README.md"
long_description = readme.read_text(encoding="utf-8") if readme.exists() else ""

setup(
    name="sql-anonymizer",
    version="1.0.0",
    description="Anonymize SQL identifiers for safe AI collaboration",
    long_description=long_description,
    long_description_content_type="text/markdown",
    packages=find_packages(),
    python_requires=">=3.8",
    install_requires=["sqlglot>=25.0.0"],
    entry_points={
        "console_scripts": ["sql-anon=sql_anonymizer.cli:main"],
    },
)
