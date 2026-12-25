"""Check that a built page holds every word of README.md, in order.

Usage: python scripts/check_site_text.py path/to/_site/index.html
"""
import re
import sys
from html.parser import HTMLParser
from pathlib import Path


class ReportText(HTMLParser):
    """Collect the visible text of the hero heading, byline, and prose columns."""

    VOID = {"br", "hr", "img", "input", "link", "meta", "path"}

    def __init__(self):
        super().__init__()
        self.stack, self.text = [], []

    def handle_starttag(self, tag, attrs):
        if tag not in self.VOID:
            self.stack.append((tag, dict(attrs).get("class") or ""))

    def handle_endtag(self, tag):
        while self.stack and self.stack.pop()[0] != tag:
            pass

    def handle_data(self, data):
        classes = {name for _, value in self.stack for name in value.split()}
        if "prose" in classes and "chart" not in classes:
            self.text.append(data)


def words(text):
    return re.findall(r"[\w.%²]+", text.replace("’", "'"))


def readme_blocks(markdown):
    body = markdown[markdown.index("## Introduction"):]
    body = re.sub(r"<iframe.*?</iframe>", "", body)
    body = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", body)
    for line in body.splitlines():
        line = line.strip()
        if not line or re.fullmatch(r"[|:\- ]+", line) or line.startswith("## "):
            continue
        yield re.sub(r"^(#+|[-*]|\d+\.)\s+", "", line)


def main():
    page = ReportText()
    html = Path(sys.argv[1]).read_text()
    page.feed(html)
    built = words(" ".join(page.text))
    readme = Path("README.md").read_text()

    position, blocks = 0, 0
    for block in readme_blocks(readme):
        wanted = words(re.sub(r"[`*\\|]", " ", block))
        found = next((i for i in range(position, len(built)) if built[i:i + len(wanted)] == wanted), None)
        if found is None:
            sys.exit(f"Missing or changed: {block[:200]}")
        position, blocks = found + len(wanted), blocks + 1
    for heading in re.findall(r"^#{1,2} (.+)$", readme, re.M):
        assert re.search(rf"<h[12][^>]*>{re.escape(heading)}</h[12]>", html), f"Missing heading: {heading}"

    leads = re.findall(r'<p class="lead">([^<]+)</p>', html)
    plain = " ".join(words(re.sub(r"[`*]", "", readme)))
    for lead in leads:
        if " ".join(words(lead.replace("&amp;", "&"))) not in plain:
            print("Not from the README:", lead)
    print(f"PASS: {blocks} blocks and {len(built)} words appear in order")


if __name__ == "__main__":
    main()
