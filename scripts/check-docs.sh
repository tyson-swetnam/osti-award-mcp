#!/usr/bin/env bash
# Check the docs/ OKF bundle the way .github/workflows/docs.yml does.
#
#   scripts/check-docs.sh            validate the bundle (needs python3 + PyYAML)
#   scripts/check-docs.sh --build    also build the site with Zensical into site/
#                                    and check rendered links (uses `zensical` on
#                                    PATH, else uvx with the pinned version)
#   scripts/check-docs.sh --serve    validate, then preview at http://127.0.0.1:8000
#
# The OKF reference validator is fetched from the spec repository at the same
# pinned commit that CI uses, and cached under ${TMPDIR:-/tmp}.
set -euo pipefail

cd "$(dirname "$0")/.."

OKF_REF=$(sed -n 's/^  OKF_REF: *//p' .github/workflows/docs.yml)
ZENSICAL_PIN=$(grep -E '^zensical==' requirements-docs.txt)
VALIDATOR="${TMPDIR:-/tmp}/okf-validate-${OKF_REF:0:12}.py"

zensical_cmd() {
  if command -v zensical >/dev/null 2>&1; then
    zensical "$@"
  elif command -v uvx >/dev/null 2>&1; then
    uvx --from "$ZENSICAL_PIN" zensical "$@"
  else
    echo "Install Zensical (pip install -r requirements-docs.txt) or uv" >&2
    exit 1
  fi
}

if [ ! -s "$VALIDATOR" ]; then
  curl -fsSL "https://raw.githubusercontent.com/open-knowledge-format/open-knowledge-format/${OKF_REF}/skills/okf-generate/scripts/validate.py" \
    -o "$VALIDATOR"
fi

echo "== OKF validation (validator @ ${OKF_REF:0:12})"
python3 "$VALIDATOR" docs --strict

case "${1:-}" in
  --build)
    echo "== Zensical build ($ZENSICAL_PIN)"
    zensical_cmd build --clean --strict

    echo "== Rendered link check"
    if grep -rnoE 'href="[^"#:]*\.md(#[^"]*)?"' site --include='*.html'; then
      echo "Links to missing .md files in the built site" >&2
      exit 1
    fi
    echo "ok: site built in site/"
    ;;
  --serve)
    zensical_cmd serve
    ;;
esac
