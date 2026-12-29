"""Build the upload folder for free web hosts: no HTML or JS file above 1 MB.

InfinityFree deletes HTML, PHP and JS files over 1 MB and any other file over
10 MB. Large data scripts are cut into parts; the last part joins and runs them.
"""
from json import dumps
from pathlib import Path
import re
from shutil import copyfile, rmtree
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
GAME = ROOT / "game"
OUT = ROOT / "Upload"
ARCHIVE = ROOT / "StillHere-Upload.zip"
LIMIT, PART = 1_000_000, 900_000


def put(path, text):
    target = OUT / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(text, "utf-8", newline="\n")


def script(match):
    path, version = match[1], match[2]
    text = (GAME / path).read_text("utf-8").replace(
        '<a href="kreuzung.html">Zur klassischen Version</a>', '<a href="">Erneut versuchen</a>')
    if len(text.encode()) < LIMIT:
        put(path, text)
        return match[0]
    cuts = [text[i:i + PART] for i in range(0, len(text), PART)]
    tags = []
    for i, cut in enumerate(cuts):
        name = f"{path[:-3]}-{i + 1}.js"
        code = f"(window.PARTS=window.PARTS||[])[{i}]={dumps(cut)};\n"
        if i == len(cuts) - 1:
            code += f"if(Object.keys(PARTS).length!=={len(cuts)})throw Error('{path}: Teil fehlt');(0,eval)(PARTS.join(''));PARTS=[];\n"
        put(name, code)
        tags.append(f'<script src="{name}{version}"></script>')
    return "".join(tags)


def build():
    if OUT.exists():
        rmtree(OUT)
    page = (GAME / "index.html").read_text("utf-8")
    page = re.sub(r'<script src="([^"?]+)(\?[^"]*)?"></script>', script, page)
    for path in re.findall(r'<link rel="stylesheet" href="([^"?]+)', page):
        put(path, (GAME / path).read_text("utf-8"))
    put("index.html", page)
    code = "\n".join(f.read_text("utf-8") for f in OUT.rglob("*") if f.is_file() and f.stat().st_size < 700_000)
    for file in (GAME / "assets").rglob("*"):
        if file.is_file() and (file.name in code or file.suffix == ".txt"):
            target = OUT / file.relative_to(GAME)
            target.parent.mkdir(parents=True, exist_ok=True)
            copyfile(file, target)
    copyfile(GAME / "world/THREE-LICENSE.txt", OUT / "world/THREE-LICENSE.txt")
    files = sorted(f for f in OUT.rglob("*") if f.is_file())
    for f in files:
        limit = LIMIT if f.suffix in (".html", ".js") else 10 * LIMIT
        if f.stat().st_size >= limit:
            raise ValueError(f"{f.name} ist zu groß")
    with ZipFile(ARCHIVE, "w", compression=ZIP_DEFLATED, compresslevel=8) as archive:
        for f in files:
            archive.write(f, f.relative_to(OUT))
    print(len(files), "Dateien,", round(sum(f.stat().st_size for f in files) / 1e6, 1), "MB, größte:",
          *(f"{f.name} {f.stat().st_size}" for f in sorted(files, key=lambda f: -f.stat().st_size)[:3]))


if __name__ == "__main__":
    build()
